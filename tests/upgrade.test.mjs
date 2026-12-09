import { test } from 'node:test';
import assert from 'node:assert/strict';
import { weightFromPlates, platesBelow, platesPerSide } from '../js/core/progression.js';
import { ozToMl, mlToOz, fmtOz, parseOz, fillFraction } from '../js/core/water.js';
import { habitsDoneOn, habitCheckins, cleanName } from '../js/core/habits.js';
import { totalXp } from '../js/core/xp.js';
import { questsFor } from '../js/core/quests.js';
import { defaultState } from '../js/core/store.js';

test('plates add up to the bar weight', () => {
  assert.equal(weightFromPlates([]), 45);
  assert.equal(weightFromPlates([45, 25, 5]), 195);
  assert.equal(weightFromPlates(platesPerSide(185)), 185);
  assert.deepEqual(platesBelow(52), [2.5]);
});

test('water conversions and parsing', () => {
  assert.equal(fmtOz(ozToMl(8)), '8');
  assert.ok(Math.abs(mlToOz(ozToMl(12.5)) - 12.5) < 0.01);
  assert.equal(parseOz('12,5'), 12.5);
  assert.equal(parseOz('abc'), null);
  assert.equal(parseOz('0'), null);
  assert.equal(fillFraction(50, 100), 0.5);
  assert.equal(fillFraction(500, 100), 1);
});

test('water goal reached by summing custom ounces', () => {
  const s = { ...defaultState(), profile: { waterMl: ozToMl(100) }, days: { '2026-01-05': { waterMl: Array(25).fill(ozToMl(4)).reduce((a, b) => a + b, 0) } } };
  assert.equal(questsFor('2026-01-05', s).find((q) => q.id === 'water').done, true);
});

test('habits only count while they exist and give XP', () => {
  const s = { ...defaultState(), habits: [{ id: 'a', name: 'Read' }], days: { '2026-01-05': { habits: ['a', 'gone'] } } };
  assert.deepEqual(habitsDoneOn(s, '2026-01-05'), ['a']);
  assert.equal(habitCheckins(s), 1);
  const base = totalXp({ ...s, habits: [] });
  assert.equal(totalXp(s) - base, 5);
  assert.equal(cleanName('  a   b  '), 'a b');
});
