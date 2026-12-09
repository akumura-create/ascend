// Goals broken into small steps. Each finished step is +5 XP.
import { h, uid, shortDate } from './dom.js';
import { formSheet, field, header, stack, input, area, select, check } from './forms.js';
import { breakDown } from '../core/assistant.js';

function editGoal(ctx, goal = null) {
  const title = h('input', { class: 'input', placeholder: 'What do you want?', value: goal?.title || '', maxlength: 100 });
  const why = h('input', { class: 'input', placeholder: 'Why it matters', value: goal?.why || '', maxlength: 160 });
  const due = h('input', { class: 'input', type: 'date', value: goal?.due || '' });
  const kind = select([['goal', 'Goal'], ['skill', 'Skill to learn']], goal?.kind || 'goal');
  const term = select([['short', 'Short term'], ['long', 'Long term']], goal?.term || 'short');
  const hours = input(goal?.hours || '', { type: 'number', step: '0.25', placeholder: 'Hours invested' });
  const resources = area(goal?.resources, { rows: 3, placeholder: 'Resources: links, books, notes' });
  const linked = new Set(goal?.links || []);
  const options = [...ctx.state.missions.map((m) => [`quest:${m.id}`, `Quest: ${m.title}`]), ...ctx.state.habits.map((x) => [`habit:${x.id}`, `Habit: ${x.name}`]), ...ctx.state.notes.map((n) => [`note:${n.id}`, `Note: ${n.title || 'Untitled'}`])];
  const links = h('div', { class: 'stack' }, options.map(([v, l]) => { const c = check(l, linked.has(v)); c.box.addEventListener('change', () => (c.box.checked ? linked.add(v) : linked.delete(v))); return c.el; }));
  const steps = h('textarea', { class: 'input area', rows: 7, placeholder: 'One step per line (leave empty for starter steps)' });
  steps.value = (goal?.steps || []).map((s) => s.text).join('\n');
  formSheet(goal ? 'Edit goal' : 'New goal', stack(kind, title, why, term, field('Target date', due), field('Milestones', steps), field('Hours invested (focus sessions add to this)', hours), resources, options.length ? field('Linked quests, habits and notes', links) : null), {
    onSave: () => {
      const t = title.value.trim();
      if (!t) { title.focus(); return false; }
      const lines = steps.value.split('\n').map((x) => x.trim()).filter(Boolean);
      // Keep ticks on steps whose text did not change.
      const old = [...(goal?.steps || [])];
      const list = (lines.length ? lines : breakDown(t)).map((text) => {
        const i = old.findIndex((s) => s.text === text);
        return i >= 0 ? old.splice(i, 1)[0] : { id: uid(), text, done: false };
      });
      const next = { id: goal?.id || uid(), title: t, why: why.value.trim(), due: due.value || null, steps: list, kind: kind.value, term: term.value, hours: Math.max(0, Number(hours.value) || 0), resources: resources.value.trim(), links: [...linked] };
      ctx.update((s) => {
        const i = s.goals.findIndex((g) => g.id === next.id);
        if (i >= 0) s.goals[i] = next; else s.goals.push(next);
      });
      return true;
    },
    onDelete: goal ? () => ctx.update((s) => { s.goals = s.goals.filter((g) => g.id !== goal.id); }) : null,
  });
}

export function render(root, ctx) {
  root.append(header(`${ctx.state.goals.length} tracked`, 'Goals & Skills'));
  for (const g of ctx.state.goals) {
    const done = g.steps.filter((s) => s.done).length;
    const next = g.steps.find((s) => !s.done);
    root.append(h('div', { class: 'sechead' }, h('h3', {}, g.title), h('button', { class: 'btn sm', onClick: () => editGoal(ctx, g) }, 'Edit')));
    root.append(h('div', { class: 'sub' }, [g.kind === 'skill' ? 'Skill' : 'Goal', g.term === 'long' ? 'long term' : 'short term', g.why, g.due ? `by ${shortDate(g.due)}` : null, `${done}/${g.steps.length}`, g.hours ? `${g.hours} h` : null, g.links?.length ? `${g.links.length} linked` : null].filter(Boolean).join(' · ')));
    root.append(h('div', { class: 'pbar' }, h('i', { style: { width: `${g.steps.length ? (done / g.steps.length) * 100 : 0}%` } })));
    root.append(h('div', { class: 'group' }, g.steps.map((step) => h('button', { class: 'item tap' + (step.done ? ' done' : ''), onClick: () => ctx.update((s) => {
      const x = s.goals.find((y) => y.id === g.id).steps.find((y) => y.id === step.id);
      x.done = !x.done;
    }) }, h('div', { class: 'chk' + (step.done ? ' on' : '') }), h('span', {}, h('span', { class: 't' }, step.text), step === next ? h('span', { class: 'meta' }, 'Next step') : null)))));
  }
  if (!ctx.state.goals.length) root.append(h('div', { class: 'card sub' }, 'No goals yet. A wish becomes a goal when it has a next step.'));
  root.append(h('button', { class: 'addrow', onClick: () => editGoal(ctx) }, h('span', { class: 'plus' }, '+'), 'New Goal'));
}
