// Barbell loading: tap plates onto the bar instead of typing a weight.
import { h, sheet } from './dom.js';
import { PLATES, BAR_LB, MAX_PER_SIDE, platesPerSide, platesBelow, weightFromPlates } from '../core/progression.js';

// [diameter px, thickness px, colour] per plate, roughly like real bumper colours.
export const LOOK = {
  45: [92, 15, '#3b82f6'], 35: [80, 13, '#eab308'], 25: [66, 11, '#22c55e'],
  10: [52, 9, '#e5e7eb'], 5: [42, 8, '#a78bfa'], 2.5: [34, 7, '#fb7185'],
};

const disc = (p, scale = 1) => {
  const [d, t, c] = LOOK[p];
  return h('i', { class: 'plate', style: { height: `${d * scale}px`, width: `${t * scale}px`, background: c } });
};

const sideLabel = (side) => (side.length ? side.join(' · ') : 'Empty bar');

// A tappable weight field: shows the total and the plates, opens the plate picker on tap.
export function plateField(initial, { disabled = false } = {}) {
  let value = initial > 0 ? Number(initial) : null;
  const btn = h('button', { class: 'platebtn', type: 'button', disabled });
  const paint = () => {
    const side = value == null ? [] : (platesPerSide(value) ?? platesBelow(value));
    btn.replaceChildren(...(value == null ? [h('span', { class: 'ph' }, 'Pick plates')]
      : [h('b', { class: 'num' }, value, h('em', {}, ' lb')), h('span', { class: 'mini' }, side.slice(0, 5).map((p) => disc(p, 0.28)))]));
  };
  const open = () => {
    let side = value == null ? [] : (platesPerSide(value) ?? platesBelow(value));
    const body = h('div', { class: 'platesheet' });
    let close;
    const draw = () => {
      side = [...side].sort((a, b) => b - a);
      const total = weightFromPlates(side);
      body.replaceChildren(
        h('div', { class: 'loaded' },
          h('div', { class: 'bar' }, h('span', { class: 'collar' }), side.map((p) => disc(p)), h('span', { class: 'tip' })),
          h('div', { class: 'total num' }, total, h('em', {}, ' lb')),
          h('div', { class: 'sub' }, `${BAR_LB} lb bar · per side: ${sideLabel(side)}`)),
        h('div', { class: 'small', style: { textAlign: 'center' } }, 'Tap a plate to add it to each side'),
        h('div', { class: 'tray' }, PLATES.map((p) => h('button', {
          type: 'button', class: 'tp', style: { '--c': LOOK[p][2] }, disabled: side.length >= MAX_PER_SIDE,
          onClick: () => { side.push(p); draw(); },
        }, h('b', {}, p)))),
        h('div', { class: 'row' },
          h('button', { class: 'btn', style: { flex: 1 }, type: 'button', disabled: !side.length, onClick: () => { side.pop(); draw(); } }, 'Undo last'),
          h('button', { class: 'btn', style: { flex: 1 }, type: 'button', disabled: !side.length, onClick: () => { side = []; draw(); } }, 'Empty bar')),
        h('button', { class: 'btn primary block', type: 'button', onClick: () => { value = total; paint(); close(); } }, `Use ${total} lb`));
    };
    close = sheet('Load the bar', body);
    draw();
  };
  btn.addEventListener('click', open);
  paint();
  return { el: btn, get value() { return value == null ? '' : String(value); }, focus: open };
}
