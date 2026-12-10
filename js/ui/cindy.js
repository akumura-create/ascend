// "Cindy": as many rounds as you can of 5 pull-ups, 10 push-ups and 15 squats before the clock stops.
import { h, ring } from './dom.js';
import { CINDY } from '../core/program.js';
import { CINDY_CUES } from '../core/coach.js';
import { elapsed, fmt } from '../core/timer.js';
import { activeWorkout, startWorkout, finishWorkout } from './train.js';
import * as sound from './sound.js';
import * as spotify from './spotify.js';
import { header, field, input } from './forms.js';

const PER_ROUND = CINDY.moves.reduce((a, m) => a + m.reps, 0);
const totalReps = (w) => (w.cindyRounds || 0) * PER_ROUND + (w.cindyReps || 0);
const best = (state) => state.workouts.filter((w) => w.finished && w.sessionId === 'cindy').sort((a, b) => totalReps(b) - totalReps(a))[0];
let minutes = null;

const moves = () => h('div', { class: 'group' }, CINDY.moves.map((m) => h('div', { class: 'item' }, h('span', {}, m.name), h('span', { class: 'v num' }, `${m.reps} reps`))));

export function render(root, ctx) {
  const w = activeWorkout(ctx.state);
  if (w && w.sessionId !== 'cindy') { ctx.go('train'); return undefined; }
  if (w?.cindyDone) return renderDone(root, ctx, w);
  if (w?.timer) return renderRunning(root, ctx, w);
  return renderSetup(root, ctx);
}

function renderSetup(root, ctx) {
  if (ctx.params.minutes) { minutes = ctx.params.minutes; ctx.params.minutes = null; }
  minutes ||= ctx.state.prefs?.cindyMinutes || 20;
  const record = best(ctx.state);
  const music = spotify.connected() ? spotify.player() : null;
  const best_ = record ? h('div', { class: 'sub' }, `Your best: ${record.cindyRounds || 0} rounds + ${record.cindyReps || 0} reps in ${record.cindyMinutes} min.`) : '';
  root.append(header('Bodyweight benchmark', 'Cindy'),
    h('div', { class: 'sub' }, 'Do the three moves back to back and count how many rounds you finish.'),
    moves(),
    h('div', { class: 'segmented' }, CINDY.minutes.map((m) => h('button', { class: m === minutes ? 'on' : '', onClick: () => { minutes = m; ctx.update((s) => { s.prefs = { ...s.prefs, cindyMinutes: m }; }); } }, `${m} min`))),
    best_,
    h('button', { class: 'btn primary block', onClick: () => {
      sound.unlock();
      const id = activeWorkout(ctx.state)?.id || startWorkout(ctx, 'cindy');
      ctx.update((s) => { const x = s.workouts.find((y) => y.id === id); x.cindyMinutes = minutes; x.cindyRounds = 0; x.cindyReps = 0; x.timer = { startedAt: Date.now(), pausedAt: null, pausedTotal: 0 }; });
      sound.bell();
    } }, 'Start'),
    h('button', { class: 'btn block', onClick: () => { const open = activeWorkout(ctx.state); if (open) ctx.update((s) => { s.workouts = s.workouts.filter((x) => x.id !== open.id); }, { render: false }); ctx.go('train'); } }, 'Back'),
    music?.el || '');
  return music?.stop;
}

