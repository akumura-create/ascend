// Edit the daily quests: rename, retarget or hide the built-in six, and add your own.
import { h, sheet, uid } from './dom.js';
import { formSheet, field, stack } from './forms.js';
import { BUILTIN_LABELS, QUEST_IDS, STEP_GOAL, BREAK_GOAL, proteinTarget } from '../core/quests.js';
import { mlToOz, ozToMl } from '../core/water.js';

const TARGETS = {
  steps: { label: 'Daily steps', get: (s) => s.questEdits.steps?.target || STEP_GOAL },
  water: { label: 'Water goal (oz)', get: (s) => Math.round(mlToOz(s.profile?.waterMl || 3000)) },
  protein: { label: 'Protein goal (g)', get: (s) => s.questEdits.protein?.target || proteinTarget(s.profile) },
  breaks: { label: 'Work breaks per day', get: (s) => s.questEdits.breaks?.target || BREAK_GOAL },
};

function editBuiltin(ctx, id, reopen) {
  const cur = ctx.state.questEdits[id] || {};
  const name = h('input', { class: 'input', value: cur.label || '', placeholder: id === 'sleep' ? `In bed by ${ctx.state.profile.bedtime}` : BUILTIN_LABELS[id], maxlength: 40 });
  const t = TARGETS[id];
  const target = t ? h('input', { class: 'input num', type: 'number', inputmode: 'numeric', min: 1, value: t.get(ctx.state) }) : null;
  const on = h('input', { type: 'checkbox' });
  on.checked = !cur.off;
  formSheet(BUILTIN_LABELS[id], stack(field('Name', name), t ? field(t.label, target) : null, h('label', { class: 'row sub' }, on, 'Show this quest')), {
    onSave: () => {
      const n = t ? Math.round(Number(target.value)) : null;
      if (t && !(n > 0)) { target.focus(); return false; }
      ctx.update((s) => {
        const e = { off: !on.checked };
        if (name.value.trim()) e.label = name.value.trim();
        if (id === 'water') s.profile.waterMl = ozToMl(n);
        else if (t) e.target = n;
        s.questEdits = { ...s.questEdits, [id]: e };
      });
      reopen();
      return true;
    },
  });
}

function editCustom(ctx, quest, reopen) {
  const name = h('input', { class: 'input', placeholder: 'e.g. 10 minutes of Japanese', value: quest?.label || '', maxlength: 40 });
  formSheet(quest ? 'Edit quest' : 'New quest', stack(name), {
    onSave: () => {
      const label = name.value.trim();
      if (!label) { name.focus(); return false; }
      ctx.update((s) => {
        if (quest) s.customQuests.find((x) => x.id === quest.id).label = label;
        else s.customQuests.push({ id: `c_${uid()}`, label });
      });
      reopen();
      return true;
    },
    onDelete: quest ? () => { ctx.update((s) => { s.customQuests = s.customQuests.filter((x) => x.id !== quest.id); }); reopen(); } : null,
  });
}

export function openQuestEditor(ctx) {
  let close;
  const reopen = () => openQuestEditor(ctx);
  const go = (fn) => { close(); fn(); };
  const row = (label, meta, onClick) => h('button', { class: 'item tap', type: 'button', onClick }, h('span', { class: 't' }, label), h('span', { class: 'v' }, meta));
  close = sheet('Edit quests', stack(
    h('div', { class: 'group' },
      QUEST_IDS.map((id) => row(ctx.state.questEdits[id]?.label || BUILTIN_LABELS[id], ctx.state.questEdits[id]?.off ? 'Hidden' : 'Edit', () => go(() => editBuiltin(ctx, id, reopen)))),
      ctx.state.customQuests.map((c) => row(c.label, 'Edit', () => go(() => editCustom(ctx, c, reopen))))),
    h('button', { class: 'btn primary block', type: 'button', onClick: () => go(() => editCustom(ctx, null, reopen)) }, '+ Add your own quest'),
    h('div', { class: 'small' }, 'Changes apply from today. Past days keep the quests they were judged with.')));
}
