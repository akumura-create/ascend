// The Reading Room: books and articles, sessions, annotations, analytics and spaced-repetition cards.
import { h, uid, ring, shortDate, sheet } from './dom.js';
import { formSheet, field, input, area, select, stack, header, section, empty } from './forms.js';
import { STATUSES, goalMinutes, readOn, bookProgress, turnTo, addRead, readingStats } from '../core/reading.js';
import { GRADES, newCard, review, dueCards, cardsFromText } from '../core/cards.js';
import { addDays } from '../core/dates.js';
import { generateCards, hasKey } from './yukino.js';
import { readBook, newBook, coverFor } from './import.js';
import { deleteFile } from './files.js';
import { todayPlan, daysToFinish, perDay, jumpTo } from '../core/pages.js';

let view = 'shelf';
let filter = 'all';
let query = '';
let sort = 'recent';

const FILTERS = [['all', 'All'], ['reading', 'Reading'], ['want', 'To read'], ['done', 'Finished']];

function editBook(ctx, book = null) {
  const title = input(book?.title, { placeholder: 'Title', maxlength: 140 });
  const type = select([['book', 'Book'], ['article', 'Article']], book?.type || 'book');
  const author = input(book?.author, { placeholder: 'Author', maxlength: 80 });
  const category = input(book?.category, { placeholder: 'Category, e.g. Philosophy', maxlength: 30 });
  const url = input(book?.url, { type: 'url', placeholder: 'Link (optional)' });
  const pages = input(book?.pages || '', { type: 'number', inputmode: 'numeric', placeholder: 'Total pages' });
  const page = input(book?.page || '', { type: 'number', inputmode: 'numeric', placeholder: '0' });
  const status = select(STATUSES, book?.status || 'reading');
  const summary = area(book?.summary, { rows: 4, placeholder: 'Summary in your own words' });
  const quotes = area(book?.quotes, { rows: 4, placeholder: 'Quotations worth keeping' });
  const notes = area(book?.thoughts, { rows: 4, placeholder: 'Annotations. Lines like “Question :: Answer” can become flashcards.' });
  formSheet(book ? 'Edit entry' : 'Add to the shelf', stack(type, title, author, category, url, h('div', { class: 'row' }, field('Pages', pages), field('On page', page)), status, field('Summary', summary), field('Quotations', quotes), field('Annotations', notes)), {
    onSave: () => {
      if (!title.value.trim()) { title.focus(); return false; }
      const total = book?.file ? book.pages : Math.max(0, Math.floor(Number(pages.value) || 0));
      const base = { ...(book || { id: uid(), added: ctx.today, page: 0 }), type: type.value, title: title.value.trim(), author: author.value.trim(), category: category.value.trim(), url: url.value.trim(), pages: total, summary: summary.value, quotes: quotes.value, thoughts: notes.value };
      const turned = turnTo(base, Number(page.value) || 0);
      const next = { ...turned.book, status: status.value, finished: status.value === 'done' ? book?.finished || ctx.today : null };
      ctx.update((s) => {
        const i = s.books.findIndex((b) => b.id === next.id);
        if (i >= 0) s.books[i] = next; else s.books.push(next);
        if (book && turned.read) addRead(s, ctx.today, 0, turned.read);
      });
      return true;
    },
    onDelete: book ? () => removeBook(ctx, book.id) : null,
    deleteLabel: 'Remove from library',
  });
}

function removeBook(ctx, id) {
  deleteFile(id);
  ctx.update((s) => { s.books = s.books.filter((b) => b.id !== id); });
}

// A book's picture: its real cover once loaded, otherwise its title set like one.
function cover(book) {
  const el = h('span', { class: 'cover' }, h('span', { class: 'ct' }, h('b', {}, book.title), h('small', {}, book.author || '')));
  el.style.setProperty('--hue', [...book.title].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 360, 7));
  if (book.file) coverFor(book).then((url) => { if (url) el.replaceChildren(h('img', { src: url, alt: '' })); }).catch(() => {});
  return el;
}

