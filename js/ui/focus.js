// Focus Mode: a timed single-task session with distraction tracking.
import { h, uid, ring, shortDate } from './dom.js';
import { input, select, field, header, section, empty } from './forms.js';
import * as sound from './sound.js';
import { XP } from '../core/xp.js';

let length = 25;

const targets = (s) => [['', 'Nothing specific'],
  ...s.todos.filter((t) => !t.done).map((t) => [`task:${t.id}`, `Task: ${t.title}`]),
  ...s.missions.map((m) => [`quest:${m.id}`, `Quest: ${m.title}`]),
  ...s.goals.map((g) => [`goal:${g.id}`, `Goal/skill: ${g.title}`]),
  ...s.blocks.map((b) => [`event:${b.id}`, `Event: ${b.title}`])];

const elapsedMs = (f) => (f.pausedAt || Date.now()) - f.startedAt - f.paused;

function finish(ctx, complete) {
  const f = ctx.state.prefs.focus;
  const min = complete ? f.length : Math.floor(elapsedMs(f) / 60000);
  ctx.update((s) => {
    if (min >= 1) {
      s.focusSessions.push({ id: uid(), key: ctx.today, min, distractions: f.distractions, target: f.target, label: f.label });
      const goal = s.goals.find((g) => `goal:${g.id}` === f.target);
      if (goal) goal.hours = Math.round(((goal.hours || 0) + min / 60) * 100) / 100;
    }
    s.prefs = { ...s.prefs, focus: null };
  });
  if (complete) { sound.chime(); navigator.vibrate?.(200); ctx.moment('banner', 'Focus session complete', `${min} minutes${min >= 20 ? ` · +${XP.focus} XP (first two a day)` : ''}`, { icon: '✓' }); }
}

export function render(root, ctx) {
  const f = ctx.state.prefs.focus;
  root.append(header('One thing at a time', 'Focus'));
  if (!f) {
    const target = select(targets(ctx.state));
    const mins = input(length, { type: 'number', inputmode: 'numeric', min: 1, max: 180 });
    root.append(h('div', { class: 'chips' }, [25, 50, 90].map((n) => h('button', { class: 'btn sm', onClick: () => { length = n; mins.value = n; } }, `${n} min`))),
      field('Minutes', mins), field('Working on', target),
      h('button', { class: 'btn primary block', onClick: () => {
        length = Math.max(1, Math.min(180, Math.round(Number(mins.value) || 25)));
        sound.unlock();
        ctx.update((s) => { s.prefs = { ...s.prefs, focus: { length, startedAt: Date.now(), paused: 0, pausedAt: null, distractions: 0, target: target.value, label: target.selectedOptions[0].textContent } }; });
      } }, 'Start'), h('div', { class: 'sub' }, 'Put the phone face down. Tap “distracted” only when you catch yourself.'));
    const log = [...ctx.state.focusSessions].reverse().slice(0, 20);
    root.append(section('Sessions'), log.length ? h('div', { class: 'group' }, log.map((x) => h('div', { class: 'item' }, h('span', { class: 'grow' }, x.label || 'Focus', h('span', { class: 'meta' }, `${shortDate(x.key)} · ${x.distractions} distraction${x.distractions === 1 ? '' : 's'}`)), h('span', { class: 'v num' }, `${x.min} min`),
      h('button', { class: 'editbtn', 'aria-label': 'Delete session', onClick: () => ctx.update((s) => { s.focusSessions = s.focusSessions.filter((y) => y.id !== x.id); }) }, '×')))) : empty('No sessions yet.'));
    return undefined;
  }
  const time = h('b', { class: 'num' });
  const box = h('div', { class: 'bigring' });
  const c = h('div', { class: 'c' }, h('span', { class: 'sub' }, f.label), time);
  root.append(h('div', { style: { position: 'relative' } }, box, h('div', { class: 'bigring over' }, c)),
    h('button', { class: 'btn block', onClick: () => ctx.update((s) => { s.prefs.focus.distractions += 1; }) }, `Distracted (${f.distractions})`),
    h('div', { class: 'row' },
      h('button', { class: 'btn', style: { flex: 1 }, onClick: () => ctx.update((s) => { const x = s.prefs.focus; if (x.pausedAt) { x.paused += Date.now() - x.pausedAt; x.pausedAt = null; } else x.pausedAt = Date.now(); }) }, f.pausedAt ? 'Resume' : 'Pause'),
      h('button', { class: 'btn', style: { flex: 1 }, onClick: () => finish(ctx, false) }, 'End now')));
  let done = false;
  const tick = () => {
    const left = Math.max(0, f.length * 60000 - elapsedMs(f));
    const s = Math.ceil(left / 1000);
    time.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    const svg = ring(280, 8, left / (f.length * 60000), '#8b5cf6');
    svg.style.width = '100%'; svg.style.height = '100%';
    box.replaceChildren(svg);
    if (!left && !done) { done = true; setTimeout(() => finish(ctx, true), 0); }
  };
  tick();
  const iv = setInterval(tick, 1000);
  return () => clearInterval(iv);
}
