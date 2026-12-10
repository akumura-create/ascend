// The reader, laid out like an e-reader: tap or swipe to turn, jump to any page, contents, and three paper colours.
import { h, uid, icon, sheet } from './dom.js';
import { formSheet, field, input } from './forms.js';
import { getFile } from './files.js';
import { openPdf, readBook } from './import.js';
import { todayPlan, startOfDay, jumpTo } from '../core/pages.js';
import { chaptersOf } from '../core/epub.js';
import { addRead } from '../core/reading.js';

const SIZES = [[15, 'XS'], [17, 'S'], [19, 'M'], [21, 'L'], [24, 'XL']];
const THEMES = [['paper', 'White'], ['sepia', 'Sepia'], ['dark', 'Dark']];
const IDLE_CAP = 5 * 60 * 1000; // a page left open longer than this doesn't count as reading

async function pdfContents(doc) {
  const out = [];
  const walk = async (items, depth) => {
    for (const item of items || []) {
      if (out.length >= 300) return;
      try {
        const dest = typeof item.dest === 'string' ? await doc.getDestination(item.dest) : item.dest;
        if (dest) out.push({ page: await doc.getPageIndex(dest[0]), title: item.title, depth });
      } catch { /* a broken bookmark is skipped */ }
      if (depth < 1) await walk(item.items, depth + 1);
    }
  };
  await walk(await doc.getOutline(), 0);
  return out;
}

