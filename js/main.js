// App shell: state, routing, tab bar, day rollover and the opening greeting.
import { load, save, importBackup } from './core/store.js';
import { rollover } from './core/quests.js';
import { dayKey } from './core/dates.js';
import { totalXp, levelFromXp } from './core/xp.js';
import { quoteOfDay } from './core/quotes.js';
import { h, icon } from './ui/dom.js';
import * as moments from './ui/moments.js';
import * as sound from './ui/sound.js';
import { playGreeting } from './ui/greeting.js';
import * as setup from './ui/setup.js';
import * as today from './ui/today.js';
import * as train from './ui/train.js';
import * as bag from './ui/bag.js';
import * as todo from './ui/todo.js';
import * as progress from './ui/progress.js';
import * as settings from './ui/settings.js';
import { backupNow } from './ui/backup.js';
import * as schedule from './ui/schedule.js';
import * as notes from './ui/notes.js';
import * as reading from './ui/reading.js';
import * as goals from './ui/goals.js';
import * as research from './ui/research.js';
import * as more from './ui/more.js';
import * as yukino from './ui/yukino.js';
import * as quests from './ui/missions.js';
import * as analytics from './ui/analytics.js';
import * as reflect from './ui/reflect.js';
import * as focus from './ui/focus.js';
import * as companion from './ui/companion.js';
import { checkReminders } from './ui/reminders.js';
import * as brief from './ui/news.js';
import * as music from './ui/spotify.js';
import * as reader from './ui/reader.js';
import * as cindy from './ui/cindy.js';
import { greetingWeather } from './ui/weather.js';
import { questsFor, displayStreak } from './core/quests.js';
import { buildDay, dayStatus, clock, toHHMM } from './core/schedule.js';
import { nowMin } from './ui/forms.js';
import { maybeAlert } from './ui/system.js';

const SCREENS = { today, train, bag, todo, progress, settings, schedule, notes, reading, goals, research, more, yukino, quests, analytics, reflect, focus, brief, music, reader, cindy };
const TABS = [['today', 'home', 'Dashboard'], ['schedule', 'clock', 'Schedule'], ['quests', 'quest', 'Quests'], ['train', 'train', 'Train'], ['more', 'grid', 'More']];
const TAB_OF = { bag: 'train', settings: 'more', progress: 'more', todo: 'more', notes: 'more', reading: 'more', goals: 'more', research: 'more', yukino: 'more', analytics: 'more', reflect: 'more', focus: 'more', brief: 'today', music: 'more', reader: 'more', cindy: 'train' };

const query = new URLSearchParams(location.search);
const todayKey = () => query.get('today') || dayKey(new Date());

let state = load();
let cleanup = null;
let params = {};
let lastTab = null;
let renderedDay = todayKey();

const ctx = {
  get state() { return state; },
  get today() { return todayKey(); },
  get params() { return params; },
  fast: query.has('fast'),
  update(fn, { render: doRender = true } = {}) {
    const level = () => { try { return levelFromXp(totalXp(state)).level; } catch { return 0; } };
    const before = level();
    const was = state.profile ? companion.snapshotProgress(state, todayKey()) : null;
    const draft = structuredClone(state);
    state = fn(draft) || draft;
    save(state);
    const after = level();
    if (doRender) render();
    if (was) companion.react(was, companion.snapshotProgress(state, todayKey()));
    if (after > before && before > 0) moments.levelUp(after);
  },
  go(tab, p = {}) {
    params = p;
    if (current() === tab) render(); else location.hash = tab;
  },
  moment(name, ...args) { return moments[name](...args); },
  render,
};

function current() {
  const t = location.hash.slice(1).split('?')[0];
  return SCREENS[t] ? t : 'today';
}

function renderTabs(tab) {
  const nav = document.getElementById('tabs');
  const active = TAB_OF[tab] || tab;
  nav.classList.remove('hidden');
  nav.replaceChildren(...TABS.map(([id, ic, label]) =>
    h('button', { class: 'tab' + (id === active ? ' on' : ''), onClick: () => ctx.go(id) }, icon(ic), label)));
}

function render() {
  try { cleanup?.(); } catch { /* ignore */ }
  cleanup = null;
  const root = document.getElementById('app');
  document.body.classList.toggle('reading-mode', current() === 'reader');
  root.replaceChildren();
  try { renderScreen(root); companion.mount(ctx, ['reader', 'schedule', 'train', 'cindy'].includes(current()) ? 'yukino' : current()); } catch (e) { safeMode(root, e); }
}

