import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SESSIONS, SCHEDULE, findExercise } from '../js/core/program.js';
import { suggestNext, isRecord, warmups, platesPerSide, deloadSets, techniqueName } from '../js/core/progression.js';

const bench = findExercise('bench');
const squat = findExercise('squat');
const row = findExercise('row');
const pullups = findExercise('pullups');
const plank = findExercise('plank');
const cgPushups = findExercise('cgpushups');
const S = (w, r, n = 1) => Array.from({ length: n }, () => ({ weight: w, reps: r }));

test('schedule maps every weekday to a session', () => {
  assert.deepEqual(SCHEDULE, ['upperA', 'lowerA', 'bag', 'upperB', 'lowerB', 'bagWalk', 'rest']);
});
test('every exercise is well formed', () => {
  for (const s of Object.values(SESSIONS)) for (const e of s.exercises) {
    assert.ok(e.sets > 0, e.id);
    assert.ok(e.repMin <= e.repMax, e.id);
  }
  assert.equal(SESSIONS.upperA.exercises.length, 8);
  assert.equal(SESSIONS.lowerA.exercises.length, 5);
  assert.equal(SESSIONS.upperB.exercises.length, 7);
  assert.equal(SESSIONS.lowerB.exercises.length, 5);
});
test('fixed 5s: all sets hit adds 5 upper / 10 lower', () => {
  assert.deepEqual(pick(suggestNext(bench, S(225, 5, 4))), { weight: 230, reps: 5 });
  assert.deepEqual(pick(suggestNext(squat, S(225, 5, 4))), { weight: 235, reps: 5 });
});
test('fixed 5s: a missed rep keeps the weight', () => {
  assert.deepEqual(pick(suggestNext(bench, [...S(225, 5, 3), { weight: 225, reps: 4 }])), { weight: 225, reps: 5 });
});
test('rep range: top on every set adds weight and drops reps', () => {
  assert.deepEqual(pick(suggestNext(row, S(135, 8, 4))), { weight: 140, reps: 6 });
});
test('rep range: otherwise lowest set +1', () => {
  assert.deepEqual(pick(suggestNext(row, [{ weight: 135, reps: 8 }, { weight: 135, reps: 7 }, { weight: 135, reps: 6 }, { weight: 135, reps: 6 }])), { weight: 135, reps: 7 });
});
test('no history gives a first-session note and no weight', () => {
  const s = suggestNext(bench, null);
  assert.equal(s.weight, null);
  assert.equal(s.reps, 5);
  assert.match(s.note, /first/i);
});
test('bodyweight at top of range suggests adding weight', () => {
  const s = suggestNext(pullups, S(0, 10, 3));
  assert.deepEqual(pick(s), { weight: 0, reps: 10 });
  assert.match(s.note, /add/i);
});
test('timed and failure exercises get sensible targets', () => {
  assert.equal(suggestNext(plank, null).reps, 45);
  assert.deepEqual(pick(suggestNext(cgPushups, [{ weight: 0, reps: 18 }, { weight: 0, reps: 14 }])), { weight: 0, reps: 18 });
  assert.ok(!Number.isNaN(suggestNext(cgPushups, null).reps));
});
test('isRecord', () => {
  assert.equal(isRecord(S(230, 5), S(225, 5)), true);
  assert.equal(isRecord(S(225, 6), S(225, 5)), true);
  assert.equal(isRecord(S(225, 5), S(225, 5)), false);
  assert.equal(isRecord(S(225, 5), null), false);
  assert.equal(isRecord([], S(225, 5)), false);
});
test('warmups ramp to work weight', () => {
  assert.deepEqual(warmups(225), [{ weight: 90, reps: 5 }, { weight: 135, reps: 3 }, { weight: 180, reps: 2 }]);
  assert.deepEqual(warmups(60), []);
});
test('platesPerSide', () => {
  assert.deepEqual(platesPerSide(230), [45, 45, 2.5]);
  assert.equal(platesPerSide(47), null);
  assert.deepEqual(platesPerSide(45), []);
});
test('deloadSets halves rounding up', () => {
  assert.equal(deloadSets(4), 2);
  assert.equal(deloadSets(3), 2);
});
test('techniqueName upgrades with gains', () => {
  assert.equal(techniqueName('squat', 0), 'Earthbreaker');
  assert.equal(techniqueName('squat', 60), 'True Earthbreaker');
  assert.equal(techniqueName('squat', 120), 'Earthbreaker: Final Form');
  assert.equal(techniqueName('hammer', 0), null);
});

function pick(s) { return { weight: s.weight, reps: s.reps }; }