function renderRunning(root, ctx, w) {
  const total = (w.cindyMinutes * 60000) / (ctx.fast ? 30 : 1);
  const live = () => ctx.state.workouts.find((x) => x.id === w.id);
  const edit = (fn) => ctx.update((s) => { fn(s.workouts.find((x) => x.id === w.id)); }, { render: false });
  const time = h('b', { class: 'num' });
  const ringBox = h('div', { class: 'bigring' });
  const count = h('b', { class: 'num' }, w.cindyRounds || 0);
  const pace = h('div', { class: 'sub center' });
  const pause = h('button', { class: 'btn', style: { flex: 1 } }, w.timer.pausedAt ? 'Resume' : 'Pause');
  const cue = CINDY_CUES[(w.cindyRounds || 0) % CINDY_CUES.length];
  const cueLine = h('div', { class: 'sub center' }, cue);
  const finish = () => { edit((x) => { x.cindyDone = true; x.timer = null; }); ctx.render(); };
  const setRounds = (n) => {
    edit((x) => { x.cindyRounds = Math.max(0, n); });
    count.textContent = live().cindyRounds;
    cueLine.textContent = CINDY_CUES[live().cindyRounds % CINDY_CUES.length];
    lastSecond = -1;
  };

  root.append(header(`${w.cindyMinutes} minutes`, 'Cindy'),
    h('div', { style: { position: 'relative' } }, ringBox, h('div', { class: 'bigring', style: { position: 'absolute', inset: 0, margin: '8px auto 0' } }, h('div', { class: 'c' }, h('span', { class: 'sub' }, 'Time left'), time))),
    pace,
    h('button', { class: 'roundbtn', onClick: () => { setRounds((live().cindyRounds || 0) + 1); navigator.vibrate?.(30); } }, count, h('span', {}, 'Tap when you finish a round')),
    h('div', { class: 'sub center' }, CINDY.moves.map((m) => `${m.reps} ${m.name.toLowerCase()}`).join(', ')),
    cueLine,
    h('div', { class: 'row' }, h('button', { class: 'btn', onClick: () => setRounds((live().cindyRounds || 0) - 1) }, 'Undo round'), pause, h('button', { class: 'btn', style: { flex: 1 }, onClick: finish }, 'End')));

  let lastSecond = -1, raf = 0, wake = null;
  pause.addEventListener('click', () => {
    const now = Date.now();
    edit((x) => { const t = x.timer; if (t.pausedAt) { t.pausedTotal += now - t.pausedAt; t.pausedAt = null; } else t.pausedAt = now; });
    pause.textContent = live().timer.pausedAt ? 'Resume' : 'Pause';
  });
  const frame = () => {
    const t = live()?.timer;
    if (!t) return;
    const gone = elapsed(t, Date.now());
    const left = total - gone;
    if (left <= 0) { sound.bell(); finish(); return; }
    const sec = Math.ceil(left / 1000);
    if (sec !== lastSecond) {
      lastSecond = sec;
      time.textContent = fmt(left);
      ringBox.replaceChildren(ring(280, 12, left / total));
      ringBox.firstChild.style.width = '100%'; ringBox.firstChild.style.height = '100%';
      const rounds = live().cindyRounds || 0;
      pace.textContent = rounds && gone > 60000 / (ctx.fast ? 30 : 1) ? `${fmt(gone / rounds)} a round, on pace for ${Math.floor((total / gone) * rounds)}` : 'Settle into a pace you can hold';
    }
    raf = requestAnimationFrame(frame);
  };
  raf = requestAnimationFrame(frame);
  const lock = async () => { try { wake = await navigator.wakeLock?.request('screen'); } catch { /* not supported */ } };
  const onVis = () => { if (document.visibilityState === 'visible') { lock(); lastSecond = -1; } };
  lock();
  document.addEventListener('visibilitychange', onVis);
  const music = spotify.connected() ? spotify.player() : null;
  if (music) root.append(music.el);
  return () => { music?.stop(); cancelAnimationFrame(raf); document.removeEventListener('visibilitychange', onVis); wake?.release?.(); };
}

function renderDone(root, ctx, w) {
  const extra = input(w.cindyReps || '', { type: 'number', inputmode: 'numeric', min: 0, max: PER_ROUND - 1, placeholder: '0' });
  root.append(header('Time', `${w.cindyRounds || 0} rounds`),
    field('Extra reps from the unfinished round', extra),
    h('button', { class: 'btn primary block', onClick: () => {
      ctx.update((s) => { s.workouts.find((x) => x.id === w.id).cindyReps = Math.max(0, Math.min(PER_ROUND - 1, Math.floor(Number(extra.value) || 0))); }, { render: false });
      finishWorkout(ctx, w.id);
    } }, 'Save workout'),
    h('button', { class: 'btn block', onClick: () => { ctx.update((s) => { s.workouts = s.workouts.filter((x) => x.id !== w.id); }, { render: false }); ctx.go('train'); } }, 'Discard'));
  return undefined;
}
