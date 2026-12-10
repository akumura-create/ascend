// Train: today's session, set logging, rest timer, warm-ups, plates, Episodes and the finish flow.
import { h, sheet, uid, icon, shortDate } from './dom.js';
import { plateField } from './plates.js';
import { bodyMap } from './bodymap.js';
import { muscleSets, sessionEntries, estimateMinutes, topMuscles, weekTotals, bestE1rm, volume, MUSCLE_NAMES } from '../core/muscles.js';
import { SESSIONS, SCHEDULE, LIFT_SESSIONS, MOTTO, MAIN_LIFTS, findExercise } from '../core/program.js';
import { suggestNext, isRecord, warmups, deloadSets, techniqueName } from '../core/progression.js';
import { programWeek, isDeloadWeek, arcFor, episodeNumber, weekdayIndex, addDays, daysBetween, mondayOf } from '../core/dates.js';
import { restTimer, remainingMs, restSecondsFor, fmt } from '../core/timer.js';
import { totalXp, finishedWorkouts, recordsIn, isLimitBreak, previousSets, setsFor, liftGain, rankFromProgress, progressFacts, RANKS, liftHistory } from '../core/xp.js';
import { quoteByTag, EPISODE_TITLES } from '../core/quotes.js';
import { advise, CUES } from '../core/coach.js';
import * as sound from './sound.js';

let summary = null;
let pickedSession = null;
let mapMode = 'session';

export const activeWorkout = (state) => state.workouts.find((w) => !w.finished);

export function weekInfo(state, today) {
  const week = programWeek(state.profile?.startKey || today, today);
  return { week, deload: isDeloadWeek(week), arc: arcFor(week) };
}

export function startWorkout(ctx, sessionId, { light = false } = {}) {
  const info = weekInfo(ctx.state, ctx.today);
  const { week, arc } = info;
  const deload = info.deload || light;
  const episode = episodeNumber(finishedWorkouts(ctx.state).length);
  const id = uid();
  ctx.update((s) => {
    s.workouts.push({ id, key: ctx.today, sessionId, week, episode, deload, light, finished: false, sets: [], cur: 0, startedAt: Date.now() });
  }, { render: false });
  summary = null;
  ctx.moment('episodeCard', { episode, title: EPISODE_TITLES[(episode - 1) % EPISODE_TITLES.length], arc });
  return id;
}

export async function finishWorkout(ctx, id) {
  const xpBefore = totalXp(ctx.state);
  ctx.update((s) => {
    const w = s.workouts.find((x) => x.id === id);
    w.finished = true; w.finishedAt = Date.now(); delete w.rest; delete w.timer;
  }, { render: false });
  const s = ctx.state;
  const w = s.workouts.find((x) => x.id === id);
  const recs = recordsIn(s, w);
  if (isLimitBreak(s, w)) await ctx.moment('limitBreak');

  // The Shadow: you from 4+ weeks ago.
  const windowId = Math.floor(daysBetween('2026-01-05', ctx.today) / 28);
  for (const ex of (SESSIONS[w.sessionId]?.exercises || []).filter((e) => e.mainLift)) {
    const todaySets = setsFor(w, ex.id);
    if (!todaySets.length) continue;
    const top = Math.max(...todaySets.map((x) => x.weight || 0));
    const old = liftHistory(s, ex.id).filter((x) => x.key <= addDays(ctx.today, -28));
    if (!old.length) continue;
    const shadow = Math.max(...old.map((x) => x.top));
    const tag = `${ex.id}:${windowId}`;
    if (top > shadow && !s.shadowsDefeated.includes(tag)) {
      ctx.update((st) => { st.shadowsDefeated.push(tag); }, { render: false });
      await ctx.moment('shadowDefeated', ex.name);
    }
  }

  const rank = rankFromProgress(progressFacts(ctx.state));
  if (RANKS.indexOf(rank) > RANKS.indexOf(ctx.state.rankSeen)) {
    await ctx.moment('rankUp', rank, `assets/warrior/rank-${rank.toLowerCase()}.jpg`, quoteByTag('discipline', ctx.today));
    ctx.update((st) => { st.rankSeen = rank; }, { render: false });
  }
  summary = { id, xp: totalXp(ctx.state) - xpBefore, records: recs, sets: w.sets.length, rounds: w.bagRounds || w.cindyRounds || 0, quote: quoteByTag('effort', id) };
  ctx.go('train');
}

