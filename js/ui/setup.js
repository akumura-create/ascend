// First-run setup, also reused by Settings to edit the profile.
import { h } from './dom.js';
import { mlToOz, ozToMl, DEFAULT_GOAL_OZ } from '../core/water.js';

export function profileForm(profile, today, onSave, saveLabel = 'Begin') {
  const p = { weightLb: '', trainTime: '18:00', bedtime: '23:00', waterMl: 3000, startKey: today, ...(profile || {}) };
  const goalOz = Math.round(mlToOz(p.waterMl || 3000));
  const field = (label, input) => h('div', { class: 'field' }, h('label', {}, label), input);
  const weight = h('input', { class: 'input num', type: 'number', inputmode: 'decimal', min: 80, max: 500, value: p.weightLb, placeholder: 'e.g. 220', required: true });
  const train = h('input', { class: 'input', type: 'time', value: p.trainTime });
  const bed = h('input', { class: 'input', type: 'time', value: p.bedtime });
  const water = h('input', { class: 'input num', type: 'number', inputmode: 'numeric', min: 30, max: 200, step: 4, value: goalOz });
  const start = h('input', { class: 'input', type: 'date', value: p.startKey });
  const err = h('div', { class: 'sub red' });
  const form = h('form', { class: 'setup', onSubmit: (e) => {
    e.preventDefault();
    const w = Number(weight.value);
    if (!(w >= 80 && w <= 500)) { err.textContent = 'Enter your body weight in lb (80–500).'; return; }
    const oz = Number(water.value);
    if (water.value !== '' && !(oz >= 30 && oz <= 200)) { err.textContent = 'Water goal should be 30–200 oz.'; return; }
    onSave({ name: 'Reon', weightLb: w, trainTime: train.value || '18:00', bedtime: bed.value || '23:00', waterMl: ozToMl(Number(water.value) || DEFAULT_GOAL_OZ), startKey: start.value || today });
  } },
    field('Body weight (lb)', weight),
    field('Usual training time', train),
    field('Bedtime target', bed),
    field('Daily water goal (oz)', water),
    field('Program start date (week 1)', start),
    err,
    h('button', { class: 'btn primary block', type: 'submit' }, saveLabel));
  return form;
}

export function render(root, ctx) {
  root.append(
    h('div', {}, h('div', { class: 'eyebrow' }, 'Welcome, Reon'), h('div', { class: 'title' }, 'Set up ASCEND')),
    h('div', { class: 'sub' }, 'Five quick details. They set your protein and water targets and your program week. You can change them later in Settings.'),
    profileForm(null, ctx.today, (profile) => ctx.update((s) => { s.profile = profile; }), 'Begin'));
}
