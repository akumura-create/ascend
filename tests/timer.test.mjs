import { test } from 'node:test';
import assert from 'node:assert/strict';
import { restTimer, remainingMs, restSecondsFor, bagPlan, phaseAt, elapsed } from '../js/core/timer.js';

const plan = bagPlan({ rounds: 8, workSec: 180, restSec: 60, burstSec: 25 });

test('rest timer counts down from timestamps and never goes negative', () => {
  const t = restTimer(90, 0);
  assert.equal(remainingMs(t, 30_000), 60_000);
  assert.equal(remainingMs(t, 200_000), 0);
});
test('heavy lifts rest longer', () => {
  assert.equal(restSecondsFor({ heavy: true }), 150);
  assert.equal(restSecondsFor({ heavy: false }), 75);
});
test('bag plan has work/rest phases and no rest after the last round', () => {
  assert.equal(plan.length, 15);
  assert.equal(plan.at(-1).kind, 'work');
  assert.equal(plan.at(-1).endMs, (8 * 180 + 7 * 60) * 1000);
});
test('phaseAt start of round 1', () => {
  const p = phaseAt(plan, 0);
  assert.equal(p.kind, 'work');
  assert.equal(p.round, 1);
  assert.equal(p.remainingMs, 180_000);
  assert.equal(p.done, false);
});
test('phaseAt in first rest', () => {
  const p = phaseAt(plan, 185_000);
  assert.equal(p.kind, 'rest');
  assert.equal(p.round, 1);
  assert.equal(p.burstInMs, null);
});
test('burst timing', () => {
  assert.equal(phaseAt(plan, 160_000).burstInMs, 0);
  assert.equal(phaseAt(plan, 100_000).burstInMs, 55_000);
});
test('resuming after the screen was locked lands in the right round', () => {
  const p = phaseAt(plan, 9 * 60_000); // 540 s: r1 work 0-180, rest -240, r2 -420, rest -480, r3 work 480-660
  assert.equal(p.kind, 'work');
  assert.equal(p.round, 3);
  assert.equal(p.remainingMs, 120_000);
  assert.equal(phaseAt(plan, 10_000_000).done, true);
});
test('elapsed subtracts paused time, including an active pause', () => {
  assert.equal(elapsed({ startedAt: 0, pausedAt: null, pausedTotal: 10_000 }, 60_000), 50_000);
  assert.equal(elapsed({ startedAt: 0, pausedAt: 40_000, pausedTotal: 0 }, 60_000), 40_000);
});
