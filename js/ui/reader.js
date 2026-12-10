// The reader: opens at your place with today's pages queued, and logs what you read as you turn.
import { h, uid, icon } from './dom.js';
import { getFile } from './files.js';
import { openPdf, readBook } from './import.js';
import { todayPlan, startOfDay } from '../core/pages.js';
import { addRead } from '../core/reading.js';

const SIZES = [16, 18, 21, 24];
const IDLE_CAP = 5 * 60 * 1000; // a page left open longer than this doesn't count as reading

export function render(root, ctx) {
  const id = ctx.params.id;
  const find = () => ctx.state.books.find((b) => b.id === id);
  if (!find()?.file) { ctx.go('reading'); return undefined; }

  // Pin where today started, then open on the next unread page.
  if (find().dayStart?.key !== ctx.today) {
    ctx.update((s) => { const b = s.books.find((x) => x.id === id); b.dayStart = { key: ctx.today, page: startOfDay(b, ctx.today) }; }, { render: false });
  }
  let index = Math.min(find().page || 0, find().pages - 1);
  let turnedAt = Date.now(), activeMs = 0, logged = 0;
  const sitting = uid();
  let content = null, doc = null, alive = true, drawing = 0;

  const leaf = h('div', { class: 'leaf' + (ctx.state.prefs?.readerNight === false ? '' : ' night') }, h('p', {}, 'Opening…'));
  const bar = h('i', {});
  const status = h('span', {});
  const back = h('button', { class: 'btn' }, 'Back');
  const next = h('button', { class: 'btn primary' }, 'Next page');
  const tools = h('span', { class: 'row' });

  root.append(h('div', { class: 'reader' },
    h('div', { class: 'top' }, h('button', { class: 'iconbtn', 'aria-label': 'Back to the shelf', onClick: () => ctx.go('reading') }, icon('back')), h('b', {}, find().title), tools),
    h('div', { class: 'todaybar' }, status, h('span', { class: 'pbar' }, bar)),
    leaf,
    h('div', { class: 'turn' }, back, next)));

  const progress = () => {
    const book = find();
    const plan = todayPlan(book, ctx.today);
    status.textContent = plan.done
      ? `Today’s ${plan.count} pages are done. Page ${index + 1} of ${book.pages}.`
      : `Today: ${plan.read} of ${plan.count} pages. Page ${index + 1} of ${book.pages}.`;
    bar.style.width = `${plan.count ? (plan.read / plan.count) * 100 : 100}%`;
    back.disabled = index === 0;
    next.textContent = index >= book.pages - 1 ? 'Finish book' : index + 1 === plan.to && !plan.done ? 'Finish today’s pages' : 'Next page';
  };

  const draw = async () => {
    const turn = ++drawing;
    progress();
    if (!content) return;
    if (content.kind === 'epub') {
      leaf.replaceChildren(...content.pages[index].map((b) => h(b.type === 'h' ? 'h4' : 'p', {}, b.text)));
    } else {
      const page = await doc.getPage(index + 1);
      const width = leaf.clientWidth || 340;
      const base = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: (width / base.width) * Math.min(3, window.devicePixelRatio || 1) });
      const canvas = h('canvas', { width: Math.floor(viewport.width), height: Math.floor(viewport.height), 'aria-label': `Page ${index + 1}` });
      await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;
      if (!alive || turn !== drawing) return;
      leaf.replaceChildren(canvas);
    }
    window.scrollTo(0, 0);
  };

  // Moving forward past a new page counts it as read.
  const record = () => {
    const now = Date.now();
    activeMs += Math.min(IDLE_CAP, now - turnedAt);
    turnedAt = now;
    const book = find();
    if (index + 1 <= (book.page || 0)) return;
    const minutes = Math.round(activeMs / 60000);
    const added = minutes - logged;
    logged = minutes;
    ctx.update((s) => {
      const b = s.books.find((x) => x.id === id);
      const pages = index + 1 - (b.page || 0);
      b.page = index + 1;
      if (b.page >= b.pages) { b.status = 'done'; b.finished = b.finished || ctx.today; } else b.status = 'reading';
      addRead(s, ctx.today, added, pages);
      let entry = s.readSessions.find((x) => x.id === sitting);
      if (!entry) { entry = { id: sitting, key: ctx.today, bookId: id, min: 0, pages: 0 }; s.readSessions.push(entry); }
      entry.min += added; entry.pages += pages;
    }, { render: false });
  };

  next.addEventListener('click', () => {
    if (!content) return;
    const before = todayPlan(find(), ctx.today).done;
    record();
    if (!before && todayPlan(find(), ctx.today).done) ctx.moment('banner', 'Today’s pages are done', 'Keep going or close the book', { icon: '✓' });
    if (index >= find().pages - 1) { ctx.go('reading'); return; }
    index++;
    draw();
  });
  back.addEventListener('click', () => { if (index > 0) { activeMs += Math.min(IDLE_CAP, Date.now() - turnedAt); turnedAt = Date.now(); index--; draw(); } });

  const load = async () => {
    const stored = await getFile(id).catch(() => null);
    if (!alive) return;
    if (!stored) { missing(); return; }
    content = stored;
    if (stored.kind === 'pdf') {
      doc = await openPdf(stored.data);
      if (!alive) { doc.destroy(); return; }
      tools.replaceChildren(h('button', { class: 'btn sm', onClick: () => {
        const night = leaf.classList.toggle('night');
        ctx.update((s) => { s.prefs = { ...s.prefs, readerNight: night }; }, { render: false });
      } }, 'Night'));
    } else {
      let size = Math.max(0, SIZES.indexOf(ctx.state.prefs?.readerSize || 18));
      const apply = (step) => {
        size = Math.max(0, Math.min(SIZES.length - 1, size + step));
        leaf.style.setProperty('--fs', `${SIZES[size]}px`);
        if (step) ctx.update((s) => { s.prefs = { ...s.prefs, readerSize: SIZES[size] }; }, { render: false });
      };
      apply(0);
      tools.replaceChildren(h('button', { class: 'btn sm', 'aria-label': 'Smaller text', onClick: () => apply(-1) }, 'A−'), h('button', { class: 'btn sm', 'aria-label': 'Larger text', onClick: () => apply(1) }, 'A+'));
    }
    turnedAt = Date.now();
    await draw();
  };

  // Backups hold your place and notes but not the book itself.
  const missing = () => {
    const file = h('input', { type: 'file', accept: '.pdf,.epub,application/pdf,application/epub+zip', class: 'hidden' });
    file.addEventListener('change', async () => {
      if (!file.files?.[0]) return;
      try { await readBook(id, file.files[0]); ctx.render(); } catch (e) { leaf.append(h('p', {}, e.message)); }
    });
    leaf.replaceChildren(h('p', {}, 'The book file isn’t on this phone. Choose it again and your place is kept.'), h('button', { class: 'btn', onClick: () => file.click() }, 'Choose the file'), file);
  };

  load().catch((e) => { console.error(e); leaf.replaceChildren(h('p', {}, `Couldn’t open this book. ${e.message}`)); });
  return () => { alive = false; doc?.destroy(); };
}
