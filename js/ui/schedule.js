// Today's Schedule: the daily command centre. Your events plus a suggested day around them; all editable.
import { h, uid, longDate, DAY_NAMES } from './dom.js';
import { layout, moveBlock, placeTask, unplacedTasks, snap } from '../core/calendar.js';
import { formSheet, field, input, area, select, stack, header, section, addRow, nowMin } from './forms.js';
import { buildDay, dayStatus, clock, toHHMM, EVENT_CATEGORIES } from '../core/schedule.js';
import { addDays, weekdayIndex, parseKey } from '../core/dates.js';

let offset = 0;

// block: existing user event, or a seed for a new one. `replaces`: the suggested id being edited.
function editBlock(ctx, key, block = {}, { replaces } = {}) {
  const existing = block.id && !replaces;
  const title = input(block.title, { placeholder: 'e.g. Work', maxlength: 60 });
  const start = input(block.start || '09:00', { type: 'time', required: true });
  const end = input(block.end || '17:00', { type: 'time', required: true });
  const cat = select(EVENT_CATEGORIES, block.category || (/work/i.test(block.title || '') ? 'Work' : 'Personal'));
  const desc = area(block.desc, { rows: 2, placeholder: 'Description (optional)' });
  const remind = select([['', 'No reminder'], ['0', 'At start'], ['5', '5 minutes before'], ['15', '15 minutes before'], ['60', '1 hour before']], block.remind ?? '');
  const days = new Set(block.days || []);
  const dayRow = h('div', { class: 'days' }, DAY_NAMES.map((n, i) => {
    const b = h('button', { type: 'button', class: 'daybtn' + (days.has(i) ? ' on' : ''), 'aria-label': n, onClick: () => { if (days.has(i)) days.delete(i); else days.add(i); b.classList.toggle('on'); } }, n[0]);
    return b;
  }));
  const err = h('div', { class: 'sub red' });
  formSheet(existing ? 'Edit event' : 'Add to schedule', stack(
    field('What', title), h('div', { class: 'row' }, field('From', start), field('To', end)),
    field('Category', cat), desc, field('Reminder', remind),
    h('div', {}, h('div', { class: 'sub' }, 'Repeat weekly on (none = this day only)'), dayRow), err), {
    onSave: () => {
      if (!title.value.trim() || !start.value || !end.value || start.value === end.value) { err.textContent = 'Give it a name and two different times.'; return false; }
      const next = { id: existing ? block.id : uid(), ...(block.taskId ? { taskId: block.taskId } : {}), title: title.value.trim(), start: start.value, end: end.value, category: cat.value, desc: desc.value.trim(), remind: remind.value === '' ? null : Number(remind.value), ...(days.size ? { days: [...days].sort() } : { date: block.date || key }) };
      ctx.update((s) => {
        const i = s.blocks.findIndex((b) => b.id === next.id);
        if (i >= 0) s.blocks[i] = next; else s.blocks.push(next);
        if (replaces) s.days[key] = { ...(s.days[key] || {}), skip: [...new Set([...(s.days[key]?.skip || []), replaces])] };
      });
      return true;
    },
    onDelete: existing || replaces ? () => ctx.update((s) => {
      if (replaces) s.days[key] = { ...(s.days[key] || {}), skip: [...(s.days[key]?.skip || []), replaces] };
      else s.blocks = s.blocks.filter((b) => b.id !== block.id);
    }) : null,
    deleteLabel: replaces ? 'Remove for this day' : block.days ? 'Delete every week' : 'Delete',
  });
}

