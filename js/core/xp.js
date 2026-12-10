// XP, levels, stats and ranks. Everything here is derived from the logs, never stored.
import { questsFor, dayComplete, STEP_GOAL } from './quests.js';
import { isRecord } from './progression.js';
import { SESSIONS, MAIN_LIFTS } from './program.js';
import { habitCheckins } from './habits.js';
import { readingGoalDays } from './reading.js';

export const XP = { quest: 10, set: 5, workout: 50, record: 25, allQuests: 50, system: 15, systemCap: 3, focus: 10, reflection: 5, reading: 10, todo: 5, habit: 5, penalty: 20, limitBreak: 100, round: 5 };

export const RANKS = ['E', 'D', 'C', 'B', 'A', 'S'];

export const RANK_RULES = {
  D: { sessions: 12 },
  C: { sessions: 36, bestStreak: 14 },
  B: { sessions: 72, bestStreak: 30, squatGain: 50 },
  A: { sessions: 144, bestStreak: 60, squatGain: 100, deadliftGain: 100 },
  S: { sessions: 288, bestStreak: 100, squatGain: 150, deadliftGain: 150, benchGain: 75 },
};

export function xpToNext(level) {
  return 100 + 50 * (level - 1);
}

export function levelFromXp(total) {
  let level = 1, rest = total;
  while (rest >= xpToNext(level)) { rest -= xpToNext(level); level += 1; }
  return { level, into: rest, needed: xpToNext(level) };
}

export function finishedWorkouts(state) {
  return state.workouts
    .map((w, i) => ({ w, i }))
    .filter(({ w }) => w.finished)
    .sort((a, b) => (a.w.key < b.w.key ? -1 : a.w.key > b.w.key ? 1 : a.i - b.i))
    .map(({ w }) => w);
}

export function setsFor(workout, exId) {
  return (workout.sets || []).filter((s) => s.exId === exId);
}

export function previousSets(state, workout, exId) {
  const list = finishedWorkouts(state);
  const at = list.indexOf(workout);
  const before = at === -1 ? list.filter((w) => w.key <= workout.key && w !== workout) : list.slice(0, at);
  for (let i = before.length - 1; i >= 0; i--) {
    const s = setsFor(before[i], exId);
    if (s.length) return s;
  }
  return null;
}

export function recordsIn(state, workout) {
  const ids = [...new Set((workout.sets || []).map((s) => s.exId))];
  return ids.filter((id) => isRecord(setsFor(workout, id), previousSets(state, workout, id)));
}

export function isLimitBreak(state, workout) {
  const session = SESSIONS[workout.sessionId];
  const mains = (session?.exercises || []).filter((e) => e.mainLift).map((e) => e.id);
  if (!mains.length) return false;
  const recs = recordsIn(state, workout);
  return mains.every((id) => recs.includes(id));
}

function dayKeys(state) {
  return [...new Set([...Object.keys(state.days), ...state.workouts.filter((w) => w.finished).map((w) => w.key)])];
}

export function totalXp(state) {
  let xp = 0;
  for (const key of dayKeys(state)) {
    const qs = questsFor(key, state);
    xp += qs.filter((q) => q.done && !q.auto).length * XP.quest;
    if (qs.length && qs.every((q) => q.done) && qs.some((q) => !q.auto)) xp += XP.allQuests;
  }
  for (const w of finishedWorkouts(state)) {
    xp += XP.workout + (w.sets || []).length * XP.set + ((w.bagRounds || 0) + (w.cindyRounds || 0)) * XP.round;
    xp += recordsIn(state, w).length * XP.record;
    if (isLimitBreak(state, w)) xp += XP.limitBreak;
  }
  xp += state.todos.filter((t) => t.done).length * XP.todo;
  xp += habitCheckins(state) * XP.habit;
  // Only the first few System quests of a day pay out, so summoning cannot be farmed.
  const perDay = {};
  for (const x of state.system?.log || []) {
    if (x.status !== 'done') continue;
    perDay[x.key] = (perDay[x.key] || 0) + 1;
    if (perDay[x.key] <= XP.systemCap) xp += x.xp ?? XP.system;
  }
  xp += (state.questLog || []).reduce((n, x) => n + x.xp, 0);
  const focusDays = {};
  for (const f of state.focusSessions || []) if (f.min >= 20) focusDays[f.key] = Math.min(2, (focusDays[f.key] || 0) + 1);
  xp += Object.values(focusDays).reduce((a, b) => a + b, 0) * XP.focus;
  xp += new Set((state.reflections || []).map((r) => r.key)).size * XP.reflection;
  xp += readingGoalDays(state) * XP.reading;
  xp += (state.goals || []).reduce((n, g) => n + g.steps.filter((s) => s.done).length, 0) * XP.todo;
  xp += (state.penaltyLog.length + (state.penalty?.done ? 1 : 0)) * XP.penalty;
  return xp;
}

const topOf = (sets) => (sets.length ? Math.max(...sets.map((s) => s.weight || 0)) : null);

export function liftHistory(state, exId) {
  return finishedWorkouts(state)
    .map((w) => ({ key: w.key, top: topOf(setsFor(w, exId)) }))
    .filter((x) => x.top !== null);
}

export function liftGain(state, exId) {
  const h = liftHistory(state, exId);
  return h.length ? Math.max(...h.map((x) => x.top)) - h[0].top : 0;
}

export function progressFacts(state) {
  return {
    sessions: finishedWorkouts(state).length,
    bestStreak: Math.max(state.bestStreak, state.streak),
    squatGain: liftGain(state, 'squat'),
    deadliftGain: liftGain(state, 'deadlift'),
    benchGain: liftGain(state, 'bench'),
  };
}

export function rankFromProgress(p) {
  let rank = 'E';
  for (const r of RANKS.slice(1)) {
    const rule = RANK_RULES[r];
    if (Object.entries(rule).every(([k, v]) => (p[k] || 0) >= v)) rank = r; else break;
  }
  return rank;
}

export function stats(state) {
  const ws = finishedWorkouts(state);
  const liftSets = ws.reduce((a, w) => a + (w.sets || []).length, 0);
  const records = ws.reduce((a, w) => a + recordsIn(state, w).length, 0);
  const rounds = ws.reduce((a, w) => a + (w.bagRounds || 0), 0);
  const keys = dayKeys(state);
  const stepDays = keys.filter((k) => (state.days[k]?.steps || 0) >= STEP_GOAL).length;
  const vitDays = keys.filter((k) => questsFor(k, state).filter((q) => ['water', 'protein', 'sleep'].includes(q.id)).every((q) => q.done)).length;
  const fullDays = keys.filter((k) => dayComplete(k, state)).length;
  const todos = state.todos.filter((t) => t.done).length;
  return {
    str: 1 + Math.floor(liftSets / 20) + records,
    end: 1 + Math.floor(rounds / 8) + Math.floor(stepDays / 7),
    vit: 1 + Math.floor(vitDays / 3),
    dis: 1 + Math.floor(fullDays / 2) + Math.floor(todos / 10) + state.penaltyLog.length,
  };
}

export { MAIN_LIFTS };
