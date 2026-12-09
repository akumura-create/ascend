// The System: a game-style alert that hands you a random quest, with your warrior beside it.
import { h, uid } from './dom.js';
import { pickQuest, activeAlert, shouldAlert, systemCfg, rewardFor, inQuietHours, pool, SYSTEM_QUESTS } from '../core/system.js';
import { weakAreas } from '../core/insights.js';
import { rankFromProgress, progressFacts, XP } from '../core/xp.js';
import { DIFFICULTY, CATEGORIES } from '../core/missions.js';
import { formSheet, field, input, select, check, stack, nowMin } from './forms.js';
import * as sound from './sound.js';

const patch = (ctx, id, status) => ctx.update((s) => {
  const x = s.system.log.find((y) => y.id === id);
  if (x) x.status = status;
});

export const completeAlert = (ctx, id) => {
  const paid = ctx.state.system.log.filter((x) => x.key === ctx.today && x.status === 'done').length < XP.systemCap;
  const xp = ctx.state.system.log.find((x) => x.id === id)?.xp ?? XP.system;
  patch(ctx, id, 'done');
  ctx.moment('banner', 'Quest complete', paid ? `+${xp} XP` : `Logged. The daily XP limit (${XP.systemCap} quests) is reached.`, { icon: '✓' });
  if (systemCfg(ctx.state).sound) sound.chime();
};
export const abandonAlert = (ctx, id) => patch(ctx, id, 'declined');

export function showAlert(ctx, alert) {
  document.querySelector('.sys')?.remove();
  const rank = rankFromProgress(progressFacts(ctx.state)).toLowerCase();
  const close = () => el.remove();
  const el = h('div', { class: 'sys', role: 'dialog', 'aria-label': 'System alert' },
    h('div', { class: 'syswin' },
      h('div', { class: 'syshead' }, '[ SYSTEM ALERT ]'),
      h('img', { class: 'sprite', src: `assets/warrior/rank-${rank}.jpg`, alt: 'Your warrior' }),
      h('div', { class: 'sub' }, 'A new challenge has appeared.'),
      h('div', { class: 'eyebrow' }, `Objective · ${alert.cat}${alert.difficulty ? ` · ${alert.difficulty}` : ''}`),
      h('div', { class: 'systext' }, alert.text),
      h('div', { class: 'mono red' }, `REWARD: +${alert.xp ?? XP.system} XP`),
      h('div', { class: 'small' }, 'PENALTY: No punishment. Missed challenges simply expire.'),
      alert.why ? h('div', { class: 'sub' }, `Why: ${alert.why}`) : null,
      h('div', { class: 'row' },
        h('button', { class: 'btn primary', style: { flex: 1 }, onClick: close }, 'Accept'),
        h('button', { class: 'btn', style: { flex: 1 }, onClick: () => { close(); abandonAlert(ctx, alert.id); } }, 'Dismiss')),
      h('button', { class: 'btn block', onClick: () => { close(); completeAlert(ctx, alert.id); } }, 'Already done')));
  document.body.append(el);
  if (systemCfg(ctx.state).sound && !inQuietHours(systemCfg(ctx.state), Date.now())) sound.rise();
}

// Create (or re-show) a quest. This is also the manual button, which ignores the daily limit.
export function summon(ctx) {
  const open = activeAlert(ctx.state, ctx.today);
  if (open) { showAlert(ctx, open); return; }
  const q = pickQuest(ctx.state, { key: ctx.today, nowMin: nowMin(), weak: weakAreas(ctx.state, ctx.today) });
  if (!q) { ctx.moment('banner', 'No quest fits', 'The pool is empty or your day is full.', { icon: '!' }); return; }
  const alert = { id: uid(), key: ctx.today, text: q.text, cat: q.cat, difficulty: q.difficulty, xp: rewardFor(q), why: q.why, status: 'active', at: Date.now() };
  ctx.update((s) => { s.system.log = [...s.system.log, alert].slice(-200); s.system.lastAt = alert.at; });
  showAlert(ctx, alert);
  if (document.visibilityState === 'hidden' && globalThis.Notification?.permission === 'granted') {
    navigator.serviceWorker?.ready.then((r) => r.showNotification('[System Alert] A new challenge has appeared', { body: `${q.text} · +${alert.xp} XP`, icon: 'assets/icons/icon-192.png', tag: 'ascend-quest' })).catch(() => {});
  }
}

export function maybeAlert(ctx) {
  // Never interrupt a workout, a sheet, a cinematic, a focus session or typing.
  if (document.querySelector('.sys, .scrim, .moment, .greet, input:focus, textarea:focus') || ctx.state.workouts.some((w) => !w.finished) || ctx.state.prefs?.focus) return;
  if (shouldAlert(ctx.state, ctx.today, Date.now())) summon(ctx);
}

export function systemSettings(ctx) {
  const c = systemCfg(ctx.state);
  const on = check('Random quest alerts', c.enabled);
  const snd = check('Alert sounds', c.sound);
  const perDay = select([1, 2, 3, 4, 5, 6].map((n) => [n, `${n} per day`]), c.perDay);
  const gap = select([1, 2, 3, 4, 6].map((n) => [n, `At least ${n} h apart`]), c.gapHours);
  const from = input(c.quietStart, { type: 'time' });
  const to = input(c.quietEnd, { type: 'time' });
  const off = new Set(c.off);
  const custom = [...c.custom];
  const boxes = [...SYSTEM_QUESTS, ...custom].map((q) => {
    const row = check(`${q.text} (${q.cat})`, !off.has(q.text));
    row.box.addEventListener('change', () => (row.box.checked ? off.delete(q.text) : off.add(q.text)));
    return row.el;
  });
  const text = input('', { placeholder: 'Add your own challenge', maxlength: 100 });
  const cat = select(CATEGORIES, 'Personal');
  const diff = select(Object.keys(DIFFICULTY), 'medium');
  let drop = false;
  formSheet('System quests', stack(on.el, snd.el, perDay, gap, h('div', { class: 'row' }, field('Quiet from', from), field('Quiet until', to)),
    h('h4', {}, `Quest pool (${pool(ctx.state).length} on)`), h('div', { class: 'stack scrollbox' }, boxes),
    text, h('div', { class: 'row' }, cat, diff),
    custom.length ? h('button', { class: 'btn danger block', type: 'button', onClick: (e) => { drop = true; e.target.textContent = 'Your own challenges will be removed on save'; } }, 'Remove my own challenges') : null), {
    onSave: () => {
      const mine = drop ? [] : [...custom];
      if (text.value.trim()) mine.push({ text: text.value.trim(), cat: cat.value, difficulty: diff.value, minutes: 0 });
      ctx.update((s) => { Object.assign(s.system, { enabled: on.box.checked, sound: snd.box.checked, perDay: Number(perDay.value), gapHours: Number(gap.value), quietStart: from.value || '21:00', quietEnd: to.value || '09:00', off: [...off], custom: mine }); });
    },
  });
}