const dur = (m) => (m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m} min`);

const PX = 1.25; // pixels per minute
const MIN_H = 30;
const time = (min) => clock(toHHMM(min));
let dragging = false;

// Drag with one finger from a grip or task chip. `onDrop` gets { start } (minutes) or { day } (offset).
function startDrag(e, { source, cal, base, grab, onDrop, onTap }) {
  if (e.button > 0) return;
  e.preventDefault();
  const handle = e.currentTarget;
  handle.setPointerCapture?.(e.pointerId);
  const from = { x: e.clientX, y: e.clientY };
  const box = source.getBoundingClientRect();
  const off = { x: e.clientX - box.left, y: grab ?? Math.min(e.clientY - box.top, box.height / 2) };
  let ghost = null, line = null, target = null, x = from.x, y = from.y, raf = 0;

  const lift = () => {
    dragging = true;
    ghost = source.cloneNode(true);
    ghost.classList.add('ghost');
    Object.assign(ghost.style, { position: 'fixed', width: `${box.width}px`, height: `${box.height}px`, margin: 0, zIndex: 50 });
    document.body.append(ghost);
    source.classList.add('lifted');
    line = h('div', { class: 'drop' }, h('span', {}));
    cal.append(line);
    navigator.vibrate?.(15);
    const scroll = () => {
      const edge = y < 90 ? -9 : y > window.innerHeight - 130 ? 9 : 0;
      if (edge) { window.scrollBy(0, edge); place(); }
      raf = requestAnimationFrame(scroll);
    };
    raf = requestAnimationFrame(scroll);
  };

  const place = () => {
    ghost.style.left = `${x - off.x}px`;
    ghost.style.top = `${y - off.y}px`;
    document.querySelectorAll('.weekdays button').forEach((b) => b.classList.remove('over'));
    const day = document.elementFromPoint(x, y)?.closest('.weekdays button');
    const rect = cal.getBoundingClientRect();
    if (day) { day.classList.add('over'); target = { day: Number(day.dataset.offset) }; line.style.display = 'none'; return; }
    if (y < rect.top - 20 || y > rect.bottom + 20) { target = null; line.style.display = 'none'; return; }
    const start = snap(base + (y - off.y - rect.top) / PX);
    target = { start };
    line.style.display = '';
    line.style.top = `${(start - base) * PX}px`;
    line.firstChild.textContent = time(start);
  };

  const move = (ev) => {
    x = ev.clientX; y = ev.clientY;
    if (!ghost) { if (Math.hypot(x - from.x, y - from.y) < 6) return; lift(); }
    place();
  };
  const finish = (ok) => {
    handle.removeEventListener('pointermove', move);
    handle.removeEventListener('pointerup', up);
    handle.removeEventListener('pointercancel', cancel);
    cancelAnimationFrame(raf);
    const moved = !!ghost;
    ghost?.remove(); line?.remove(); source.classList.remove('lifted');
    document.querySelectorAll('.weekdays button').forEach((b) => b.classList.remove('over'));
    dragging = false;
    if (!ok) return;
    if (!moved) onTap?.(); else if (target) onDrop(target);
  };
  const up = () => finish(true);
  const cancel = () => finish(false);
  handle.addEventListener('pointermove', move);
  handle.addEventListener('pointerup', up);
  handle.addEventListener('pointercancel', cancel);
}

function pickTime(ctx, key, todo) {
  const at = input(toHHMM(snap(Math.max(nowMin() + 30, 9 * 60))), { type: 'time', required: true });
  formSheet(todo.title, field('Start time', at), { saveLabel: 'Put it on the calendar', onSave: () => {
    if (!at.value) return false;
    const [hh, mm] = at.value.split(':').map(Number);
    ctx.update((s) => { placeTask(s, key, todo, hh * 60 + mm, uid()); });
    return true;
  } });
}

function newTask(ctx, key) {
  const title = input('', { placeholder: 'What needs doing?', maxlength: 120 });
  formSheet('New task', field('Task', title), { onSave: () => {
    if (!title.value.trim()) { title.focus(); return false; }
    ctx.update((s) => { s.todos.push({ id: uid(), title: title.value.trim(), due: key, done: false }); });
    return true;
  } });
}

export function render(root, ctx) {
  const key = addDays(ctx.today, offset);
  const plan = buildDay(ctx.state, key);
  const isToday = offset === 0;
  const now = nowMin();
  const st = dayStatus(plan, now);

  root.append(header(longDate(key, weekdayIndex(key)), 'Schedule'));
  root.append(h('div', { class: 'weekdays' }, Array.from({ length: 7 }, (_, i) => {
    const k = addDays(ctx.today, i);
    const busy = ctx.state.blocks.some((b) => b.date === k);
    return h('button', { class: i === offset ? 'on' : '', 'data-offset': i, onClick: () => { offset = i; ctx.render(); } },
      DAY_NAMES[weekdayIndex(k)].slice(0, 3), h('b', { class: 'num' }, parseKey(k).getDate()), h('i', { class: busy ? 'on' : '' }));
  })));

  if (isToday) {
    root.append(h('div', { class: 'card stack' },
      h('div', { class: 'row' }, h('span', { class: 'grow' }, h('span', { class: 'eyebrow' }, 'Now'), h('b', { class: 'block' }, st.current?.title || 'Open time')), st.left != null ? h('span', { class: 'pill red' }, `${dur(st.left)} left`) : null),
      h('div', { class: 'sub' }, st.next ? `Next: ${st.next.title} at ${time(st.next.start)}` : 'Nothing else today.'),
      h('div', { class: 'pbar' }, h('i', { style: { width: `${st.pct}%` } }))));
  }
  const notes = [];
  if (plan.busyHours >= 10) notes.push(`${plan.busyHours} h committed. Protect sleep and cut something optional.`);
  if (plan.dropped.length) notes.push(`No room for: ${plan.dropped.join(', ')}.`);
  if (notes.length) root.append(h('div', { class: 'badge' }, notes.join(' ')));

  const items = plan.items.filter((b) => b.id !== 'auto:sleep');
  const base = Math.floor(Math.min(plan.wake, ...items.map((b) => b.start)) / 60) * 60;
  const last = Math.ceil(Math.max(plan.bed, ...items.map((b) => b.end)) / 60) * 60;
  const cal = h('div', { class: 'cal', style: { height: `${(last - base) * PX + 8}px` } });

  // Tasks waiting for a time.
  const tray = unplacedTasks(ctx.state, key).sort((a, b) => ((a.due || '9') < (b.due || '9') ? -1 : 1)).slice(0, 12);
  root.append(section('Tasks', h('button', { class: 'btn sm', onClick: () => newTask(ctx, key) }, 'New task')));
  root.append(tray.length ? h('div', { class: 'tray' }, tray.map((t) => {
    const chip = h('div', { class: 'chip', role: 'button', tabindex: 0 }, h('span', {}, t.title));
    chip.addEventListener('pointerdown', (e) => startDrag(e, { source: chip, cal, base, grab: 12, onTap: () => pickTime(ctx, key, t), onDrop: (to) => {
      if (to.day != null) ctx.update((s) => { const x = s.todos.find((y) => y.id === t.id); x.due = addDays(ctx.today, to.day); });
      else ctx.update((s) => { placeTask(s, key, t, to.start, uid()); });
    } }));
    chip.addEventListener('keydown', (e) => { if (e.key === 'Enter') pickTime(ctx, key, t); });
    return chip;
  })) : h('div', { class: 'sub' }, 'Every open task has a time. Add one and drag it onto the day.'));

  root.append(h('div', { class: 'sub' }, 'Drag by the dots to change a time, or onto a day above to move it. Tap to edit.'));

  for (let m = base; m <= last; m += 60) cal.append(h('div', { class: 'hour', style: { top: `${(m - base) * PX}px` } }, h('span', {}, time(m).replace(':00', ''))));

  const toggle = (b, raw) => ctx.update((s) => {
    const set = new Set(s.days[key]?.doneBlocks || []);
    const was = set.has(b.id);
    if (was) set.delete(b.id); else set.add(b.id);
    s.days[key] = { ...(s.days[key] || {}), doneBlocks: [...set] };
    const todo = raw?.taskId && s.todos.find((t) => t.id === raw.taskId);
    if (todo) { todo.done = !was; todo.doneKey = was ? null : ctx.today; }
  });

  for (const { item: b, col, cols } of layout(items, MIN_H / PX)) {
    const raw = b.auto ? null : ctx.state.blocks.find((x) => x.id === b.id);
    const open = () => {
      if (b.auto) editBlock(ctx, key, { id: b.id, title: b.title, category: b.category, start: toHHMM(b.start), end: toHHMM(b.end) }, { replaces: b.id });
      else editBlock(ctx, key, raw);
    };
    const live = isToday && st.current?.id === b.id;
    const el = h('div', {
      class: `ev${(b.end - b.start) >= 50 ? ' tall' : ''}${b.auto ? ' auto' : ''}${live ? ' live' : ''}${isToday && now >= b.end ? ' past' : ''}${b.done ? ' done' : ''}`,
      style: { top: `${(b.start - base) * PX}px`, height: `${Math.max(MIN_H, (b.end - b.start) * PX) - 2}px`, left: `${(col / cols) * 100}%`, width: `calc(${100 / cols}% - 3px)` },
    });
    el.addEventListener('click', (e) => e.stopPropagation());
    const grip = h('span', { class: 'grip', 'aria-label': `Drag ${b.title}` });
    grip.addEventListener('pointerdown', (e) => startDrag(e, { source: el, cal, base, grab: e.clientY - el.getBoundingClientRect().top, onDrop: (to) => {
      const toKey = to.day != null ? addDays(ctx.today, to.day) : key;
      if (to.day != null && toKey === key) return;
      ctx.update((s) => { moveBlock(s, key, b, to.start ?? b.start, toKey, uid()); });
      if (raw && !raw.date) ctx.moment('banner', 'Moved for this day only', b.title, { icon: '✓', ms: 2500 });
    } }));
    el.append(
      h('button', { class: 'what', onClick: open }, h('b', {}, b.title), (b.end - b.start) * PX >= 40 ? h('small', {}, `${time(b.start)} to ${time(b.end)}${b.auto ? ', suggested' : ''}`) : null),
      b.done || key <= ctx.today ? h('button', { class: 'tick', 'aria-label': `Mark ${b.title} done`, onClick: () => toggle(b, raw) }, h('span', { class: 'chk' + (b.done ? ' on' : '') })) : null,
      grip);
    cal.append(el);
  }
  if (isToday && now >= base && now <= last) cal.append(h('div', { class: 'nowline', style: { top: `${(now - base) * PX}px` } }));
  cal.addEventListener('click', (e) => {
    const start = snap(base + (e.clientY - cal.getBoundingClientRect().top) / PX - 15);
    editBlock(ctx, key, { start: toHHMM(start), end: toHHMM(start + 60) });
  });
  root.append(cal);

  root.append(addRow('Add event', () => editBlock(ctx, key)),
    h('div', { class: 'sub' }, `Aim: asleep ${time(plan.bed)}, up ${time(plan.wake)}. Change bedtime and training time in Settings.`));
  if (ctx.state.days[key]?.skip?.length) root.append(h('button', { class: 'btn block', onClick: () => ctx.update((s) => { delete s.days[key].skip; }) }, 'Restore removed items'));

  if (!isToday) return undefined;
  const iv = setInterval(() => { if (!dragging && !document.querySelector('.scrim')) ctx.render(); }, 60000);
  return () => clearInterval(iv);
}
