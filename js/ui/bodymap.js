// Front and back body diagrams with the worked muscles lit up.
import { h } from './dom.js';
import { FRONT, BACK } from '../core/body.js';
import { shade, MUSCLE_NAMES } from '../core/muscles.js';

function figure(parts, map, max, label) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', parts === BACK ? '0 -1 100 222' : '0 -1 100 202');
  s.setAttribute('role', 'img');
  s.setAttribute('aria-label', label);
  s.innerHTML = parts.flatMap(([muscle, polys]) => {
    const level = shade(map[muscle], max);
    return polys.map((p) => `<polygon points="${p}"${level ? ` class="l${level}"` : ''}><title>${MUSCLE_NAMES[muscle] || ''}</title></polygon>`);
  }).join('');
  return s;
}

export function bodyMap(map, { mini = false } = {}) {
  const max = Math.max(0, ...Object.values(map));
  const worked = Object.keys(map).map((k) => MUSCLE_NAMES[k]).filter(Boolean).join(', ') || 'nothing yet';
  return h('div', { class: `bodymap${mini ? ' mini' : ''}` },
    figure(FRONT, map, max, `Front of body. Worked: ${worked}`),
    figure(BACK, map, max, `Back of body. Worked: ${worked}`));
}