export function render(root, ctx) {
  const id = ctx.params.id;
  const find = () => ctx.state.books.find((b) => b.id === id);
  if (!find()?.file) { ctx.go('reading'); return undefined; }

  // Pin where today started, then open at the bookmark.
  if (find().dayStart?.key !== ctx.today) {
    ctx.update((s) => { const b = s.books.find((x) => x.id === id); b.dayStart = { key: ctx.today, page: startOfDay(b, ctx.today) }; }, { render: false });
  }
  let index = Math.max(0, Math.min(find().page || 0, find().pages - 1));
  let turnedAt = Date.now(), activeMs = 0, logged = 0;
  const sitting = uid();
  let content = null, doc = null, chapters = [], alive = true, drawing = 0;
  const prefs = () => ctx.state.prefs || {};
  const setPref = (patch) => ctx.update((s) => { s.prefs = { ...s.prefs, ...patch }; }, { render: false });

  const leaf = h('div', { class: 'leaf' }, h('p', {}, 'Opening…'));
  const view = h('div', { class: 'rpage' }, leaf);
  const place = h('button', { class: 'rplace num', 'aria-label': 'Go to page', onClick: () => gotoSheet() });
  const todayLine = h('div', { class: 'rtoday' });
  const slider = h('input', { type: 'range', min: 1, max: find().pages, value: index + 1, 'aria-label': 'Page' });
  const shell = h('div', { class: `reader theme-${prefs().readerTheme || 'paper'}` },
    h('div', { class: 'rbar' },
      h('button', { class: 'rbtn', 'aria-label': 'Back to the library', onClick: () => ctx.go('reading') }, icon('back')),
      h('div', { class: 'rtitle' }, h('b', {}, find().title), h('span', {}, find().author || '')),
      h('button', { class: 'rbtn', 'aria-label': 'Contents', onClick: () => contentsSheet() }, icon('list')),
      h('button', { class: 'rbtn aa', 'aria-label': 'Text and colour', onClick: () => lookSheet() }, 'Aa')),
    view,
    h('div', { class: 'rfoot' },
      slider,
      h('div', { class: 'rnav' },
        h('button', { class: 'rbtn', 'aria-label': 'Previous page', onClick: () => turn(-1) }, icon('back')),
        place,
        h('button', { class: 'rbtn', 'aria-label': 'Next page', onClick: () => turn(1) }, icon('next'))),
      todayLine));
  root.append(shell);
  const size = () => leaf.style.setProperty('--fs', `${prefs().readerSize || 19}px`);
  size();

  const label = (i) => place.replaceChildren(h('b', {}, `Page ${i + 1} of ${find().pages}`), h('span', {}, `${Math.round(((i + 1) / find().pages) * 100)}%`));
  const progress = () => {
    const plan = todayPlan(find(), ctx.today);
    label(index);
    slider.value = index + 1;
    slider.style.setProperty('--fill', `${find().pages > 1 ? (index / (find().pages - 1)) * 100 : 100}%`);
    todayLine.textContent = plan.done ? `Today’s ${plan.count} pages are done` : `Today: ${plan.read} of ${plan.count} pages`;
  };

  const draw = async () => {
    const turnNo = ++drawing;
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
      if (!alive || turnNo !== drawing) return;
      leaf.replaceChildren(canvas);
    }
    view.scrollTop = 0;
  };

  // Turning forward past a new page counts it as read.
  const record = () => {
    const now = Date.now();
    activeMs += Math.min(IDLE_CAP, now - turnedAt);
    turnedAt = now;
    if (index + 1 <= (find().page || 0)) return;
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

  const turn = (step) => {
    if (!content) return;
    if (step > 0) {
      const before = todayPlan(find(), ctx.today).done;
      record();
      if (!before && todayPlan(find(), ctx.today).done) ctx.moment('banner', 'Today’s pages are done', 'Keep going or close the book', { icon: '✓' });
      if (index >= find().pages - 1) { ctx.go('reading'); return; }
    } else {
      if (index === 0) return;
      activeMs += Math.min(IDLE_CAP, Date.now() - turnedAt);
      turnedAt = Date.now();
    }
    index += step;
    draw();
  };

  const jump = (target) => {
    if (!content) return;
    ctx.update((s) => {
      const i = s.books.findIndex((x) => x.id === id);
      s.books[i] = jumpTo(s.books[i], target, ctx.today);
    }, { render: false });
    index = find().page;
    turnedAt = Date.now();
    draw();
  };

  slider.addEventListener('input', () => label(Number(slider.value) - 1));
  slider.addEventListener('change', () => jump(Number(slider.value) - 1));

  function gotoSheet() {
    const page = input(index + 1, { type: 'number', inputmode: 'numeric', min: 1, max: find().pages });
    formSheet('Go to page', field(`Page, 1 to ${find().pages}`, page), { saveLabel: 'Go', onSave: () => {
      const n = Math.floor(Number(page.value));
      if (!(n >= 1)) return false;
      jump(n - 1);
      return true;
    } });
    page.select();
  }

  function contentsSheet() {
    const here = chapters.reduce((a, c, i) => (c.page <= index ? i : a), -1);
    const close = sheet('Contents', h('div', { class: 'stack' },
      chapters.length
        ? h('div', { class: 'group toc' }, chapters.map((c, i) => h('button', { class: 'item tap' + (i === here ? ' on' : ''), onClick: () => { close(); jump(c.page); } },
          h('span', { class: 'grow', style: { paddingLeft: `${(c.depth || 0) * 16}px` } }, c.title), h('span', { class: 'v num' }, c.page + 1))))
        : h('div', { class: 'sub' }, 'This book has no table of contents. Go to a page number instead.'),
      h('button', { class: 'btn block', onClick: () => { close(); gotoSheet(); } }, 'Go to a page')));
  }

  function lookSheet() {
    const pick = (current, options, onPick) => {
      const row = h('div', { class: 'segmented' }, options.map(([value, text]) => h('button', { type: 'button', class: value === current ? 'on' : '', onClick: (e) => {
        row.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b === e.currentTarget));
        onPick(value);
      } }, text)));
      return row;
    };
    const theme = pick(prefs().readerTheme || 'paper', THEMES, (v) => { shell.className = shell.className.replace(/theme-\w+/, `theme-${v}`); setPref({ readerTheme: v }); });
    const text = content?.kind === 'epub' ? pick(prefs().readerSize || 19, SIZES, (v) => { setPref({ readerSize: v }); size(); }) : null;
    sheet('Appearance', h('div', { class: 'stack' }, h('div', { class: 'sub' }, 'Page colour'), theme, text ? h('div', { class: 'sub' }, 'Text size') : null, text));
  }

  // Tap the sides to turn, the middle to hide the bars; swiping also turns.
  let from = null, swiped = false;
  view.addEventListener('touchstart', (e) => { from = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null; swiped = false; }, { passive: true });
  view.addEventListener('touchend', (e) => {
    if (!from) return;
    const dx = e.changedTouches[0].clientX - from.x, dy = e.changedTouches[0].clientY - from.y;
    from = null;
    if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy) * 1.5) { swiped = true; turn(dx < 0 ? 1 : -1); }
  }, { passive: true });
  view.addEventListener('click', (e) => {
    if (swiped || e.target.closest('button') || String(window.getSelection?.() || '')) return;
    const box = view.getBoundingClientRect();
    const at = (e.clientX - box.left) / box.width;
    if (at < 0.25) turn(-1); else if (at > 0.75) turn(1); else shell.classList.toggle('bare');
  });
  const keys = (e) => {
    if (document.querySelector('.scrim') || e.target.closest?.('input')) return;
    if (e.key === 'ArrowRight') turn(1); else if (e.key === 'ArrowLeft') turn(-1);
  };
  document.addEventListener('keydown', keys);

  // Backups hold your place and notes but not the book itself.
  const missing = () => {
    const file = h('input', { type: 'file', accept: '.pdf,.epub,application/pdf,application/epub+zip', class: 'hidden' });
    file.addEventListener('change', async () => {
      if (!file.files?.[0]) return;
      try { await readBook(id, file.files[0]); ctx.render(); } catch (e) { leaf.append(h('p', {}, e.message)); }
    });
    leaf.replaceChildren(h('p', {}, 'The book file isn’t on this phone. Choose it again and your place is kept.'), h('button', { class: 'btn', onClick: () => file.click() }, 'Choose the file'), file);
  };

  const load = async () => {
    const stored = await getFile(id).catch(() => null);
    if (!alive) return;
    if (!stored) { missing(); return; }
    if (stored.kind === 'pdf') {
      doc = await openPdf(stored.data);
      if (!alive) { doc.destroy(); return; }
      content = stored;
      pdfContents(doc).then((list) => { chapters = list; }).catch(() => {});
    } else {
      content = stored;
      chapters = chaptersOf(stored.pages);
    }
    shell.classList.toggle('pdf', stored.kind === 'pdf');
    turnedAt = Date.now();
    await draw();
  };

  progress();
  load().catch((e) => { console.error(e); leaf.replaceChildren(h('p', {}, `Couldn’t open this book. ${e.message}`)); });
  return () => { alive = false; document.removeEventListener('keydown', keys); doc?.destroy(); };
}
