// "System" quests: a configurable pool of challenges that arrive like game alerts.
import { addDays } from './dates.js';
import { buildDay } from './schedule.js';
import { readOn, goalMinutes } from './reading.js';
import { DIFFICULTY } from './missions.js';

const WHY = {
  move: 'Exercise, including light activity, has a small-to-moderate benefit for memory and executive function (Singh et al., 2025).',
  read: 'Short, regular sessions build a habit, and spacing study out helps retention (Price et al., 2025).',
  recall: 'Pulling information out of memory beats rereading it (Xu et al., 2024).',
  sleep: 'Short sleep impairs memory formation (Crowley et al., 2024).',
  focus: 'Finishing one avoided task removes a standing drag on attention. This is practical advice rather than a research finding.',
  reflect: 'Writing about experiences has a small, delayed benefit for mood (Guo, 2023).',
  track: 'Monitoring progress and writing it down improves goal attainment (Harkin et al., 2016).',
  social: 'Looking after relationships is part of a good life. This is a judgement, not a study result.',
  order: 'A cleared space makes the next task easier to start. This is practical advice rather than a research finding.',
};

// [category, text, difficulty, minutes, why, needs]
export const SYSTEM_QUESTS = [
  ['Physical', 'Take a 20-minute walk', 'medium', 20, 'move'], ['Physical', 'Complete a 30-minute workout', 'hard', 30, 'move', 'noworkout'],
  ['Physical', 'Do 30 push-ups, any number of sets', 'easy', 5, 'move'], ['Physical', 'Stretch hips and shoulders for 10 minutes', 'easy', 10, 'move'],
  ['Physical', 'Shadowbox three 3-minute rounds', 'medium', 12, 'move'], ['Physical', 'Get 10 minutes of daylight outside', 'easy', 10, 'sleep'],
  ['Intellectual', 'Read for 20 minutes', 'medium', 20, 'read', 'noread'], ['Intellectual', 'Learn something new and explain it from memory', 'medium', 20, 'recall'],
  ['Intellectual', 'Review your due flashcards or quiz yourself', 'easy', 10, 'recall'], ['Intellectual', 'Spend 30 minutes developing a skill', 'hard', 30, 'recall'],
  ['Productivity', 'Complete an important task you have been avoiding', 'hard', 30, 'focus'], ['Productivity', 'One 25-minute focus block, phone in another room', 'medium', 25, 'focus'],
  ['Productivity', "Write tomorrow's top three tasks", 'easy', 5, 'track'], ['Discipline', 'No social media for the next hour', 'medium', 0, 'focus'],
  ['Discipline', "Set out tomorrow's clothes and gym gear", 'easy', 5, 'order'], ['Discipline', 'Put your phone away 30 minutes before bed', 'medium', 0, 'sleep'],
  ['Personal', 'Organize one area of your home', 'medium', 15, 'order'], ['Personal', "Reflect on today's accomplishments", 'easy', 5, 'reflect', 'noreflect'],
  ['Personal', 'Sit still and breathe for 5 minutes', 'easy', 5, 'reflect'], ['Social', 'Send someone a genuine thank-you', 'easy', 3, 'social'],
  ['Social', 'Call or text a family member', 'easy', 10, 'social'], ['Social', 'Ask one person a real question and listen', 'medium', 10, 'social'],
].map(([cat, text, difficulty, minutes, why, needs]) => ({ cat, text, difficulty, minutes, why: WHY[why], needs }));

export const SYSTEM_DEFAULTS = { enabled: true, perDay: 2, gapHours: 3, quietStart: '21:00', quietEnd: '09:00', sound: true, off: [], custom: [] };
export const systemCfg = (state) => ({ ...SYSTEM_DEFAULTS, ...(state.system || {}) });

export function pool(state) {
  const cfg = systemCfg(state);
  const custom = (cfg.custom || []).map((c) => ({ cat: c.cat || 'Personal', text: c.text, difficulty: c.difficulty || 'medium', minutes: c.minutes || 0, why: c.why || 'A quest you added yourself.' }));
  return [...SYSTEM_QUESTS, ...custom].filter((q) => !(cfg.off || []).includes(q.text));
}

export const rewardFor = (q) => DIFFICULTY[q.difficulty] || DIFFICULTY.medium;

export const todaysAlerts = (state, key) => (state.system?.log || []).filter((x) => x.key === key);
export const activeAlert = (state, key) => todaysAlerts(state, key).find((x) => x.status === 'active') || null;

// Minutes still unplanned between now and bedtime.
export function freeMinutes(state, key, nowMin) {
  const { items, bed } = buildDay(state, key);
  const busy = items.filter((b) => !b.auto).reduce((n, b) => n + Math.max(0, Math.min(bed, b.end) - Math.max(nowMin, b.start)), 0);
  return Math.max(0, bed - nowMin - busy);
}

// Pick something not seen lately that fits the day, leaning toward the categories in `weak`.
export function pickQuest(state, { key, nowMin = 12 * 60, weak = [], rand = Math.random } = {}) {
  const log = state.system?.log || [];
  const recent = new Set(log.filter((x) => !key || x.key >= addDays(key, -2)).map((x) => x.text));
  const all = pool(state);
  const fits = (q) => {
    if (!key) return true;
    if (q.needs === 'noread' && readOn(state, key).min >= goalMinutes(state)) return false;
    if (q.needs === 'noworkout' && state.workouts.some((w) => w.key === key && w.finished)) return false;
    if (q.needs === 'noreflect' && state.reflections?.some((r) => r.key === key)) return false;
    return q.minutes <= freeMinutes(state, key, nowMin);
  };
  let list = all.filter((q) => !recent.has(q.text) && fits(q));
  // Small pools can run out: fall back to anything but the last one shown.
  if (!list.length) list = all.filter((q) => q.text !== log.at(-1)?.text && fits(q));
  if (!list.length) list = all.filter((q) => q.text !== log.at(-1)?.text);
  const weighted = list.flatMap((q) => (weak.includes(q.cat) ? [q, q, q] : [q]));
  return weighted[Math.floor(rand() * weighted.length)] || null;
}

export function inQuietHours(cfg, now) {
  const m = new Date(now).getHours() * 60 + new Date(now).getMinutes();
  const [a, b] = [cfg.quietStart, cfg.quietEnd].map((t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3)));
  return a === b ? false : a < b ? m >= a && m < b : m >= a || m < b;
}

export function shouldAlert(state, key, now) {
  const cfg = systemCfg(state);
  if (!cfg.enabled || !state.profile || inQuietHours(cfg, now)) return false;
  if (activeAlert(state, key)) return false;
  return todaysAlerts(state, key).length < cfg.perDay && now - (cfg.lastAt || 0) >= cfg.gapHours * 3600000;
}
