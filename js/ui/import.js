// Bring a PDF or EPUB into the Reading Room.
import { parseEpub } from '../core/epub.js';
import { DEFAULT_PER_DAY } from '../core/pages.js';
import { putFile, putCover, getFile, getCover } from './files.js';

let lib = null;
export async function pdfjs() {
  if (!lib) {
    lib = await import('../../vendor/pdfjs/pdf.min.mjs');
    lib.GlobalWorkerOptions.workerSrc = new URL('../../vendor/pdfjs/pdf.worker.min.mjs', import.meta.url).href;
  }
  return lib;
}

export const openPdf = async (buffer) => (await pdfjs()).getDocument({ data: new Uint8Array(buffer.slice(0)), isEvalSupported: false }).promise;

const COVER_W = 240;

async function pdfCover(doc) {
  const page = await doc.getPage(1);
  const viewport = page.getViewport({ scale: COVER_W / page.getViewport({ scale: 1 }).width });
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(viewport.width); canvas.height = Math.ceil(viewport.height);
  await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;
  return canvas.toDataURL('image/jpeg', 0.78);
}

async function imageCover({ bytes, type }) {
  const bitmap = await createImageBitmap(new Blob([bytes], { type }));
  const canvas = document.createElement('canvas');
  canvas.width = COVER_W;
  canvas.height = Math.round((bitmap.height / bitmap.width) * COVER_W) || COVER_W * 1.5;
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', 0.78);
}

// The shelf picture. Books imported before covers existed get theirs the first time they show.
export async function coverFor(book) {
  const saved = await getCover(book.id);
  if (saved || book.file !== 'pdf') return saved || null;
  const stored = await getFile(book.id).catch(() => null);
  if (!stored?.data) return null;
  const doc = await openPdf(stored.data);
  try { const url = await pdfCover(doc); await putCover(book.id, url); return url; } finally { await doc.destroy(); }
}

const nameOf = (file) => file.name.replace(/\.(pdf|epub)$/i, '').replace(/[_-]+/g, ' ').trim();

// Reads the file, stores its contents, and returns what the shelf needs to know.
export async function readBook(id, file) {
  const isEpub = /\.epub$/i.test(file.name) || file.type === 'application/epub+zip';
  const isPdf = /\.pdf$/i.test(file.name) || file.type === 'application/pdf';
  if (!isEpub && !isPdf) throw new Error('Pick a PDF or EPUB file.');
  const buffer = await file.arrayBuffer();
  if (isEpub) {
    const book = await parseEpub(buffer);
    await putFile(id, { kind: 'epub', pages: book.pages });
    if (book.cover) await imageCover(book.cover).then((url) => putCover(id, url)).catch(() => {});
    return { title: book.title || nameOf(file), author: book.author, pages: book.pages.length, file: 'epub' };
  }
  const doc = await openPdf(buffer);
  const info = (await doc.getMetadata().catch(() => null))?.info || {};
  const pages = doc.numPages;
  const cover = await pdfCover(doc).catch(() => null);
  await doc.destroy();
  await putFile(id, { kind: 'pdf', data: buffer });
  if (cover) await putCover(id, cover);
  return { title: String(info.Title || '').trim() || nameOf(file), author: String(info.Author || '').trim(), pages, file: 'pdf' };
}

export const newBook = (id, meta, today) => ({ id, type: 'book', category: '', url: '', summary: '', quotes: '', thoughts: '', page: 0, status: 'reading', finished: null, added: today, plan: { perDay: DEFAULT_PER_DAY }, ...meta });
