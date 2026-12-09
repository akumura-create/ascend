// Habits: your own daily check-ins. Add, rename and delete them any time. +5 XP per check.
import { h, sheet, uid } from './dom.js';
import { habitsDoneOn, cleanName, habitStreak, HABIT_HORIZON, MAX_HABITS } from '../core/habits.js';

const form = (title, { name = '', cue = '', saveLabel, onSave, onDelete }) => {
  const when = h('input', { class: 'input', placeholder: 'When and where? (e.g. after coffee, at my desk)', value: cue, maxlength: 80 });
  const input = h('input', { class: 'input', placeholder: 'e.g. Read 10 pages', value: name, maxlength: 40, enterkeyhint: 'done' });
  let close;
  const save = () => { const v = cleanName(input.value); if (!v) { input.focus(); return; } close(); onSave(v, when.value.trim()); };
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') save(); });
  close = sheet(title, h('div', { style: { display: 'flex', flexDirection: 'column', gap: '12px' } }, input, when,
    h('button', { class: 'btn primary block', type: 'button', onClick: save }, saveLabel),
    onDelete ? h('button', { class: 'btn danger block', type: 'button', onClick: () => { close(); confirmDelete(name, onDelete); } }, 'Delete habit') : null));
  setTimeout(() => input.focus(), 60);
};

function confirmDelete(name, onDelete) {
  const close = sheet(`Delete “${name}”?`, h('div', { style: { display: 'flex', flexDirection: 'column', gap: '10px' } },
    h('div', { class: 'sub' }, 'Its check-ins are removed too. This cannot be undone.'),
    h('button', { class: 'btn danger block', onClick: () => { close(); onDelete(); } }, 'Delete'),
    h('button', { class: 'btn block', onClick: () => close() }, 'Keep it')));
}

export function habitsSection(ctx) {
  const { state, today } = ctx;
  const habits = state.habits || [];
  const done = new Set(habitsDoneOn(state, today));

  const toggle = (id) => ctx.update((s) => {
    s.days[today] = { ...(s.days[today] || {}) };
    const ids = new Set(s.days[today].habits || []);
    if (ids.has(id)) ids.delete(id); else ids.add(id);
    s.days[today].habits = [...ids];
  });
  const addNew = () => form('New habit', { saveLabel: 'Add habit', onSave: (name, cue) => ctx.update((s) => { s.habits.push({ id: uid(), name, cue }); }) });
  const edit = (hb) => form('Edit habit', {
    name: hb.name, cue: hb.cue || '', saveLabel: 'Save',
    onSave: (name, cue) => ctx.update((s) => { Object.assign(s.habits.find((x) => x.id === hb.id), { name, cue }); }),
    onDelete: () => ctx.update((s) => {
      s.habits = s.habits.filter((x) => x.id !== hb.id);
      for (const d of Object.values(s.days)) if (d.habits) d.habits = d.habits.filter((id) => id !== hb.id);
    }),
  });

  const out = [h('div', { class: 'sechead' }, h('h3', {}, 'Habits'), habits.length ? h('span', { class: 'sub num' }, `${done.size} of ${habits.length}`) : null)];
  if (habits.length) {
    out.push(h('div', { class: 'group' }, habits.map((hb) => h('div', { class: 'item tap' + (done.has(hb.id) ? ' done' : ''), onClick: () => toggle(hb.id) },
      h('div', { class: 'chk' + (done.has(hb.id) ? ' on' : '') }),
      h('span', {}, h('span', { class: 't' }, hb.name), h('span', { class: 'meta' }, [hb.cue || null,`day ${habitStreak(state, hb.id, today)} of ${HABIT_HORIZON}`].filter(Boolean).join(' · '))),
      h('button', { class: 'editbtn', type: 'button', 'aria-label': `Edit ${hb.name}`, onClick: (e) => { e.stopPropagation(); edit(hb); } }, '···')))));
  } else {
    out.push(h('div', { class: 'card sub' }, 'Add habits that are yours: read, stretch, no sugar. Check them off each day.'));
  }
  if (habits.length < MAX_HABITS) out.push(h('button', { class: 'addrow', onClick: addNew }, h('span', { class: 'plus' }, '+'), 'New Habit'));
  return out;
}
