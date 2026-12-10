// Today: quote, level/rank/streak, stats, the six quests, Penalty Quest and the Sunday Report.
import { h, sheet, longPress, longDate } from './dom.js';
import { questsFor, dayComplete, displayStreak } from '../core/quests.js';
import { totalXp, levelFromXp, stats, rankFromProgress, progressFacts, finishedWorkouts, recordsIn, setsFor } from '../core/xp.js';
import { quoteOfDay, quoteByTag, randomQuote } from '../core/quotes.js';
import { weekdayIndex, addDays, mondayOf } from '../core/dates.js';
import { SCHEDULE, SESSIONS, MAIN_LIFTS, findExercise } from '../core/program.js';
import { backupNow } from './backup.js';
import { openWater, waterRow } from './water.js';
import { habitsSection } from './habits.js';
import { openQuestEditor } from './quests-edit.js';
import { summon, showAlert, completeAlert, abandonAlert } from './system.js';
import { activeAlert } from '../core/system.js';
import { missionRow } from './missions.js';
import { statusOf } from '../core/missions.js';
import { buildDay, dayStatus, clock, toHHMM } from '../core/schedule.js';
import { priorities } from '../core/assistant.js';
import { snapshot } from '../core/insights.js';
import { quickCapture } from './notes.js';
import { send } from './yukino.js';
import { assistantName, nowMin } from './forms.js';
import { core } from './hud.js';
import { greetingFor } from './greeting.js';
import { briefCard } from './news.js';
import { weatherCard } from './weather.js';

let shownQuote = null;
let shownFor = null;

const isFav = (state, q) => state.favorites.some((f) => f.text === q.text);

export function render(root, ctx) {
  const { state, today } = ctx;
  if (shownFor !== today) { shownQuote = quoteOfDay(today); shownFor = today; }
  const wd = weekdayIndex(today);
  const lv = levelFromXp(totalXp(state));
  const rank = rankFromProgress(progressFacts(state));
  const st = stats(state);
  const streak = displayStreak(state, today);
  const qs = questsFor(today, state);
  const doneCount = qs.filter((q) => q.done).length;

  // Every quest change goes through here so the "all six" bonus can celebrate.
  const updateDay = (fn) => {
    const wasDone = dayComplete(today, ctx.state);
    ctx.update((s) => { s.days[today] = { ...(s.days[today] || {}) }; fn(s.days[today], s); });
    if (!wasDone && dayComplete(today, ctx.state)) ctx.moment('banner', 'Daily quests complete', '+50 XP · streak secured', { icon: '✓' });
  };

  // Header: the core from the greeting, with where you stand.
  const clockEl = h('span', {});
  const tickClock = () => { clockEl.textContent = `${longDate(today, wd)}, ${new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`; };
  tickClock();
  const clockIv = setInterval(tickClock, 15000);
  root.append(h('div', { class: 'hud' }, core(lv.into / lv.needed, lv.level, 'level'),
    h('div', { class: 'grow' }, h('div', { class: 'when' }, clockEl), h('h1', {}, `${greetingFor(new Date().getHours())} ${state.profile.name || 'Reon'}`),
      h('div', { class: 'facts' }, h('span', { class: 'pill' }, `Rank ${rank}`), h('span', { class: 'pill' }, streak === 1 ? '1-day streak' : `${streak}-day streak`), h('span', { class: 'pill num' }, `${lv.needed - lv.into} XP to level ${lv.level + 1}`)))));

  root.append(command(ctx));
  root.append(weatherCard(ctx));
  root.append(briefCard(ctx));

  if (wd === 6) root.append(sundayReport(ctx));

  // Quote card
  const qcard = h('div', { class: 'card quote' + (isFav(state, shownQuote) ? ' fav' : '') },
    h('div', {}, `“${shownQuote.text}”`), h('span', { class: 'by' }, `— ${shownQuote.by}`),
    h('div', { class: 'small', style: { marginTop: '8px' } }, 'Tap for another · hold to save'));
  const wasLong = longPress(qcard, () => {
    ctx.update((s) => {
      const i = s.favorites.findIndex((f) => f.text === shownQuote.text);
      if (i >= 0) s.favorites.splice(i, 1); else s.favorites.push({ text: shownQuote.text, by: shownQuote.by });
    });
  });
  qcard.addEventListener('click', () => { if (wasLong()) return; shownQuote = randomQuote(shownQuote); ctx.render(); });
  root.append(qcard);

  // Stats
  const tile = (label, v) => h('div', { class: 'stat' }, h('b', { class: 'num' }, v), h('span', { class: 'small' }, label));
  root.append(h('div', { class: 'stats' }, tile('Strength', st.str), tile('Endurance', st.end), tile('Vitality', st.vit), tile('Discipline', st.dis)));

  // Quests
  root.append(h('div', { class: 'sechead' }, h('h3', {}, 'Quests'), h('span', { class: 'row' }, h('span', { class: 'sub num' }, `${doneCount} of ${qs.length}`), h('button', { class: 'btn sm', onClick: () => openQuestEditor(ctx) }, 'Edit'))));
  const group = h('div', { class: 'group' });

  if (state.penalty && state.penalty.day === today) {
    const pq = quoteByTag('adversity', today);
    group.append(h('div', { class: 'item tap', onClick: () => ctx.update((s) => { s.penalty.done = !s.penalty.done; }) },
      h('div', { class: 'chk r' + (state.penalty.done ? ' on' : '') }),
      h('span', {}, h('span', { class: 't' }, `Penalty: ${state.penalty.text}`), h('span', { class: 'meta red' }, state.penalty.done ? 'Streak saved' : `“${pq.text}”`)),
      h('span', { class: 'v red' }, state.penalty.done ? '+20 XP' : 'Saves streak')));
  }

  for (const q of qs) group.append(questRow(q, ctx, updateDay, wd));
  root.append(group);
  const mine = state.missions.filter((q) => statusOf(state, q, today) === 'active');
  root.append(h('div', { class: 'sechead' }, h('h3', {}, 'Your quests'), h('button', { class: 'btn sm', onClick: () => ctx.go('quests') }, 'All')));
  root.append(mine.length ? h('div', { class: 'group' }, mine.slice(0, 4).map((q) => missionRow(ctx, q))) : h('button', { class: 'card tap sub', onClick: () => ctx.go('quests') }, 'No quests of your own due. Create one.'));
  root.append(...systemSection(ctx));
  root.append(...habitsSection(ctx));
  return () => clearInterval(clockIv);
}

