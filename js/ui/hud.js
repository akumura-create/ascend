// The "core": a ring of rotating arcs with the level in the middle. Used by the greeting and the dashboard.
import { h } from './dom.js';

const R = 66;
export const CORE_LEN = 2 * Math.PI * R;
let n = 0;

export const coreOffset = (fraction) => CORE_LEN * (1 - Math.max(0.03, Math.min(1, fraction || 0)));

export function core(fraction, big, small, { draw = false } = {}) {
  const id = `core${++n}`;
  const off = coreOffset(fraction);
  const svg = `<svg viewBox="0 0 200 200" aria-hidden="true"><defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#8b5cf6"/><stop offset="1" stop-color="#22d3ee"/></linearGradient></defs>
    <circle class="halo" cx="100" cy="100" r="98"/><circle class="ticks" cx="100" cy="100" r="91"/><circle class="seg" cx="100" cy="100" r="82"/><circle class="seg2" cx="100" cy="100" r="76"/>
    <circle class="track" cx="100" cy="100" r="${R}"/><circle class="val" cx="100" cy="100" r="${R}" stroke="url(#${id})" stroke-dasharray="${CORE_LEN}"
      ${draw ? `style="--off:${off};--len:${CORE_LEN}"` : `stroke-dashoffset="${off}"`}/></svg>`;
  const el = h('div', { class: 'core' });
  el.innerHTML = svg;
  el.append(h('div', { class: 'c' }, h('b', { class: 'num' }, big), h('span', {}, small)));
  return el;
}
