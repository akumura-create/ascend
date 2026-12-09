// Everything that doesn't fit in the tab bar.
import { h } from './dom.js';
import { header } from './forms.js';

const PAGES = [
  ['todo', '☑', 'To-Do'], ['notes', '✎', 'Notes'], ['reading', '❦', 'Library'], ['goals', '◎', 'Goals'],
  ['progress', '▲', 'Progress'], ['research', '⚗', 'Research'], ['settings', '⚙', 'Settings'],
];

export function render(root, ctx) {
  root.append(header('ASCEND', 'More'));
  root.append(h('div', { class: 'tiles' }, PAGES.map(([id, glyph, label]) =>
    h('button', { class: `tile t-${id}`, onClick: () => ctx.go(id) }, h('span', { class: 'glyph' }, glyph), h('b', {}, label)))));
}
