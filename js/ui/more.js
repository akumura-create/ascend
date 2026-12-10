// Everything that doesn't fit in the tab bar.
import { h, icon } from './dom.js';
import { header, section, assistantName } from './forms.js';

const GROUPS = [
  ['Daily', [['yukino', 'chat', null, '#7c6cf0'], ['brief', 'news', 'Daily Brief', '#e0653f'], ['reading', 'book', 'Reading Room', '#c98a2e'], ['music', 'note', 'Music', '#2fa765']]],
  ['Train and focus', [['bag', 'timer', 'Boxing Timer', '#d9485f'], ['cindy', 'train', 'Cindy Workout', '#d9485f'], ['focus', 'target', 'Focus', '#3b82d6']]],
  ['Plan and review', [['todo', 'todo', 'To-Do', '#3b82d6'], ['goals', 'flag', 'Goals & Skills', '#2fa765'], ['notes', 'pen', 'Notes', '#c98a2e'], ['reflect', 'moon', 'Daily Reflection', '#7c6cf0'], ['progress', 'progress', 'Progress', '#2a9d9a'], ['analytics', 'pie', 'Analytics', '#2a9d9a'], ['research', 'search', 'Research', '#6b7280']]],
  ['App', [['settings', 'gear', 'Settings', '#6b7280']]],
];

export function render(root, ctx) {
  root.append(header('ASCEND', 'More'));
  for (const [title, pages] of GROUPS) {
    root.append(section(title), h('div', { class: 'group menu' }, pages.map(([id, glyph, label, colour]) =>
      h('button', { class: 'item tap', onClick: () => ctx.go(id) }, h('span', { class: 'micon', style: { background: colour } }, icon(glyph)), h('span', { class: 'grow' }, label || assistantName(ctx.state)), icon('next')))));
  }
}