// Where the day stands, what matters next, and quick ways in.
function command(ctx) {
  const st = dayStatus(buildDay(ctx.state, ctx.today), nowMin());
  const top = priorities(snapshot(ctx.state, ctx.today)).slice(0, 3);
  const brief = (text) => () => { ctx.go('yukino'); send(ctx, text); };
  return h('div', { class: 'card stack command' },
    h('button', { class: 'row', onClick: () => ctx.go('schedule') },
      h('span', { class: 'grow' }, h('span', { class: 'eyebrow' }, 'Now'), h('b', { class: 'block' }, st.current?.title || 'Open time'),
        h('span', { class: 'sub' }, st.next ? `Next: ${st.next.title} at ${clock(toHHMM(st.next.start))}` : 'Nothing else today.')),
      st.left != null ? h('span', { class: 'pill red' }, `${st.left} min`) : null),
    h('div', { class: 'pbar' }, h('i', { style: { width: `${st.pct}%` } })),
    top.length ? h('div', { class: 'sub' }, `Priorities: ${top.join(' · ')}`) : null,
    h('div', { class: 'row wrap' },
      h('button', { class: 'btn sm', onClick: brief(nowMin() >= 18 * 60 ? 'End of day review' : 'Brief me') }, nowMin() >= 18 * 60 ? `Day review with ${assistantName(ctx.state)}` : `Briefing from ${assistantName(ctx.state)}`),
      h('button', { class: 'btn sm', onClick: () => quickCapture(ctx) }, 'Quick note'),
      h('button', { class: 'btn sm', onClick: () => ctx.go('focus') }, 'Focus'),
      h('button', { class: 'btn sm', onClick: () => ctx.go('reflect') }, 'Reflect')));
}

function systemSection(ctx) {
  const quest = activeAlert(ctx.state, ctx.today);
  const head = h('div', { class: 'sechead' }, h('h3', {}, 'System quest'));
  if (!quest) return [head, h('button', { class: 'btn block sysbtn', onClick: () => summon(ctx) }, 'Summon a quest')];
  return [head, h('div', { class: 'card syscard stack' },
    h('button', { class: 'systext', onClick: () => showAlert(ctx, quest) }, quest.text),
    h('div', { class: 'row' },
      h('button', { class: 'btn primary', style: { flex: 1 }, onClick: () => completeAlert(ctx, quest.id) }, 'Complete'),
      h('button', { class: 'btn', onClick: () => abandonAlert(ctx, quest.id) }, 'Give up')))];
}

