// The big cinematic moments. Each returns a Promise that resolves when it ends or is tapped away.
import { h } from './dom.js';
import * as sound from './sound.js';

function overlay(el, ms) {
  return new Promise((resolve) => {
    let done = false;
    const end = () => {
      if (done) return; done = true;
      el.classList.add('out');
      setTimeout(() => { el.remove(); resolve(); }, 450);
    };
    el.addEventListener('click', end);
    document.body.append(el);
    if (ms) setTimeout(end, ms);
  });
}

export function banner(title, text = '', { icon = '★', red = false, ms = 3200, action } = {}) {
  return new Promise((resolve) => {
    const close = () => { el.classList.add('out'); setTimeout(() => { el.remove(); resolve(); }, 300); };
    const el = h('div', { class: 'banner', onClick: close },
      h('div', { class: 'ic' + (red ? ' r' : '') }, icon),
      h('div', {}, h('b', {}, title), text ? h('div', { class: 'sub' }, text) : null),
      action ? h('button', { onClick: (e) => { e.stopPropagation(); action.fn(); close(); } }, action.label) : null);
    document.body.append(el);
    setTimeout(close, ms);
  });
}

export function episodeCard({ episode, title, arc }) {
  return overlay(h('div', { class: 'moment' },
    h('div', { class: 'ep-num' }, `EPISODE ${episode}`),
    h('div', { class: 'ep-title' }, title),
    h('div', { class: 'brush' }),
    h('div', { class: 'ep-kanji' }, '鍛錬'),
    h('div', { class: 'ep-arc' }, `Arc ${arc.n} · ${arc.title}`)), 2200);
}

export function limitBreak(xp = 100) {
  sound.impact();
  const el = h('div', { class: 'moment shake' },
    h('div', { class: 'speedlines' }),
    h('div', { class: 'lb-flash' }),
    h('div', { class: 'lb-title' }, 'LIMIT BROKEN'),
    h('div', { class: 'lb-sub' }, `Every main lift beat last week · +${xp} XP`),
    h('div', { class: 'tapnote' }, 'Tap to continue'));
  return overlay(el, 4500);
}

export function levelUp(level) {
  sound.chime();
  return banner('Level up', `You reached level ${level}`, { icon: String(level) });
}

export function rankUp(rank, imgSrc, quote) {
  sound.rise();
  const el = h('div', { class: 'moment' },
    h('div', { class: 'rk-glow' }),
    h('img', { class: 'rk-img', src: imgSrc, alt: `Rank ${rank} warrior` }),
    h('div', { class: 'rk-label' }, 'NEW RANK'),
    h('div', { class: 'rk-rank' + (rank === 'S' ? ' red' : '') }, rank),
    quote ? h('div', { class: 'rk-quote' }, `“${quote.text}” — ${quote.by}`) : null,
    h('div', { class: 'tapnote' }, 'Tap to continue'));
  return overlay(el, 9000);
}

export function shadowDefeated(liftName) {
  sound.impact();
  return banner('Shadow defeated', `${liftName}: you passed yourself from 4 weeks ago`, { icon: '影', red: true, ms: 4000 });
}
