import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaultState } from '../js/core/store.js';
import { QUEST_IDS, questsFor, dayComplete, rollover, displayStreak, PENALTIES } from '../js/core/quests.js';

// 2026-12-07 is a Monday.
const MON = '2026-12-07', TUE = '2026-12-08', WED = '2026-12-09', THU = '2026-12-10', FRI = '2026-12-11', SAT = '2026-12-12', SUN = '2026-12-13';
const profile = { name: 'Reon', weightLb: 220, trainTime: '18:00', bedtime: '23:00', waterMl: 3000, startKey: MON };
const fullDay = { steps: 9000, waterMl: 3000, proteinG: 176, sleep: true, breaks: 4 };
const done = (key) => ({ id: 'w' + key, key, sessionId: 'upperA', finished: true, sets: [] });

function state(extra = {}) {
  return { ...defaultState(), profile, ...extra };
}
const completeOn = (...keys) => ({
  days: Object.fromEntries(keys.map((k) => [k, fullDay])),
  workouts: keys.map(done),
});

test('six quests in a fixed order', () => {
  assert.deepEqual(QUEST_IDS, ['train', 'steps', 'water', 'protein', 'sleep', 'breaks']);
  assert.deepEqual(questsFor(MON, state()).map((q) => q.id), QUEST_IDS);
});
test('protein target is 0.8 g per lb', () => {
  assert.equal(questsFor(MON, state()).find((q) => q.id === 'protein').target, 176);
});
test('a full day is complete; one short quest is not', () => {
  assert.equal(dayComplete(MON, state(completeOn(MON))), true);
  const s = state(completeOn(MON));
  s.days[MON] = { ...fullDay, waterMl: 2750 };
  assert.equal(dayComplete(MON, s), false);
});
test('Sunday train is auto-done rest; weekend breaks are auto-done', () => {
  const sun = questsFor(SUN, state());
  assert.equal(sun.find((q) => q.id === 'train').done, true);
  assert.equal(sun.find((q) => q.id === 'train').auto, true);
  assert.equal(questsFor(SAT, state()).find((q) => q.id === 'breaks').done, true);
  assert.equal(questsFor(FRI, state()).find((q) => q.id === 'breaks').done, false);
});
test('first rollover only records the date', () => {
  const s = rollover(state(), TUE);
  assert.equal(s.lastRollover, MON);
  assert.equal(s.streak, 0);
  assert.equal(s.penalty, null);
});
test('complete day adds to streak', () => {
  const s = rollover(state({ ...completeOn(MON), lastRollover: '2026-12-06', streak: 2, bestStreak: 2 }), TUE);
  assert.equal(s.streak, 3);
  assert.equal(s.bestStreak, 3);
  assert.equal(s.penalty, null);
});
test('missed day creates a penalty for today and holds the streak', () => {
  const s = rollover(state({ lastRollover: '2026-12-06', streak: 5 }), TUE);
  assert.equal(s.streak, 5);
  assert.equal(s.penalty.day, TUE);
  assert.ok(PENALTIES.includes(s.penalty.text));
  assert.equal(s.penalty.done, false);
});
test('finished penalty saves the streak', () => {
  const s0 = rollover(state({ lastRollover: '2026-12-06', streak: 5 }), TUE);
  const s1 = rollover({ ...s0, ...completeOn(TUE), penalty: { ...s0.penalty, done: true } }, WED);
  assert.equal(s1.streak, 6);
  assert.equal(s1.penalty, null);
  assert.equal(s1.penaltyLog.length, 1);
});
test('skipped penalty resets the streak', () => {
  const s0 = rollover(state({ lastRollover: '2026-12-06', streak: 5 }), TUE);
  const s1 = rollover(s0, WED);
  assert.equal(s1.streak, 0);
  assert.equal(s1.penalty, null);
});
test('several days away resets once and leaves at most one penalty', () => {
  const s = rollover(state({ lastRollover: MON, streak: 9, bestStreak: 9 }), FRI);
  assert.equal(s.streak, 0);
  assert.equal(s.bestStreak, 9);
  assert.ok(s.penalty === null || s.penalty.day === FRI);
  assert.equal(s.lastRollover, THU);
});
test('rollover is idempotent', () => {
  const base = state({ ...completeOn(MON), lastRollover: '2026-12-06', streak: 1 });
  assert.deepEqual(rollover(rollover(base, WED), WED), rollover(base, WED));
});
test('displayStreak counts today once complete', () => {
  const s = state({ ...completeOn(TUE), streak: 4 });
  assert.equal(displayStreak(s, TUE), 5);
  assert.equal(displayStreak(s, WED), 4);
});

test('changing the profile later does not change a judged day', () => {
  const s = rollover(state({ ...completeOn(MON), lastRollover: '2026-12-06' }), TUE);
  assert.equal(dayComplete(MON, s), true);
  const heavier = { ...s, profile: { ...profile, weightLb: 260, waterMl: 4000 } };
  assert.equal(dayComplete(MON, heavier), true);
  assert.equal(questsFor(MON, heavier).find((q) => q.id === 'protein').target, 176);
  assert.equal(questsFor(TUE, heavier).find((q) => q.id === 'protein').target, 208);
});

test('an unfinished workout with sets from an earlier day is finished at rollover', () => {
  const w = { id: 'x', key: MON, sessionId: 'upperA', finished: false, sets: [{ exId: 'bench', weight: 100, reps: 8 }] };
  const s = rollover(state({ days: { [MON]: fullDay }, workouts: [w], lastRollover: '2026-12-06' }), TUE);
  assert.equal(s.workouts[0].finished, true);
  assert.equal(s.streak, 1);
  assert.equal(s.penalty, null);
});

test('an empty unfinished workout from an earlier day is removed; today\'s stays', () => {
  const old = { id: 'a', key: MON, sessionId: 'upperA', finished: false, sets: [] };
  const now = { id: 'b', key: TUE, sessionId: 'lowerA', finished: false, sets: [] };
  const s = rollover(state({ workouts: [old, now], lastRollover: '2026-12-06' }), TUE);
  assert.deepEqual(s.workouts.map((w) => w.id), ['b']);
});
