import { test } from 'node:test';
import assert from 'node:assert/strict';
import { deflateRawSync } from 'node:zlib';
import { parseCurrentEvents, parseTopStories } from '../js/core/news.js';
import { layout, moveBlock, placeTask, unplacedTasks } from '../js/core/calendar.js';
import { todayPlan, perDay, daysToFinish } from '../js/core/pages.js';
import { blocksFrom, paginate, parseEpub, resolve } from '../js/core/epub.js';
import { EXERCISE_MUSCLES, muscleSets, e1rm, volume, estimateMinutes, shade } from '../js/core/muscles.js';
import { SESSIONS } from '../js/core/program.js';
import { challenge, parseRedirect, authUrl, redirectUri, validClientId } from '../js/core/spotify.js';
import { defaultState } from '../js/core/store.js';
import { buildDay } from '../js/core/schedule.js';
import { shareAudio } from '../js/ui/sound.js';

test('timer sounds ask iOS to mix with other audio', () => {
  const nav = { audioSession: { type: 'auto' } };
  shareAudio(nav);
  assert.equal(nav.audioSession.type, 'ambient');
  assert.doesNotThrow(() => shareAudio({}));
});

test('current events wikitext becomes stories with categories and sources', () => {
  const wiki = `{{Current events|content=
<!-- All news items below this line -->
'''Armed conflicts and attacks'''
*[[Some war|The war]]
**[[City|The city]] is struck by a large attack overnight. [https://example.com/a (Reuters)]
'''Science and technology'''
*A [[probe]] reaches {{nowrap|its}} destination after seven years. [https://example.com/b (AP News)]
*Short. [https://example.com/c (AP)]
}}`;
  const items = parseCurrentEvents(wiki, '2026-12-09');
  assert.equal(items.length, 2);
  assert.deepEqual(items[0], { day: '2026-12-09', category: 'Armed conflicts and attacks', text: 'The city is struck by a large attack overnight.', source: 'Reuters', url: 'https://example.com/a' });
  assert.equal(items[1].category, 'Science and technology');
});

test('top stories are plain text with a Wikipedia link', () => {
  const [s] = parseTopStories([{ story: '<!--Dec 9--> In <a href="./Place">Place</a>, <b><a href="./Big_event">a big event</a></b> happens <i>(damage pictured)</i>.' }]);
  assert.equal(s.url, 'https://en.wikipedia.org/wiki/Big_event');
  assert.equal(s.text, 'In Place, a big event happens.');
});

test('overlapping events share the width', () => {
  const out = layout([{ id: 'a', start: 60, end: 180 }, { id: 'b', start: 90, end: 120 }, { id: 'c', start: 200, end: 230 }]);
  assert.deepEqual(out.map((x) => [x.item.id, x.col, x.cols]), [['a', 0, 2], ['b', 1, 2], ['c', 0, 1]]);
});

const MON = '2026-12-07', TUE = '2026-12-08';

test('dragging a weekly block moves that day only', () => {
  const s = defaultState();
  s.days[MON] = { doneBlocks: ['work-default'] };
  const work = buildDay(s, MON).items.find((b) => b.id === 'work-default');
  moveBlock(s, MON, work, 10 * 60 + 7, MON, 'copy');
  const moved = buildDay(s, MON).items.find((b) => b.id === 'copy');
  assert.equal(moved.start, 600);
  assert.equal(moved.end, 600 + 8 * 60);
  assert.equal(moved.done, true);
  assert.ok(!buildDay(s, MON).items.some((b) => b.id === 'work-default'));
  assert.ok(buildDay(s, TUE).items.some((b) => b.id === 'work-default'), 'other days keep the weekly block');
});

test('dragging a suggestion or a one-off keeps one copy', () => {
  const s = defaultState();
  const lunch = buildDay(s, MON).items.find((b) => b.id === 'auto:dinner');
  moveBlock(s, MON, lunch, 20 * 60, MON, 'd1');
  const first = buildDay(s, MON).items.find((b) => b.id === 'd1');
  moveBlock(s, MON, first, 21 * 60, TUE, 'unused');
  assert.equal(s.blocks.filter((b) => b.id === 'd1').length, 1);
  assert.equal(s.blocks.find((b) => b.id === 'd1').date, TUE);
  assert.ok(!buildDay(s, MON).items.some((b) => b.id === 'auto:dinner'));
});

test('a task dragged onto the day leaves the tray, and dragging again moves it', () => {
  const s = { ...defaultState(), todos: [{ id: 't1', title: 'Call the bank', done: false }] };
  placeTask(s, MON, s.todos[0], 14 * 60, 'b1');
  assert.equal(unplacedTasks(s, MON).length, 0);
  assert.equal(unplacedTasks(s, TUE).length, 1);
  placeTask(s, MON, s.todos[0], 16 * 60, 'b2');
  assert.equal(s.blocks.filter((b) => b.taskId === 't1').length, 1);
  assert.equal(s.blocks.find((b) => b.taskId === 't1').start, '16:00');
});

test('daily page target holds still while you read', () => {
  const book = { pages: 100, page: 20, plan: { perDay: 10 } };
  assert.deepEqual(todayPlan(book, MON), { from: 20, to: 30, count: 10, read: 0, left: 10, done: false });
  const later = { ...book, page: 26, dayStart: { key: MON, page: 20 } };
  assert.deepEqual(todayPlan(later, MON), { from: 20, to: 30, count: 10, read: 6, left: 4, done: false });
  assert.equal(todayPlan({ ...later, page: 31 }, MON).done, true);
  assert.equal(daysToFinish(book, MON), 8);
});

