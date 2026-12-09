import { test } from 'node:test';
import assert from 'node:assert/strict';
import { questsFor, dayComplete, rollover } from '../js/core/quests.js';
import { defaultState, exportBackup, importBackup, load } from '../js/core/store.js';
import { buildDay } from '../js/core/schedule.js';
import { pickQuest, shouldAlert, SYSTEM_QUESTS } from '../js/core/system.js';
import { turnTo } from '../js/core/reading.js';
import { habitStreak } from '../js/core/habits.js';
import { respond, isCommand, contextText } from '../js/core/assistant.js';

const base = () => ({ ...defaultState(), profile: { weightLb: 180, waterMl: 3000, bedtime: '23:00', trainTime: '18:00', startKey: '2026-01-05' } });
const MON = '2026-01-05', TUE = '2026-01-06', WED = '2026-01-07';
const ask = (text, state = base()) => respond(text, { state, today: MON, nowMin: 8 * 60 });

test('quests can be renamed, hidden, retargeted and added', () => {
  const s = { ...base(), questEdits: { sleep: { off: true }, steps: { target: 5000, label: 'Walk' } }, customQuests: [{ id: 'c_1', label: 'Japanese' }] };
  const qs = questsFor(MON, s);
  assert.deepEqual(qs.map((q) => q.id), ['train', 'steps', 'water', 'protein', 'breaks', 'c_1']);
  assert.equal(qs[1].label, 'Walk');
  assert.equal(qs[1].target, 5000);
});

test('editing quests does not rewrite judged days', () => {
  let s = { ...base(), lastRollover: '2026-01-04', days: { [MON]: { steps: 100 } } };
  s = rollover(s, TUE);
  s.customQuests = [{ id: 'c_1', label: 'New' }];
  assert.equal(questsFor(MON, s).length, 6);
  assert.equal(questsFor(TUE, s).length, 7);
});

test('a day with every quest hidden is never complete', () => {
  const s = { ...base(), questEdits: Object.fromEntries(['train', 'steps', 'water', 'protein', 'sleep', 'breaks'].map((id) => [id, { off: true }])) };
  assert.equal(dayComplete(MON, s), false);
});

test('schedule fits suggestions around fixed blocks without overlaps', () => {
  const s = { ...base(), blocks: [{ id: 'w', title: 'Work', start: '09:00', end: '17:00', days: [0, 1, 2, 3, 4] }] };
  const { items: all, busyHours } = buildDay(s, MON);
  const items = all.filter((b) => b.id !== 'auto:lunch'); // lunch sits inside the work block on purpose
  assert.equal(busyHours, 8);
  for (let i = 1; i < items.length; i++) assert.ok(items[i].start >= items[i - 1].end, items[i].title);
  assert.ok(items.some((b) => b.id === 'auto:train' && b.start === 18 * 60));
  assert.equal(buildDay(s, '2026-01-10').busyHours, 0);
});

test('system alerts respect hours, gap and daily limit', () => {
  const noon = new Date(2026, 0, 5, 12).getTime();
  assert.equal(shouldAlert(base(), MON, noon), true);
  assert.equal(shouldAlert(base(), MON, new Date(2026, 0, 5, 23).getTime()), false);
  assert.equal(shouldAlert({ ...base(), system: { enabled: true, perDay: 2, lastAt: noon - 1000, log: [] } }, MON, noon), false);
  const two = [{ key: MON, status: 'done' }, { key: MON, status: 'done' }];
  assert.equal(shouldAlert({ ...base(), system: { enabled: true, perDay: 2, lastAt: 0, log: two } }, MON, noon), false);
  assert.ok(SYSTEM_QUESTS.some((q) => q.text === pickQuest(base(), { weak: ['Intellectual'], rand: () => 0.5 }).text));
});

test('page turns count only forward progress and finish books', () => {
  assert.deepEqual(turnTo({ pages: 100, page: 90 }, 150), { read: 10, book: { pages: 100, page: 100, status: 'done' } });
  assert.equal(turnTo({ pages: 100, page: 50 }, 20).read, 0);
});

test('habit streak keeps counting while today is still open', () => {
  const s = { ...base(), days: { [MON]: { habits: ['a'] }, [TUE]: { habits: ['a'] } } };
  assert.equal(habitStreak(s, 'a', WED), 2);
  assert.equal(habitStreak(s, 'a', TUE), 2);
});

test('assistant commands produce actions', () => {
  assert.deepEqual(ask('add task call mom').actions, [{ type: 'todo', title: 'call mom' }]);
  assert.deepEqual(ask('add work 9am to 5pm weekdays').actions[0].block, { title: 'work', start: '09:00', end: '17:00', days: [0, 1, 2, 3, 4] });
  assert.equal(ask('remember that I hate mornings').actions[0].fact, 'I hate mornings');
  assert.equal(ask('break down learning Spanish').actions[0].type, 'goal');
  assert.equal(isCommand('add task x'), true);
  assert.equal(isCommand('how are you'), false);
});

test('assistant answers from app data', () => {
  assert.match(ask('brief me').text, /Today is Upper A/);
  assert.match(ask("I'm feeling chatty").text, /AI is unavailable/);
  assert.match(contextText({ state: base(), today: MON, nowMin: 480 }), /Quests: Train \[open\]/);
});

test('a backup round-trips the new data and never holds an API key', () => {
  const s = { ...base(), notes: [{ id: 'n', title: 't', body: 'b' }], goals: [{ id: 'g', title: 'x', steps: [] }] };
  const text = exportBackup(s);
  assert.equal(importBackup(text).notes.length, 1);
  assert.ok(!text.includes('apikey'));
  assert.throws(() => importBackup(JSON.stringify({ app: 'ascend', state: { ...s, goals: [{}] } })));
});

test('weekday work hours are added once to older saves and stay deleted', () => {
  const mem = (v) => ({ getItem: () => JSON.stringify(v), setItem() {} });
  const old = load(mem({ version: 1, blocks: [] }));
  assert.deepEqual(old.blocks.map((b) => [b.title, b.start, b.end, b.days.length]), [['Work', '09:00', '17:00', 5]]);
  assert.equal(load(mem({ ...old, blocks: [] })).blocks.length, 0);
  assert.equal(load(mem({ version: 1, blocks: [{ id: 'x', title: 'work', start: '08:00', end: '16:00', days: [0] }] })).blocks.length, 1);
});
