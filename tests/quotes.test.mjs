import { test } from 'node:test';
import assert from 'node:assert/strict';
import { QUOTES, quoteOfDay, quoteByTag, EPISODE_TITLES } from '../js/core/quotes.js';

const AUTHORS = ['Marcus Aurelius', 'Seneca', 'Epictetus', 'Inner Voice'];
const TAGS = ['discipline', 'adversity', 'effort', 'time', 'self-control'];

test('at least 45 stoic quotes and 15 Inner Voice lines', () => {
  assert.ok(QUOTES.filter((q) => q.by !== 'Inner Voice').length >= 45);
  assert.ok(QUOTES.filter((q) => q.by === 'Inner Voice').length >= 15);
});
test('every quote is short, attributed and tagged', () => {
  for (const q of QUOTES) {
    assert.ok(q.text.split(/\s+/).length <= 25, q.text);
    assert.ok(AUTHORS.includes(q.by), q.by);
    assert.ok(q.tags.length && q.tags.every((t) => TAGS.includes(t)), q.text);
  }
});
test('quote of the day is stable for a date and varies across dates', () => {
  assert.equal(quoteOfDay('2026-12-08'), quoteOfDay('2026-12-08'));
  const week = new Set(['01', '02', '03', '04', '05', '06', '07'].map((d) => quoteOfDay(`2026-12-${d}`).text));
  assert.ok(week.size >= 5);
});
test('quoteByTag returns a quote with that tag', () => {
  for (const tag of TAGS) assert.ok(quoteByTag(tag, 1).tags.includes(tag), tag);
});
test('30 original episode titles', () => {
  assert.equal(EPISODE_TITLES.length, 30);
  assert.equal(new Set(EPISODE_TITLES).size, 30);
});
