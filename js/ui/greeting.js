// Opening greeting: level ring draws, "Good evening, Reon", red line, quote of the day.
import { h } from './dom.js';
import * as sound from './sound.js';

export function greetingFor(hour) {
  if (hour < 5) return 'Still up,';
  if (hour < 12) return 'Good morning,';
  if (hour < 18) return 'Good afternoon,';
  return 'Good evening,';
}

export function playGreeting({ name, level, levelFraction, quote }) {
  return new Promise((resolve) => {
    const r = 72, c = 2 * Math.PI * r;
    const off = c * (1 - Math.max(0.04, levelFraction));
    const ringSvg = `<svg viewBox="0 0 150 150"><circle cx="75" cy="75" r="${r}" stroke="#1c1c20"/><circle class="fg" cx="75" cy="75" r="${r}"
      stroke-dasharray="${c}" stroke-dashoffset="${c}" style="--off:${off}"/></svg>`;
    const letters = [...name].map((ch, i) => h('span', { style: { animationDelay: `${2.1 + i * 0.12}s` } }, ch));
    const el = h('div', { class: 'greet' },
      h('div', { class: 'glow' }),
      h('div', { class: 'gring', html: ringSvg }, h('div', { class: 'glvl' }, h('small', {}, 'LEVEL'), h('b', { class: 'num' }, level))),
      h('div', { class: 'hello' }, greetingFor(new Date().getHours())),
      h('div', { class: 'name' }, letters),
      h('div', { class: 'line' }),
      h('div', { class: 'gq' }, `“${quote.text}”`, h('i', {}, `— ${quote.by}`)));
    let done = false;
    const end = () => {
      if (done) return; done = true;
      el.classList.add('out');
      setTimeout(() => { el.remove(); resolve(); }, 650);
    };
    el.addEventListener('click', () => { sound.unlock(); end(); });
    document.body.append(el);
    setTimeout(end, 5600);
  });
}