function pageSheet(ctx, book) {
  const page = input(Math.min(book.pages, (book.page || 0) + 1), { type: 'number', inputmode: 'numeric', min: 1, max: book.pages });
  formSheet('Go to page', field(`Page, 1 to ${book.pages}`, page), { saveLabel: 'Open', onSave: () => {
    const n = Math.floor(Number(page.value));
    if (!(n >= 1)) return false;
    ctx.update((s) => {
      const i = s.books.findIndex((x) => x.id === book.id);
      s.books[i] = jumpTo(s.books[i], n - 1, ctx.today);
    }, { render: false });
    ctx.go('reader', { id: book.id });
    return true;
  } });
}

async function makeCards(ctx, book, button) {
  const text = [book.summary, book.quotes, book.thoughts].filter(Boolean).join('\n');
  if (!text.trim()) { button.textContent = 'Write a summary or annotations first'; return; }
  const typed = cardsFromText(text);
  if (typed.length) {
    const have = new Set(ctx.state.flashcards.map((c) => c.front));
    const fresh = typed.filter(([f]) => !have.has(f));
    ctx.update((s) => { s.flashcards.push(...fresh.map(([f, b]) => newCard(f, b, ctx.today, uid(), book.title))); });
    button.textContent = `${fresh.length} cards made from your “::” lines`;
    return;
  }
  if (!hasKey()) { button.textContent = 'AI unavailable: add “Question :: Answer” lines, or an API key'; return; }
  button.disabled = true; button.textContent = 'Asking…';
  try { button.textContent = await generateCards(ctx, book.title, text); ctx.render(); } catch (e) { button.textContent = e.message; button.disabled = false; }
}

function bookSheet(ctx, book) {
  const mk = h('button', { class: 'btn block', type: 'button' }, 'Make flashcards');
  mk.addEventListener('click', () => makeCards(ctx, book, mk));
  const part = (label, text) => (text ? h('div', {}, h('div', { class: 'eyebrow' }, label), h('div', { class: 'pre' }, text)) : null);
  const then = (fn) => () => { close(); fn(); };
  let armed = false;
  const remove = h('button', { class: 'btn danger block', type: 'button', onClick: () => {
    if (!armed) { armed = true; remove.textContent = 'Tap again to remove'; return; }
    close(); removeBook(ctx, book.id);
  } }, 'Remove from library');
  const close = sheet(book.title, stack(
    h('div', { class: 'bookhead' }, cover(book), h('div', {}, h('div', {}, book.author || 'Unknown author'),
      h('div', { class: 'sub' }, [book.pages ? `Page ${book.page || 0} of ${book.pages}` : null, book.category, book.type === 'article' ? 'Article' : null].filter(Boolean).join(' · ')))),
    book.url && /^https?:\/\//i.test(book.url) ? h('a', { class: 'link', href: book.url, target: '_blank', rel: 'noopener' }, 'Open link') : null,
    book.file ? h('button', { class: 'btn primary block', type: 'button', onClick: then(() => ctx.go('reader', { id: book.id })) }, 'Read') : null,
    book.file ? h('div', { class: 'row' },
      h('button', { class: 'btn', type: 'button', style: { flex: 1 }, onClick: then(() => pageSheet(ctx, book)) }, 'Go to page'),
      h('button', { class: 'btn', type: 'button', style: { flex: 1 }, onClick: then(() => planSheet(ctx, book)) }, 'Daily pages')) : null,
    part('Summary', book.summary), part('Quotations', book.quotes), part('Annotations', book.thoughts),
    h('button', { class: 'btn block', type: 'button', onClick: then(() => editBook(ctx, ctx.state.books.find((b) => b.id === book.id))) }, 'Edit details'),
    mk, remove));
}

// How fast to get through an imported book: a fixed number of pages, or finish by a date.
function planSheet(ctx, book) {
  const mode = select([['pages', 'A set number of pages a day'], ['date', 'Finish by a date']], book.plan?.by ? 'date' : 'pages');
  const pages = input(book.plan?.perDay || perDay(book, ctx.today), { type: 'number', inputmode: 'numeric', min: 1 });
  const by = input(book.plan?.by || addDays(ctx.today, 14), { type: 'date', min: ctx.today });
  const a = field('Pages a day', pages), b = field('Finish by', by);
  const sync = () => { a.classList.toggle('hidden', mode.value !== 'pages'); b.classList.toggle('hidden', mode.value !== 'date'); };
  mode.addEventListener('change', sync);
  sync();
  formSheet('Daily reading', stack(mode, a, b), { onSave: () => {
    const n = Math.max(1, Math.min(500, Math.round(Number(pages.value) || 0)));
    if (mode.value === 'date' && !by.value) return false;
    ctx.update((s) => { s.books.find((x) => x.id === book.id).plan = mode.value === 'date' ? { by: by.value } : { perDay: n }; });
    return true;
  } });
}

