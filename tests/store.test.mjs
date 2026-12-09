import { test } from 'node:test';
import assert from 'node:assert/strict';
import { STORAGE_KEY, defaultState, load, save, exportBackup, importBackup } from '../js/core/store.js';

function memStorage(init = {}) {
  const m = new Map(Object.entries(init));
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), raw: m };
}
const sample = () => ({
  ...defaultState(),
  profile: { name: 'Reon', weightLb: 220, trainTime: '18:00', bedtime: '23:00', waterMl: 3000, startKey: '2026-12-07' },
  days: { '2026-12-08': { steps: 9000, waterMl: 3000, proteinG: 180, sleep: true, breaks: 4 } },
  todos: [{ id: 't1', title: 'Buy hand wraps', due: null, done: false, doneKey: null }],
});

test('defaultState has the documented shape', () => {
  const s = defaultState();
  assert.equal(s.version, 1);
  assert.equal(s.profile, null);
  assert.deepEqual(s.days, {});
  assert.deepEqual(s.workouts, []);
  assert.equal(s.rankSeen, 'E');
  assert.equal(s.streak, 0);
});
test('save then load round-trips', () => {
  const st = memStorage();
  save(sample(), st);
  assert.deepEqual(load(st), sample());
});
test('load on empty storage gives default state', () => {
  assert.deepEqual(load(memStorage()), defaultState());
});
test('load on corrupt data keeps a copy and starts fresh', () => {
  const st = memStorage({ [STORAGE_KEY]: '{oops' });
  assert.deepEqual(load(st), defaultState());
  assert.equal(st.getItem(STORAGE_KEY + '.corrupt'), '{oops');
});
test('load fills fields missing from older saves', () => {
  const st = memStorage({ [STORAGE_KEY]: JSON.stringify({ version: 1, days: { a: {} } }) });
  const s = load(st);
  assert.deepEqual(s.days, { a: {} });
  assert.deepEqual(s.todos, []);
});
test('backup export/import round-trips', () => {
  assert.deepEqual(importBackup(exportBackup(sample())), sample());
});
test('import rejects bad files with a readable error', () => {
  assert.throws(() => importBackup('not json'), /not a valid backup/i);
  assert.throws(() => importBackup('{}'), /not an ASCEND backup/i);
  assert.throws(() => importBackup('{"app":"other"}'), /not an ASCEND backup/i);
  assert.throws(() => importBackup(JSON.stringify({ app: 'ascend', state: { version: 1, days: [], workouts: [], todos: [] } })), /damaged/i);
});

test('import rejects backups with damaged fields and leaves nothing half-applied', () => {
  const good = JSON.parse(exportBackup(defaultState()));
  const bad = (patch) => JSON.stringify({ ...good, state: { ...good.state, ...patch } });
  for (const patch of [{ penaltyLog: null }, { workouts: [null] }, { todos: [1] }, { weights: 'x' }, { days: { '2026-12-07': null } },
    { favorites: null }, { shadowsDefeated: [{}] }, { profile: 5 }, { penalty: 'x' }, { streak: 'a' }]) {
    assert.throws(() => importBackup(bad(patch)), /damaged/, JSON.stringify(patch));
  }
  assert.doesNotThrow(() => importBackup(bad({ profile: { name: 'Reon', weightLb: 200 } })));
});
