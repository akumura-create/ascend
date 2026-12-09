// To-Do: personal tasks with optional due dates. Overdue first. Each done task is +5 XP.
import { h, sheet, uid, longPress, shortDate, DAY_NAMES } from './dom.js';
import { daysBetween, weekdayIndex } from '../core/dates.js';

let adding = false;

export function dueLabel(due, today) {
  if (!due) return '';
  const d = daysBetween(today, due);
  if (d < 0) return 'Overdue';
  if (d === 0) return 'Today';
  if (d === 1) return 'Tomorrow';
  if (d < 7) return DAY_NAMES[weekdayIndex(due)];
  return shortDate(due);
}

export function sortOpen(todos) {
  return todos.filter((t) => !t.done).sort((a, b) => {
    if (a.due && b.due) return a.due < b.due ? -1 : a.due > b.due ? 1 : 0;
    if (a.due) return -1;
    if (b.due) return 1;
    return 0;
  });
}

export function render(root, ctx) {
  const { state, today } = ctx;
  const open = sortOpen(state.todos);
  const done = state.todos.filter((t) => t.done).sort((a, b) => ((a.doneKey || '') < (b.doneKey || '') ? 1 : -1)).slice(0, 10);

  root.append(h('div', {}, h('div', { class: 'eyebrow' }, `${open.length} open`), h('div', { class: 'title' }, 'To-Do')));

  const toggle = (t) => ctx.update((s) => {
    const x = s.todos.find((y) => y.id === t.id);
    x.done = !x.done; x.doneKey = x.done ? today : null;
  });
  const remove = (t) => {
    const before = ctx.state.todos;
    ctx.update((s) => { s.todos = s.todos.filter((y) => y.id !== t.id); });
    ctx.moment('banner', 'Task deleted', t.title, { icon: '✕', ms: 4000, action: { label: 'Undo', fn: () => ctx.update((s) => { s.todos = before; }) } });
  };

  const edit = (t) => {
    const title = h('input', { class: 'input', value: t.title, maxlength: 120, enterkeyhint: 'done' });
    const due = h('input', { class: 'input', type: 'date', value: t.due || '' });
    const save = () => {
      const v = title.value.trim();
      if (!v) { title.focus(); return; }
      close();
      ctx.update((s) => { const x = s.todos.find((y) => y.id === t.id); x.title = v; x.due = due.value || null; });
    };
    title.addEventListener('keydown', (e) => { if (e.key === 'Enter') save(); });
    const close = sheet('Edit task', h('div', { style: { display: 'flex', flexDirection: 'column', gap: '12px' } }, title,
      h('div', { class: 'row' }, h('span', { class: 'sub', style: { minWidth: '64px' } }, 'Due date'), due),
      h('button', { class: 'btn primary block', type: 'button', onClick: save }, 'Save'),
      h('button', { class: 'btn danger block', type: 'button', onClick: () => { close(); remove(t); } }, 'Delete task')));
  };

  const row = (t) => {
    const label = dueLabel(t.due, today);
    const over = !t.done && t.due && t.due < today;
    const chk = h('button', { class: 'chk' + (t.done ? ' on' : '') + (over ? ' r' : ''), 'aria-label': t.done ? 'Mark not done' : 'Mark done', onClick: (e) => { e.stopPropagation(); toggle(t); } });
    const el = h('div', { class: 'item swipe' + (t.done ? ' done' : '') }, chk,
      h('span', {}, h('span', { class: 't' }, t.title), label && !t.done ? h('span', { class: 'meta' + (over ? ' red' : '') }, label) : null));
    const wasLong = longPress(el, () => remove(t));
    let x0 = null, moved = false;
    el.addEventListener('click', () => { if (!wasLong() && !moved) edit(t); });
    el.addEventListener('pointerdown', (e) => { x0 = e.clientX; moved = false; });
    el.addEventListener('pointermove', (e) => { if (x0 !== null && Math.abs(e.clientX - x0) > 10) moved = true; if (x0 !== null && e.clientX - x0 < -10) el.style.transform = `translateX(${Math.max(-90, e.clientX - x0)}px)`; });
    el.addEventListener('pointerup', (e) => { if (x0 !== null && e.clientX - x0 < -80) remove(t); else el.style.transform = ''; x0 = null; });
    el.addEventListener('pointercancel', () => { el.style.transform = ''; x0 = null; });
    return el;
  };

  if (open.length) root.append(h('div', { class: 'group' }, open.map(row)));
  else root.append(h('div', { class: 'card sub' }, 'Nothing open. Add something worth doing.'));

  if (adding) {
    const title = h('input', { class: 'input', placeholder: 'New task', enterkeyhint: 'done' });
    const due = h('input', { class: 'input', type: 'date' });
    const save = () => {
      const v = title.value.trim();
      if (!v) { adding = false; ctx.render(); return; }
      adding = false;
      ctx.update((s) => { s.todos.push({ id: uid(), title: v, due: due.value || null, done: false, doneKey: null }); });
    };
    title.addEventListener('keydown', (e) => { if (e.key === 'Enter') save(); });
    root.append(h('div', { class: 'card', style: { display: 'flex', flexDirection: 'column', gap: '10px' } }, title,
      h('div', { class: 'row' }, h('span', { class: 'sub', style: { minWidth: '64px' } }, 'Due date'), due),
      h('div', { class: 'row' }, h('button', { class: 'btn', style: { flex: 1 }, onClick: () => { adding = false; ctx.render(); } }, 'Cancel'), h('button', { class: 'btn primary', style: { flex: 1 }, onClick: save }, 'Add'))));
    setTimeout(() => title.focus(), 30);
  } else {
    root.append(h('button', { class: 'addrow', onClick: () => { adding = true; ctx.render(); } }, h('span', { class: 'plus' }, '+'), 'New Task'));
  }

  if (done.length) {
    root.append(h('div', { class: 'sechead' }, h('h3', { style: { fontSize: '15px', color: 'var(--dim)' } }, 'Completed')));
    root.append(h('div', { class: 'group' }, done.map(row)));
  }
  root.append(h('div', { class: 'small', style: { textAlign: 'center' } }, 'Tap to edit · swipe left or hold to delete · +5 XP per task'));
}
