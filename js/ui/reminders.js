// Event reminders and finished focus timers. Only works while the app is open; each fires once.
import { fixedBlocks, clock, toHHMM } from '../core/schedule.js';
import { systemCfg, inQuietHours } from '../core/system.js';
import { nowMin } from './forms.js';
import * as sound from './sound.js';

const STORE = 'ascend.reminded';

export function dueReminders(state, today, now, seen) {
  return fixedBlocks(state, today)
    .filter((b) => b.remind != null && now >= b.start - b.remind && now < b.end)
    .filter((b) => !seen.includes(`${today}:${b.id}:${b.start}`));
}

export function checkReminders(ctx) {
  if (!ctx.state.profile) return;
  const seen = JSON.parse(localStorage.getItem(STORE) || '[]').filter((k) => k.startsWith(ctx.today));
  const quiet = inQuietHours(systemCfg(ctx.state), Date.now());
  for (const b of dueReminders(ctx.state, ctx.today, nowMin(), seen)) {
    seen.push(`${ctx.today}:${b.id}:${b.start}`);
    const body = `${clock(toHHMM(b.start))}${b.desc ? ` · ${b.desc}` : ''}`;
    ctx.moment('banner', b.title, body, { icon: '⏰', ms: 10000 });
    if (!quiet) sound.chime();
    if (!quiet && document.visibilityState === 'hidden' && globalThis.Notification?.permission === 'granted') {
      navigator.serviceWorker?.ready.then((r) => r.showNotification(b.title, { body, icon: 'assets/icons/icon-192.png', tag: `ascend-${b.id}` })).catch(() => {});
    }
  }
  const f = ctx.state.prefs?.focus;
  if (f && !f.pausedAt && Date.now() - f.startedAt - f.paused >= f.length * 60000 && location.hash !== '#focus' && !seen.includes(`${ctx.today}:focus:${f.startedAt}`)) {
    seen.push(`${ctx.today}:focus:${f.startedAt}`);
    sound.chime();
    ctx.moment('banner', 'Focus time is up', f.label, { icon: '✓', ms: 15000, action: { label: 'Open', fn: () => ctx.go('focus') } });
  }
  localStorage.setItem(STORE, JSON.stringify(seen));
}
