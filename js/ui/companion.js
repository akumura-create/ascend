// Your warrior, present on every screen: reacts to real progress, and opens the assistant.
import { h, sheet } from './dom.js';
import { assistantName, stack, nowMin } from './forms.js';
import { totalXp, levelFromXp, rankFromProgress, progressFacts, finishedWorkouts } from '../core/xp.js';
import { achievements, patterns } from '../core/analytics.js';
import { buildDay, dayStatus } from '../core/schedule.js';
import { loggedDays } from '../core/insights.js';
import { addDays } from '../core/dates.js';
import { quickCapture } from './notes.js';
import { summon } from './system.js';

let node = null;
let bubbleEl = null;
let hideTimer = null;

export function say(text, ms = 5000) {
  if (!bubbleEl || !node || node.classList.contains('hidden')) return;
  bubbleEl.textContent = text;
  bubbleEl.classList.remove('hidden');
  node.classList.add('react');
  clearTimeout(hideTimer);
  hideTimer = setTimeout(() => { bubbleEl.classList.add('hidden'); node.classList.remove('react'); }, ms);
}

function menu(ctx) {
  const name = assistantName(ctx.state);
  let close;
  const go = (fn) => () => { close(); fn(); };
  close = sheet('At your service', stack(
    h('button', { class: 'btn primary block', onClick: go(() => ctx.go('yukino')) }, `Talk to ${name}`),
    h('button', { class: 'btn block', onClick: go(() => quickCapture(ctx)) }, 'Quick note'),
    h('button', { class: 'btn block', onClick: go(() => ctx.go('focus')) }, 'Focus session'),
    h('button', { class: 'btn block', onClick: go(() => summon(ctx)) }, 'Give me a challenge')));
}

// Called after every render: keeps one floating figure, hidden where it would be in the way.
export function mount(ctx, screen) {
  if (!node) {
    const img = h('img', { alt: '' });
    bubbleEl = h('div', { class: 'bubble hidden', role: 'status' });
    node = h('div', { class: 'companion' }, bubbleEl, h('button', { 'aria-label': 'Open assistant', onClick: () => menu(ctx) }, img));
    document.body.append(node);
  }
  const plain = ctx.state.prefs?.sprite === false;
  const img = node.querySelector('img');
  const src = plain ? 'assets/icons/icon-192.png' : `assets/warrior/rank-${rankFromProgress(progressFacts(ctx.state)).toLowerCase()}.jpg`;
  if (img.getAttribute('src') !== src) img.setAttribute('src', src);
  node.classList.toggle('plain', plain);
  const busy = screen === 'yukino' || screen === 'bag' || screen === 'cindy' || (screen === 'notes' && ctx.params.id) || ctx.state.workouts.some((w) => !w.finished && screen === 'train');
  node.classList.toggle('hidden', !ctx.state.profile || !!busy);
}

export const snapshotProgress = (state, today) => ({
  xp: totalXp(state),
  workouts: finishedWorkouts(state).length,
  got: achievements(state, today).filter((a) => a.got).map((a) => a.name),
  hard: (state.questLog || []).filter((x) => x.difficulty === 'hard' || x.difficulty === 'epic').length,
});

export function react(before, after) {
  const fresh = after.got.find((g) => !before.got.includes(g));
  if (levelFromXp(after.xp).level > levelFromXp(before.xp).level) say(`Level ${levelFromXp(after.xp).level}. You earned that one.`);
  else if (fresh) say(`Milestone: ${fresh}.`);
  else if (after.workouts > before.workouts) say('Training logged. Recover properly.');
  else if (after.hard > before.hard) say('That was a hard one. Well done.');
  else if (after.xp > before.xp) say(`+${after.xp - before.xp} XP`, 2500);
}

// At most one unprompted remark a day.
export function observe(ctx) {
  const stamp = 'ascend.observed';
  if (localStorage.getItem(stamp) === ctx.today || ctx.state.prefs?.sprite === false) return;
  const { state, today } = ctx;
  const days = loggedDays(state, today);
  const idle = days.length > 3 && !days.includes(addDays(today, -1)) && !days.includes(addDays(today, -2));
  const current = dayStatus(buildDay(state, today), nowMin()).current;
  const text = idle ? 'Two quiet days. One small quest restarts it.' : patterns(state, today)[0] || (current && !current.auto ? `Now: ${current.title}.` : null);
  if (!text) return;
  localStorage.setItem(stamp, today);
  say(text, 8000);
}
