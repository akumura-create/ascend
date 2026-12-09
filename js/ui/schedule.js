// Today's Schedule: an ideal day built around your fixed commitments. Everything can be edited.
import { h, uid, longDate } from './dom.js';
import { formSheet, field, header, stack, nowMin } from './forms.js';
import { buildDay, clock, toHHMM } from '../core/schedule.js';
import { addDays, weekdayIndex } from '../core/dates.js';

const LETTERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
let offset = 0;

// block: existing user block, or a seed {title,start,end} for a new one. `replaces`: suggested id being edited.
function editBlock(ctx, key, block = {}, { replaces } = {}) {
  const existing = block.id && !replaces;
  const title = h('input', { class: 'input', placeholder: 'e.g. Work', value: block.title || '', maxlength: 60 });
  const start = h('input', { class: 'input', type: 'time', value: block.start || '09:00', required: true });
  const end = h('input', { class: 'input', type: 'time', value: block.end || '17:00', required: true });
  const days = new Set(block.days || []);
  const dayBtns = LETTERS.map((l, i) => {
    const b = h('button', { type: 'button', class: 'daybtn' + (days.has(i) ? ' on' : ''), 'aria-label': `Repeat on day ${i + 1}`, onClick: () => {
      if (days.has(i)) days.delete(i); else days.add(i);
      b.classList.toggle('on');
    } }, l);
    return b;
  });
  const err = h('div', { class: 'sub red' });
  formSheet(existing ? 'Edit block' : 'Add to schedule', stack(
    field('What', title),
    h('div', { class: 'row' }, field('From', start), field('To', end)),
    h('div', {}, h('div', { class: 'sub' }, 'Repeat weekly on (none = this day only)'), h('div', { class: 'days' }, dayBtns)),
    err), {
    onSave: () => {
      if (!title.value.trim() || !start.value || !end.value || start.value === end.value) { err.textContent = 'Give it a name and two different times.'; return false; }
      const next = { id: existing ? block.id : uid(), title: title.value.trim(), start: start.value, end: end.value, ...(days.size ? { days: [...days].sort() } : { date: block.date || key }) };
      ctx.update((s) => {
        const i = s.blocks.findIndex((b) => b.id === next.id);
        if (i >= 0) s.blocks[i] = next; else s.blocks.push(next);
        if (replaces) { s.days[key] = { ...(s.days[key] || {}) }; s.days[key].skip = [...new Set([...(s.days[key].skip || []), replaces])]; }
      });
    },
    onDelete: existing || replaces ? () => ctx.update((s) => {
      if (replaces) { s.days[key] = { ...(s.days[key] || {}) }; s.days[key].skip = [...(s.days[key].skip || []), replaces]; }
      else s.blocks = s.blocks.filter((b) => b.id !== block.id);
    }) : null,
    deleteLabel: replaces ? 'Remove for this day' : block.days ? 'Delete every week' : 'Delete',
  });
}

export function render(root, ctx) {
  const key = addDays(ctx.today, offset);
  const plan = buildDay(ctx.state, key);
  const isToday = offset === 0;
  const now = nowMin();

  root.append(header(longDate(key, weekdayIndex(key)), isToday ? 'Today’s Schedule' : 'Schedule'));
  root.append(h('div', { class: 'row' }, [[0, 'Today'], [1, 'Tomorrow'], [2, '+2 days']].map(([n, label]) =>
    h('button', { class: 'btn sm' + (offset === n ? ' primary' : ''), onClick: () => { offset = n; ctx.render(); } }, label))));

  const notes = [];
  if (plan.busyHours >= 10) notes.push(`${plan.busyHours} h committed. Protect sleep and cut something optional.`);
  if (plan.dropped.length) notes.push(`No room for: ${plan.dropped.join(', ')}.`);
  if (notes.length) root.append(h('div', { class: 'badge' }, notes.join(' ')));

  root.append(h('div', { class: 'timeline' }, plan.items.map((b) => {
    const live = isToday && now >= b.start && now < b.end;
    const past = isToday && now >= b.end;
    const raw = b.auto ? null : ctx.state.blocks.find((x) => x.id === b.id);
    return h('button', { class: `slot${b.auto ? ' auto' : ''}${live ? ' live' : ''}${past ? ' past' : ''}`, onClick: () => {
      if (b.auto) editBlock(ctx, key, { id: b.id, title: b.title, start: toHHMM(b.start), end: toHHMM(b.end) }, { replaces: b.id });
      else editBlock(ctx, key, raw);
    } },
    h('span', { class: 'when num' }, clock(toHHMM(b.start)), h('small', {}, clock(toHHMM(b.end)))),
    h('span', { class: 'what' }, h('b', {}, b.title), h('span', { class: 'meta' }, live ? 'Now' : b.auto ? 'Suggested' : b.recurring ? 'Repeats weekly' : 'This day')));
  })));

  root.append(h('button', { class: 'addrow', onClick: () => editBlock(ctx, key) }, h('span', { class: 'plus' }, '+'), 'Add to schedule'));
  root.append(h('div', { class: 'sub' }, `Aim: asleep ${clock(toHHMM(plan.bed))}, up ${clock(toHHMM(plan.wake))}. Change bedtime and training time in Settings.`));
  if (ctx.state.days[key]?.skip?.length) root.append(h('button', { class: 'btn block', onClick: () => ctx.update((s) => { delete s.days[key].skip; }) }, 'Restore removed items'));
}