export function render(root, ctx) {
  const w = activeWorkout(ctx.state);
  if (w && (w.sessionId === 'bag' || w.sessionId === 'bagWalk')) { ctx.go('bag'); return; }
  if (w?.sessionId === 'cindy') { ctx.go('cindy'); return; }
  return w ? renderActive(root, ctx, w) : renderOverview(root, ctx);
}

const WEEK_LABEL = { upperA: 'Up A', lowerA: 'Low A', upperB: 'Up B', lowerB: 'Low B', bag: 'Bag', bagWalk: 'Bag+', cindy: 'Cindy', rest: 'Rest' };
const DAY_LETTERS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function sparkline(values, cls = '') {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 100 30');
  s.setAttribute('preserveAspectRatio', 'none');
  if (cls) s.setAttribute('class', cls);
  const v = values.length === 1 ? [values[0], values[0]] : values;
  const lo = Math.min(...v), span = Math.max(...v) - lo;
  s.innerHTML = v.length ? `<polyline points="${v.map((x, i) => `${(i / (v.length - 1)) * 100},${span ? 28 - ((x - lo) / span) * 26 : 15}`).join(' ')}"/>` : '';
  return s;
}

const e1rmHistory = (state, exId) => finishedWorkouts(state).map((w) => ({ key: w.key, sets: setsFor(w, exId) }))
  .filter((x) => x.sets.length).map((x) => ({ ...x, best: bestE1rm(x.sets) }));

const setLine = (sets) => {
  const top = Math.max(...sets.map((s) => s.weight || 0));
  return `${top ? `${top} lb` : 'BW'} × ${sets.map((s) => s.reps).join(', ')}`;
};

function historySheet(ctx, ex) {
  const hist = e1rmHistory(ctx.state, ex.id);
  const weighted = hist.filter((x) => x.best > 0);
  const muscles = muscleSets([{ exId: ex.id, sets: 1 }]);
  sheet(ex.name, h('div', { class: 'stack' },
    bodyMap(muscles),
    h('div', { class: 'sub', style: { textAlign: 'center' } }, topMuscles(muscles, 5).join(', ')),
    weighted.length ? h('div', {}, h('div', { class: 'sub' }, `Estimated one-rep max: ${weighted.at(-1).best} lb (best ${Math.max(...weighted.map((x) => x.best))} lb)`), sparkline(weighted.map((x) => x.best), 'spark')) : null,
    hist.length ? h('div', { class: 'group' }, hist.slice(-8).reverse().map((x) => h('div', { class: 'item' }, h('span', {}, shortDate(x.key)), h('span', { class: 'v' }, setLine(x.sets))))) : h('div', { class: 'sub' }, 'No sets logged yet. Your history and strength chart build up here.')));
}

// Cindy is an add-on: on its own it doesn't tick off the day's lifting or boxing.
const sessionDone = (state, key) => state.workouts.some((w) => w.key === key && w.finished && w.sessionId !== 'cindy');
const FEELS = [['fresh', 'Fresh'], ['ok', 'Normal'], ['rough', 'Beat up']];