function questRow(q, ctx, updateDay, wd) {
  const chk = h('div', { class: 'chk' + (q.done ? ' on' : '') });
  const row = (value, onClick, extra) => {
    const el = h('div', { class: 'item' + (onClick ? ' tap' : '') + (q.done ? ' done' : ''), onClick }, chk, h('span', { class: 't' }, q.label), extra || h('span', { class: 'v num' }, value));
    return el;
  };
  const editValue = (title, key, unit) => {
    const input = h('input', { class: 'input num', type: 'number', inputmode: 'numeric', value: q.value || '' });
    const close = sheet(title, h('div', { style: { display: 'flex', flexDirection: 'column', gap: '12px' } }, input,
      h('button', { class: 'btn primary block', onClick: () => { close(); updateDay((d) => { d[key] = Math.max(0, Number(input.value) || 0); }); } }, 'Save')));
    setTimeout(() => input.focus(), 50);
  };
  const adder = (key, amounts, unit, fmt) => {
    const el = row('', null, h('span', { class: 'v row' },
      h('span', { class: 'num', style: { marginRight: '4px' } }, fmt(q.value, q.target)),
      ...amounts.map((a) => h('button', { class: 'btn sm', onClick: (e) => { e.stopPropagation(); updateDay((d) => { d[key] = (d[key] || 0) + a; }); } }, `+${a}`))));
    longPress(el, () => editValue(`${q.label} today (${unit})`, key, unit));
    return el;
  };

  if (q.custom) return row('', () => updateDay((d) => { d.custom = { ...(d.custom || {}), [q.id]: !d.custom?.[q.id] }; }), h('span', { class: 'v' }, q.done ? 'Done' : 'Tap when done'));

  switch (q.id) {
    case 'train': {
      const sid = SCHEDULE[wd];
      return row(q.auto ? 'Recover' : q.done ? 'Done' : SESSIONS[sid].name, q.auto ? null : () => ctx.go('train'));
    }
    case 'steps':
      return row((q.value || 0).toLocaleString(), () => editValue('Steps today (from the Health app)', 'steps'));
    case 'water':
      return row('', () => openWater(ctx, updateDay), waterRow(q));
    case 'protein':
      return adder('proteinG', [20, 40], 'g', (v, t) => `${v} / ${t} g`);
    case 'sleep':
      return row('', () => updateDay((d) => { d.sleep = !d.sleep; }), h('span', { class: 'v' }, q.done ? 'Done' : 'Tap when in bed'));
    case 'breaks': {
      if (q.auto) return row('Weekend');
      const el = row(`${q.value} / ${q.target}`, () => updateDay((d) => { d.breaks = (d.breaks || 0) + 1; }));
      longPress(el, () => editValue('Walk breaks today', 'breaks'));
      return el;
    }
  }
}

function sundayReport(ctx) {
  const { state, today } = ctx;
  const mon = mondayOf(today);
  const keys = Array.from({ length: 6 }, (_, i) => addDays(mon, i));
  const ws = finishedWorkouts(state).filter((w) => keys.includes(w.key));
  const fullDays = keys.filter((k) => dayComplete(k, state)).length;
  const recs = ws.reduce((a, w) => a + recordsIn(state, w).length, 0);
  let best = null;
  for (const w of ws) for (const id of MAIN_LIFTS) {
    const s = setsFor(w, id);
    if (!s.length) continue;
    const top = Math.max(...s.map((x) => x.weight || 0));
    if (!best || top > best.top) best = { id, top };
  }
  const avg = (from, to) => {
    const v = state.weights.filter((x) => x.key >= from && x.key <= to).map((x) => x.lb);
    return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
  };
  const nowAvg = avg(addDays(today, -6), today), prevAvg = avg(addDays(today, -13), addDays(today, -7));
  const trend = nowAvg && prevAvg ? `${nowAvg - prevAvg >= 0 ? '+' : ''}${(nowAvg - prevAvg).toFixed(1)} lb` : '—';
  const cell = (v, label) => h('div', {}, h('b', { class: 'num' }, v), h('span', { class: 'small' }, label));
  const backed = state.lastBackup && state.lastBackup >= addDays(today, -6);
  return h('div', { class: 'card report' },
    h('div', { class: 'eyebrow red', style: { marginBottom: '4px' } }, 'Sunday Report'),
    h('h4', {}, 'Your week'),
    h('div', { class: 'grid' },
      cell(`${ws.length} / 6`, 'Sessions'),
      cell(`${Math.round((fullDays / 6) * 100)}%`, 'Quest days complete'),
      cell(recs, 'New records'),
      cell(trend, 'Weight trend (7-day avg)')),
    best ? h('div', { class: 'sub', style: { marginBottom: '12px' } },
      `Best lift: ${findExercise(best.id).name} ${best.top} lb. Beat next week: ${best.top + 5} lb.`) : h('div', { class: 'sub', style: { marginBottom: '12px' } }, 'No main lifts logged this week. Next week starts tomorrow.'),
    h('button', { class: 'btn block' + (backed ? '' : ' primary'), onClick: () => backupNow(ctx) }, backed ? 'Backed up this week ✓' : 'Back up now'));
}
