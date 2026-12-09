// Notes: quick capture, search, pin.
import { h, uid, shortDate } from './dom.js';
import { formSheet, header, stack } from './forms.js';

let query = '';

export function editNote(ctx, note = null) {
  const title = h('input', { class: 'input', placeholder: 'Title', value: note?.title || '', maxlength: 80 });
  const body = h('textarea', { class: 'input area', placeholder: 'Write…', rows: 10 });
  body.value = note?.body || '';
  const pin = h('input', { type: 'checkbox' });
  pin.checked = !!note?.pinned;
  formSheet(note ? 'Edit note' : 'New note', stack(title, body, h('label', { class: 'row sub' }, pin, 'Pin to top')), {
    onSave: () => {
      if (!title.value.trim() && !body.value.trim()) return undefined;
      const next = { id: note?.id || uid(), title: title.value.trim() || body.value.trim().split('\n')[0].slice(0, 40), body: body.value, pinned: pin.checked, updated: ctx.today };
      ctx.update((s) => { s.notes = [...s.notes.filter((n) => n.id !== next.id), next]; });
      return undefined;
    },
    onDelete: note ? () => ctx.update((s) => { s.notes = s.notes.filter((n) => n.id !== note.id); }) : null,
  });
}

export function render(root, ctx) {
  const list = h('div', { class: 'stack' });
  const draw = () => {
    const q = query.toLowerCase();
    // Newest edits are appended last, so reverse first and then float pinned notes.
    const notes = ctx.state.notes.filter((n) => !q || `${n.title}\n${n.body}`.toLowerCase().includes(q)).reverse().sort((a, b) => Number(b.pinned) - Number(a.pinned));
    list.replaceChildren(...(notes.length ? notes.map((n) => h('button', { class: 'card note', onClick: () => editNote(ctx, n) },
      h('b', {}, n.pinned ? `📌 ${n.title}` : n.title),
      h('span', { class: 'sub clamp' }, n.body),
      h('span', { class: 'small' }, shortDate(n.updated)))) : [h('div', { class: 'card sub' }, q ? 'No note matches that.' : 'Nothing written yet. Thoughts you do not write down are thoughts you lose.')]));
  };
  const search = h('input', { class: 'input', type: 'search', placeholder: 'Search notes', value: query });
  search.addEventListener('input', () => { query = search.value; draw(); });
  root.append(header(`${ctx.state.notes.length} saved`, 'Notes'), search,
    h('button', { class: 'addrow', onClick: () => editNote(ctx) }, h('span', { class: 'plus' }, '+'), 'New Note'), list);
  draw();
}
