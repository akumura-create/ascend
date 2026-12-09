// Bag-round timer: 3 min work / 1 min rest, all-out bursts, bells, wake lock. Survives screen lock.
import { h, ring } from './dom.js';
import { BAG, WALK } from '../core/program.js';
import { bagPlan, phaseAt, elapsed, fmt } from '../core/timer.js';
import { weekdayIndex } from '../core/dates.js';
import { activeWorkout, startWorkout, finishWorkout } from './train.js';
import * as sound from './sound.js';

let roundsChoice = BAG.rounds;

const scaleOf = (ctx) => (ctx.fast ? 30 : 1);
const planFor = (ctx, rounds) => {
  const k = scaleOf(ctx);
  return bagPlan({ rounds, workSec: BAG.workSec / k, restSec: BAG.restSec / k, burstSec: BAG.burstSec / k });
};
const elapsedOf = (t, now) => elapsed(t, now) + (t.skipMs || 0);

export function render(root, ctx) {
  let w = activeWorkout(ctx.state);
  if (w && !(w.sessionId === 'bag' || w.sessionId === 'bagWalk')) { ctx.go('train'); return; }
  if (!w) return renderSetup(root, ctx);
  if (!w.timer) return renderSetup(root, ctx, w);
  return renderRunning(root, ctx, w);
}

function renderSetup(root, ctx, w) {
  root.append(h('div', {}, h('div', { class: 'eyebrow' }, 'Heavy bag'), h('div', { class: 'title' }, 'Bag Rounds')),
    h('div', { class: 'sub' }, '3 min work · 1 min rest · push past your limits in the final 30 seconds of every round. Punch from the legs and hips.'),
    h('div', { class: 'sechead' }, h('h3', {}, 'Rounds')),
    h('div', { class: 'row' }, [6, 7, 8].map((n) => h('button', { class: 'btn' + (n === roundsChoice ? ' primary' : ''), style: { flex: 1 }, onClick: () => { roundsChoice = n; ctx.render(); } }, n))),
    h('button', { class: 'btn primary block', style: { marginTop: '8px' }, onClick: () => {
      sound.unlock();
      const id = w?.id || startWorkout(ctx, weekdayIndex(ctx.today) === 5 ? 'bagWalk' : 'bag');
      ctx.update((s) => { s.workouts.find((x) => x.id === id).timer = { rounds: roundsChoice, startedAt: Date.now(), pausedAt: null, pausedTotal: 0, skipMs: 0 }; });
      sound.bell();
    } }, 'Start'),
    h('button', { class: 'btn block', onClick: () => {
      if (w) ctx.update((s) => { s.workouts = s.workouts.filter((x) => x.id !== w.id); });
      ctx.go('train');
    } }, 'Back'));
}

