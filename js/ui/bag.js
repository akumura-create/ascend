// Bag-round timer: 3 min work / 1 min rest, all-out bursts, bells, wake lock. Survives screen lock.
import { h, ring } from './dom.js';
import { BAG, WALK } from '../core/program.js';
import { bagPlan, phaseAt, elapsed, fmt } from '../core/timer.js';
import { weekdayIndex } from '../core/dates.js';
import { activeWorkout, startWorkout, finishWorkout } from './train.js';
import * as sound from './sound.js';
import * as spotify from './spotify.js';
import { BAG_CUES } from '../core/coach.js';
import { formSheet, field, input, check, stack } from './forms.js';

export const PUSH_LINES = ['PUSH PAST YOUR LIMITS', 'NO EXCUSES', 'FINISH STRONG', 'ONE MORE ROUND', 'YOUR LIMIT IS A MOVING TARGET'];

export const bagCfg = (state) => ({ rounds: BAG.rounds, workSec: BAG.workSec, restSec: BAG.restSec, pushSec: BAG.burstSec, push: true, sound: true, voice: false, ...(state.prefs?.bag || {}) });

const scaleOf = (ctx) => (ctx.fast ? 30 : 1);
// The running timer keeps the durations it started with, so editing settings cannot shift it mid-round.
const planFor = (ctx, t) => {
  const k = scaleOf(ctx), c = { ...bagCfg(ctx.state), ...t };
  return bagPlan({ rounds: c.rounds, workSec: c.workSec / k, restSec: c.restSec / k, burstSec: (c.push ? Math.min(c.pushSec, c.workSec) : 0) / k });
};

function editBag(ctx) {
  const c = bagCfg(ctx.state);
  const num = (v) => input(v, { type: 'number', inputmode: 'numeric', min: 0 });
  const rounds = num(c.rounds), work = num(c.workSec), rest = num(c.restSec), push = num(c.pushSec);
  const on = check('PUSH MODE in the final seconds', c.push), snd = check('Sounds', c.sound), voice = check('Voice announcement', c.voice);
  const err = h('div', { class: 'sub red' });
  formSheet('Timer settings', stack(field('Rounds', rounds), field('Round length (seconds)', work), field('Rest length (seconds)', rest), on.el, field('Push starts this many seconds before the bell', push), snd.el, voice.el, err), {
    onSave: () => {
      const n = (el, lo, hi) => Math.max(lo, Math.min(hi, Math.round(Number(el.value) || 0)));
      if (!(Number(work.value) >= 10) || !(Number(rounds.value) >= 1)) { err.textContent = 'At least 1 round of 10 seconds.'; return false; }
      ctx.update((s) => { s.prefs = { ...s.prefs, bag: { rounds: n(rounds, 1, 30), workSec: n(work, 10, 900), restSec: n(rest, 5, 600), pushSec: n(push, 5, 300), push: on.box.checked, sound: snd.box.checked, voice: voice.box.checked } }; });
      return true;
    },
  });
}

const say = (text) => { try { speechSynthesis.cancel(); speechSynthesis.speak(new SpeechSynthesisUtterance(text)); } catch { /* no voice */ } };
const elapsedOf = (t, now) => elapsed(t, now) + (t.skipMs || 0);

export function render(root, ctx) {
  let w = activeWorkout(ctx.state);
  if (w && !(w.sessionId === 'bag' || w.sessionId === 'bagWalk')) { ctx.go('train'); return; }
  if (!w) return renderSetup(root, ctx);
  if (!w.timer) return renderSetup(root, ctx, w);
  return renderRunning(root, ctx, w);
}

