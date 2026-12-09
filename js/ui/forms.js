// Small shared form pieces used across screens.
import { h, sheet } from './dom.js';

export const field = (label, input) => h('label', { class: 'field' }, h('span', { class: 'sub' }, label), input);

export const stack = (...kids) => h('div', { class: 'stack' }, ...kids);

export const input = (value = '', attrs = {}) => h('input', { class: 'input', ...attrs, value: value ?? '' });

export function area(value = '', attrs = {}) {
  const el = h('textarea', { class: 'input area', rows: 3, ...attrs });
  el.value = value || '';
  return el;
}

// options: values, or [value, label] pairs.
export function select(options, value) {
  const el = h('select', { class: 'input' }, options.map((o) => (Array.isArray(o) ? h('option', { value: o[0] }, o[1]) : h('option', { value: o }, o))));
  if (value != null) el.value = value;
  return el;
}

export function check(label, on) {
  const box = h('input', { type: 'checkbox' });
  box.checked = !!on;
  return { el: h('label', { class: 'row sub' }, box, label), box };
}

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

export const section = (title, extra = null) => h('div', { class: 'sechead' }, h('h3', {}, title), extra);

export const tabs = (options, value, onPick) => h('div', { class: 'chips' }, options.map(([v, label]) =>
  h('button', { class: 'btn sm' + (v === value ? ' primary' : ''), type: 'button', onClick: () => onPick(v) }, label)));

export const empty = (text) => h('div', { class: 'card sub' }, text);

export const addRow = (label, onClick) => h('button', { class: 'addrow', type: 'button', onClick }, h('span', { class: 'plus' }, '+'), label);

export const nowMin = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };

export const assistantName = (state) => state.prefs?.assistantName || 'Yukino';
