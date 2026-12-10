// Bring a PDF or EPUB into the Reading Room.
import { parseEpub } from '../core/epub.js';
import { DEFAULT_PER_DAY } from '../core/pages.js';
import { putFile } from './files.js';

let lib = null;
export async function pdfjs() {
  if (!lib) {
    lib = await import('../../vendor/pdfjs/pdf.min.mjs');
    lib.GlobalWorkerOptions.workerSrc = new URL('../../vendor/pdfjs/pdf.worker.min.mjs', import.meta.url).href;
  }
  return lib;
}

export const openPdf = async (buffer) => (await pdfjs()).getDocument({ data: new Uint8Array(buffer.slice(0)), isEvalSupported: false }).promise;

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
    return { title: book.title || nameOf(file), author: book.author, pages: book.pages.length, file: 'epub' };
  }
  const doc = await openPdf(buffer);
  const info = (await doc.getMetadata().catch(() => null))?.info || {};
  const pages = doc.numPages;
  await doc.destroy();
  await putFile(id, { kind: 'pdf', data: buffer });
  return { title: String(info.Title || '').trim() || nameOf(file), author: String(info.Author || '').trim(), pages, file: 'pdf' };
}

export const newBook = (id, meta, today) => ({ id, type: 'book', category: '', url: '', summary: '', quotes: '', thoughts: '', page: 0, status: 'reading', finished: null, added: today, plan: { perDay: DEFAULT_PER_DAY }, ...meta });
