// Real counts from the logs: weekly and monthly comparisons, patterns, achievements. No made-up score.
import { addDays, weekdayIndex, mondayOf } from './dates.js';
import { questsFor, displayStreak } from './quests.js';
import { readOn } from './reading.js';
import { fixedBlocks, buildDay } from './schedule.js';
import { missedRounds, categoryXp } from './missions.js';
import { questRates, habitPatterns, loggedDays } from './insights.js';

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const sum = (a) => a.reduce((x, y) => x + y, 0);

export function dayMetrics(state, key) {
  const qs = questsFor(key, state).filter((q) => !q.auto);
  return {
    key,
    quests: qs.filter((q) => q.done).length, questsOf: qs.length,
    missions: (state.questLog || []).filter((x) => x.key === key).length,
    tasks: state.todos.filter((t) => t.done && t.doneKey === key).length,
    habits: (state.days[key]?.habits || []).filter((id) => (state.habits || []).some((h) => h.id === id)).length,
    workouts: state.workouts.filter((w) => w.key === key && w.finished).length,
    readMin: readOn(state, key).min,
    focusMin: sum((state.focusSessions || []).filter((f) => f.key === key).map((f) => f.min)),
    sleep: !!state.days[key]?.sleep,
    xp: sum((state.questLog || []).filter((x) => x.key === key).map((x) => x.xp)),
  };
}

export function period(state, end, days) {
  const list = Array.from({ length: days }, (_, i) => dayMetrics(state, addDays(end, i - days + 1)));
  const t = (k) => sum(list.map((d) => d[k]));
  return {
    list,
    questPct: t('questsOf') ? Math.round((t('quests') / t('questsOf')) * 100) : 0,
    missions: t('missions'), tasks: t('tasks'), habits: t('habits'), workouts: t('workouts'),
    readMin: t('readMin'), focusMin: t('focusMin'), sleepNights: list.filter((d) => d.sleep).length, questXp: t('xp'),
  };
}

// Things completed per weekday over the last eight weeks.
export function byWeekday(state, today) {
  const keys = loggedDays(state, today, 56);
  const out = DAYS.map((name) => ({ name, total: 0, n: 0 }));
  for (const k of keys) {
    const m = dayMetrics(state, k);
    const o = out[weekdayIndex(k)];
    o.total += m.quests + m.missions + m.tasks + m.habits; o.n++;
  }
  return out.map((o) => ({ name: o.name, avg: o.n ? o.total / o.n : 0, n: o.n }));
}

// Hours of scheduled events by category over the last 14 days, plus logged focus and reading.
export function timeAllocation(state, today, days = 14) {
  const out = {};
  const add = (c, min) => { if (min > 0) out[c] = (out[c] || 0) + min; };
  for (let i = 0; i < days; i++) {
    const k = addDays(today, -i);
    for (const b of fixedBlocks(state, k)) add(b.category, b.end - b.start);
    add('Focus (logged)', dayMetrics(state, k).focusMin);
    add('Reading (logged)', readOn(state, k).min);
  }
  return Object.entries(out).map(([name, min]) => ({ name, hours: Math.round(min / 6) / 10 })).sort((a, b) => b.hours - a.hours);
}