// One "+" for everything that adds to the library.
function addButton(ctx) {
  const file = h('input', { type: 'file', accept: '.pdf,.epub,application/pdf,application/epub+zip', class: 'hidden', multiple: true });
  const button = h('button', { class: 'iconbtn add', 'aria-label': 'Add a book', onClick: () => {
    const close = sheet('Add to your library', stack(
      h('button', { class: 'btn primary block', type: 'button', onClick: () => { close(); file.click(); } }, 'Import PDF or EPUB files'),
      h('button', { class: 'btn block', type: 'button', onClick: () => { close(); editBook(ctx); } }, 'Add a paper book or article'),
      h('div', { class: 'sub' }, 'Imported files stay on this phone. They are not part of the backup.')));
  } }, '+');
  file.addEventListener('change', async () => {
    const chosen = [...(file.files || [])];
    file.value = '';
    if (!chosen.length) return;
    button.disabled = true; button.textContent = '…';
    const added = [], failed = [];
    for (const one of chosen) {
      const id = uid();
      try { added.push(newBook(id, await readBook(id, one), ctx.today)); } catch (e) { failed.push(e.message); }
    }
    button.disabled = false; button.textContent = '+';
    if (added.length) {
      ctx.update((s) => { s.books.push(...added); });
      navigator.storage?.persist?.();
    }
    if (failed.length) ctx.moment('banner', 'Couldn’t import', failed[0], { icon: '!', red: true, ms: 6000 });
    else if (added.length) ctx.moment('banner', 'Added to your library', added.length === 1 ? added[0].title : `${added.length} books`, { icon: '✓' });
  });
  return h('span', {}, button, file);
}

// The next reading session, front and centre.
function continueCards(ctx) {
  return ctx.state.books.filter((b) => b.file && b.status === 'reading').map((b) => {
    const plan = todayPlan(b, ctx.today);
    const days = daysToFinish(b, ctx.today);
    return h('div', { class: 'card nowread' },
      h('button', { class: 'coverbtn', 'aria-label': `About ${b.title}`, onClick: () => bookSheet(ctx, b) }, cover(b)),
      h('div', { class: 'grow' },
        h('div', { class: 'eyebrow' }, plan.done ? 'Done for today' : 'Today’s pages'),
        h('b', { class: 'name' }, b.title),
        h('div', { class: 'sub' }, plan.done ? `${plan.count} of ${plan.count} read. ${days} days to go.` : `${plan.left} pages to go today. Done in ${days} days.`),
        h('span', { class: 'pbar' }, h('i', { style: { width: `${bookProgress(b) * 100}%` } })),
        h('button', { class: 'btn primary sm', onClick: () => ctx.go('reader', { id: b.id }) }, plan.done ? 'Read more' : 'Start session')));
  });
}

// The shelf: search, filter, sort, and a grid of covers.
function library(ctx) {
  const grid = h('div', { class: 'shelfgrid' });
  const books = () => {
    const q = query.trim().toLowerCase();
    const list = ctx.state.books.filter((b) => (filter === 'all' || b.status === filter) && (!q || `${b.title} ${b.author || ''} ${b.category || ''}`.toLowerCase().includes(q)));
    const by = { recent: (a, b) => String(b.added || '').localeCompare(String(a.added || '')), title: (a, b) => a.title.localeCompare(b.title), author: (a, b) => (a.author || '~').localeCompare(b.author || '~') };
    return list.sort(by[sort]);
  };
  const fill = () => {
    const list = books();
    grid.replaceChildren(...list.map((b) => h('button', { class: 'shelfbook', onClick: () => bookSheet(ctx, b) },
      cover(b), h('span', { class: 'pbar' }, h('i', { style: { width: `${bookProgress(b) * 100}%` } })),
      h('b', {}, b.title), h('small', {}, b.status === 'done' ? 'Finished' : b.pages ? `${Math.round(bookProgress(b) * 100)}%` : `Page ${b.page || 0}`))));
    if (!list.length) grid.replaceChildren(h('div', { class: 'card sub wide' }, ctx.state.books.length ? 'No books match.' : 'Your library is empty. Tap + to import a PDF or EPUB.'));
  };
  const search = input(query, { type: 'search', placeholder: 'Search title or author', 'aria-label': 'Search your library' });
  search.addEventListener('input', () => { query = search.value; fill(); });
  const order = select([['recent', 'Recently added'], ['title', 'Title'], ['author', 'Author']], sort);
  order.addEventListener('change', () => { sort = order.value; fill(); });
  fill();
  return [
    search,
    h('div', { class: 'segmented' }, FILTERS.map(([v, text]) => h('button', { class: v === filter ? 'on' : '', onClick: () => { filter = v; ctx.render(); } }, text))),
    h('div', { class: 'sortrow' }, h('span', { class: 'sub' }, `${ctx.state.books.length} item${ctx.state.books.length === 1 ? '' : 's'}`), order),
    grid,
  ];
}