function renderSetup(root, ctx, w) {
  const c = bagCfg(ctx.state);
  const span = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  const music = spotify.connected() ? spotify.player() : null;
  root.append(h('div', {}, h('div', { class: 'eyebrow' }, 'Combat mode'), h('div', { class: 'title' }, 'Boxing Timer')),
    h('div', { class: 'card' }, h('b', { class: 'big num' }, `${c.rounds} × ${span(c.workSec)}`), h('div', { class: 'sub' }, `${span(c.restSec)} rest · ${c.push ? `push past your limits in the final ${c.pushSec} s` : 'push mode off'} · sound ${c.sound ? 'on' : 'off'}`)),
    h('button', { class: 'btn block', onClick: () => editBag(ctx) }, 'Timer settings'),
    h('button', { class: 'btn primary block', style: { marginTop: '8px' }, onClick: () => {
      sound.unlock();
      const id = w?.id || startWorkout(ctx, weekdayIndex(ctx.today) === 5 ? 'bagWalk' : 'bag');
      ctx.update((s) => { s.workouts.find((x) => x.id === id).timer = { ...c, startedAt: Date.now(), pausedAt: null, pausedTotal: 0, skipMs: 0 }; });
      if (c.sound) sound.bell();
      if (c.voice) say('Round one. Begin.');
    } }, 'Start'),
    h('button', { class: 'btn block', onClick: () => {
      if (w) ctx.update((s) => { s.workouts = s.workouts.filter((x) => x.id !== w.id); }, { render: false });
      ctx.go('cindy');
    } }, 'Do the Cindy workout'),
    h('div', { class: 'card cues' }, h('div', { class: 'sub' }, 'Coach’s cues'), h('ul', {}, BAG_CUES.map((c) => h('li', {}, c)))),
    h('button', { class: 'btn block', onClick: () => {
      if (w) ctx.update((s) => { s.workouts = s.workouts.filter((x) => x.id !== w.id); });
      ctx.go('train');
    } }, 'Back'),
    music ? music.el : h('button', { class: 'btn block', onClick: () => ctx.go('music') }, 'Add Spotify controls'));
  return music?.stop;
}

