// App shell: state, routing, tab bar, day rollover and the opening greeting.
import { load, save } from './core/store.js';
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

const SCREENS = { today, train, bag, todo, progress, settings };
const TABS = [['today', 'home', 'Today'], ['train', 'train', 'Train'], ['todo', 'todo', 'To-Do'], ['progress', 'progress', 'Progress']];
const TAB_OF = { bag: 'train', settings: 'progress' };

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
    const before = levelFromXp(totalXp(state)).level;
    const draft = structuredClone(state);
    state = fn(draft) || draft;
    save(state);
    const after = levelFromXp(totalXp(state)).level;
    if (doRender) render();
    if (after > before) moments.levelUp(after);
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
  root.replaceChildren();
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
  const next = rollover(state, todayKey());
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
  await playGreeting({ name: state.profile.name || 'Reon', level: lv.level, levelFraction: lv.into / lv.needed, quote: quoteOfDay(todayKey()) });
}
ctx.greet = greet;

window.addEventListener('hashchange', () => { params = params || {}; render(); });
document.addEventListener('pointerdown', sound.unlock);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  const changed = roll();
  if (changed || renderedDay !== todayKey()) render();
});

roll();
render();
greet();

if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('sw.js').then((reg) => {
    const offer = (w) => moments.banner('Update ready', 'Tap reload to get the new version', { icon: '↻', ms: 12000, action: { label: 'Reload', fn: () => w.postMessage('skipWaiting') } });
    if (reg.waiting && navigator.serviceWorker.controller) offer(reg.waiting);
    reg.addEventListener('updatefound', () => {
      const w = reg.installing;
      w?.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) offer(w); });
    });
  });
  let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (!reloaded) { reloaded = true; location.reload(); } });
}
