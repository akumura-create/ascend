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

export function questsFor(key, state) {
  const p = { ...DEFAULT_PROFILE, ...(state.profile || {}) };
  const d = state.days[key] || {};
  const wd = weekdayIndex(key);
  const sunday = wd === 6, weekend = wd >= 5;
  // A judged day keeps the targets it was judged with, so profile edits never rewrite the past.
  const water = d.targets?.waterMl || p.waterMl || DEFAULT_PROFILE.waterMl;
  const protein = d.targets?.proteinG || proteinTarget(p);
  return [
    { id: 'train', label: sunday ? 'Rest day' : 'Train', target: 1, unit: '', value: trainedOn(key, state) ? 1 : 0, done: sunday || trainedOn(key, state), auto: sunday },
    { id: 'steps', label: 'Steps', target: STEP_GOAL, unit: '', value: d.steps || 0, done: (d.steps || 0) >= STEP_GOAL, auto: false },
    { id: 'water', label: 'Water', target: water, unit: 'ml', value: d.waterMl || 0, done: (d.waterMl || 0) + 0.5 >= water, auto: false },
    { id: 'protein', label: 'Protein', target: protein, unit: 'g', value: d.proteinG || 0, done: (d.proteinG || 0) >= protein, auto: false },
    { id: 'sleep', label: `In bed by ${p.bedtime}`, target: 1, unit: '', value: d.sleep ? 1 : 0, done: !!d.sleep, auto: false },
    { id: 'breaks', label: 'Work breaks', target: BREAK_GOAL, unit: '', value: d.breaks || 0, done: weekend || (d.breaks || 0) >= BREAK_GOAL, auto: weekend },
  ];
}

export function dayComplete(key, state) {
  return questsFor(key, state).every((q) => q.done);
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
      state.days[d] = { ...state.days[d], targets: { waterMl: t.find((x) => x.id === 'water').target, proteinG: t.find((x) => x.id === 'protein').target } };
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
    .filter((w) => w.finished || w.key >= todayKey || w.sets?.length > 0 || w.bagRounds > 0)
    .map((w) => (w.finished || w.key >= todayKey ? w : { ...w, finished: true, autoFinished: true }));
}

export function displayStreak(state, todayKey) {
  return state.streak + (dayComplete(todayKey, state) ? 1 : 0);
}
