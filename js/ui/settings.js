// Settings: profile, backup export/import, replay greeting, preview rank-ups.
import { h, icon, sheet } from './dom.js';
import { profileForm } from './setup.js';
import { importBackup } from '../core/store.js';
import { RANKS } from '../core/xp.js';
import { quoteByTag } from '../core/quotes.js';
import { backupNow } from './backup.js';

export function render(root, ctx) {
  const { state } = ctx;
  root.append(h('div', { class: 'head' },
    h('div', {}, h('button', { class: 'eyebrow', style: { display: 'flex', alignItems: 'center', gap: '2px' }, onClick: () => ctx.go('more') }, icon('back'), 'More'), h('div', { class: 'title' }, 'Settings'))));

  root.append(h('div', { class: 'sechead' }, h('h3', {}, 'Profile')));
  root.append(h('div', { class: 'card' }, profileForm(state.profile, ctx.today, (p) => {
    ctx.update((s) => { s.profile = { ...s.profile, ...p }; });
    ctx.moment('banner', 'Saved', 'Your targets are updated', { icon: '✓' });
  }, 'Save')));

  const sys = state.system;
  root.append(h('div', { class: 'sechead' }, h('h3', {}, 'System alerts')));
  root.append(h('div', { class: 'group' },
    h('button', { class: 'item tap', onClick: () => ctx.update((s) => { s.system.enabled = !s.system.enabled; }) }, h('span', {}, 'Random quest alerts'), h('span', { class: 'v' }, sys.enabled ? 'On' : 'Off')),
    h('button', { class: 'item tap', onClick: () => ctx.update((s) => { s.system.perDay = (s.system.perDay % 4) + 1; }) }, h('span', {}, 'Quests per day'), h('span', { class: 'v' }, sys.perDay)),
    globalThis.Notification && Notification.permission !== 'granted'
      ? h('button', { class: 'item tap', onClick: () => Notification.requestPermission().then(() => ctx.render()) }, h('span', {}, 'Allow notifications'), h('span', { class: 'v' }, 'While app is in background'))
      : null));
  root.append(h('div', { class: 'small', style: { padding: '0 4px' } }, 'Alerts appear between 9 am and 9 pm while the app is open. Without a server, nothing can reach you once the app is fully closed.'));

  root.append(h('div', { class: 'sechead' }, h('h3', {}, 'Backup'), h('span', { class: 'sub' }, state.lastBackup ? `Last: ${state.lastBackup}` : 'Never backed up')));
  const file = h('input', { type: 'file', accept: 'application/json,.json', class: 'hidden' });
  file.addEventListener('change', async () => {
    const f = file.files?.[0];
    file.value = '';
    if (!f) return;
    let next;
    try { next = importBackup(await f.text()); } catch (e) { ctx.moment('banner', 'Import failed', e.message, { icon: '!', red: true, ms: 5000 }); return; }
    const close = sheet('Replace all data?', h('div', { style: { display: 'flex', flexDirection: 'column', gap: '10px' } },
      h('div', { class: 'sub' }, `This backup has ${next.workouts.filter((w) => w.finished).length} workouts and ${Object.keys(next.days).length} logged days. Everything on this phone will be replaced by it.`),
      h('button', { class: 'btn danger block', onClick: () => { close(); ctx.update(() => next); ctx.moment('banner', 'Backup restored', '', { icon: '✓' }); } }, 'Replace'),
      h('button', { class: 'btn block', onClick: () => close() }, 'Cancel')));
  });
  root.append(h('div', { class: 'group' },
    h('button', { class: 'item tap', style: { width: '100%' }, onClick: () => backupNow(ctx) }, h('span', {}, 'Export backup'), h('span', { class: 'v' }, 'Files / iCloud Drive')),
    h('button', { class: 'item tap', style: { width: '100%' }, onClick: () => file.click() }, h('span', {}, 'Import backup'), h('span', { class: 'v' }, 'Replaces data'))), file);

  root.append(h('div', { class: 'sechead' }, h('h3', {}, 'Extras')));
  root.append(h('div', { class: 'group' },
    h('button', { class: 'item tap', style: { width: '100%' }, onClick: () => ctx.greet(true) }, h('span', {}, 'Replay greeting'))));
  root.append(h('div', { class: 'small', style: { padding: '0 4px' } }, 'Preview rank-up reveal'));
  root.append(h('div', { class: 'row wrap' }, RANKS.map((r) => h('button', { class: 'btn sm', onClick: () => ctx.moment('rankUp', r, `assets/warrior/rank-${r.toLowerCase()}.jpg`, quoteByTag('discipline', r)) }, r))));
  root.append(h('div', { class: 'small', style: { textAlign: 'center', marginTop: '12px' } }, 'ASCEND · built for Reon · data stays on this phone'));
}
