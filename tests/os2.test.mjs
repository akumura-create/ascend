import test from 'node:test';
import assert from 'node:assert/strict';
import { defaultState, exportBackup, importBackup, upgrade } from '../js/core/store.js';
import { toggleDone, statusOf, questStreak, nextDifficulty, xpFor } from '../js/core/missions.js';
import { totalXp, XP } from '../js/core/xp.js';
import { pickQuest, shouldAlert, inQuietHours, systemCfg, SYSTEM_QUESTS } from '../js/core/system.js';
import { searchNotes, blocks, toggleCheck, inline } from '../js/core/notes.js';
import { newCard, review, dueCards, cardsFromText } from '../js/core/cards.js';
import { readingStats, addRead } from '../js/core/reading.js';
import { buildDay, dayStatus } from '../js/core/schedule.js';
import { period, achievements, patterns } from '../js/core/analytics.js';
import { runTool, contextText, respond, persona } from '../js/core/assistant.js';
import { toGroq, fromGroq, isGroqKey } from '../js/core/groq.js';
import { bagPlan, phaseAt } from '../js/core/timer.js';

const MON = '2026-12-07';
let n = 0;
const uid = () => 't' + ++n;
const base = () => ({ ...defaultState(), profile: { name: 'T', bedtime: '23:00', trainTime: '18:00', bodyweight: 180 } });
const mission = (patch) => ({ id: uid(), title: 'Q', category: 'Physical', difficulty: 'hard', repeat: 'daily', created: '2026-12-01', ...patch });

test('quests: XP by difficulty, undo, recurrence, streak and deadline', () => {
  const s = base();
  const q = mission();
  s.missions.push(q);
  const before = totalXp(s);
  assert.equal(toggleDone(s, q.id, MON, uid()), 50);
  assert.equal(totalXp(s) - before, 50);
  assert.equal(statusOf(s, q, MON), 'completed');
  assert.equal(statusOf(s, q, '2026-12-08'), 'active');
  toggleDone(s, q.id, '2026-12-08', uid());
  assert.equal(questStreak(s, q, '2026-12-09'), 2);
  assert.equal(toggleDone(s, q.id, '2026-12-08', uid()), -50);
  assert.equal(statusOf(s, mission({ repeat: 'once', deadline: '2026-12-01' }), MON), 'failed');
  assert.equal(statusOf(s, mission({ repeat: 'days', days: [1] }), MON), 'off');
  assert.equal(xpFor({ xp: 9999 }), 100);
  assert.equal(nextDifficulty(s, q, MON), null);
  s.missions = [];
  assert.ok(totalXp(s) > before, 'history keeps its XP after the quest is deleted');
});

test('system quests: no repeats, custom XP, daily cap, quiet hours', () => {
  const s = base();
  const seen = new Set();
  for (let i = 0; i < 8; i++) {
    const q = pickQuest(s, { key: MON, nowMin: 10 * 60 });
    assert.ok(!seen.has(q.text));
    seen.add(q.text);
    s.system.log.push({ id: uid(), key: MON, text: q.text, status: 'done', xp: 25 });
  }
  assert.equal(totalXp(s), 25 * XP.systemCap);
  const cfg = systemCfg(s);
  assert.equal(inQuietHours(cfg, new Date(2026, 11, 7, 23, 0).getTime()), true);
  assert.equal(inQuietHours(cfg, new Date(2026, 11, 7, 12, 0).getTime()), false);
  assert.equal(shouldAlert(base(), MON, new Date(2026, 11, 7, 12, 0).getTime()), true);
  assert.equal(shouldAlert(base(), MON, new Date(2026, 11, 7, 3, 0).getTime()), false);
  const only = base();
  only.system.off = SYSTEM_QUESTS.map((q) => q.text);
  assert.equal(pickQuest(only, { key: MON }), null);
});

test('notes: search, tags, folders, checklist toggle, safe inline parsing', () => {
  const notes = [{ title: 'Alpha', body: '- [ ] call mum', tags: ['family'], folder: 'Personal', updated: '2026-12-01' }, { title: 'Beta', body: 'idea', tags: [], folder: 'Ideas', pinned: true, updated: '2026-11-01' }];
  assert.deepEqual(searchNotes(notes).map((x) => x.title), ['Beta', 'Alpha']);
  assert.equal(searchNotes(notes, '#family mum').length, 1);
  assert.equal(searchNotes(notes, '', 'Ideas')[0].title, 'Beta');
  assert.equal(blocks(notes[0].body)[0].type, 'check');
  assert.equal(toggleCheck(notes[0].body, 0), '- [x] call mum');
  assert.deepEqual(inline('<img onerror=x> **b**').map((r) => r[0]), ['text', 'b']);
});

test('flashcards: intervals grow on recall and reset on a miss', () => {
  let c = newCard('q', 'a', MON, 'c1');
  assert.equal(dueCards([c], MON).length, 1);
  c = review(c, 2, MON);
  assert.equal(c.due, '2026-12-08');
  c = review(c, 2, c.due);
  assert.equal(c.interval, 6);
  c = review(c, 2, c.due);
  assert.ok(c.interval > 6);
  c = review(c, 0, c.due);
  assert.equal(c.interval, 0);
  assert.deepEqual(cardsFromText('- Capital of France :: Paris\nplain line'), [['Capital of France', 'Paris']]);
});

