// Train: today's session, set logging, rest timer, warm-ups, plates, Episodes and the finish flow.
import { h, sheet, uid, icon } from './dom.js';
import { SESSIONS, SCHEDULE, LIFT_SESSIONS, MOTTO } from '../core/program.js';
import { suggestNext, isRecord, warmups, platesPerSide, deloadSets, techniqueName } from '../core/progression.js';
import { programWeek, isDeloadWeek, arcFor, episodeNumber, weekdayIndex, addDays, daysBetween } from '../core/dates.js';
import { restTimer, remainingMs, restSecondsFor, fmt } from '../core/timer.js';
import { totalXp, finishedWorkouts, recordsIn, isLimitBreak, previousSets, setsFor, liftGain, rankFromProgress, progressFacts, RANKS, liftHistory } from '../core/xp.js';
import { quoteByTag, EPISODE_TITLES } from '../core/quotes.js';
import { trainedOn } from '../core/quests.js';
import * as sound from './sound.js';

let summary = null;
let pickedSession = null;

export const activeWorkout = (state) => state.workouts.find((w) => !w.finished);

export function weekInfo(state, today) {
  const week = programWeek(state.profile?.startKey || today, today);
  return { week, deload: isDeloadWeek(week), arc: arcFor(week) };
}

export function startWorkout(ctx, sessionId) {
  const { week, deload, arc } = weekInfo(ctx.state, ctx.today);
  const episode = episodeNumber(finishedWorkouts(ctx.state).length);
  const id = uid();
  ctx.update((s) => {
    s.workouts.push({ id, key: ctx.today, sessionId, week, episode, deload, finished: false, sets: [], cur: 0, startedAt: Date.now() });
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
  summary = { id, xp: totalXp(ctx.state) - xpBefore, records: recs, sets: w.sets.length, rounds: w.bagRounds || 0, quote: quoteByTag('effort', id) };
  ctx.go('train');
}

export function render(root, ctx) {
  const w = activeWorkout(ctx.state);
  if (w && (w.sessionId === 'bag' || w.sessionId === 'bagWalk')) { ctx.go('bag'); return; }
  return w ? renderActive(root, ctx, w) : renderOverview(root, ctx);
}

function renderOverview(root, ctx) {
  const { state, today } = ctx;
  const { week, deload, arc } = weekInfo(state, today);
  const scheduled = SCHEDULE[weekdayIndex(today)];
  const sid = pickedSession || scheduled;
  const session = SESSIONS[sid];

  root.append(h('div', {},
    h('div', { class: 'eyebrow' }, `Week ${week} · Arc ${arc.n}: ${arc.title}`),
    h('div', { class: 'head' }, h('div', { class: 'title' }, session.name), deload ? h('span', { class: 'pill red' }, 'Deload week') : null),
    h('div', { class: 'sub', style: { marginTop: '4px' } }, session.focus)));

  if (summary) root.append(summaryCard(ctx));
  else if (trainedOn(today, state) && sid === scheduled) {
    root.append(h('div', { class: 'card' }, h('b', {}, 'Done for today ✓'), h('div', { class: 'sub' }, 'Your shadow is a little further behind. Rest well.')));
  }

  // Session picker
  const picks = [...new Set([scheduled, ...LIFT_SESSIONS, 'bag'])];
  root.append(h('div', { class: 'row wrap' }, picks.map((id) => h('button', {
    class: 'btn sm' + (id === sid ? ' primary' : ''),
    onClick: () => { pickedSession = id === scheduled ? null : id; summary = null; ctx.render(); },
  }, id === scheduled ? `Today · ${SESSIONS[id].name}` : SESSIONS[id].name))));

  if (sid === 'rest') {
    root.append(h('div', { class: 'card quote' }, h('div', {}, 'Rest is part of the program. Walk if you like, stretch, sleep early.'), h('span', { class: 'by' }, MOTTO)));
    return;
  }
  if (sid === 'bag' || sid === 'bagWalk') {
    root.append(h('div', { class: 'group' },
      h('div', { class: 'item' }, h('span', {}, 'Heavy bag'), h('span', { class: 'v' }, '6–8 × 3 min · 1 min rest')),
      h('div', { class: 'item' }, h('span', {}, 'All-out bursts'), h('span', { class: 'v' }, 'last 25 s of each round')),
      sid === 'bagWalk' ? h('div', { class: 'item' }, h('span', {}, 'Incline walk'), h('span', { class: 'v' }, '30 min · 10–12%')) : null),
      h('button', { class: 'btn primary block', onClick: () => { startWorkout(ctx, sid); ctx.go('bag'); } }, 'Start bag rounds'));
    return;
  }

  root.append(h('div', { class: 'group' }, session.exercises.map((ex) => {
    const tech = ex.mainLift ? techniqueName(ex.id, liftGain(state, ex.id)) : null;
    const sets = deload ? deloadSets(ex.sets) : ex.sets;
    return h('div', { class: 'item' },
      h('span', {}, h('span', { class: 't' }, ex.name), tech ? h('span', { class: 'meta red' }, tech) : null),
      h('span', { class: 'v num' }, `${sets} × ${repLabel(ex)}`));
  })));
  root.append(h('button', { class: 'btn primary block', onClick: () => { startWorkout(ctx, sid); ctx.render(); } }, 'Start'));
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
      h('div', { class: 'eyebrow' }, `${session.name} · ${cur + 1} of ${exs.length}${w.deload ? ' · Deload' : ''}`),
      h('button', { class: 'btn sm', onClick: () => confirmQuit(ctx, w) }, 'End')),
    h('div', { class: 'title' }, ex.name),
    tech ? h('div', { class: 'technique' }, tech) : null));

  root.append(h('div', { class: 'exnav' }, exs.map((e, i) => h('button', {
    class: i === cur ? 'cur' : setsFor(w, e.id).length >= (w.deload ? deloadSets(e.sets) : e.sets) ? 'done' : '',
    onClick: () => setCur(i), 'aria-label': e.name,
  }))));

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
    const wIn = h('input', { class: 'input num', type: 'number', inputmode: 'decimal', step: '2.5', value: lastW ?? sug.weight ?? '', placeholder: 'lb', disabled: !isNext });
    const rIn = h('input', { class: 'input num', type: 'number', inputmode: 'numeric', value: sug.reps || '', placeholder: ex.kind === 'timed' ? 's' : 'reps', disabled: !isNext });
    rows.append(h('div', { class: 'set' + (isNext ? '' : ' next'), style: isNext ? {} : { opacity: 0.45 } },
      h('span', { class: 'n' }, i + 1),
      weighted ? h('span', { class: 'cellwrap' }, wIn) : h('span', { class: 'small' }, ex.kind === 'timed' ? 'hold' : 'body weight'),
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
  if (ex.kind === 'barbell') {
    const wt = logged.at(-1)?.weight ?? sug.weight;
    if (wt) card.append(h('button', { class: 'small', style: { marginTop: '8px', textDecoration: 'underline' }, onClick: () => showPlates(wt) }, `Plates for ${wt} lb`));
  }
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

  return restBar(ctx, w);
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

function showPlates(weight) {
  const p = platesPerSide(weight);
  sheet(`${weight} lb`, h('div', { style: { display: 'flex', flexDirection: 'column', gap: '8px' } },
    h('div', { class: 'sub' }, '45 lb bar. Load each side with:'),
    h('div', { style: { fontSize: '24px', fontWeight: 600 }, class: 'num' }, p === null ? 'Can’t make this weight' : p.length ? p.join(' · ') : 'Empty bar')));
}

function confirmQuit(ctx, w) {
  const close = sheet('End this workout?', h('div', { style: { display: 'flex', flexDirection: 'column', gap: '10px' } },
    h('button', { class: 'btn primary block', onClick: () => { close(); finishWorkout(ctx, w.id); } }, w.sets.length ? 'Finish and save what I did' : 'Finish'),
    h('button', { class: 'btn danger block', onClick: () => { close(); ctx.update((s) => { s.workouts = s.workouts.filter((x) => x.id !== w.id); }); } }, 'Discard this workout'),
    h('button', { class: 'btn block', onClick: () => close() }, 'Keep training')));
}
