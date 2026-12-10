// Just enough ZIP reading for EPUB files, using the browser's own decompressor.

const MAX_ENTRY = 30 * 1024 * 1024;

export function readZip(buffer) {
  const bytes = new Uint8Array(buffer);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let end = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 22 - 65535); i--) {
    if (view.getUint32(i, true) === 0x06054b50) { end = i; break; }
  }
  if (end === -1) throw new Error('That file isn’t a readable EPUB.');
  const count = view.getUint16(end + 10, true);
  let at = view.getUint32(end + 16, true);
  const entries = new Map();
  const utf8 = new TextDecoder();
  for (let i = 0; i < count; i++) {
    if (view.getUint32(at, true) !== 0x02014b50) break;
    const method = view.getUint16(at + 10, true);
    const packed = view.getUint32(at + 20, true);
    const size = view.getUint32(at + 24, true);
    const nameLen = view.getUint16(at + 28, true);
    const skip = view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
    const local = view.getUint32(at + 42, true);
    entries.set(utf8.decode(bytes.subarray(at + 46, at + 46 + nameLen)), { method, packed, size, local });
    at += 46 + nameLen + skip;
  }

  const raw = async (name) => {
    const e = entries.get(name);
    if (!e) return null;
    if (e.size > MAX_ENTRY) throw new Error('A chapter in that book is too large to open.');
    const start = e.local + 30 + view.getUint16(e.local + 26, true) + view.getUint16(e.local + 28, true);
    const data = bytes.subarray(start, start + e.packed);
    if (e.method === 0) return data.slice();
    if (e.method !== 8) throw new Error('That EPUB uses a compression this app can’t read.');
    const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  };
  const text = async (name) => { const data = await raw(name); return data && utf8.decode(data); };
  return { names: [...entries.keys()], text, bytes: raw };
}
