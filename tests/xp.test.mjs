import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaultState } from '../js/core/store.js';
import { XP, xpToNext, levelFromXp, totalXp, rankFromProgress, progressFacts, stats, recordsIn, isLimitBreak } from '../js/core/xp.js';

const MON = '2026-12-07', TUE = '2026-12-08';
const profile = { name: 'Reon', weightLb: 220, trainTime: '18:00', bedtime: '23:00', waterMl: 3000, startKey: MON };
const fullDay = { steps: 9000, waterMl: 3000, proteinG: 176, sleep: true, breaks: 4 };
const sets = (exId, w, r, n) => Array.from({ length: n }, () => ({ exId, weight: w, reps: r }));
const wk = (id, key, sessionId, s) => ({ id, key, sessionId, finished: true, sets: s });

test('XP values match the design', () => {
  assert.deepEqual(XP, { quest: 10, set: 5, workout: 50, record: 25, allQuests: 50, system: 15, systemCap: 3, focus: 10, reflection: 5, reading: 10, todo: 5, habit: 5, penalty: 20, limitBreak: 100, round: 5 });
});
test('level curve', () => {
  assert.equal(xpToNext(1), 100);
  assert.equal(xpToNext(2), 150);
  assert.deepEqual(levelFromXp(0), { level: 1, into: 0, needed: 100 });
  assert.equal(levelFromXp(100).level, 2);
  assert.deepEqual(levelFromXp(249), { level: 2, into: 149, needed: 150 });
});
test('empty state has no XP', () => {
  assert.equal(totalXp(defaultState()), 0);
});
test('workouts, sets, records and a full day add up', () => {
  const s = {
    ...defaultState(), profile,
    workouts: [wk('a', MON, 'upperA', sets('bench', 225, 5, 3)), wk('b', TUE, 'upperA', sets('bench', 230, 5, 3))],
    days: { [TUE]: fullDay },
  };
  // MON: 50 + 15 (no quests logged that day besides train: +10)
  // TUE: 50 + 15 + 25 record + six quests 60 + all-six bonus 50
  assert.equal(totalXp(s), 50 + 15 + 10 + 50 + 15 + 25 + 60 + 50);
});
test('un-checking a quest removes its XP', () => {
  const s = { ...defaultState(), profile, days: { [TUE]: { sleep: true } } };
  const before = totalXp(s);
  assert.equal(totalXp({ ...s, days: { [TUE]: { sleep: false } } }), before - 10);
});
test('todos and penalties add XP', () => {
  const s = { ...defaultState(), todos: [{ id: 1, title: 'x', done: true }, { id: 2, title: 'y', done: false }], penaltyLog: [{ day: MON, text: 'p' }] };
  assert.equal(totalXp(s), 5 + 20);
});
test('recordsIn finds lifts that beat the previous session', () => {
  const s = { ...defaultState(), workouts: [wk('a', MON, 'upperA', sets('bench', 225, 5, 3)), wk('b', TUE, 'upperA', [...sets('bench', 230, 5, 3), ...sets('row', 135, 8, 4)])] };
  assert.deepEqual(recordsIn(s, s.workouts[1]), ['bench']);
  assert.deepEqual(recordsIn(s, s.workouts[0]), []);
});
test('limit break needs every main lift of the session to be a record', () => {
  const prev = wk('a', MON, 'upperA', [...sets('bench', 225, 5, 1), ...sets('row', 135, 8, 1), ...sets('ohp', 95, 6, 1)]);
  const all = wk('b', TUE, 'upperA', [...sets('bench', 230, 5, 1), ...sets('row', 140, 6, 1), ...sets('ohp', 95, 7, 1)]);
  const some = wk('c', TUE, 'upperA', [...sets('bench', 230, 5, 1), ...sets('row', 135, 8, 1), ...sets('ohp', 95, 7, 1)]);
  assert.equal(isLimitBreak({ ...defaultState(), workouts: [prev, all] }, all), true);
  assert.equal(isLimitBreak({ ...defaultState(), workouts: [prev, some] }, some), false);
});
test('ranks follow the milestone table', () => {
  const z = { sessions: 0, bestStreak: 0, squatGain: 0, deadliftGain: 0, benchGain: 0 };
  assert.equal(rankFromProgress({ ...z, sessions: 11 }), 'E');
  assert.equal(rankFromProgress({ ...z, sessions: 12 }), 'D');
  assert.equal(rankFromProgress({ ...z, sessions: 40, bestStreak: 13 }), 'D');
  assert.equal(rankFromProgress({ ...z, sessions: 72, bestStreak: 30, squatGain: 50 }), 'B');
  assert.equal(rankFromProgress({ sessions: 300, bestStreak: 120, squatGain: 150, deadliftGain: 150, benchGain: 75 }), 'S');
});
test('progressFacts measures gains from the first logged top weight', () => {
  const s = { ...defaultState(), bestStreak: 3, streak: 5, workouts: [wk('a', MON, 'lowerA', sets('squat', 185, 5, 4)), wk('b', TUE, 'lowerA', sets('squat', 245, 5, 4))] };
  const f = progressFacts(s);
  assert.equal(f.sessions, 2);
  assert.equal(f.squatGain, 60);
  assert.equal(f.bestStreak, 5);
});
test('stats start at 1', () => {
  assert.deepEqual(stats(defaultState()), { str: 1, end: 1, vit: 1, dis: 1 });
});
