// Analytics: what actually happened, compared with before, and the patterns worth acting on.
import { h, shortDate } from './dom.js';
import { header, section, tabs, empty } from './forms.js';
import { period, byWeekday, timeAllocation, patterns, weeklyBriefing } from '../core/analytics.js';
import { habitPatterns, questRates } from '../core/insights.js';
import { addDays, weekdayIndex } from '../core/dates.js';
import { totalXp } from '../core/xp.js';

let view = 'week';

function bars(values, labels, unit = '') {
  const max = Math.max(1, ...values);
  return h('div', { class: 'bars' }, values.map((v, i) => h('div', { class: 'col', title: `${labels[i]}: ${v}${unit}` },
    h('span', { class: 'val num' }, v ? Math.round(v * 10) / 10 : ''), h('i', { style: { height: `${(v / max) * 100}%` } }), h('span', { class: 'lab' }, labels[i]))));
}

const compare = (label, now, before, unit = '') => h('div', { class: 'item' }, h('span', { class: 'grow' }, label),
  h('span', { class: 'v num' }, `${now}${unit}`), h('span', { class: 'v num delta' }, now === before ? 'same' : `${now > before ? '+' : ''}${Math.round((now - before) * 10) / 10} vs before`));

function heatmap(state, today) {
  const start = addDays(today, -(weekdayIndex(today) + 7 * 15));
  const total = (state.habits || []).length;
  return h('div', { class: 'heat' }, Array.from({ length: 7 * 16 }, (_, i) => {
    const k = addDays(start, i);
    if (k > today) return h('i', { class: 'void' });
    const n = (state.days[k]?.habits || []).filter((id) => state.habits.some((x) => x.id === id)).length;
    const level = !n ? 0 : Math.ceil((n / total) * 4);
    return h('i', { class: `l${level}`, title: `${shortDate(k)}: ${n} of ${total}` });
  }));
}

export function render(root, ctx) {
  const { state, today } = ctx;
  root.append(header('From your logs', 'Analytics'),
    tabs([['week', 'Week'], ['month', 'Month'], ['habits', 'Habits'], ['brief', 'Weekly briefing']], view, (v) => { view = v; ctx.render(); }));

  if (view === 'habits') {
    const hp = habitPatterns(state, today);
    root.append(section('Last 16 weeks'), state.habits.length ? h('div', { class: 'card' }, heatmap(state, today), h('div', { class: 'small' }, 'Brighter means more of your habits done that day. Add or remove habits on the Dashboard.')) : empty('Add a habit on the Dashboard to build a heatmap.'));
    if (hp.length) root.append(section('Consistency, last 14 days'), h('div', { class: 'group' }, hp.map((x) => h('div', { class: 'item' }, h('span', { class: 'grow' }, x.name, h('span', { class: 'meta' }, x.worstDay ? `Often missed on ${x.worstDay}s` : `Streak ${x.streak}`)), h('span', { class: 'v num' }, x.days ? `${Math.round(x.rate * 100)}%` : '—')))));
    return;
  }

  if (view === 'brief') {
    const b = weeklyBriefing(state, today);
    root.append(section('Completed this week'), b.completed.length ? h('div', { class: 'group' }, b.completed.slice(-10).map((x) => h('div', { class: 'item' }, h('span', { class: 'grow' }, x.title), h('span', { class: 'v' }, `+${x.xp}`)))) : empty('No quests completed this week.'),
      section('Missed most'), b.missed.length ? h('div', { class: 'group' }, b.missed.map((m) => h('div', { class: 'item' }, h('span', { class: 'grow' }, m.label), h('span', { class: 'v' }, `${m.done}/${m.of} days`)))) : empty('Not enough history, or nothing is lagging.'),
      section('Priorities for next week'), b.priorities.length ? h('div', { class: 'card stack' }, b.priorities.map((p, i) => h('div', {}, `${i + 1}. ${p}`))) : empty('Nothing to carry over.'),
      section('Adjustments'), b.patterns.length ? h('div', { class: 'card stack' }, b.patterns.map((p) => h('div', {}, p))) : empty('Patterns appear after about a week of logging.'));
    return;
  }

  const days = view === 'week' ? 7 : 28;
  const now = period(state, today, days), before = period(state, addDays(today, -days), days);
  const per = (list) => (view === 'week' ? list.map((d) => d.quests + d.missions + d.tasks + d.habits)
    : [0, 1, 2, 3].map((w) => list.slice(w * 7, w * 7 + 7).reduce((a, d) => a + d.quests + d.missions + d.tasks + d.habits, 0)));
  const labels = view === 'week' ? now.list.map((d) => 'MTWTFSS'[weekdayIndex(d.key)]) : ['w1', 'w2', 'w3', 'w4'];
  root.append(section('Things completed'), h('div', { class: 'card' }, bars(per(now.list), labels), h('div', { class: 'small' }, 'Quests, tasks and habits. A count, not a judgement of your worth.')),
    section(view === 'week' ? 'This week against last' : 'These 4 weeks against the 4 before'),
    h('div', { class: 'group' },
      compare('Daily quest completion', now.questPct, before.questPct, '%'), compare('Your quests done', now.missions, before.missions), compare('Tasks done', now.tasks, before.tasks),
      compare('Habit check-ins', now.habits, before.habits), compare('Workouts', now.workouts, before.workouts), compare('Reading minutes', now.readMin, before.readMin),
      compare('Focus minutes', now.focusMin, before.focusMin), compare('Nights in bed on time', now.sleepNights, before.sleepNights), compare('XP from quests', now.questXp, before.questXp)),
    section('Total XP'), h('div', { class: 'card' }, h('b', { class: 'big num' }, totalXp(state))));

  // XP progression: running total of quest XP over the period.
  let run = 0;
  const points = now.list.map((d) => (run += d.questXp));
  if (run) root.append(h('div', { class: 'card' }, h('div', { class: 'small' }, 'Quest XP, running total'), bars(view === 'week' ? points : points.filter((_, i) => i % 7 === 6), labels)));

  const wd = byWeekday(state, today);
  if (wd.some((d) => d.n)) root.append(section('Most productive days'), h('div', { class: 'card' }, bars(wd.map((d) => d.avg), wd.map((d) => d.name.slice(0, 2))), h('div', { class: 'small' }, 'Average completions per weekday, last 8 weeks.')));
  const alloc = timeAllocation(state, today);
  const max = Math.max(1, ...alloc.map((a) => a.hours));
  root.append(section('Time, last 14 days'), alloc.length ? h('div', { class: 'card stack' }, alloc.map((a) => h('div', {}, h('div', { class: 'row' }, h('span', { class: 'grow' }, a.name), h('span', { class: 'sub num' }, `${a.hours} h`)), h('div', { class: 'pbar' }, h('i', { style: { width: `${(a.hours / max) * 100}%` } }))))) : empty('Add events to your schedule to see where time goes.'));
  const p = patterns(state, today);
  root.append(section('Patterns'), p.length ? h('div', { class: 'card stack' }, p.map((x) => h('div', {}, x))) : empty('Not enough data yet. Patterns appear after about a week.'));
  const rates = questRates(state, today);
  if (rates.length) root.append(section('Daily quests, 14 days'), h('div', { class: 'group' }, rates.map((q) => h('div', { class: 'item' }, h('span', { class: 'grow' }, q.label), h('span', { class: 'v num' }, `${q.done}/${q.of}`)))));
  root.append(h('button', { class: 'btn block', onClick: () => ctx.go('progress') }, 'Training progress, body weight and ranks'));
}
