// The System: a game-style alert that hands you a random quest, with your warrior beside it.
import { h, uid } from './dom.js';
import { pickQuest, activeAlert, shouldAlert } from '../core/system.js';
import { weakAreas } from '../core/insights.js';
import { rankFromProgress, progressFacts, XP } from '../core/xp.js';
import * as sound from './sound.js';

const patch = (ctx, id, status) => ctx.update((s) => {
  const x = s.system.log.find((y) => y.id === id);
  if (x) x.status = status;
});

export const completeAlert = (ctx, id) => { patch(ctx, id, 'done'); ctx.moment('banner', 'Quest complete', `+${XP.system} XP`, { icon: '✓' }); sound.chime(); };
export const abandonAlert = (ctx, id) => patch(ctx, id, 'declined');

export function showAlert(ctx, alert) {
  document.querySelector('.sys')?.remove();
  const rank = rankFromProgress(progressFacts(ctx.state)).toLowerCase();
  const close = () => el.remove();
  const el = h('div', { class: 'sys', role: 'dialog', 'aria-label': 'System alert' },
    h('div', { class: 'syswin' },
      h('div', { class: 'syshead' }, h('span', { class: 'bang' }, '!'), 'NOTIFICATION'),
      h('img', { class: 'sprite', src: `assets/warrior/rank-${rank}.jpg`, alt: 'Your warrior' }),
      h('div', { class: 'sub' }, 'A quest has arrived.'),
      h('div', { class: 'systext' }, alert.text),
      h('div', { class: 'small' }, `Reward: +${XP.system} XP`),
      h('div', { class: 'row' },
        h('button', { class: 'btn primary', style: { flex: 1 }, onClick: close }, 'Accept'),
        h('button', { class: 'btn', style: { flex: 1 }, onClick: () => { close(); abandonAlert(ctx, alert.id); } }, 'Decline')),
      h('button', { class: 'btn block', onClick: () => { close(); completeAlert(ctx, alert.id); } }, 'Already done')));
  document.body.append(el);
  sound.rise();
}

// Create (or re-show) a quest. `force` is the manual "summon" button and ignores the daily limit.
export function summon(ctx) {
  const open = activeAlert(ctx.state, ctx.today);
  if (open) { showAlert(ctx, open); return; }
  const q = pickQuest(ctx.state, weakAreas(ctx.state, ctx.today));
  if (!q) return;
  const alert = { id: uid(), key: ctx.today, text: q.text, cat: q.cat, status: 'active', at: Date.now() };
  ctx.update((s) => { s.system.log = [...s.system.log, alert].slice(-200); s.system.lastAt = alert.at; });
  showAlert(ctx, alert);
  if (document.visibilityState === 'hidden' && globalThis.Notification?.permission === 'granted') {
    navigator.serviceWorker?.ready.then((r) => r.showNotification('[System] A quest has arrived', { body: q.text, icon: 'assets/icons/icon-192.png', tag: 'ascend-quest' })).catch(() => {});
  }
}

export function maybeAlert(ctx) {
  // Never interrupt a workout, a sheet or a cinematic.
  if (document.querySelector('.sys, .scrim, .moment, .greet') || ctx.state.workouts.some((w) => !w.finished)) return;
  if (shouldAlert(ctx.state, ctx.today, Date.now())) summon(ctx);
}