function renderRunning(root, ctx, w) {
  const t = w.timer;
  const plan = planFor(ctx, t);
  const cfg = { ...bagCfg(ctx.state), ...t };
  const size = 280;

  if (w.bagDone) return renderDone(root, ctx, w);

  const label = h('span', { style: { fontWeight: 600, fontSize: '15px' } });
  const time = h('b', { class: 'num' });
  const roundTxt = h('span', { class: 'sub' });
  const ringBox = h('div', { class: 'bigring' });
  const segs = h('div', { class: 'segs' });
  const burst = h('div', { class: 'sub', style: { textAlign: 'center', minHeight: '18px' } });
  const flash = h('div', { class: 'bag-flash' });
  const pushLine = h('b', {}, PUSH_LINES[0]);
  const limit = h('div', { class: 'limit hidden', role: 'alert' }, h('span', {}, `PUSH MODE · final ${cfg.pushSec} seconds`), pushLine);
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
    h('div', { class: 'row' },
      h('button', { class: 'btn', style: { flex: 1 }, onClick: () => ctx.update((s) => { const x = s.workouts.find((y) => y.id === w.id); x.timer = null; }) }, 'Reset'),
      h('button', { class: 'btn', style: { flex: 1 }, onClick: () => endEarly(ctx, w) }, 'End session')),
    flash);
  const music = spotify.connected() ? spotify.player() : null;
  if (music) root.append(music.el);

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
      if (cfg.sound) sound.bell();
      document.body.classList.remove('pushmode');
      ctx.update((s) => { const ww = s.workouts.find((x) => x.id === w.id); ww.bagDone = true; ww.bagRounds = tm.rounds; });
      return;
    }
    const sec = Math.ceil(p.remainingMs / 1000);
    if (p.index !== lastIndex) {
      if (lastIndex !== -1) { if (cfg.sound) sound.bell(); if (cfg.voice) say(p.kind === 'work' ? `Round ${p.round}` : 'Rest'); flash.classList.remove('go'); void flash.offsetWidth; flash.classList.add('go'); }
      lastIndex = p.index;
    }
    const inBurst = cfg.push && p.kind === 'work' && p.burstInMs === 0;
    document.body.classList.toggle('pushmode', inBurst && !tm.pausedAt);
    if (inBurst) pushLine.textContent = PUSH_LINES[Math.floor((plan[p.index].burstMs - p.remainingMs) / (6000 / scaleOf(ctx))) % PUSH_LINES.length];
    limit.classList.toggle('hidden', !inBurst || !!tm.pausedAt);
    ringBox.classList.toggle('surge', inBurst && !tm.pausedAt);
    if (inBurst && !lastBurst) { if (cfg.sound) sound.impact(); if (cfg.voice) say('Push past your limits'); navigator.vibrate?.([200, 80, 200]); flash.classList.remove('go'); void flash.offsetWidth; flash.classList.add('go'); }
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
      ringBox.replaceChildren(ring(size, 12, frac, inBurst ? '#ff8f8f' : p.kind === 'work' ? '#8b7bf4' : '#ab9ffa'));
      ringBox.firstChild.style.width = '100%'; ringBox.firstChild.style.height = '100%';
      segs.replaceChildren(...Array.from({ length: tm.rounds }, (_, i) => h('span', { class: i + 1 < p.round || (i + 1 === p.round && p.kind === 'rest') ? 'on' : i + 1 === p.round ? 'cur' : '' })));
      burst.textContent = p.kind === 'work' ? (inBurst ? 'Everything you have' : (cfg.push ? `Final push in ${fmt(p.burstInMs)}` : 'Work')) : 'Breathe. Shake it out.';
      pauseBtn.textContent = tm.pausedAt ? 'Resume' : 'Pause';
    }
    raf = requestAnimationFrame(frame);
  };
  raf = requestAnimationFrame(frame);

  const lock = async () => { try { wake = await navigator.wakeLock?.request('screen'); } catch { /* not supported */ } };
  const onVis = () => { if (document.visibilityState === 'visible') { lock(); lastSecond = -1; } };
  lock();
  document.addEventListener('visibilitychange', onVis);
  return () => { music?.stop(); document.body.classList.remove('pushmode'); cancelAnimationFrame(raf); document.removeEventListener('visibilitychange', onVis); wake?.release?.(); };
}

function renderDone(root, ctx, w) {
  const walk = w.sessionId === 'bagWalk';
  root.append(h('div', {}, h('div', { class: 'eyebrow red' }, 'Rounds complete'), h('div', { class: 'title' }, `${w.bagRounds} rounds done`)),
    h('div', { class: 'sub' }, 'Hands down, breathe. That was work.'));
  if (walk) root.append(h('div', { class: 'group' }, h('div', { class: 'item tap', onClick: () => ctx.update((s) => { const x = s.workouts.find((y) => y.id === w.id); x.walk = !x.walk; }) },
    h('div', { class: 'chk' + (w.walk ? ' on' : '') }), h('span', {}, h('span', { class: 't' }, `Incline walk ${WALK.minutes} min`), h('span', { class: 'meta' }, WALK.note)))));
  root.append(h('button', { class: 'btn primary block', onClick: () => finishWorkout(ctx, w.id) }, 'Finish session'),
    h('button', { class: 'btn block', onClick: async () => { await finishWorkout(ctx, w.id); ctx.go('cindy'); } }, 'Finish, then do Cindy'));
}

function endEarly(ctx, w) {
  const tm = ctx.state.workouts.find((x) => x.id === w.id).timer;
  const plan = planFor(ctx, tm);
  const p = phaseAt(plan, elapsedOf(tm, Date.now()));
  const completed = p.done ? tm.rounds : p.kind === 'rest' ? p.round : p.round - 1;
  ctx.update((s) => { const ww = s.workouts.find((x) => x.id === w.id); ww.bagDone = true; ww.bagRounds = completed; });
}
