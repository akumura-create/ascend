// The six daily quests, streaks and Penalty Quests.
import { addDays, daysBetween, weekdayIndex } from './dates.js';

export const QUEST_IDS = ['train', 'steps', 'water', 'protein', 'sleep', 'breaks'];
export const STEP_GOAL = 8000;
export const BREAK_GOAL = 4;
export const PENALTIES = ['+2,000 steps', '1 extra bag round (3 min)', '50 push-ups'];

const DEFAULT_PROFILE = { weightLb: 180, waterMl: 3000, bedtime: '23:00' };

export function proteinTarget(profile) {
  return Math.round(0.8 * (profile?.weightLb || DEFAULT_PROFILE.weightLb));
}

export function trainedOn(key, state) {
  return state.workouts.some((w) => w.key === key && w.finished);
}

export const BUILTIN_LABELS = { train: 'Train', steps: 'Steps', water: 'Water', protein: 'Protein', sleep: 'Sleep on time', breaks: 'Work breaks' };

// The user's current quest setup: `questEdits` renames, retargets or hides built-ins; `customQuests` adds more.
export function questConfig(state) {
  return { edits: structuredClone(state.questEdits || {}), custom: (state.customQuests || []).map((c) => ({ id: c.id, label: c.label })) };
}

const LEGACY = { edits: {}, custom: [] };

export function questsFor(key, state) {
  const p = { ...DEFAULT_PROFILE, ...(state.profile || {}) };
  const d = state.days[key] || {};
  const wd = weekdayIndex(key);
  const sunday = wd === 6, weekend = wd >= 5;
  // A judged day keeps the quests and targets it was judged with, so later edits never rewrite the past.
  const cfg = d.snap || (d.targets ? LEGACY : { edits: state.questEdits || {}, custom: state.customQuests || [] });
  const e = cfg.edits;
  const water = d.targets?.waterMl || p.waterMl || DEFAULT_PROFILE.waterMl;
  const protein = d.targets?.proteinG || e.protein?.target || proteinTarget(p);
  const steps = e.steps?.target || STEP_GOAL;
  const breaks = e.breaks?.target || BREAK_GOAL;
  const list = [
    { id: 'train', label: sunday ? 'Rest day' : 'Train', target: 1, unit: '', value: trainedOn(key, state) ? 1 : 0, done: sunday || trainedOn(key, state), auto: sunday },
    { id: 'steps', label: 'Steps', target: steps, unit: '', value: d.steps || 0, done: (d.steps || 0) >= steps, auto: false },
    { id: 'water', label: 'Water', target: water, unit: 'ml', value: d.waterMl || 0, done: (d.waterMl || 0) + 0.5 >= water, auto: false },
    { id: 'protein', label: 'Protein', target: protein, unit: 'g', value: d.proteinG || 0, done: (d.proteinG || 0) >= protein, auto: false },
    { id: 'sleep', label: `In bed by ${p.bedtime}`, target: 1, unit: '', value: d.sleep ? 1 : 0, done: !!d.sleep, auto: false },
    { id: 'breaks', label: 'Work breaks', target: breaks, unit: '', value: d.breaks || 0, done: weekend || (d.breaks || 0) >= breaks, auto: weekend },
  ].filter((x) => !e[x.id]?.off).map((x) => (e[x.id]?.label ? { ...x, label: e[x.id].label } : x));
  for (const c of cfg.custom) {
    const done = !!d.custom?.[c.id];
    list.push({ id: c.id, label: c.label, target: 1, unit: '', value: done ? 1 : 0, done, auto: false, custom: true });
  }
  return list;
}

export function dayComplete(key, state) {
  const qs = questsFor(key, state);
  return qs.length > 0 && qs.every((q) => q.done);
}

export function penaltyText(key) {
  const i = ((daysBetween('2026-01-01', key) % PENALTIES.length) + PENALTIES.length) % PENALTIES.length;
  return PENALTIES[i];
}

export function rollover(state, todayKey) {
  const yesterday = addDays(todayKey, -1);
  if (!state.lastRollover) return { ...state, lastRollover: yesterday };
  if (state.lastRollover >= yesterday) return state;

  let { streak, bestStreak, penalty } = state;
  const penaltyLog = [...state.penaltyLog];
  state = { ...state, workouts: closeStaleWorkouts(state.workouts, todayKey), days: { ...state.days } };

  for (let d = addDays(state.lastRollover, 1); d < todayKey; d = addDays(d, 1)) {
    if (state.days[d] && !state.days[d].targets) {
      const t = questsFor(d, state);
      state.days[d] = { ...state.days[d], snap: questConfig(state), targets: { waterMl: t.find((x) => x.id === 'water')?.target, proteinG: t.find((x) => x.id === 'protein')?.target } };
    }
    let wasSkippedPenaltyDay = false;
    if (penalty && penalty.day === d) {
      if (penalty.done) penaltyLog.push({ day: d, text: penalty.text });
      else { streak = 0; wasSkippedPenaltyDay = true; }
      penalty = null;
    }
    if (dayComplete(d, state)) {
      streak += 1;
      bestStreak = Math.max(bestStreak, streak);
    } else if (!wasSkippedPenaltyDay) {
      const next = addDays(d, 1);
      if (next < todayKey) streak = 0;               // away for more than a day: nothing to save
      else if (streak > 0) penalty = { day: next, text: penaltyText(next), done: false };
    }
  }
  return { ...state, streak, bestStreak, penalty, penaltyLog, lastRollover: yesterday };
}

// A workout left open on an earlier day: keep it as finished if any work was logged, else drop it.
function closeStaleWorkouts(workouts, todayKey) {
  return workouts
    .filter((w) => w.finished || w.key >= todayKey || w.sets?.length > 0 || w.bagRounds > 0 || w.cindyRounds > 0)
    .map((w) => (w.finished || w.key >= todayKey ? w : { ...w, finished: true, autoFinished: true }));
}

export function displayStreak(state, todayKey) {
  return state.streak + (dayComplete(todayKey, state) ? 1 : 0);
}