// The coach's read on today: check in, get advice, act on it.
function coachCard(ctx, scheduled) {
  const { state, today } = ctx;
  const feel = state.days[today]?.feel;
  const tip = advise(state, today);
  const act = {
    light: ['Start the lighter version', () => { startWorkout(ctx, scheduled, { light: true }); ctx.render(); }],
    cindy: ['Do a 10 minute Cindy', () => ctx.go('cindy', { minutes: 10 })],
  };
  return h('div', { class: 'card stack coach' },
    h('div', { class: 'coachhead' }, h('span', { class: 'avatar' }, 'C'), h('div', {}, h('div', { class: 'sub' }, 'Coach'), h('b', {}, tip.title))),
    h('p', {}, tip.text),
    h('div', { class: 'sub' }, 'How do you feel today?'),
    h('div', { class: 'segmented' }, FEELS.map(([v, text]) => h('button', { class: v === feel ? 'on' : '', onClick: () => ctx.update((s) => { s.days[today] = { ...(s.days[today] || {}), feel: v }; }) }, text))),
    tip.actions.map((a) => h('button', { class: 'btn block', onClick: act[a][1] }, act[a][0])));
}

function renderOverview(root, ctx) {
  const { state, today } = ctx;
  const { week, deload, arc } = weekInfo(state, today);
  const scheduled = SCHEDULE[weekdayIndex(today)];
  const sid = pickedSession || scheduled;
  const session = SESSIONS[sid];
  const monday = mondayOf(today);
  const weekDone = finishedWorkouts(state).filter((w) => w.key >= monday && w.key <= addDays(monday, 6));
  const pick = (id) => { pickedSession = id === scheduled ? null : id; summary = null; mapMode = 'session'; ctx.render(); };

  root.append(h('div', {}, h('div', { class: 'eyebrow' }, `Week ${week}, arc ${arc.n}: ${arc.title}`), h('div', { class: 'head' }, h('div', { class: 'title' }, 'Training'), deload ? h('span', { class: 'pill red' }, 'Deload week') : null)));

  root.append(h('div', { class: 'weekstrip' }, SCHEDULE.map((id, i) => {
    const key = addDays(monday, i);
    const done = sessionDone(state, key);
    return h('button', { class: [done ? 'done' : '', key === today ? 'today' : '', id === sid ? 'sel' : ''].join(' '), onClick: () => pick(id) },
      h('span', {}, DAY_LETTERS[i]), h('b', {}, done ? '✓' : WEEK_LABEL[id]));
  })));

  if (summary) root.append(summaryCard(ctx));

  const start = (id) => { startWorkout(ctx, id); if (id === 'bag' || id === 'bagWalk') ctx.go('bag'); else ctx.render(); };
  const cindyButton = () => h('button', { class: 'btn block', onClick: () => ctx.go('cindy') }, 'Do the Cindy workout');
  const doneToday = sessionDone(state, today) && sid === scheduled;

  if (sid === 'rest') {
    root.append(h('div', { class: 'card hero-train' }, h('div', {}, h('div', { class: 'eyebrow' }, 'Recover'), h('h2', {}, session.name)),
      h('div', { class: 'quote' }, 'Rest is part of the program. Walk if you like, stretch, sleep early.', h('span', { class: 'by' }, MOTTO))));
  } else if (sid === 'bag' || sid === 'bagWalk') {
    root.append(h('div', { class: 'card hero-train' }, h('div', {}, h('div', { class: 'eyebrow' }, doneToday ? 'Done for today' : sid === scheduled ? 'Today' : 'Pick'), h('h2', {}, session.name)),
      h('div', { class: 'facts3' }, h('div', {}, h('b', {}, '8 × 3'), h('span', {}, 'minute rounds')), h('div', {}, h('b', {}, '1:00'), h('span', {}, 'rest')), h('div', {}, h('b', {}, sid === 'bagWalk' ? '30' : '25'), h('span', {}, sid === 'bagWalk' ? 'minute walk after' : 'second final burst'))),
      h('button', { class: 'btn primary block', onClick: () => start(sid) }, 'Start bag rounds'), cindyButton()));
  } else if (sid === 'cindy') {
    root.append(h('div', { class: 'card hero-train' }, h('div', {}, h('h2', {}, 'Cindy'), h('div', { class: 'sub' }, '5 pull-ups, 10 push-ups, 15 squats. As many rounds as you can.')),
      h('button', { class: 'btn primary block', onClick: () => ctx.go('cindy') }, 'Set up Cindy')));
  } else {
    const planned = muscleSets(sessionEntries(sid, deload));
    root.append(h('div', { class: 'card hero-train' },
      h('div', {}, h('div', { class: 'eyebrow' }, doneToday ? 'Done for today' : sid === scheduled ? 'Today' : 'Pick'), h('h2', {}, session.name), h('div', { class: 'sub' }, `${session.focus}: ${topMuscles(planned, 4).join(', ').toLowerCase()}`)),
      bodyMap(planned),
      h('div', { class: 'facts3' },
        h('div', {}, h('b', { class: 'num' }, session.exercises.length), h('span', {}, 'exercises')),
        h('div', {}, h('b', { class: 'num' }, sessionEntries(sid, deload).reduce((a, x) => a + x.sets, 0)), h('span', {}, 'sets')),
        h('div', {}, h('b', { class: 'num' }, `~${estimateMinutes(sid, deload)}`), h('span', {}, 'minutes'))),
      h('button', { class: 'btn primary block', onClick: () => start(sid) }, `Start ${session.name}`)));

    root.append(h('div', { class: 'sechead' }, h('h3', {}, 'Exercises'), h('span', { class: 'sub' }, 'Tap for history')));
    root.append(h('div', { class: 'group' }, session.exercises.map((ex, i) => {
      const tech = ex.mainLift ? techniqueName(ex.id, liftGain(state, ex.id)) : null;
      const sets = deload ? deloadSets(ex.sets) : ex.sets;
      const last = e1rmHistory(state, ex.id).at(-1);
      return h('button', { class: 'exrow', onClick: () => historySheet(ctx, ex) },
        h('span', { class: 'n' }, i + 1),
        h('span', { class: 'grow' }, h('b', {}, ex.name), h('small', {}, last ? `Last: ${setLine(last.sets)}` : tech || topMuscles(muscleSets([{ exId: ex.id, sets: 1 }]), 2).join(', '))),
        h('span', { class: 'v' }, `${sets} × ${repLabel(ex)}`));
    })));
  }

  if (sid === scheduled) root.append(coachCard(ctx, scheduled));

  // This week
  const totals = weekTotals(weekDone);
  const recs = weekDone.reduce((a, w) => a + recordsIn(state, w).length, 0);
  root.append(h('div', { class: 'sechead' }, h('h3', {}, 'This week')));
  root.append(h('div', { class: 'card stack' },
    h('div', { class: 'facts3' },
      h('div', {}, h('b', { class: 'num' }, `${totals.sessions}/6`), h('span', {}, 'sessions')),
      h('div', {}, h('b', { class: 'num' }, totals.volume >= 1000 ? `${(totals.volume / 1000).toFixed(1)}k` : totals.volume), h('span', {}, 'lb lifted')),
      h('div', {}, h('b', { class: 'num' }, recs), h('span', {}, 'new records'))),
    totals.sets ? bodyMap(totals.muscles) : null,
    totals.sets
      ? h('div', { class: 'mapkey' }, Object.entries(totals.muscles).filter(([k]) => MUSCLE_NAMES[k]).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, v]) => h('span', { class: 'pill' }, `${MUSCLE_NAMES[k]} ${Math.round(v)}`)))
      : h('div', { class: 'sub', style: { textAlign: 'center' } }, 'Log a set and the muscles you trained light up here.')));

  // Main lifts
  const lifts = MAIN_LIFTS.map((id) => ({ ex: findExercise(id), hist: e1rmHistory(state, id) }));
  root.append(h('div', { class: 'sechead' }, h('h3', {}, 'Main lifts'), h('span', { class: 'sub' }, 'Estimated max')));
  root.append(h('div', { class: 'group' }, lifts.map(({ ex, hist }) => h('button', { class: 'lift', onClick: () => historySheet(ctx, ex) },
    h('span', {}, ex.name), sparkline(hist.slice(-10).map((x) => x.best)),
    h('span', { class: 'v num' }, hist.length ? `${hist.at(-1).best} lb` : 'none yet')))));

  root.append(h('div', { class: 'sechead' }, h('h3', {}, 'All sessions')));
  root.append(h('div', { class: 'sessions' }, [...LIFT_SESSIONS, 'bag', 'bagWalk', 'cindy'].map((id) => h('button', { class: 'card', onClick: () => { pick(id); window.scrollTo({ top: 0, behavior: 'smooth' }); } },
    h('b', {}, SESSIONS[id].name), h('small', {}, SESSIONS[id].focus), h('small', {}, estimateMinutes(id) ? `~${estimateMinutes(id)} min` : 'Timed')))));
  root.append(h('div', { class: 'sub', style: { textAlign: 'center' } }, MOTTO));
}

