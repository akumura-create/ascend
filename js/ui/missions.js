// Quests: create, edit, complete and review your own quests, plus category progress and achievements.
import { h, uid, shortDate, DAY_NAMES } from './dom.js';
import { formSheet, field, input, select, stack, header, section, tabs, empty, addRow } from './forms.js';
import { DIFFICULTY, MAX_XP, MISS_REASONS, categoriesIn, xpFor, statusOf, toggleDone, questStreak, nextDifficulty, categoryXp } from '../core/missions.js';
import { achievements, weekStreak } from '../core/analytics.js';
import { questsFor, displayStreak } from '../core/quests.js';
import { totalXp, levelFromXp } from '../core/xp.js';
import { openQuestEditor } from './quests-edit.js';

let view = 'active';

export function editMission(ctx, m = null) {
  const title = input(m?.title, { placeholder: 'What will you do?', maxlength: 100 });
  const cats = categoriesIn(ctx.state);
  const cat = select([...cats, ['__new', 'Custom category…']], m?.category || 'Productivity');
  const custom = input('', { placeholder: 'New category name', maxlength: 24 });
  custom.classList.add('hidden');
  cat.addEventListener('change', () => custom.classList.toggle('hidden', cat.value !== '__new'));
  const diff = select(Object.entries(DIFFICULTY).map(([k, v]) => [k, `${k[0].toUpperCase()}${k.slice(1)} (${v} XP)`]), m?.difficulty || 'medium');
  const xp = input(m?.xp || '', { type: 'number', inputmode: 'numeric', placeholder: `Default from difficulty (max ${MAX_XP})` });
  const repeat = select([['once', 'One time'], ['daily', 'Every day'], ['weekly', 'Once a week'], ['days', 'On chosen days']], m?.repeat || 'once');
  const days = new Set(m?.days || []);
  const dayRow = h('div', { class: 'days' }, DAY_NAMES.map((n, i) => {
    const b = h('button', { type: 'button', class: 'daybtn' + (days.has(i) ? ' on' : ''), 'aria-label': n, onClick: () => { if (days.has(i)) days.delete(i); else days.add(i); b.classList.toggle('on'); } }, n[0]);
    return b;
  }));
  const syncDays = () => dayRow.classList.toggle('hidden', repeat.value !== 'days');
  repeat.addEventListener('change', syncDays); syncDays();
  const deadline = input(m?.deadline || '', { type: 'date' });
  const plan = input(m?.plan, { placeholder: 'When and where? e.g. 7am at my desk', maxlength: 100 });
  const err = h('div', { class: 'sub red' });
  formSheet(m ? 'Edit quest' : 'New quest', stack(title, field('Category', cat), custom, field('Difficulty', diff), field('XP reward', xp), field('Repeats', repeat), dayRow, field('Deadline (optional)', deadline), field('Plan', plan), err), {
    onSave: () => {
      if (!title.value.trim()) { err.textContent = 'Give the quest a name.'; return false; }
      if (repeat.value === 'days' && !days.size) { err.textContent = 'Pick at least one day.'; return false; }
      const next = {
        ...(m || { id: uid(), created: ctx.today }),
        title: title.value.trim(), category: (cat.value === '__new' ? custom.value.trim() : cat.value) || 'Personal', difficulty: diff.value,
        xp: Number(xp.value) > 0 ? Math.min(MAX_XP, Math.round(Number(xp.value))) : null,
        repeat: repeat.value, days: [...days].sort(), deadline: deadline.value || null, plan: plan.value.trim(),
      };
      ctx.update((s) => { const i = s.missions.findIndex((x) => x.id === next.id); if (i >= 0) s.missions[i] = next; else s.missions.push(next); });
      return true;
    },
    onDelete: m ? () => ctx.update((s) => { s.missions = s.missions.filter((x) => x.id !== m.id); }) : null,
    deleteLabel: 'Delete quest (history is kept)',
  });
}

export const completeMission = (ctx, m) => ctx.update((s) => { toggleDone(s, m.id, ctx.today, uid()); });

function why(ctx, m) {
  const sel = select(MISS_REASONS, m.reasons?.[ctx.today] || MISS_REASONS[0]);
  formSheet('Why was it missed?', stack(field('Be honest. It is how the pattern gets found.', sel)), {
    onSave: () => ctx.update((s) => { const x = s.missions.find((y) => y.id === m.id); x.reasons = { ...(x.reasons || {}), [ctx.today]: sel.value }; }),
  });
}

