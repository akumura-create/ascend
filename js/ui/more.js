// Everything that doesn't fit in the tab bar.
import { h } from './dom.js';
import { header, assistantName } from './forms.js';

const PAGES = [
  ['yukino', '✦', null], ['brief', '◈', 'Daily Brief'], ['music', '♫', 'Music'], ['notes', '✎', 'Notes'], ['reading', '❦', 'Reading Room'], ['bag', '◍', 'Boxing Timer'],
  ['analytics', '▤', 'Analytics'], ['reflect', '◐', 'Daily Reflection'], ['focus', '◉', 'Focus'], ['goals', '◎', 'Goals & Skills'],
  ['todo', '☑', 'To-Do'], ['progress', '▲', 'Progress'], ['research', '⚗', 'Research'], ['settings', '⚙', 'Settings'],
];

export function render(root, ctx) {
  root.append(header('ASCEND', 'More'));
  root.append(h('div', { class: 'tiles' }, PAGES.map(([id, glyph, label]) =>
    h('button', { class: `tile t-${id}`, onClick: () => ctx.go(id) }, h('span', { class: 'glyph' }, glyph), h('b', {}, label || assistantName(ctx.state))))));
}