function summaryCard(ctx) {
  const s = summary;
  return h('div', { class: 'card' },
    h('div', { class: 'eyebrow red' }, 'Session complete'),
    h('div', { style: { fontSize: '28px', fontWeight: 700, margin: '4px 0 8px' }, class: 'num' }, `+${s.xp} XP`),
    h('div', { class: 'sub' }, [s.sets ? `${s.sets} sets` : null, s.rounds ? `${s.rounds} rounds` : null, s.records.length ? `${s.records.length} new record${s.records.length > 1 ? 's' : ''}` : null].filter(Boolean).join(' · ')),
    h('div', { class: 'quote', style: { marginTop: '12px' } }, `“${s.quote.text}”`, h('span', { class: 'by' }, `— ${s.quote.by}`)));
}

const repLabel = (ex) => ex.kind === 'failure' ? 'max' : ex.kind === 'timed' ? `${ex.repMin}–${ex.repMax} s` : ex.repMin === ex.repMax ? `${ex.repMin}` : `${ex.repMin}–${ex.repMax}`;

function renderActive(root, ctx, w) {
  const session = SESSIONS[w.sessionId];
  const exs = session.exercises;
  const cur = Math.min(w.cur || 0, exs.length - 1);
  const ex = exs[cur];
  const nSets = w.deload ? deloadSets(ex.sets) : ex.sets;
  const logged = setsFor(w, ex.id);
  const prev = previousSets(ctx.state, w, ex.id);
  const sug = suggestNext(ex, prev);
  const tech = ex.mainLift ? techniqueName(ex.id, liftGain(ctx.state, ex.id)) : null;
  const weighted = !['bodyweight', 'timed', 'failure'].includes(ex.kind) || (ex.kind === 'bodyweight' && (sug.weight || 0) > 0);
  const setCur = (i) => ctx.update((s) => { s.workouts.find((x) => x.id === w.id).cur = i; });

  root.append(h('div', {},
    h('div', { class: 'head' },
      h('div', { class: 'eyebrow' }, `${session.name} · ${cur + 1} of ${exs.length}${w.light ? ' · Lighter' : w.deload ? ' · Deload' : ''}`),
      h('button', { class: 'btn sm', onClick: () => confirmQuit(ctx, w) }, 'End')),
    h('div', { class: 'title' }, ex.name),
    tech ? h('div', { class: 'technique' }, tech) : null));

  const planned = session.exercises.reduce((a, e) => a + (w.deload ? deloadSets(e.sets) : e.sets), 0);
  const clockEl = h('b', { class: 'num' });
  const tickClock = () => { const s = Math.max(0, Math.floor((Date.now() - w.startedAt) / 1000)); clockEl.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
  tickClock();
  const clockIv = setInterval(tickClock, 1000);
  root.append(h('div', { class: 'card stack' },
    h('div', { class: 'livebar' },
      h('div', { class: 'grow' }, clockEl, h('span', {}, 'time')),
      h('div', { class: 'grow' }, h('b', { class: 'num' }, `${w.sets.length}/${planned}`), h('span', {}, 'sets')),
      h('div', { class: 'grow' }, h('b', { class: 'num' }, volume(w.sets).toLocaleString()), h('span', {}, 'lb lifted')),
      bodyMap(muscleSets([{ exId: ex.id, sets: 1 }]), { mini: true })),
    h('div', { class: 'pbar' }, h('i', { style: { width: `${Math.min(100, (w.sets.length / planned) * 100)}%` } }))));

  root.append(h('div', { class: 'exnav' }, exs.map((e, i) => h('button', {
    class: i === cur ? 'cur' : setsFor(w, e.id).length >= (w.deload ? deloadSets(e.sets) : e.sets) ? 'done' : '',
    onClick: () => setCur(i), 'aria-label': e.name,
  }))));

  if (CUES[ex.id]) root.append(h('div', { class: 'card cues' }, h('div', { class: 'sub' }, 'Coach’s cues'), h('ul', {}, CUES[ex.id].map((c) => h('li', {}, c)))));

  const lastLine = prev?.length ? `Last time ${Math.max(...prev.map((s) => s.weight || 0)) || 'BW'}${prev.some((s) => s.weight) ? ' lb' : ''} × ${prev.map((s) => s.reps).join(', ')}` : 'No history yet';
  const card = h('div', { class: 'card' },
    h('div', { class: 'sub', style: { marginBottom: '4px' } }, `${nSets} × ${repLabel(ex)}${ex.perLeg ? ' / leg' : ''} · ${lastLine}`),
    h('div', { class: 'small', style: { marginBottom: '6px' } }, sug.note));

  if (ex.heavy && (sug.weight || logged[0]?.weight)) {
    const ws = warmups(logged[0]?.weight || sug.weight);
    if (ws.length) card.append(h('details', { style: { margin: '4px 0 6px' } },
      h('summary', { class: 'small', style: { cursor: 'pointer' } }, `Warm-up (${ws.length} sets, optional)`),
      ws.map((s, i) => h('div', { class: 'set warm' }, h('span', { class: 'n' }, 'W'), h('span', { class: 'num' }, `${s.weight} lb`), h('span', {}, `${s.reps} reps`), h('span', {})))));
  }

  const rows = h('div', {});
  for (let i = 0; i < nSets; i++) {
    const done = logged[i];
    if (done) {
      rows.append(h('div', { class: 'set logged' },
        h('span', { class: 'n' }, i + 1),
        h('span', { class: 'num' }, weighted ? `${done.weight} lb` : ex.kind === 'timed' ? '' : 'BW'),
        h('span', { class: 'num' }, ex.kind === 'timed' ? `${done.reps} s` : `${done.reps} reps`),
        h('button', { class: 'chk on', 'aria-label': 'Undo set', onClick: () => undoSet(ctx, w, ex, i) })));
      continue;
    }
    const isNext = i === logged.length;
    const lastW = logged.at(-1)?.weight;
    const startW = lastW ?? sug.weight ?? '';
    // Barbell lifts load by tapping plates; everything else (dumbbells, cables, added weight) is typed.
    const wIn = ex.kind === 'barbell' ? plateField(startW, { disabled: !isNext })
      : (() => { const el = h('input', { class: 'input num', type: 'number', inputmode: 'decimal', step: '2.5', value: startW, placeholder: 'lb', disabled: !isNext }); return { el, get value() { return el.value; }, focus: () => el.focus() }; })();
    const rIn = h('input', { class: 'input num', type: 'number', inputmode: 'numeric', value: sug.reps || '', placeholder: ex.kind === 'timed' ? 's' : 'reps', disabled: !isNext });
    rows.append(h('div', { class: 'set' + (isNext ? '' : ' next'), style: isNext ? {} : { opacity: 0.45 } },
      h('span', { class: 'n' }, i + 1),
      weighted ? h('span', { class: 'cellwrap' }, wIn.el) : h('span', { class: 'small' }, ex.kind === 'timed' ? 'hold' : 'body weight'),
      h('span', { class: 'cellwrap' }, rIn, h('span', { class: 'unit' }, ex.kind === 'timed' ? 's' : '')),
      h('button', { class: 'chk' + (isNext ? '' : ''), 'aria-label': 'Log set', disabled: !isNext, onClick: () => {
        const weight = weighted ? Number(wIn.value) : 0;
        const reps = Number(rIn.value);
        if (weighted && !(weight >= 0 && wIn.value !== '')) { wIn.focus(); return; }
        if (!(reps > 0)) { rIn.focus(); return; }
        logSet(ctx, w, ex, { weight, reps });
      } })));
  }
  card.append(rows);
  root.append(card);

  if (logged.length && isRecord(logged, prev)) {
    root.append(h('div', { class: 'badge' }, `New record · beat last time · +25 XP`));
  }

  const last = cur === exs.length - 1;
  root.append(h('div', { class: 'row' },
    h('button', { class: 'btn', disabled: cur === 0, style: { opacity: cur === 0 ? 0.4 : 1 }, onClick: () => setCur(cur - 1) }, icon('back')),
    last
      ? h('button', { class: 'btn primary', style: { flex: 1 }, onClick: () => finishWorkout(ctx, w.id) }, 'Finish workout')
      : h('button', { class: 'btn primary', style: { flex: 1 }, onClick: () => setCur(cur + 1) }, `Next: ${exs[cur + 1].name}`)));

  if (exs[cur + 1]) {
    root.append(h('div', { class: 'sechead' }, h('h3', {}, 'Up next')));
    root.append(h('div', { class: 'group' }, exs.slice(cur + 1, cur + 4).map((e) => h('div', { class: 'item' }, h('span', {}, e.name), h('span', { class: 'v' }, `${w.deload ? deloadSets(e.sets) : e.sets} × ${repLabel(e)}`)))));
  }

  const stopRest = restBar(ctx, w);
  return () => { clearInterval(clockIv); stopRest?.(); };
}

function logSet(ctx, w, ex, set) {
  const wasRecord = isRecord(setsFor(w, ex.id), previousSets(ctx.state, w, ex.id));
  ctx.update((s) => {
    const ww = s.workouts.find((x) => x.id === w.id);
    ww.sets.push({ exId: ex.id, ...set });
    ww.rest = restTimer(restSecondsFor(ex), Date.now());
  });
  const after = activeWorkout(ctx.state);
  if (!wasRecord && after && isRecord(setsFor(after, ex.id), previousSets(ctx.state, after, ex.id))) sound.impact();
}

function undoSet(ctx, w, ex, i) {
  ctx.update((s) => {
    const ww = s.workouts.find((x) => x.id === w.id);
    let n = -1;
    ww.sets = ww.sets.filter((x) => !(x.exId === ex.id && ++n === i));
    delete ww.rest;
  });
}

function restBar(ctx, w) {
  if (!w.rest || remainingMs(w.rest, Date.now()) <= 0) return null;
  const t = h('b', { class: 'num' }, fmt(remainingMs(w.rest, Date.now())));
  const bar = h('i', {});
  const el = h('div', { class: 'restbar' },
    h('div', {}, h('div', { class: 'small' }, 'Rest'), t),
    h('div', { class: 'prog' }, bar),
    h('button', { class: 'btn sm', onClick: () => ctx.update((s) => { delete s.workouts.find((x) => x.id === w.id).rest; }) }, 'Skip'));
  document.body.append(el);
  const tick = () => {
    const left = remainingMs(w.rest, Date.now());
    t.textContent = fmt(left);
    bar.style.width = `${(left / (w.rest.seconds * 1000)) * 100}%`;
    if (left <= 0) { sound.chime(); clearInterval(iv); el.remove(); }
  };
  tick();
  const iv = setInterval(tick, 250);
  return () => { clearInterval(iv); el.remove(); };
}

function confirmQuit(ctx, w) {
  const close = sheet('End this workout?', h('div', { style: { display: 'flex', flexDirection: 'column', gap: '10px' } },
    h('button', { class: 'btn primary block', onClick: () => { close(); finishWorkout(ctx, w.id); } }, w.sets.length ? 'Finish and save what I did' : 'Finish'),
    h('button', { class: 'btn danger block', onClick: () => { close(); ctx.update((s) => { s.workouts = s.workouts.filter((x) => x.id !== w.id); }); } }, 'Discard this workout'),
    h('button', { class: 'btn block', onClick: () => close() }, 'Keep training')));
}