export function missionRow(ctx, m) {
  const status = statusOf(ctx.state, m, ctx.today);
  const done = status === 'completed';
  const streak = questStreak(ctx.state, m, ctx.today);
  const meta = [m.category, m.difficulty, `${xpFor(m)} XP`, m.repeat && m.repeat !== 'once' ? (m.repeat === 'days' ? m.days.map((d) => DAY_NAMES[d].slice(0, 3)).join(' ') : m.repeat) : null,
    m.deadline ? `by ${shortDate(m.deadline)}` : null, streak > 1 ? `${streak} in a row` : null, m.plan || null].filter(Boolean).join(' · ');
  const harder = nextDifficulty(ctx.state, m, ctx.today);
  return h('div', { class: 'item tap' + (done ? ' done' : ''), onClick: () => (status === 'failed' ? why(ctx, m) : completeMission(ctx, m)) },
    h('div', { class: 'chk' + (done ? ' on' : status === 'failed' ? ' r' : '') }),
    h('span', { class: 'grow' }, h('span', { class: 't' }, m.title), h('span', { class: 'meta' }, meta),
      status === 'failed' ? h('span', { class: 'meta red' }, m.reasons?.[ctx.today] ? `Missed: ${m.reasons[ctx.today]}` : 'Deadline passed. Tap to say why, or edit the date.') : null,
      harder ? h('button', { class: 'btn sm', onClick: (e) => { e.stopPropagation(); ctx.update((s) => { Object.assign(s.missions.find((x) => x.id === m.id), { difficulty: harder, xp: null }); }); } }, `Solid streak: raise to ${harder}`) : null),
    h('button', { class: 'editbtn', type: 'button', 'aria-label': `Edit ${m.title}`, onClick: (e) => { e.stopPropagation(); editMission(ctx, m); } }, '···'));
}

export function render(root, ctx) {
  const { state, today } = ctx;
  const lv = levelFromXp(totalXp(state));
  const core = questsFor(today, state);
  root.append(header(`Level ${lv.level} · ${lv.into}/${lv.needed} XP`, 'Quests'),
    h('div', { class: 'pbar' }, h('i', { style: { width: `${(lv.into / lv.needed) * 100}%` } })),
    h('div', { class: 'row wrap' }, h('span', { class: 'pill' }, `${displayStreak(state, today)}-day streak`), h('span', { class: 'pill' }, `${weekStreak(state, today)}-week streak`)),
    tabs([['active', 'Active'], ['completed', 'Completed'], ['failed', 'Failed'], ['history', 'History'], ['progress', 'Progress']], view, (v) => { view = v; ctx.render(); }));

  if (view === 'active') {
    root.append(section('Daily core', h('button', { class: 'btn sm', onClick: () => openQuestEditor(ctx) }, 'Edit')),
      h('button', { class: 'card tap', onClick: () => ctx.go('today') }, `${core.filter((q) => q.done).length} of ${core.length} done. Tick them on the Dashboard.`),
      section('Your quests'));
  }
  if (view === 'history') {
    const log = [...state.questLog].reverse().slice(0, 100);
    const sys = state.system.log.filter((x) => x.status === 'done').slice(-30).reverse();
    root.append(log.length ? h('div', { class: 'group' }, log.map((x) => h('div', { class: 'item' }, h('span', { class: 'grow' }, h('span', { class: 't' }, x.title), h('span', { class: 'meta' }, `${x.category} · ${x.difficulty || ''}`)), h('span', { class: 'v' }, `+${x.xp} · ${shortDate(x.key)}`)))) : empty('No completed quests yet.'));
    if (sys.length) root.append(section('System challenges'), h('div', { class: 'group' }, sys.map((x) => h('div', { class: 'item' }, h('span', { class: 'grow' }, x.text), h('span', { class: 'v' }, shortDate(x.key))))));
    return;
  }
  if (view === 'progress') {
    const cats = Object.entries(categoryXp(state)).sort((a, b) => b[1] - a[1]);
    const max = Math.max(1, ...cats.map((c) => c[1]));
    root.append(section('By category'), cats.length ? h('div', { class: 'card stack' }, cats.map(([c, v]) => h('div', {}, h('div', { class: 'row' }, h('span', { class: 'grow' }, c), h('span', { class: 'sub num' }, `${v} XP`)), h('div', { class: 'pbar' }, h('i', { style: { width: `${(v / max) * 100}%` } }))))) : empty('Complete quests to see where your effort goes.'));
    root.append(section('Milestones'), h('div', { class: 'group' }, achievements(state, today).map((a) => h('div', { class: 'item' + (a.got ? '' : ' dim') }, h('div', { class: 'chk' + (a.got ? ' on' : '') }), h('span', { class: 'grow' }, a.name), h('span', { class: 'v num' }, `${a.have}/${a.need}`)))));
    return;
  }
  const list = state.missions.filter((m) => statusOf(state, m, today) === view);
  const later = view === 'active' ? state.missions.filter((m) => statusOf(state, m, today) === 'off') : [];
  root.append(list.length ? h('div', { class: 'group' }, list.map((m) => missionRow(ctx, m))) : empty({ active: 'No quests due. Add one that matters.', completed: 'Nothing completed this round yet.', failed: 'Nothing has missed its deadline.' }[view]));
  if (later.length) root.append(section('Other days'), h('div', { class: 'group' }, later.map((m) => missionRow(ctx, m))));
  if (view === 'active') root.append(addRow('New Quest', () => editMission(ctx)));
}