test('finish-by-date spreads the pages left', () => {
  assert.equal(perDay({ pages: 100, page: 0, plan: { by: '2026-12-16' } }, MON), 10);
  assert.equal(perDay({ pages: 100, page: 0, plan: { by: '2026-01-01' } }, MON), 100);
  assert.equal(todayPlan({ pages: 5, page: 5, plan: {} }, MON).done, true);
});

test('book text is plain and pages stay near the size', () => {
  const blocks = blocksFrom('<html><head><title>x</title></head><body><h1>One</h1><p>Hello &amp; <b>welcome</b>&#8212;in.</p><script>bad()</script></body></html>');
  assert.deepEqual(blocks, [{ type: 'h', text: 'One' }, { type: 'p', text: 'Hello & welcome—in.' }]);
  const long = [{ type: 'p', text: Array(700).fill('w').join(' ') }];
  const pages = paginate(long, 300);
  assert.equal(pages.length, 3);
  assert.equal(pages.flat().reduce((n, b) => n + b.text.split(' ').length, 0), 700);
  assert.equal(resolve('OEBPS/content.opf', 'Text/../ch%201.xhtml#a'), 'OEBPS/ch 1.xhtml');
});

// A tiny ZIP writer so the EPUB path is tested end to end.
function zip(files) {
  const parts = [], dir = [];
  let at = 0;
  for (const [name, body] of Object.entries(files)) {
    const n = Buffer.from(name), raw = Buffer.from(body), data = deflateRawSync(raw);
    const local = Buffer.alloc(30); local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(8, 8); local.writeUInt32LE(data.length, 18); local.writeUInt32LE(raw.length, 22); local.writeUInt16LE(n.length, 26);
    const central = Buffer.alloc(46); central.writeUInt32LE(0x02014b50, 0); central.writeUInt16LE(8, 10); central.writeUInt32LE(data.length, 20); central.writeUInt32LE(raw.length, 24); central.writeUInt16LE(n.length, 28); central.writeUInt32LE(at, 42);
    parts.push(local, n, data); dir.push(central, n); at += 30 + n.length + data.length;
  }
  const size = dir.reduce((a, b) => a + b.length, 0);
  const end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(Object.keys(files).length, 10); end.writeUInt32LE(size, 12); end.writeUInt32LE(at, 16);
  const all = Buffer.concat([...parts, ...dir, end]);
  return all.buffer.slice(all.byteOffset, all.byteOffset + all.length);
}

test('an EPUB opens into pages in spine order', async () => {
  const book = await parseEpub(zip({
    'META-INF/container.xml': '<container><rootfiles><rootfile full-path="OPS/book.opf"/></rootfiles></container>',
    'OPS/book.opf': '<package><metadata><dc:title>Tiny &amp; True</dc:title><dc:creator>A. Writer</dc:creator></metadata><manifest><item id="b" href="two.xhtml"/><item id="a" href="one.xhtml"/></manifest><spine><itemref idref="a"/><itemref idref="b"/></spine></package>',
    'OPS/one.xhtml': '<body><p>First chapter.</p></body>',
    'OPS/two.xhtml': '<body><p>Second chapter.</p></body>',
  }));
  assert.equal(book.title, 'Tiny & True');
  assert.equal(book.author, 'A. Writer');
  assert.deepEqual(book.pages.flat().map((b) => b.text), ['First chapter.', 'Second chapter.']);
  await assert.rejects(parseEpub(new ArrayBuffer(40)), /readable EPUB/);
});

test('every programmed exercise has muscles, and the numbers add up', () => {
  for (const s of Object.values(SESSIONS)) for (const e of s.exercises) assert.ok(EXERCISE_MUSCLES[e.id], e.id);
  assert.deepEqual(muscleSets([{ exId: 'bench', sets: 4 }]), { chest: 4, 'front-deltoids': 2, triceps: 2 });
  assert.equal(e1rm(150, 5), 175);
  assert.equal(e1rm(200, 1), 200);
  assert.equal(volume([{ weight: 100, reps: 5 }, { weight: 0, reps: 10 }]), 500);
  assert.ok(estimateMinutes('upperA') >= 45);
  assert.equal(estimateMinutes('rest'), 0);
  assert.deepEqual([shade(0, 4), shade(1, 4), shade(2, 4), shade(4, 4)], [0, 1, 2, 3]);
});

test('spotify sign-in builds a PKCE request', async () => {
  // Known pair from RFC 7636.
  assert.equal(await challenge('dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk'), 'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM');
  const url = new URL(await authUrl({ clientId: 'abc', redirect: 'https://x.test/app/', verifier: 'v', state: 's' }));
  assert.equal(url.searchParams.get('code_challenge_method'), 'S256');
  assert.equal(url.searchParams.get('redirect_uri'), 'https://x.test/app/');
  assert.deepEqual(parseRedirect('https://x.test/app/?code=Q1&state=s#music'), { code: 'Q1', state: 's', error: null });
  assert.equal(redirectUri({ origin: 'https://x.test', pathname: '/app/index.html' }), 'https://x.test/app/');
  assert.equal(validClientId('0123456789abcdef0123456789abcdef'), true);
  assert.equal(validClientId('nope'), false);
});