test('reading stats come from the log and survive a backup', () => {
  const s = base();
  addRead(s, MON, 25, 10);
  addRead(s, '2026-12-06', 15, 5);
  s.readSessions.push({ id: 'r', key: MON, min: 25, pages: 10 });
  const back = importBackup(exportBackup(s));
  const st = readingStats(back, MON);
  assert.deepEqual([st.streak, st.weekMin, st.pages, st.avgSession], [2, 40, 15, 25]);
});

test('old saves gain the new fields without losing anything', () => {
  const s = upgrade({ version: 1, profile: { name: 'R' }, todos: [{ id: '1', title: 'x' }], system: { enabled: false, perDay: 3, log: [], lastAt: 0 } });
  assert.deepEqual([s.missions, s.questLog, s.flashcards, s.reflections], [[], [], [], []]);
  assert.equal(s.todos.length, 1);
  assert.equal(systemCfg(s).perDay, 3);
  assert.equal(systemCfg(s).quietStart, '21:00');
});

test('schedule: events repeat on their days, done and reminders persist, status is right', () => {
  const s = base();
  s.blocks.push({ id: 'g', title: 'Class', start: '19:00', end: '20:00', days: [0], remind: 15 });
  assert.ok(buildDay(s, MON).items.some((b) => b.id === 'g'));
  assert.ok(buildDay(s, '2026-12-14').items.some((b) => b.id === 'g'));
  assert.ok(!buildDay(s, '2026-12-08').items.some((b) => b.id === 'g'));
  s.days[MON] = { doneBlocks: ['g'] };
  const now = dayStatus(buildDay(s, MON), 10 * 60);
  assert.equal(now.current.title, 'Work');
  assert.equal(now.left, 7 * 60);
  assert.equal(now.completed, 1);
});

test('analytics counts only what happened', () => {
  const s = base();
  assert.equal(period(s, MON, 7).missions, 0);
  const q = mission();
  s.missions.push(q);
  toggleDone(s, q.id, MON, uid());
  assert.equal(period(s, MON, 7).missions, 1);
  assert.equal(achievements(s, MON).find((a) => a.name === 'First quest').got, true);
  assert.ok(Array.isArray(patterns(s, MON)));
});

test('assistant tools change data only when they succeed', () => {
  const s = base();
  const opts = { today: MON, uid };
  assert.match(runTool(s, 'add_event', { title: 'Gym', start: '18:00', end: '19:00', days: [0] }, opts), /Event added/);
  assert.throws(() => runTool(s, 'add_event', { title: 'Bad', start: 'six', end: '19:00' }, opts));
  assert.equal(s.blocks.length, 2);
  runTool(s, 'add_note', { title: 'Sourdough', body: 'feed starter' }, opts);
  assert.match(runTool(s, 'search_notes', { query: 'starter' }, opts), /Sourdough/);
  runTool(s, 'create_quest', { title: 'Run', difficulty: 'impossible' }, opts);
  assert.equal(s.missions[0].difficulty, 'medium');
  assert.match(contextText({ state: s, today: MON, nowMin: 600 }), /Run/);
  assert.match(persona('Mika'), /You are Mika,/);
});

test('offline mode never pretends to converse', () => {
  const r = respond('how are you feeling today friend', { state: base(), today: MON, nowMin: 600 });
  assert.ok(r.unknown);
  assert.match(r.text, /AI is unavailable/);
});

test('boxing: push starts 30 s before the bell and transitions are in order', () => {
  const plan = bagPlan({ rounds: 2, workSec: 120, restSec: 30, burstSec: 30 });
  assert.equal(phaseAt(plan, 89000).burstInMs > 0, true);
  assert.equal(phaseAt(plan, 90000).burstInMs, 0);
  assert.equal(phaseAt(plan, 121000).kind, 'rest');
  assert.equal(phaseAt(plan, 151000).round, 2);
  assert.equal(phaseAt(plan, 9e6).done, true);
});

test('groq: requests and tool replies translate both ways', () => {
  const body = toGroq({ system: 's', tools: [{ name: 'add_task', description: 'd', input_schema: { type: 'object' } }], messages: [
    { role: 'user', content: 'hi' },
    { role: 'assistant', content: [{ type: 'tool_use', id: 'a', name: 'add_task', input: { title: 'x' } }] },
    { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'a', content: 'ok' }] },
  ] });
  assert.deepEqual(body.messages.map((m) => m.role), ['system', 'user', 'assistant', 'tool']);
  assert.equal(body.tools[0].function.name, 'add_task');
  const back = fromGroq({ choices: [{ message: { content: null, tool_calls: [{ id: 'b', function: { name: 'remember', arguments: '{"fact":"f"}' } }] } }] });
  assert.equal(back.stop_reason, 'tool_use');
  assert.equal(back.content[0].input.fact, 'f');
  assert.deepEqual(fromGroq({ choices: [{ message: { content: 'done' } }] }), { stop_reason: 'end_turn', content: [{ type: 'text', text: 'done' }] });
  assert.equal(isGroqKey('gsk_abc'), true);
  assert.equal(isGroqKey('sk-ant-abc'), false);
});