function logSession(ctx, minutes) {
  const reading = ctx.state.books.filter((b) => b.status === 'reading');
  const min = input(minutes, { type: 'number', inputmode: 'numeric' });
  const which = reading.length ? select([['', 'Not listed'], ...reading.map((b) => [b.id, b.title])], reading[0].id) : null;
  const page = input('', { type: 'number', inputmode: 'numeric', placeholder: 'Now on page' });
  formSheet('Log reading', stack(field('Minutes', min), which ? field('What you read', which) : null, page), {
    onSave: () => {
      const m = Math.max(0, Math.min(600, Math.round(Number(min.value) || 0)));
      ctx.update((s) => {
        let read = 0;
        const i = s.books.findIndex((b) => b.id === which?.value);
        if (i >= 0 && page.value) { const turned = turnTo(s.books[i], Number(page.value)); s.books[i] = turned.book; read = turned.read; }
        addRead(s, ctx.today, m, read);
        if (m) s.readSessions.push({ id: uid(), key: ctx.today, bookId: which?.value || null, min: m, pages: read });
        s.readingTimer = null;
      });
      return true;
    },
  });
}

function editCard(ctx, card = null) {
  const front = area(card?.front, { rows: 2, placeholder: 'Question' });
  const back = area(card?.back, { rows: 3, placeholder: 'Answer' });
  formSheet(card ? 'Edit card' : 'New card', stack(front, back), {
    onSave: () => {
      if (!front.value.trim() || !back.value.trim()) return false;
      ctx.update((s) => {
        if (card) Object.assign(s.flashcards.find((c) => c.id === card.id), { front: front.value.trim(), back: back.value.trim() });
        else s.flashcards.push(newCard(front.value, back.value, ctx.today, uid()));
      });
      return true;
    },
    onDelete: card ? () => ctx.update((s) => { s.flashcards = s.flashcards.filter((c) => c.id !== card.id); }) : null,
  });
}

function cardsView(wrap, ctx) {
  const due = dueCards(ctx.state.flashcards, ctx.today);
  if (due.length) {
    const card = due[0];
    const answer = h('div', { class: 'answer hidden' }, card.back);
    const grades = h('div', { class: 'row hidden' }, GRADES.map((g, i) => h('button', { class: 'btn', style: { flex: 1 }, onClick: () => ctx.update((s) => {
      const at = s.flashcards.findIndex((c) => c.id === card.id);
      s.flashcards[at] = review(s.flashcards[at], i, ctx.today);
    }) }, g)));
    const show = h('button', { class: 'btn primary block', onClick: () => { answer.classList.remove('hidden'); grades.classList.remove('hidden'); show.classList.add('hidden'); } }, 'Show answer');
    wrap.append(h('div', { class: 'sub' }, `${due.length} due. Answer from memory before you look.`), h('div', { class: 'card stack flash' }, h('div', {}, card.front), answer), show, grades);
  } else wrap.append(empty(ctx.state.flashcards.length ? 'Nothing due. Come back when the schedule says so.' : 'No cards yet. Add one, or make them from a book’s annotations.'));
  wrap.append(h('button', { class: 'btn block', onClick: () => editCard(ctx) }, '+ New card'));
  if (ctx.state.flashcards.length) wrap.append(h('h3', { class: 'shelfhead' }, `All cards (${ctx.state.flashcards.length})`), h('div', { class: 'group' }, ctx.state.flashcards.map((c) => h('button', { class: 'item tap', onClick: () => editCard(ctx, c) }, h('span', { class: 'grow' }, c.front), h('span', { class: 'v' }, shortDate(c.due))))));
}

