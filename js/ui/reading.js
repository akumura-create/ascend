// The Reading Room: books and articles, sessions, annotations, analytics and spaced-repetition cards.
import { h, uid, ring, shortDate, sheet } from './dom.js';
import { formSheet, field, input, area, select, stack, header, section, tabs, empty } from './forms.js';
import { STATUSES, goalMinutes, readOn, bookProgress, turnTo, addRead, readingStats } from '../core/reading.js';
import { GRADES, newCard, review, dueCards, cardsFromText } from '../core/cards.js';
import { addDays } from '../core/dates.js';
import { generateCards, hasKey } from './yukino.js';
import { readBook, newBook } from './import.js';
import { deleteFile } from './files.js';
import { todayPlan, daysToFinish, perDay } from '../core/pages.js';

let view = 'shelf';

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
    onDelete: book ? () => { deleteFile(book.id); ctx.update((s) => { s.books = s.books.filter((b) => b.id !== book.id); }); } : null,
    deleteLabel: 'Remove entry',
  });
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
  const read = book.file ? h('button', { class: 'btn primary block', type: 'button', onClick: () => { close(); ctx.go('reader', { id: book.id }); } }, 'Open the book') : null;
  const mk = h('button', { class: 'btn block', type: 'button' }, 'Make flashcards');
  mk.addEventListener('click', () => makeCards(ctx, book, mk));
  const part = (label, text) => (text ? h('div', {}, h('div', { class: 'eyebrow' }, label), h('div', { class: 'pre' }, text)) : null);
  const close = sheet(book.title, stack(
    h('div', { class: 'sub' }, [book.author, book.category, book.type === 'article' ? 'Article' : null].filter(Boolean).join(' · ') || 'No author'),
    book.url && /^https?:\/\//i.test(book.url) ? h('a', { class: 'link', href: book.url, target: '_blank', rel: 'noopener' }, 'Open link') : null,
    read, part('Summary', book.summary), part('Quotations', book.quotes), part('Annotations', book.thoughts),
    mk, h('button', { class: 'btn primary block', type: 'button', onClick: () => { close(); editBook(ctx, ctx.state.books.find((b) => b.id === book.id)); } }, 'Edit')));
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

function importButton(ctx) {
  const file = h('input', { type: 'file', accept: '.pdf,.epub,application/pdf,application/epub+zip', class: 'hidden' });
  const button = h('button', { class: 'btn primary block', onClick: () => file.click() }, 'Import a PDF or EPUB');
  file.addEventListener('change', async () => {
    const chosen = file.files?.[0];
    file.value = '';
    if (!chosen) return;
    button.disabled = true; button.textContent = 'Reading the file…';
    const id = uid();
    try {
      const meta = await readBook(id, chosen);
      ctx.update((s) => { s.books.push(newBook(id, meta, ctx.today)); });
      navigator.storage?.persist?.();
      ctx.moment('banner', 'Added to your shelf', meta.title, { icon: '✓' });
    } catch (e) {
      button.disabled = false; button.textContent = 'Import a PDF or EPUB';
      ctx.moment('banner', 'Couldn’t import', e.message, { icon: '!', red: true, ms: 6000 });
    }
  });
  return h('div', {}, button, file);
}

// The next reading session, front and centre.
function todayCards(ctx) {
  return ctx.state.books.filter((b) => b.file && b.status === 'reading').map((b) => {
    const plan = todayPlan(b, ctx.today);
    const days = daysToFinish(b, ctx.today);
    return h('div', { class: 'card stack' },
      h('div', {}, h('div', { class: 'eyebrow' }, plan.done ? 'Done for today' : 'Today’s pages'), h('b', { class: 'big' }, b.title),
        h('div', { class: 'sub' }, plan.done ? `Read ${plan.count} of ${plan.count}. ${days} days left at this pace.` : `Pages ${plan.from + 1} to ${plan.to}, ${plan.left} to go. Finishes in ${days} days.`)),
      h('span', { class: 'pbar' }, h('i', { style: { width: `${bookProgress(b) * 100}%` } })),
      h('div', { class: 'row' }, h('button', { class: 'btn primary', style: { flex: 2 }, onClick: () => ctx.go('reader', { id: b.id }) }, plan.done ? 'Read more' : 'Start session'),
        h('button', { class: 'btn', style: { flex: 1 }, onClick: () => planSheet(ctx, b) }, 'Pace')));
  });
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
  if (ctx.state.flashcards.length) wrap.append(h('h3', { class: 'shelf' }, `All cards (${ctx.state.flashcards.length})`), h('div', { class: 'group' }, ctx.state.flashcards.map((c) => h('button', { class: 'item tap', onClick: () => editCard(ctx, c) }, h('span', { class: 'grow' }, c.front), h('span', { class: 'v' }, shortDate(c.due))))));
}

function statsView(wrap, ctx) {
  const s = readingStats(ctx.state, ctx.today);
  const cell = (v, l) => h('div', { class: 'card' }, h('b', { class: 'big num' }, v), h('span', { class: 'small' }, l));
  wrap.append(h('div', { class: 'tiles' }, cell(s.completed, 'finished'), cell(s.pages, 'pages logged'), cell(s.streak, 'day streak'), cell(s.avgSession, 'avg min per session'), cell(s.weekMin, `min this week (${s.weekPages} pages)`), cell(s.monthMin, `min in 30 days (${s.monthPages} pages)`)));
  const log = [...ctx.state.readSessions].reverse().slice(0, 30);
  wrap.append(h('h3', { class: 'shelf' }, 'History'), log.length ? h('div', { class: 'group' }, log.map((x) => h('div', { class: 'item' },
    h('span', { class: 'grow' }, ctx.state.books.find((b) => b.id === x.bookId)?.title || 'Reading', h('span', { class: 'meta' }, `${shortDate(x.key)} · ${x.min} min${x.pages ? ` · ${x.pages} pages` : ''}`)),
    h('button', { class: 'editbtn', 'aria-label': 'Delete session', onClick: () => ctx.update((st) => { st.readSessions = st.readSessions.filter((y) => y.id !== x.id); addRead(st, x.key, -x.min, -x.pages); }) }, '×')))) : empty('Sessions you log appear here.'));
}

export function render(root, ctx) {
  const { state, today } = ctx;
  const goal = goalMinutes(state);
  const r = readOn(state, today);
  const wrap = h('div', { class: 'academia' });
  root.append(wrap);
  wrap.append(header('Lectio', 'The Reading Room'),
    tabs([['shelf', 'Shelf'], ['cards', `Cards (${dueCards(state.flashcards, today).length})`], ['stats', 'Record']], view, (v) => { view = v; ctx.render(); }));
  if (view === 'cards') { cardsView(wrap, ctx); return undefined; }
  if (view === 'stats') { statsView(wrap, ctx); return undefined; }

  wrap.append(...todayCards(ctx), importButton(ctx));

  const startedAt = state.readingTimer;
  const clockEl = h('div', { class: 'timer num' });
  const elapsedMin = () => Math.max(1, Math.round((Date.now() - startedAt) / 60000));
  wrap.append(h('div', { class: 'card desk' },
    h('div', { class: 'ring' }, ring(104, 5, r.min / goal, '#a8825a', 'rgba(168,130,90,.18)'), h('div', { class: 'c' }, h('b', { class: 'num' }, r.min), h('span', { class: 'small' }, `of ${goal} min`))),
    h('div', { class: 'stack grow' },
      startedAt ? clockEl : h('div', { class: 'sub' }, `${r.pages} pages today`),
      h('button', { class: 'btn primary', onClick: () => (startedAt ? logSession(ctx, elapsedMin()) : ctx.update((s) => { s.readingTimer = Date.now(); })) }, startedAt ? 'Close the book' : 'Begin session'),
      h('button', { class: 'btn', onClick: () => (startedAt ? ctx.update((s) => { s.readingTimer = null; }) : logSession(ctx, goal)) }, startedAt ? 'Cancel' : 'Log by hand'))));

  const week = Array.from({ length: 7 }, (_, i) => readOn(state, addDays(today, -6 + i)));
  wrap.append(h('div', { class: 'week' }, week.map((d, i) => h('div', { class: 'bar', title: `${d.min} min` }, h('i', { style: { height: `${Math.min(100, (d.min / goal) * 100)}%` } }), h('span', {}, i === 6 ? 'today' : '')))));
  const goalSel = select([10, 15, 20, 30, 45, 60].map((n) => [n, `Daily target: ${n} minutes`]), goal);
  goalSel.addEventListener('change', () => ctx.update((s) => { s.readingGoalMin = Number(goalSel.value); }));
  wrap.append(goalSel);

  for (const [status, label] of STATUSES) {
    const books = state.books.filter((b) => b.status === status);
    if (!books.length) continue;
    wrap.append(h('h3', { class: 'shelf' }, label), ...books.map((b) => h('button', { class: 'book', onClick: () => bookSheet(ctx, b) },
      h('span', { class: 'spine' }),
      h('span', { class: 'grow' }, h('b', {}, b.title), h('em', {}, [b.author, b.category].filter(Boolean).join(' · ') || (b.type === 'article' ? 'Article' : 'Unknown author')),
        h('span', { class: 'pbar' }, h('i', { style: { width: `${bookProgress(b) * 100}%` } })),
        h('span', { class: 'small' }, b.pages ? `page ${b.page || 0} of ${b.pages}` : `page ${b.page || 0}`)))));
  }
  wrap.append(h('button', { class: 'btn block', onClick: () => editBook(ctx) }, '+ Add a book or article'));

  if (!startedAt) return undefined;
  const tick = () => { const s = Math.floor((Date.now() - startedAt) / 1000); clockEl.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
  tick();
  const iv = setInterval(tick, 1000);
  return () => clearInterval(iv);
}
