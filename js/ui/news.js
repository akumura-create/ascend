// Daily Brief: the day's world news from Wikipedia, fetched once a day and kept for offline reading.
import { h, shortDate } from './dom.js';
import { header, section, empty } from './forms.js';
import { parseCurrentEvents, parseTopStories, groupByCategory } from '../core/news.js';
import { addDays } from '../core/dates.js';

const KEY = 'ascend.news';
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const STALE = 3 * 60 * 60 * 1000;
let pending = null;

export function cached() {
  try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; }
}

const getJson = async (url) => {
  const res = await fetch(url, { signal: AbortSignal.timeout?.(12000) });
  if (!res.ok) throw new Error(`News service answered ${res.status}`);
  return res.json();
};

async function dayEvents(key) {
  const [y, m, d] = key.split('-').map(Number);
  const page = `Portal:Current_events/${y}_${MONTHS[m - 1]}_${d}`;
  const data = await getJson(`https://en.wikipedia.org/w/api.php?action=parse&page=${page}&prop=wikitext&format=json&formatversion=2&origin=*`);
  return parseCurrentEvents(data.parse?.wikitext, key);
}

async function topStories(key) {
  const data = await getJson(`https://en.wikipedia.org/api/rest_v1/feed/featured/${key.replaceAll('-', '/')}`);
  return parseTopStories(data.news);
}

// The newest three days, newest first: today's page is thin until late in the day.
async function fetchBrief(today) {
  const days = [today, addDays(today, -1), addDays(today, -2)];
  const [top, ...events] = await Promise.allSettled([topStories(today), ...days.map(dayEvents)]);
  const brief = {
    day: today, at: Date.now(),
    top: top.status === 'fulfilled' ? top.value : [],
    items: events.flatMap((e) => (e.status === 'fulfilled' ? e.value : [])).slice(0, 60),
  };
  if (!brief.top.length && !brief.items.length) throw new Error('No news came back. Check your connection and try again.');
  try { localStorage.setItem(KEY, JSON.stringify(brief)); } catch { /* storage full: still show it */ }
  return brief;
}

export function loadBrief(today, force = false) {
  const have = cached();
  if (!force && have?.day === today && Date.now() - have.at < STALE) return Promise.resolve(have);
  pending = pending || fetchBrief(today).finally(() => { pending = null; });
  return pending.catch((e) => { if (have && !force) return have; throw e; });
}

const link = (url, cls, ...kids) => h('a', { class: cls, href: /^https?:\/\//i.test(url) ? url : '#', target: '_blank', rel: 'noopener noreferrer' }, ...kids);

// Three headlines for the dashboard; fills itself in when the fetch lands.
export function briefCard(ctx) {
  const body = h('span', { class: 'brieftop' }, h('span', { class: 'sub' }, 'Fetching today’s headlines…'));
  const card = h('button', { class: 'card brieftop', onClick: () => ctx.go('brief') }, h('span', { class: 'eyebrow' }, 'Daily brief'), body);
  loadBrief(ctx.today).then((b) => {
    const lines = (b.top.length ? b.top : b.items).slice(0, 3);
    body.replaceChildren(...lines.map((s) => h('span', { class: 'line' }, h('span', {}, s.text.length > 130 ? `${s.text.slice(0, 127)}…` : s.text))));
  }, () => body.replaceChildren(h('span', { class: 'sub' }, 'Headlines load when you’re online. Tap to retry.')));
  return card;
}

export function render(root, ctx) {
  const list = h('div', { class: 'stack' }, h('div', { class: 'sub' }, 'Loading…'));
  const show = (b) => {
    const kids = [];
    if (b.top.length) kids.push(section('Top stories'), h('div', { class: 'group' }, b.top.map((s) => link(s.url, 'story top', s.text))));
    for (const [category, items] of groupByCategory(b.items)) {
      kids.push(section(category), h('div', { class: 'group' }, items.map((s) => link(s.url, 'story', s.text, h('span', { class: 'meta' }, [s.source, shortDate(s.day)].filter(Boolean).join(', '))))));
    }
    kids.push(h('div', { class: 'small' }, `From Wikipedia’s current events pages (CC BY-SA). Updated ${new Date(b.at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}.`));
    list.replaceChildren(...kids);
  };
  const run = (force) => loadBrief(ctx.today, force).then(show, (e) => list.replaceChildren(empty(e.message)));
  root.append(header('World news', 'Daily Brief'), h('button', { class: 'btn sm', style: { alignSelf: 'flex-start' }, onClick: () => { list.replaceChildren(h('div', { class: 'sub' }, 'Refreshing…')); run(true); } }, 'Refresh'), list);
  run(false);
}
