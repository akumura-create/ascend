// EPUB to plain pages. Only text is kept: no markup from the book ever reaches the screen as HTML.
import { readZip } from './zip.js';

export const WORDS_PER_PAGE = 280;

const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', mdash: '—', ndash: '–', hellip: '…', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“' };
export const decode = (s) => s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (all, e) => {
  if (e[0] === '#') {
    const code = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : Number(e.slice(1));
    return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
  }
  return NAMED[e.toLowerCase()] ?? all;
});

export function blocksFrom(xhtml) {
  const body = String(xhtml).replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<(head|script|style|svg|nav)\b[\s\S]*?<\/\1>/gi, '');
  const marked = body
    .replace(/<h[1-6]\b[^>]*>/gi, '\n\n\u0001')
    .replace(/<\/(p|div|h[1-6]|li|blockquote|tr|section)>/gi, '\n\n')
    .replace(/<br\s*\/?>/gi, '\n\n');
  return marked.replace(/<[^>]+>/g, '').split(/\n{2,}/).map((chunk) => {
    const heading = chunk.includes('\u0001');
    const text = decode(chunk.replace(/\u0001/g, '')).replace(/\s+/g, ' ').trim();
    return text ? { type: heading ? 'h' : 'p', text } : null;
  }).filter(Boolean);
}

const words = (t) => t.split(' ').length;

// Fill pages to about `size` words; a long paragraph runs on to the next page, a heading never ends one.
export function paginate(blocks, size = WORDS_PER_PAGE) {
  const pages = [];
  let page = [], used = 0;
  const flush = () => {
    const tail = [];
    while (page.length > 1 && page.at(-1).type === 'h') tail.unshift(page.pop());
    if (page.length) pages.push(page);
    page = tail; used = tail.reduce((a, b) => a + words(b.text), 0);
  };
  for (const block of blocks) {
    let rest = block.text.split(' ');
    while (rest.length) {
      const room = size - used;
      if (rest.length <= room) { page.push({ type: block.type, text: rest.join(' ') }); used += rest.length; break; }
      if (room < size * 0.25) { flush(); continue; }
      page.push({ type: block.type, text: rest.slice(0, room).join(' ') });
      used += room; rest = rest.slice(room);
      flush();
    }
    if (used >= size) flush();
  }
  if (page.length) pages.push(page);
  return pages;
}

const attrs = (tag) => Object.fromEntries([...tag.matchAll(/([\w:-]+)\s*=\s*("([^"]*)"|'([^']*)')/g)].map((m) => [m[1], decode(m[3] ?? m[4])]));
const meta = (opf, name) => decode((opf.match(new RegExp(`<dc:${name}[^>]*>([\\s\\S]*?)</dc:${name}>`, 'i'))?.[1] || '').replace(/<[^>]+>/g, '')).trim();

export function resolve(base, href) {
  const parts = base.split('/').slice(0, -1);
  for (const seg of decodeURIComponent(href.split('#')[0]).split('/')) {
    if (seg === '..') parts.pop(); else if (seg && seg !== '.') parts.push(seg);
  }
  return parts.join('/');
}

// The cover picture, if the book declares one.
export function coverItem(opf, items) {
  const image = (a) => /^image\//.test(a['media-type'] || '');
  const named = [...opf.matchAll(/<meta\b[^>]*>/gi)].map((m) => attrs(m[0])).find((a) => a.name === 'cover')?.content;
  return items.find((a) => image(a) && /\bcover-image\b/.test(a.properties || ''))
    || items.find((a) => image(a) && a.id === named)
    || items.find((a) => image(a) && /cover/i.test(`${a.id} ${a.href}`))
    || null;
}

// Chapters are the pages where a heading appears.
export const chaptersOf = (pages) => pages.flatMap((p, page) => {
  const head = p.find((b) => b.type === 'h');
  return head ? [{ page, title: head.text }] : [];
});

export async function parseEpub(buffer) {
  const zip = readZip(buffer);
  const container = await zip.text('META-INF/container.xml');
  const opfPath = container && attrs(container.match(/<rootfile\b[^>]*>/i)?.[0] || '')['full-path'];
  const opf = opfPath && await zip.text(opfPath);
  if (!opf) throw new Error('That file isn’t a readable EPUB.');
  const manifest = new Map([...opf.matchAll(/<item\b[^>]*>/gi)].map((m) => attrs(m[0])).map((a) => [a.id, a]));
  const spine = [...opf.matchAll(/<itemref\b[^>]*>/gi)].map((m) => attrs(m[0]).idref);
  const blocks = [];
  for (const id of spine) {
    const item = manifest.get(id);
    if (!item?.href) continue;
    const html = await zip.text(resolve(opfPath, item.href));
    if (html) blocks.push(...blocksFrom(html));
  }
  const pages = paginate(blocks);
  if (!pages.length) throw new Error('No readable text in that book. It may be copy-protected.');
  const art = coverItem(opf, [...manifest.values()]);
  const bytes = art?.href ? await zip.bytes(resolve(opfPath, art.href)).catch(() => null) : null;
  return { title: meta(opf, 'title'), author: meta(opf, 'creator'), pages, cover: bytes ? { bytes, type: art['media-type'] } : null };
}
