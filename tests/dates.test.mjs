import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dayKey, addDays, daysBetween, weekdayIndex, programWeek, isDeloadWeek, arcFor, episodeNumber } from '../js/core/dates.js';

test('dayKey uses local date', () => {
  assert.equal(dayKey(new Date(2026, 11, 8, 23, 59)), '2026-12-08');
});
test('addDays crosses year boundary', () => {
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(addDays('2027-01-01', -1), '2026-12-31');
});
test('daysBetween counts whole days', () => {
  assert.equal(daysBetween('2026-12-08', '2026-12-11'), 3);
  assert.equal(daysBetween('2026-03-07', '2026-03-10'), 3); // across a DST change
});
test('weekdayIndex is Monday-based', () => {
  assert.equal(weekdayIndex('2026-12-07'), 0);
  assert.equal(weekdayIndex('2026-12-13'), 6);
});
test('programWeek counts Monday-started weeks from start', () => {
  assert.equal(programWeek('2026-12-09', '2026-12-13'), 1);
  assert.equal(programWeek('2026-12-09', '2026-12-14'), 2);
  assert.equal(programWeek('2026-12-09', '2026-12-09'), 1);
});
test('isDeloadWeek every 7th week', () => {
  assert.equal(isDeloadWeek(7), true);
  assert.equal(isDeloadWeek(14), true);
  assert.equal(isDeloadWeek(6), false);
});
test('arcFor gives 6-week arcs with cycling titles', () => {
  assert.equal(arcFor(1).title, 'Foundation of Iron');
  assert.equal(arcFor(1).n, 1);
  assert.equal(arcFor(7).n, 2);
  assert.equal(arcFor(37).title, 'Foundation of Iron');
  assert.equal(arcFor(37).n, 7);
});
test('episodeNumber is next session count', () => {
  assert.equal(episodeNumber(0), 1);
  assert.equal(episodeNumber(22), 23);
});