function statsView(wrap, ctx) {
  const s = readingStats(ctx.state, ctx.today);
  const cell = (v, l) => h('div', { class: 'card' }, h('b', { class: 'big num' }, v), h('span', { class: 'small' }, l));
  wrap.append(h('div', { class: 'tiles' }, cell(s.completed, 'finished'), cell(s.pages, 'pages logged'), cell(s.streak, 'day streak'), cell(s.avgSession, 'avg min per session'), cell(s.weekMin, `min this week (${s.weekPages} pages)`), cell(s.monthMin, `min in 30 days (${s.monthPages} pages)`)));
  const log = [...ctx.state.readSessions].reverse().slice(0, 30);
  wrap.append(h('h3', { class: 'shelfhead' }, 'History'), log.length ? h('div', { class: 'group' }, log.map((x) => h('div', { class: 'item' },
    h('span', { class: 'grow' }, ctx.state.books.find((b) => b.id === x.bookId)?.title || 'Reading', h('span', { class: 'meta' }, `${shortDate(x.key)} · ${x.min} min${x.pages ? ` · ${x.pages} pages` : ''}`)),
    h('button', { class: 'editbtn', 'aria-label': 'Delete session', onClick: () => ctx.update((st) => { st.readSessions = st.readSessions.filter((y) => y.id !== x.id); addRead(st, x.key, -x.min, -x.pages); }) }, '×')))) : empty('Sessions you log appear here.'));
}

export function render(root, ctx) {
  const { state, today } = ctx;
  const goal = goalMinutes(state);
  const r = readOn(state, today);
  const wrap = h('div', { class: 'library' });
  root.append(wrap);
  wrap.append(header('Reading Room', 'Library', addButton(ctx)),
    h('div', { class: 'segmented' }, [['shelf', 'Books'], ['cards', `Cards (${dueCards(state.flashcards, today).length})`], ['stats', 'Record']].map(([v, text]) =>
      h('button', { class: v === view ? 'on' : '', onClick: () => { view = v; ctx.render(); } }, text))));
  if (view === 'cards') { cardsView(wrap, ctx); return undefined; }
  if (view === 'stats') { statsView(wrap, ctx); return undefined; }

  wrap.append(...continueCards(ctx), ...library(ctx), section('Reading time'));

  const startedAt = state.readingTimer;
  const clockEl = h('div', { class: 'timer num' });
  const elapsedMin = () => Math.max(1, Math.round((Date.now() - startedAt) / 60000));
  wrap.append(h('div', { class: 'card desk' },
    h('div', { class: 'ring' }, ring(104, 6, r.min / goal), h('div', { class: 'c' }, h('b', { class: 'num' }, r.min), h('span', { class: 'small' }, `of ${goal} min`))),
    h('div', { class: 'stack grow' },
      startedAt ? clockEl : h('div', { class: 'sub' }, `${r.pages} pages today`),
      h('button', { class: 'btn primary', onClick: () => (startedAt ? logSession(ctx, elapsedMin()) : ctx.update((s) => { s.readingTimer = Date.now(); })) }, startedAt ? 'Close the book' : 'Begin session'),
      h('button', { class: 'btn', onClick: () => (startedAt ? ctx.update((s) => { s.readingTimer = null; }) : logSession(ctx, goal)) }, startedAt ? 'Cancel' : 'Log by hand'))));

  const week = Array.from({ length: 7 }, (_, i) => readOn(state, addDays(today, -6 + i)));
  wrap.append(h('div', { class: 'week' }, week.map((d, i) => h('div', { class: 'bar', title: `${d.min} min` }, h('i', { style: { height: `${Math.min(100, (d.min / goal) * 100)}%` } }), h('span', {}, i === 6 ? 'today' : '')))));
  const goalSel = select([10, 15, 20, 30, 45, 60].map((n) => [n, `Daily target: ${n} minutes`]), goal);
  goalSel.addEventListener('change', () => ctx.update((s) => { s.readingGoalMin = Number(goalSel.value); }));
  wrap.append(goalSel);

  if (!startedAt) return undefined;
  const tick = () => { const s = Math.floor((Date.now() - startedAt) / 1000); clockEl.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
  tick();
  const iv = setInterval(tick, 1000);
  return () => clearInterval(iv);
}