export function patterns(state, today) {
  const out = [];
  const wd = byWeekday(state, today).filter((d) => d.n >= 2).sort((a, b) => b.avg - a.avg);
  if (wd.length >= 3 && wd[0].avg > wd.at(-1).avg) out.push(`You complete the most on ${wd[0].name}s (${wd[0].avg.toFixed(1)} items) and the least on ${wd.at(-1).name}s (${wd.at(-1).avg.toFixed(1)}).`);
  const weak = questRates(state, today).filter((r) => r.of >= 3 && r.rate < 0.5)[0];
  if (weak) out.push(`${weak.label} was done on ${weak.done} of ${weak.of} days. Shrink the target or tie it to a fixed time and place.`);
  const hb = habitPatterns(state, today).filter((h) => h.days >= 4 && h.rate < 0.5)[0];
  if (hb) out.push(`You keep skipping "${hb.name}" (${Math.round(hb.rate * 100)}% of days${hb.worstDay ? `, especially ${hb.worstDay}s` : ''}). Write when and where you will do it.`);
  const two = period(state, today, 14);
  if (loggedDays(state, today).length >= 7 && two.workouts < 4) out.push(`${two.workouts} workouts in two weeks. The program asks for about 12, so exercise is under-scheduled.`);
  const plan = buildDay(state, today);
  if (plan.busyHours >= 10) out.push(`${plan.busyHours} hours are committed today. That workload is not realistic alongside training and sleep.`);
  const open = state.todos.filter((t) => !t.done);
  if (open.filter((t) => t.due && t.due < today).length >= 3 || open.length >= 20) out.push(`${open.length} open tasks. Delete or defer what you will not do.`);
  const reasons = {};
  for (const m of state.missions || []) for (const r of Object.values(m.reasons || {})) reasons[r] = (reasons[r] || 0) + 1;
  const top = Object.entries(reasons).sort((a, b) => b[1] - a[1])[0];
  if (top) out.push(`Your most common reason for missing quests is "${top[0]}" (${top[1]}×). ${{ 'No time': 'Schedule it as an event, or do a smaller version.', 'Too hard': 'Lower its difficulty and build up.', Forgot: 'Attach it to something you already do and set a reminder.', 'Low energy': 'Move it earlier, and check your bedtime.', 'Not important': 'Delete it. Honest lists work better.' }[top[0]]}`);
  for (const m of (state.missions || [])) {
    const missed = missedRounds(state, m, today);
    if (missed.length >= 4) { out.push(`"${m.title}" was missed ${missed.length} times in two weeks.`); break; }
  }
  return out;
}

export function achievements(state, today) {
  const log = state.questLog || [];
  const workouts = state.workouts.filter((w) => w.finished).length;
  const pages = Object.keys(state.days).reduce((a, k) => a + readOn(state, k).pages, 0);
  const streak = Math.max(state.bestStreak || 0, displayStreak(state, today));
  return [
    ['First quest', log.length, 1], ['25 quests', log.length, 25], ['100 quests', log.length, 100],
    ['7-day streak', streak, 7], ['30-day streak', streak, 30], ['10 workouts', workouts, 10], ['50 workouts', workouts, 50],
    ['500 pages read', pages, 500], ['First book finished', (state.books || []).filter((b) => b.status === 'done').length, 1],
    ['10 reflections', (state.reflections || []).length, 10], ['10 focus hours', Math.floor(sum((state.focusSessions || []).map((f) => f.min)) / 60), 10],
    ['All-round', Object.values(categoryXp(state)).filter((x) => x >= 50).length, 4],
  ].map(([name, have, need]) => ({ name, have: Math.min(have, need), need, got: have >= need }));
}

// Weeks (Monday start) with at least one quest, workout or habit, counted back from this one.
export function weekStreak(state, today) {
  const active = (mon) => Array.from({ length: 7 }, (_, i) => dayMetrics(state, addDays(mon, i))).some((d) => d.quests + d.missions + d.habits + d.workouts > 0);
  let mon = mondayOf(today), n = 0;
  if (!active(mon)) mon = addDays(mon, -7);
  while (n < 104 && active(mon)) { n++; mon = addDays(mon, -7); }
  return n;
}

export function weeklyBriefing(state, today) {
  const now = period(state, today, 7), before = period(state, addDays(today, -7), 7);
  const missed = questRates(state, today).filter((r) => r.rate < 0.6).slice(0, 3);
  const open = state.todos.filter((t) => !t.done).sort((a, b) => String(a.due || '9').localeCompare(String(b.due || '9')));
  const priorities = [
    ...missed.map((r) => `Raise ${r.label} above ${Math.round(r.rate * 100)}%: aim for ${Math.min(7, Math.ceil(r.rate * 7) + 1)} days`),
    ...open.slice(0, 2).map((t) => `Finish: ${t.title}`),
    ...(state.reflections || []).slice(-3).map((r) => r.tomorrow).filter(Boolean).slice(-1),
  ].slice(0, 3);
  return { now, before, missed, priorities, patterns: patterns(state, today), completed: (state.questLog || []).filter((x) => x.key > addDays(today, -7)) };
}
