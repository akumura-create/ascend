// Your own quests: difficulty, category, deadline, recurrence. Completions go to state.questLog,
// so history and XP survive editing or deleting the quest.
import { addDays, daysBetween, weekdayIndex, mondayOf } from './dates.js';

export const DIFFICULTY = { easy: 10, medium: 25, hard: 50, epic: 80 };
export const CATEGORIES = ['Physical', 'Intellectual', 'Discipline', 'Productivity', 'Personal', 'Social'];
export const MISS_REASONS = ['No time', 'Too hard', 'Forgot', 'Low energy', 'Not important'];
export const MAX_XP = 100;

export const categoriesIn = (state) => [...new Set([...CATEGORIES, ...(state.missions || []).map((m) => m.category).filter(Boolean)])];

export const xpFor = (m) => Math.max(5, Math.min(MAX_XP, Math.round(m.xp || DIFFICULTY[m.difficulty] || DIFFICULTY.medium)));

// repeat: 'once' | 'daily' | 'weekly' | 'days' (with days[]). The period key says which round a completion belongs to.
export function periodOf(m, key) {
  if (m.repeat === 'once' || !m.repeat) return 'once';
  return m.repeat === 'weekly' ? mondayOf(key) : key;
}

export const dueOn = (m, key) => m.repeat !== 'days' || !!m.days?.includes(weekdayIndex(key));

export const logFor = (state, id) => (state.questLog || []).filter((x) => x.questId === id);

export const isDone = (state, m, key) => logFor(state, m.id).some((x) => x.period === periodOf(m, key));

// 'active' | 'completed' | 'failed' | 'off' (not scheduled today)
export function statusOf(state, m, key) {
  if (isDone(state, m, key)) return 'completed';
  if (m.deadline && m.deadline < key) return 'failed';
  return dueOn(m, key) ? 'active' : 'off';
}

// Toggle completion of the current round. Returns the XP gained (negative when undone).
export function toggleDone(state, id, key, uid) {
  const m = state.missions.find((x) => x.id === id);
  if (!m) return 0;
  const period = periodOf(m, key);
  const at = state.questLog.findIndex((x) => x.questId === id && x.period === period);
  if (at >= 0) { const [gone] = state.questLog.splice(at, 1); return -gone.xp; }
  const xp = xpFor(m);
  state.questLog.push({ id: uid, questId: id, title: m.title, category: m.category, difficulty: m.difficulty, xp, key, period });
  return xp;
}

// Consecutive completed rounds, ending now (an unfinished current round does not break it).
export function questStreak(state, m, key) {
  if (!m.repeat || m.repeat === 'once') return 0;
  const done = new Set(logFor(state, m.id).map((x) => x.period));
  const step = m.repeat === 'weekly' ? 7 : 1;
  let k = periodOf(m, key), n = 0;
  if (!done.has(k)) k = addDays(k, -step);
  for (let i = 0; i < 400; i++, k = addDays(k, -step)) {
    if (m.repeat === 'days' && !m.days.includes(weekdayIndex(k))) continue;
    if (!done.has(k)) break;
    n++;
  }
  return n;
}

// Progressive difficulty: suggest the next level after a solid run.
export function nextDifficulty(state, m, key) {
  const order = Object.keys(DIFFICULTY);
  const at = order.indexOf(m.difficulty);
  const need = m.repeat === 'weekly' ? 3 : 7;
  return at >= 0 && at < order.length - 1 && questStreak(state, m, key) >= need ? order[at + 1] : null;
}

// Missed rounds of recurring quests over the last `span` days, for pattern analysis.
export function missedRounds(state, m, today, span = 14) {
  if (!m.repeat || m.repeat === 'once') return [];
  const done = new Set(logFor(state, m.id).map((x) => x.period));
  const out = new Set();
  const since = Math.min(span, daysBetween(m.created || today, today));
  for (let i = 1; i <= since; i++) {
    const k = addDays(today, -i);
    const p = periodOf(m, k);
    if (dueOn(m, k) && !done.has(p) && p !== periodOf(m, today)) out.add(p);
  }
  return [...out];
}

export function categoryXp(state) {
  const out = {};
  for (const x of state.questLog || []) out[x.category || 'Personal'] = (out[x.category || 'Personal'] || 0) + x.xp;
  return out;
}
