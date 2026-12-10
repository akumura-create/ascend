// Opening greeting, as a system boot: grid and scan line, status lines from real data, the core spinning up, then the name.
import { h } from './dom.js';
import { core } from './hud.js';
import * as sound from './sound.js';

export function greetingFor(hour) {
  if (hour < 5) return 'Still up,';
  if (hour < 12) return 'Good morning,';
  if (hour < 18) return 'Good afternoon,';
  return 'Good evening,';
}

export function playGreeting({ name, level, levelFraction, quote, lines = [], weather = null }) {
  return new Promise((resolve) => {
    const letters = [...name].map((ch, i) => h('span', { style: { animationDelay: `${2.1 + i * 0.09}s` } }, ch === ' ' ? ' ' : ch));
    const el = h('div', { class: 'greet', role: 'button', 'aria-label': 'Skip greeting' },
      h('div', { class: 'grid' }),
      h('div', { class: 'scan' }),
      h('div', { class: 'glow' }),
      h('div', { class: 'log' }, ['Ascend system online', ...lines].map((t, i) => h('div', { style: { animationDelay: `${0.25 + i * 0.32}s` } }, t))),
      core(levelFraction, level, 'level', { draw: true }),
      h('div', { class: 'hello' }, greetingFor(new Date().getHours())),
      h('div', { class: 'name' }, letters),
      h('div', { class: 'line' }),
      weather ? h('div', { class: 'gwx' }, h('b', {}, weather.head), h('span', {}, weather.wear)) : null,
      h('div', { class: 'gq' }, `“${quote.text}”`, h('i', {}, quote.by)));
    let done = false;
    const end = () => {
      if (done) return; done = true;
      el.classList.add('out');
      setTimeout(() => { el.remove(); resolve(); }, 650);
    };
    el.addEventListener('click', () => { sound.unlock(); end(); });
    document.body.append(el);
    setTimeout(end, weather ? 7500 : 5800);
  });
}
