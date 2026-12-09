// Today's Schedule: the daily command centre. Your events plus a suggested day around them; all editable.
import { h, uid, longDate, DAY_NAMES } from './dom.js';
import { formSheet, field, input, area, select, check, stack, header, tabs, addRow, nowMin } from './forms.js';
import { buildDay, dayStatus, clock, toHHMM, EVENT_CATEGORIES } from '../core/schedule.js';
import { addDays, weekdayIndex } from '../core/dates.js';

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
      const next = { id: existing ? block.id : uid(), title: title.value.trim(), start: start.value, end: end.value, category: cat.value, desc: desc.value.trim(), remind: remind.value === '' ? null : Number(remind.value), ...(days.size ? { days: [...days].sort() } : { date: block.date || key }) };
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

export function render(root, ctx) {
  const key = addDays(ctx.today, offset);
  const plan = buildDay(ctx.state, key);
  const isToday = offset === 0;
  const now = nowMin();
  const st = dayStatus(plan, now);

  root.append(header(longDate(key, weekdayIndex(key)), isToday ? 'Today’s Schedule' : 'Schedule'),
    tabs([[0, 'Today'], [1, 'Tomorrow'], [2, '+2 days']], offset, (v) => { offset = v; ctx.render(); }));

  if (isToday) {
    root.append(h('div', { class: 'card stack' },
      h('div', { class: 'row' }, h('span', { class: 'grow' }, h('span', { class: 'eyebrow' }, 'Now'), h('b', { class: 'block' }, st.current?.title || 'Open time')), st.left != null ? h('span', { class: 'pill red' }, `${dur(st.left)} left`) : null),
      h('div', { class: 'sub' }, st.next ? `Next: ${st.next.title} at ${clock(toHHMM(st.next.start))}` : 'Nothing else today.'),
      h('div', { class: 'pbar' }, h('i', { style: { width: `${st.pct}%` } })),
      h('div', { class: 'small' }, `${st.pct}% of the waking day · ${st.completed} done · ${st.remaining} to go`)));
  }
  const notes = [];
  if (plan.busyHours >= 10) notes.push(`${plan.busyHours} h committed. Protect sleep and cut something optional.`);
  if (plan.dropped.length) notes.push(`No room for: ${plan.dropped.join(', ')}.`);
  const open = ctx.state.todos.filter((t) => !t.done && t.due && t.due <= key);
  if (open.length) notes.push(`Due: ${open.slice(0, 3).map((t) => t.title).join(', ')}.`);
  if (notes.length) root.append(h('div', { class: 'badge' }, notes.join(' ')));

  const toggle = (id) => ctx.update((s) => {
    const set = new Set(s.days[key]?.doneBlocks || []);
    if (set.has(id)) set.delete(id); else set.add(id);
    s.days[key] = { ...(s.days[key] || {}), doneBlocks: [...set] };
  });

  root.append(h('div', { class: 'timeline' }, plan.items.map((b) => {
    const live = isToday && st.current?.id === b.id;
    const past = isToday && now >= b.end;
    const raw = b.auto ? null : ctx.state.blocks.find((x) => x.id === b.id);
    const open2 = () => {
      if (b.id === 'auto:sleep') ctx.go('settings');
      else if (b.auto) editBlock(ctx, key, { id: b.id, title: b.title, category: b.category, start: toHHMM(b.start), end: toHHMM(b.end) }, { replaces: b.id });
      else editBlock(ctx, key, raw);
    };
    return h('div', { class: `slot${b.auto ? ' auto' : ''}${live ? ' live' : ''}${past ? ' past' : ''}${b.done ? ' done' : ''}` },
      h('span', { class: 'when num' }, clock(toHHMM(b.start)), h('small', {}, clock(toHHMM(b.end)))),
      h('button', { class: 'what', onClick: open2 }, h('b', {}, b.title), h('span', { class: 'meta' }, [b.category, live ? 'now' : b.auto ? 'suggested' : b.recurring ? 'weekly' : 'once', b.remind != null ? '⏰' : null].filter(Boolean).join(' · ')), b.desc ? h('span', { class: 'meta' }, b.desc) : null),
      b.id === 'auto:sleep' || key > ctx.today ? null : h('button', { class: 'tick', 'aria-label': `Mark ${b.title} done`, onClick: () => toggle(b.id) }, h('span', { class: 'chk' + (b.done ? ' on' : '') })));
  })));

  root.append(addRow('Add event', () => editBlock(ctx, key)),
    h('div', { class: 'sub' }, `Aim: asleep ${clock(toHHMM(plan.bed))}, up ${clock(toHHMM(plan.wake))}. Change bedtime and training time in Settings.`));
  if (ctx.state.days[key]?.skip?.length) root.append(h('button', { class: 'btn block', onClick: () => ctx.update((s) => { delete s.days[key].skip; }) }, 'Restore removed items'));

  if (!isToday) return undefined;
  const iv = setInterval(() => { if (!document.querySelector('.scrim')) ctx.render(); }, 60000);
  return () => clearInterval(iv);
}
