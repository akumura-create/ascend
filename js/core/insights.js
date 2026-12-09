// What the logs actually say about the last two weeks.
import { addDays, weekdayIndex } from './dates.js';
import { questsFor, displayStreak, BUILTIN_LABELS } from './quests.js';
import { habitStreak } from './habits.js';
import { buildDay } from './schedule.js';
import { goalMinutes, readOn } from './reading.js';

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

// Days before today since the first logged one, so a new user isn't scolded for days before they started.
export function loggedDays(state, today, span = 14) {
  const keys = Array.from({ length: span }, (_, i) => addDays(today, -(i + 1)));
  const first = [...Object.keys(state.days), ...state.workouts.map((w) => w.key)].sort()[0];
  return first ? keys.filter((k) => k >= first) : [];
}

export function questRates(state, today) {
  const tally = new Map();
  for (const k of loggedDays(state, today)) {
    for (const q of questsFor(k, state)) {
      if (q.auto) continue;
      const t = tally.get(q.id) || { id: q.id, label: q.id === 'sleep' ? BUILTIN_LABELS.sleep : q.label, done: 0, of: 0 };
      t.of++; if (q.done) t.done++;
      tally.set(q.id, t);
    }
  }
  return [...tally.values()].map((t) => ({ ...t, rate: t.done / t.of })).sort((a, b) => a.rate - b.rate);
}

export function habitPatterns(state, today) {
  const keys = loggedDays(state, today);
  return (state.habits || []).map((hb) => {
    const missed = keys.filter((k) => !state.days[k]?.habits?.includes(hb.id));
    const byDay = DAYS.map((_, i) => missed.filter((k) => weekdayIndex(k) === i).length);
    const worst = byDay.indexOf(Math.max(...byDay));
    return { id: hb.id, name: hb.name, rate: keys.length ? (keys.length - missed.length) / keys.length : 0, days: keys.length, streak: habitStreak(state, hb.id, today), worstDay: byDay[worst] >= 2 ? DAYS[worst] : null };
  }).sort((a, b) => a.rate - b.rate);
}

export function snapshot(state, today) {
  const qs = questsFor(today, state);
  const open = state.todos.filter((t) => !t.done);
  const overdue = open.filter((t) => t.due && t.due < today);
  const dueToday = open.filter((t) => t.due === today);
  const plan = buildDay(state, today);
  const warnings = [];
  if (plan.busyHours >= 10) warnings.push(`${plan.busyHours} hours are already committed today. Cut something optional.`);
  if (plan.dropped.length) warnings.push(`No room today for: ${plan.dropped.join(', ')}.`);
  if (overdue.length >= 3) warnings.push(`${overdue.length} tasks are overdue. You are taking on more than you finish.`);
  return {
    quests: qs, left: qs.filter((q) => !q.done), open, overdue, dueToday, plan, warnings,
    streak: displayStreak(state, today), rates: questRates(state, today), habits: habitPatterns(state, today),
    read: readOn(state, today), readGoal: goalMinutes(state), book: (state.books || []).find((b) => b.status === 'reading') || null,
  };
}

// Categories for System quests to lean on, from what is being neglected.
export function weakAreas(state, today) {
  const bad = new Set(questRates(state, today).filter((r) => r.rate < 0.5).map((r) => r.id));
  const out = [];
  if (bad.has('water') || bad.has('protein') || bad.has('sleep')) out.push('Discipline');
  if (bad.has('steps') || bad.has('train') || bad.has('breaks')) out.push('Physical');
  if (state.todos.some((t) => !t.done && t.due && t.due < today)) out.push('Productivity');
  if (readOn(state, addDays(today, -1)).min < goalMinutes(state)) out.push('Intellectual');
  return out;
}