// If saved data ever breaks a screen, never show a blank app: offer export and import instead.
function safeMode(root, err) {
  console.error(err);
  root.replaceChildren();
  document.getElementById('tabs').classList.add('hidden');
  const file = h('input', { type: 'file', accept: 'application/json,.json', class: 'hidden' });
  file.addEventListener('change', async () => {
    const f = file.files?.[0];
    if (!f) return;
    try { state = importBackup(await f.text()); save(state); location.reload(); } catch (e) { alert(e.message); }
  });
  root.append(h('div', { class: 'eyebrow red' }, 'Safe mode'), h('div', { class: 'title' }, 'Something broke'),
    h('div', { class: 'sub' }, 'Your data is still saved on this phone. Export it to keep a copy, or import a good backup.'),
    h('div', { class: 'small' }, String(err?.message || err)),
    h('button', { class: 'btn primary block', onClick: () => backupNow(ctx) }, 'Export my data'),
    h('button', { class: 'btn block', onClick: () => file.click() }, 'Import a backup'),
    h('button', { class: 'btn block', onClick: () => location.reload() }, 'Try again'), file);
}

function renderScreen(root) {
  renderedDay = todayKey();
  if (!state.profile) {
    document.getElementById('tabs').classList.add('hidden');
    setup.render(root, ctx);
    return;
  }
  const tab = current();
  if (tab !== lastTab) window.scrollTo(0, 0);
  lastTab = tab;
  cleanup = SCREENS[tab].render(root, ctx) || null;
  renderTabs(tab);
}

function roll() {
  let next;
  try { next = rollover(state, todayKey()); } catch (e) { console.error(e); return false; }
  if (next !== state) { state = next; save(state); return true; }
  return false;
}

function greetedRecently() {
  const t = Number(sessionStorage.getItem('ascend.greeted') || 0);
  return Date.now() - t < 10 * 60 * 1000;
}

export async function greet(force = false) {
  if (!state.profile || (!force && greetedRecently())) return;
  sessionStorage.setItem('ascend.greeted', String(Date.now()));
  const lv = levelFromXp(totalXp(state));
  const weather = await greetingWeather(state).catch(() => null);
  await playGreeting({ weather, lines: bootLines(), name: state.profile.name || 'Reon', level: lv.level, levelFraction: lv.into / lv.needed, quote: quoteOfDay(todayKey()) });
}
ctx.greet = greet;

// The greeting's status readout: all real numbers from today.
function bootLines() {
  try {
    const today = todayKey();
    const qs = questsFor(today, state);
    const next = dayStatus(buildDay(state, today), nowMin()).next;
    const streak = displayStreak(state, today);
    return [
      `Quests: ${qs.filter((q) => q.done).length} of ${qs.length} complete`,
      next ? `Next: ${next.title}, ${clock(toHHMM(next.start))}` : 'Schedule clear for the rest of the day',
      streak ? `Streak: ${streak} day${streak > 1 ? 's' : ''}` : 'Streak: starts today',
    ];
  } catch { return []; }
}

window.addEventListener('hashchange', () => { params = params || {}; render(); });
for (const ev of ['pointerdown', 'touchend', 'click']) document.addEventListener(ev, sound.unlock, { passive: true });
let swReg = null;
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  sound.unlock();
  swReg?.update().catch(() => {});
  const changed = roll();
  if (changed || renderedDay !== todayKey()) render();
  checkReminders(ctx);
  maybeAlert(ctx);
});

roll();
render();
music.handleRedirect().then((r) => {
  if (!r) return;
  render();
  if (r.ok) moments.banner('Spotify connected', 'Controls are on the boxing timer and Music', { icon: '✓' });
  else if (r.error) moments.banner('Spotify didn’t connect', r.error, { icon: '!', red: true, ms: 8000 });
  else if (r.paste) navigator.clipboard?.writeText(r.paste).catch(() => {}).finally(() => alert('Almost there. Open ASCEND from your home screen, go to Music, and paste this address into "Finish with the pasted link":\n\n' + r.paste));
});
(new URLSearchParams(location.search).has('state') ? Promise.resolve() : greet()).then(() => { checkReminders(ctx); companion.observe(ctx); maybeAlert(ctx); });
setInterval(() => checkReminders(ctx), 30 * 1000);
setInterval(() => { if (document.visibilityState === 'visible') maybeAlert(ctx); }, 5 * 60 * 1000);

if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('sw.js').then((reg) => {
    swReg = reg;
    const offer = (w) => moments.banner('Update ready', 'Tap reload to get the new version', { icon: '↻', ms: 12000, action: { label: 'Reload', fn: () => w.postMessage('skipWaiting') } });
    if (reg.waiting && navigator.serviceWorker.controller) offer(reg.waiting);
    reg.addEventListener('updatefound', () => {
      const w = reg.installing;
      w?.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) offer(w); });
    });
  });
  // Reload only when an update replaces a running version, never on the very first install.
  const hadController = !!navigator.serviceWorker.controller;
  let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadController && !reloaded) { reloaded = true; location.reload(); } });
}
