// Small shared form pieces: a field sheet used by schedule, library, goals and quests.
import { h, sheet } from './dom.js';

export const field = (label, input) => h('label', { class: 'field' }, h('span', { class: 'sub' }, label), input);

export const stack = (...kids) => h('div', { class: 'stack' }, ...kids);

// Opens a sheet with `body`, a save button and (optionally) a delete button that asks twice.
// `onSave` returns false to keep the sheet open.
export function formSheet(title, body, { onSave, onDelete, saveLabel = 'Save', deleteLabel = 'Delete' }) {
  let close;
  let armed = false;
  const del = onDelete ? h('button', { class: 'btn danger block', type: 'button', onClick: () => {
    if (!armed) { armed = true; del.textContent = 'Tap again to confirm'; return; }
    close(); onDelete();
  } }, deleteLabel) : null;
  const save = () => { if (onSave() !== false) close(); };
  const form = h('form', { class: 'stack', onSubmit: (e) => { e.preventDefault(); save(); } }, body,
    h('button', { class: 'btn primary block', type: 'submit' }, saveLabel), del);
  close = sheet(title, form);
  return close;
}

export const header = (eyebrow, title, action = null) => h('div', { class: 'head' },
  h('div', {}, h('div', { class: 'eyebrow' }, eyebrow), h('div', { class: 'title' }, title)), action);

export const nowMin = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };
