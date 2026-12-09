// The Library: dark-academia reading room. Books, a session timer and a daily minutes goal.
import { h, uid, ring } from './dom.js';
import { formSheet, field, header, stack } from './forms.js';
import { goalMinutes, readOn, bookProgress, turnTo } from '../core/reading.js';
import { addDays } from '../core/dates.js';

const addRead = (s, key, min, pages) => {
  s.days[key] = { ...(s.days[key] || {}) };
  const r = { min: 0, pages: 0, ...(s.days[key].read || {}) };
  s.days[key].read = { min: Math.max(0, r.min + min), pages: r.pages + pages };
};

function editBook(ctx, book = null) {
  const title = h('input', { class: 'input', placeholder: 'Title', value: book?.title || '', maxlength: 120 });
  const author = h('input', { class: 'input', placeholder: 'Author', value: book?.author || '', maxlength: 80 });
  const pages = h('input', { class: 'input num', type: 'number', inputmode: 'numeric', placeholder: 'Total pages', value: book?.pages || '' });
  const page = h('input', { class: 'input num', type: 'number', inputmode: 'numeric', placeholder: '0', value: book?.page || '' });
  const status = h('select', { class: 'input' }, [['reading', 'Reading now'], ['queued', 'To read'], ['done', 'Finished']].map(([v, l]) => h('option', { value: v }, l)));
  status.value = book?.status || 'reading';
  const thoughts = h('textarea', { class: 'input area', rows: 4, placeholder: 'Quotes and thoughts' });
  thoughts.value = book?.thoughts || '';
  formSheet(book ? 'Edit book' : 'Add a book', stack(title, author, h('div', { class: 'row' }, field('Pages', pages), field('On page', page)), status, thoughts), {
    onSave: () => {
      if (!title.value.trim()) { title.focus(); return false; }
      const total = Math.max(0, Math.floor(Number(pages.value) || 0));
      const base = { id: book?.id || uid(), title: title.value.trim(), author: author.value.trim(), pages: total, page: book?.page || 0, thoughts: thoughts.value };
      const turned = turnTo(base, Number(page.value) || 0);
      const next = { ...turned.book, status: status.value };
      ctx.update((s) => {
        const i = s.books.findIndex((b) => b.id === next.id);
        if (i >= 0) s.books[i] = next; else s.books.push(next);
        if (book && turned.read) addRead(s, ctx.today, 0, turned.read);
      });
      return true;
    },
    onDelete: book ? () => ctx.update((s) => { s.books = s.books.filter((b) => b.id !== book.id); }) : null,
    deleteLabel: 'Remove book',
  });
}

function logSession(ctx, minutes) {
  const current = ctx.state.books.find((b) => b.status === 'reading');
  const min = h('input', { class: 'input num', type: 'number', inputmode: 'numeric', value: minutes });
  const page = current ? h('input', { class: 'input num', type: 'number', inputmode: 'numeric', placeholder: String(current.page || 0) }) : null;
  formSheet('Log reading', stack(field('Minutes', min), page ? field(`Now on page (${current.title})`, page) : null), {
    onSave: () => {
      const m = Math.max(0, Math.min(600, Math.round(Number(min.value) || 0)));
      ctx.update((s) => {
        let read = 0;
        if (page?.value) {
          const i = s.books.findIndex((b) => b.id === current.id);
          const turned = turnTo(s.books[i], Number(page.value));
          s.books[i] = turned.book; read = turned.read;
        }
        addRead(s, ctx.today, m, read);
        s.readingTimer = null;
      });
    },
  });
}

export function render(root, ctx) {
  const { state, today } = ctx;
  const goal = goalMinutes(state);
  const r = readOn(state, today);
  const week = Array.from({ length: 7 }, (_, i) => readOn(state, addDays(today, -6 + i)));
  const wrap = h('div', { class: 'academia' });
  root.append(wrap);

  wrap.append(header('The Library', 'Reading'));
  wrap.append(h('div', { class: 'epigraph' }, 'A few quiet pages, every day, in lamplight.'));

  const startedAt = state.readingTimer;
  const clockEl = h('div', { class: 'timer num' });
  const elapsedMin = () => Math.max(1, Math.round((Date.now() - startedAt) / 60000));
  wrap.append(h('div', { class: 'card desk' },
    h('div', { class: 'ring' }, ring(104, 7, r.min / goal, '#c9a227', 'rgba(201,162,39,.18)'), h('div', { class: 'c' }, h('b', { class: 'num' }, r.min), h('span', { class: 'small' }, `of ${goal} min`))),
    h('div', { class: 'stack grow' },
      startedAt ? clockEl : h('div', { class: 'sub' }, `${r.pages} pages today`),
      startedAt
        ? h('button', { class: 'btn primary', onClick: () => logSession(ctx, elapsedMin()) }, 'Close the book')
        : h('button', { class: 'btn primary', onClick: () => ctx.update((s) => { s.readingTimer = Date.now(); }) }, 'Begin session'),
      startedAt
        ? h('button', { class: 'btn', onClick: () => ctx.update((s) => { s.readingTimer = null; }) }, 'Cancel')
        : h('button', { class: 'btn', onClick: () => logSession(ctx, goal) }, 'Log by hand'))));

  wrap.append(h('div', { class: 'week' }, week.map((d, i) => h('div', { class: 'bar', title: `${d.min} min` },
    h('i', { style: { height: `${Math.min(100, (d.min / goal) * 100)}%` } }), h('span', {}, i === 6 ? 'now' : '')))));

  const goalSel = h('select', { class: 'input' }, [10, 15, 20, 30, 45, 60].map((n) => h('option', { value: n }, `${n} minutes a day`)));
  goalSel.value = goal;
  goalSel.addEventListener('change', () => ctx.update((s) => { s.readingGoalMin = Number(goalSel.value); }));
  wrap.append(goalSel);

  for (const [status, label] of [['reading', 'On the desk'], ['queued', 'On the shelf'], ['done', 'Finished']]) {
    const books = state.books.filter((b) => b.status === status);
    if (!books.length) continue;
    wrap.append(h('h3', { class: 'shelf' }, label));
    wrap.append(...books.map((b) => h('button', { class: 'book', onClick: () => editBook(ctx, b) },
      h('span', { class: 'spine' }),
      h('span', { class: 'grow' }, h('b', {}, b.title), h('em', {}, b.author || 'Unknown author'),
        h('span', { class: 'pbar' }, h('i', { style: { width: `${bookProgress(b) * 100}%` } })),
        h('span', { class: 'small' }, b.pages ? `page ${b.page || 0} of ${b.pages}` : `page ${b.page || 0}`)))));
  }
  wrap.append(h('button', { class: 'btn block', onClick: () => editBook(ctx) }, state.books.length ? '+ Add a book' : '+ Add your first book'));

  if (!startedAt) return undefined;
  const tick = () => {
    const s = Math.floor((Date.now() - startedAt) / 1000);
    clockEl.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  };
  tick();
  const iv = setInterval(tick, 1000);
  return () => clearInterval(iv);
}
