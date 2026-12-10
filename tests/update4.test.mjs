import { test } from 'node:test';
import assert from 'node:assert/strict';
import { todayPlan, jumpTo } from '../js/core/pages.js';
import { coverItem, chaptersOf } from '../js/core/epub.js';
import { advise, CUES, daysInARow, stalledLift } from '../js/core/coach.js';
import { SESSIONS } from '../js/core/program.js';
import { parseForecast, outfit, skyName } from '../js/core/weather.js';
import { totalXp } from '../js/core/xp.js';
import { defaultState } from '../js/core/store.js';

const TODAY = '2026-12-10'; // a Thursday: Upper B
const book = (over = {}) => ({ id: 'b', pages: 200, page: 20, plan: { perDay: 10 }, ...over });
const done = (key, sets = [], extra = {}) => ({ id: key + Math.random(), key, sessionId: 'upperA', finished: true, sets, ...extra });
const withWorkouts = (workouts, days = {}) => ({ ...defaultState(), workouts, days });

test('jumping to a page moves the bookmark without counting skipped pages', () => {
  const read = { ...book({ page: 24 }), dayStart: { key: TODAY, page: 20 } }; // 4 read today
  const moved = jumpTo(read, 150, TODAY);
  assert.equal(moved.page, 150);
  const plan = todayPlan(moved, TODAY);
  assert.deepEqual([plan.read, plan.left, plan.to], [4, 6, 156]);
  assert.equal(todayPlan({ ...moved, page: 156 }, TODAY).done, true);
});

test('jumping stays inside the book and never loses a finished day', () => {
  assert.equal(jumpTo(book(), 9999, TODAY).page, 199);
  assert.equal(jumpTo(book(), -5, TODAY).page, 0);
  const finished = { ...book({ page: 30 }), dayStart: { key: TODAY, page: 20 } };
  assert.equal(todayPlan(jumpTo(finished, 3, TODAY), TODAY).done, true);
});

test('epub cover and chapters are found', () => {
  const items = [{ id: 'x', href: 'x.jpg', 'media-type': 'image/jpeg' }, { id: 'img1', href: 'a.jpg', 'media-type': 'image/jpeg' }];
  assert.equal(coverItem('<meta name="cover" content="img1"/>', items).id, 'img1');
  assert.equal(coverItem('', items), null);
  assert.deepEqual(chaptersOf([[{ type: 'p', text: 'a' }], [{ type: 'h', text: 'Two' }]]), [{ page: 1, title: 'Two' }]);
});

test('every exercise in the program has coaching cues', () => {
  for (const s of Object.values(SESSIONS)) for (const e of s.exercises) assert.ok(CUES[e.id]?.length >= 3, e.id);
});

test('coach asks for less when you are beat up or have trained five days straight', () => {
  const rough = advise(withWorkouts([], { [TODAY]: { feel: 'rough' } }), TODAY);
  assert.deepEqual(rough.actions, ['light']);
  const run = withWorkouts(['05', '06', '07', '08', '09'].map((d) => done(`2026-12-${d}`)));
  assert.equal(daysInARow(run, TODAY), 5);
  assert.deepEqual(advise(run, TODAY).actions, ['light']);
});

test('coach adds work on a thin week and calls out a stalled lift', () => {
  const thin = withWorkouts([done('2026-11-30'), done('2026-12-01'), done('2026-12-08')]);
  assert.deepEqual(advise(thin, TODAY).actions, ['cindy']);
  const set = (w) => [{ exId: 'bench', weight: w, reps: 5 }];
  const stuck = withWorkouts([done('2026-11-01', set(150)), done('2026-11-08', set(145)), done('2026-11-15', set(150)), done('2026-11-22', set(150))]);
  assert.equal(stalledLift(stuck), 'Bench press');
});

test('Cindy rounds earn XP', () => {
  const plain = totalXp(withWorkouts([done(TODAY, [], { sessionId: 'cindy' })]));
  const rounds = totalXp(withWorkouts([done(TODAY, [], { sessionId: 'cindy', cindyRounds: 10 })]));
  assert.equal(rounds - plain, 50);
});

test('forecast turns into an outfit', () => {
  const w = parseForecast({ current: { temperature_2m: 38.4, apparent_temperature: 31.6, weather_code: 61, wind_speed_10m: 20 }, daily: { temperature_2m_max: [45], temperature_2m_min: [30], precipitation_probability_max: [80], uv_index_max: [2], weather_code: [61] } });
  assert.deepEqual([w.temp, w.feels, skyName(w.code)], [38, 32, 'Rain']);
  const o = outfit(w);
  assert.match(o.wear, /Heavy coat/);
  assert.deepEqual(o.extra, ['a rain shell or umbrella', 'something windproof']);
  assert.match(outfit({ ...w, feels: 90, rain: 0, wind: 0, uv: 9, code: 0, dayCode: 0, high: 92, low: 80 }).wear, /shorts/);
  assert.throws(() => parseForecast({}));
});
