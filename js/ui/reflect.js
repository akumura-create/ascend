// Daily Reflection: five short questions, a searchable history and a weekly summary.
import { h, uid, shortDate, longDate } from './dom.js';
import { area, field, input, select, header, section, tabs, empty } from './forms.js';
import { addDays, weekdayIndex } from '../core/dates.js';
import { aiFeedback, hasKey } from './yukino.js';
import { XP } from '../core/xp.js';

const QUESTIONS = [['did', 'What did I accomplish?'], ['well', 'What went well?'], ['better', 'What could I have done better?'], ['learned', 'What did I learn?'], ['tomorrow', 'What should I prioritize tomorrow?']];
let view = 'today';
let query = '';

const STOP = new Set('the and for that with was were have had not but you are just very from this about more done did today tomorrow work good went could should would what when them they then than some into over also because been being get got'.split(' '));

function recurring(entries) {
  const count = {};
  for (const e of entries) for (const w of new Set((e.better || '').toLowerCase().match(/[a-z']{4,}/g) || [])) if (!STOP.has(w)) count[w] = (count[w] || 0) + 1;
  return Object.entries(count).filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1]).slice(0, 6);
}

function form(root, ctx) {
  const { state, today } = ctx;
  const cur = state.reflections.find((r) => r.key === today) || {};
  const done = state.questLog.filter((x) => x.key === today);
  const tasks = state.todos.filter((t) => t.done && t.doneKey === today);
  const boxes = QUESTIONS.map(([id, q]) => [id, area(cur[id], { rows: 2, placeholder: 'Optional' }), q]);
  const note = select([['', 'No linked note'], ...state.notes.map((n) => [n.id, n.title || 'Untitled'])], cur.noteId || '');
  const msg = h('div', { class: 'sub' });
  const save = () => {
    const entry = { ...cur, id: cur.id || uid(), key: today, noteId: note.value || null, quests: done.map((x) => x.title) };
    for (const [id, el] of boxes) entry[id] = el.value.trim();
    if (!boxes.some(([, el]) => el.value.trim())) { msg.textContent = 'Answer at least one question.'; return null; }
    ctx.update((s) => { s.reflections = [...s.reflections.filter((r) => r.key !== today), entry].sort((a, b) => a.key.localeCompare(b.key)); }, { render: false });
    msg.textContent = cur.id ? 'Updated.' : `Saved. +${XP.reflection} XP`;
    return entry;
  };
  if (done.length || tasks.length) root.append(h('div', { class: 'card sub' }, `Logged today: ${[...done.map((x) => x.title), ...tasks.map((t) => t.title)].join(', ')}`));
  for (const [, el, q] of boxes) root.append(field(q, el));
  root.append(field('Link a note', note), h('button', { class: 'btn primary block', onClick: save }, 'Save reflection'), msg);

  const tomorrow = boxes.find(([id]) => id === 'tomorrow')[1];
  root.append(h('button', { class: 'btn block', onClick: () => {
    const title = tomorrow.value.trim();
    if (!title) { msg.textContent = 'Write tomorrow’s priority first.'; return; }
    ctx.update((s) => { s.todos.push({ id: uid(), title, due: addDays(today, 1), done: false, doneKey: null }); }, { render: false });
    msg.textContent = 'Added to your tasks, due tomorrow.';
  } }, 'Add tomorrow’s priority to tasks'));

  const feedback = h('div', { class: 'card pre' + (cur.feedback ? '' : ' hidden') }, cur.feedback || '');
  const ask = h('button', { class: 'btn block', disabled: !hasKey(), onClick: async () => {
    const entry = save();
    if (!entry) return;
    ask.disabled = true; msg.textContent = 'Reading your answers…';
    try {
      const text = await aiFeedback(ctx, entry);
      ctx.update((s) => { s.reflections.find((r) => r.key === today).feedback = text; }, { render: false });
      feedback.textContent = text; feedback.classList.remove('hidden'); msg.textContent = '';
    } catch (e) { msg.textContent = e.message; }
    ask.disabled = false;
  } }, hasKey() ? 'Get feedback' : 'Feedback unavailable (no API key)');
  root.append(ask, feedback);
}

export function render(root, ctx) {
  const { state, today } = ctx;
  root.append(header(longDate(today, weekdayIndex(today)), 'Daily Reflection'),
    tabs([['today', 'Today'], ['history', 'Journal'], ['week', 'This week']], view, (v) => { view = v; ctx.render(); }));
  if (view === 'today') return form(root, ctx);

  const entry = (r) => h('div', { class: 'card stack' }, h('b', {}, shortDate(r.key)),
    ...QUESTIONS.filter(([id]) => r[id]).map(([id, q]) => h('div', {}, h('div', { class: 'small' }, q), h('div', { class: 'pre' }, r[id]))),
    r.quests?.length ? h('div', { class: 'small' }, `Quests: ${r.quests.join(', ')}`) : null,
    r.noteId && state.notes.some((n) => n.id === r.noteId) ? h('button', { class: 'btn sm', onClick: () => ctx.go('notes', { id: r.noteId }) }, 'Open linked note') : null,
    r.feedback ? h('div', { class: 'sub pre' }, r.feedback) : null,
    h('button', { class: 'btn sm danger', onClick: (e) => { if (e.target.dataset.armed) ctx.update((s) => { s.reflections = s.reflections.filter((x) => x.id !== r.id); }); else { e.target.dataset.armed = '1'; e.target.textContent = 'Tap again to delete'; } } }, 'Delete'));

  if (view === 'week') {
    const week = state.reflections.filter((r) => r.key > addDays(today, -7));
    const words = recurring(state.reflections.slice(-30));
    root.append(section(`${week.length} of 7 days reflected`));
    for (const [id, q] of QUESTIONS) {
      const lines = week.filter((r) => r[id]).map((r) => h('div', {}, h('span', { class: 'small' }, `${shortDate(r.key)}  `), r[id]));
      if (lines.length) root.append(h('div', { class: 'card stack' }, h('div', { class: 'eyebrow' }, q), lines));
    }
    root.append(section('Recurring words in “could have done better”'), words.length ? h('div', { class: 'row wrap' }, words.map(([w, n]) => h('span', { class: 'pill' }, `${w} ×${n}`))) : empty('Nothing has repeated yet.'));
    return undefined;
  }
  const list = h('div', { class: 'stack' });
  const draw = () => {
    const hits = [...state.reflections].reverse().filter((r) => !query || QUESTIONS.some(([id]) => (r[id] || '').toLowerCase().includes(query.toLowerCase())));
    list.replaceChildren(...(hits.length ? hits.slice(0, 60).map(entry) : [empty('No entries.')]));
  };
  const search = input(query, { type: 'search', placeholder: 'Search your journal' });
  search.addEventListener('input', () => { query = search.value; draw(); });
  root.append(search, list);
  draw();
  return undefined;
}