function renderRunning(root, ctx, w) {
  const t = w.timer;
  const plan = planFor(ctx, t.rounds);
  const size = 280;

  if (w.bagDone) return renderDone(root, ctx, w);

  const label = h('span', { style: { fontWeight: 600, fontSize: '15px' } });
  const time = h('b', { class: 'num' });
  const roundTxt = h('span', { class: 'sub' });
  const ringBox = h('div', { class: 'bigring' });
  const segs = h('div', { class: 'segs' });
  const burst = h('div', { class: 'sub', style: { textAlign: 'center', minHeight: '18px' } });
  const flash = h('div', { class: 'bag-flash' });
  const limit = h('div', { class: 'limit hidden', role: 'alert' }, h('b', {}, 'PUSH PAST YOUR LIMITS'), h('span', {}, 'Final 30 seconds'));
  const pauseBtn = h('button', { class: 'cb p' });

  root.append(
    h('div', {}, h('div', { class: 'eyebrow' }, w.sessionId === 'bagWalk' ? 'Saturday' : 'Heavy bag'), h('div', { class: 'title' }, 'Bag Rounds')),
    h('div', { style: { position: 'relative' } }, ringBox, h('div', { class: 'bigring', style: { position: 'absolute', inset: 0, margin: '8px auto 0' } }, h('div', { class: 'c' }, label, time, roundTxt))),
    segs, limit, burst,
    h('div', { class: 'ctr' },
      h('button', { class: 'cb', onClick: () => {
        const now = Date.now(); const p = phaseAt(plan, elapsedOf(ctx.state.workouts.find((x) => x.id === w.id).timer, now));
        if (p.done) return;
        ctx.update((s) => { s.workouts.find((x) => x.id === w.id).timer.skipMs += p.remainingMs; }, { render: false });
      } }, 'Skip'),
      pauseBtn),
    h('button', { class: 'btn block', style: { marginTop: '10px' }, onClick: () => endEarly(ctx, w) }, 'End session'),
    flash);

  let lastSecond = -1, lastIndex = -1, lastBurst = false, raf = 0, wake = null;
  const live = () => ctx.state.workouts.find((x) => x.id === w.id)?.timer;

  pauseBtn.addEventListener('click', () => {
    const now = Date.now();
    ctx.update((s) => {
      const tm = s.workouts.find((x) => x.id === w.id).timer;
      if (tm.pausedAt) { tm.pausedTotal += now - tm.pausedAt; tm.pausedAt = null; } else tm.pausedAt = now;
    }, { render: false });
    lastSecond = -1;
  });

  const frame = () => {
    const tm = live();
    if (!tm) return;
    const p = phaseAt(plan, elapsedOf(tm, Date.now()));
    if (p.done) {
      sound.bell();
      ctx.update((s) => { const ww = s.workouts.find((x) => x.id === w.id); ww.bagDone = true; ww.bagRounds = tm.rounds; });
      return;
    }
    const sec = Math.ceil(p.remainingMs / 1000);
    if (p.index !== lastIndex) {
      if (lastIndex !== -1) { sound.bell(); flash.classList.remove('go'); void flash.offsetWidth; flash.classList.add('go'); }
      lastIndex = p.index;
    }
    const inBurst = p.kind === 'work' && p.burstInMs === 0;
    limit.classList.toggle('hidden', !inBurst || !!tm.pausedAt);
    ringBox.classList.toggle('surge', inBurst && !tm.pausedAt);
    if (inBurst && !lastBurst) { sound.impact(); navigator.vibrate?.([200, 80, 200]); flash.classList.remove('go'); void flash.offsetWidth; flash.classList.add('go'); }
    lastBurst = inBurst;
    if (sec !== lastSecond) {
      lastSecond = sec;
      const ph = plan[p.index];
      const frac = p.remainingMs / (ph.endMs - ph.startMs);
      label.textContent = tm.pausedAt ? 'Paused' : p.kind === 'work' ? (inBurst ? 'ALL OUT' : 'Work') : 'Rest';
      label.className = p.kind === 'work' && !tm.pausedAt ? 'red' : 'dim';
      label.style.fontWeight = '600';
      time.textContent = fmt(p.remainingMs);
      time.classList.toggle('burst', inBurst && !tm.pausedAt);
      roundTxt.textContent = `Round ${p.round} of ${tm.rounds}`;
      ringBox.replaceChildren(ring(size, 12, frac, inBurst ? '#fbbf24' : p.kind === 'work' ? '#ff5d73' : '#22d3ee'));
      ringBox.firstChild.style.width = '100%'; ringBox.firstChild.style.height = '100%';
      segs.replaceChildren(...Array.from({ length: tm.rounds }, (_, i) => h('span', { class: i + 1 < p.round || (i + 1 === p.round && p.kind === 'rest') ? 'on' : i + 1 === p.round ? 'cur' : '' })));
      burst.textContent = p.kind === 'work' ? (inBurst ? 'Everything you have' : `Final push in ${fmt(p.burstInMs)}`) : 'Breathe. Shake it out.';
      pauseBtn.textContent = tm.pausedAt ? 'Resume' : 'Pause';
    }
    raf = requestAnimationFrame(frame);
  };
  raf = requestAnimationFrame(frame);

  const lock = async () => { try { wake = await navigator.wakeLock?.request('screen'); } catch { /* not supported */ } };
  const onVis = () => { if (document.visibilityState === 'visible') { lock(); lastSecond = -1; } };
  lock();
  document.addEventListener('visibilitychange', onVis);
  return () => { cancelAnimationFrame(raf); document.removeEventListener('visibilitychange', onVis); wake?.release?.(); };
}

function renderDone(root, ctx, w) {
  const walk = w.sessionId === 'bagWalk';
  root.append(h('div', {}, h('div', { class: 'eyebrow red' }, 'Rounds complete'), h('div', { class: 'title' }, `${w.bagRounds} rounds done`)),
    h('div', { class: 'sub' }, 'Hands down, breathe. That was work.'));
  if (walk) root.append(h('div', { class: 'group' }, h('div', { class: 'item tap', onClick: () => ctx.update((s) => { const x = s.workouts.find((y) => y.id === w.id); x.walk = !x.walk; }) },
    h('div', { class: 'chk' + (w.walk ? ' on' : '') }), h('span', {}, h('span', { class: 't' }, `Incline walk ${WALK.minutes} min`), h('span', { class: 'meta' }, WALK.note)))));
  root.append(h('button', { class: 'btn primary block', onClick: () => finishWorkout(ctx, w.id) }, 'Finish session'));
}

function endEarly(ctx, w) {
  const tm = ctx.state.workouts.find((x) => x.id === w.id).timer;
  const plan = planFor(ctx, tm.rounds);
  const p = phaseAt(plan, elapsedOf(tm, Date.now()));
  const completed = p.done ? tm.rounds : p.kind === 'rest' ? p.round : p.round - 1;
  ctx.update((s) => { const ww = s.workouts.find((x) => x.id === w.id); ww.bagDone = true; ww.bagRounds = completed; });
}
