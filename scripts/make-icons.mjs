// Draws the app icon (dark tactile key, engraved "A", red dot) and writes PNGs. No dependencies.
import { deflateSync } from 'node:zlib';
import { writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = (buf) => { let c = 0xffffffff; for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const chunk = (type, data) => {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const c = Buffer.alloc(4); c.writeUInt32BE(crc(td));
  return Buffer.concat([len, td, c]);
};

// Unit-square geometry: a raised charcoal key on near-black, an engraved ivory "A" without a crossbar, one red dot.
const SEGS = [[0.355, 0.64, 0.5, 0.35], [0.645, 0.64, 0.5, 0.35]];
const W = 0.026;
const dist = (px, py, [x1, y1, x2, y2]) => {
  const dx = x2 - x1, dy = y2 - y1;
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
};
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const clamp01 = (v) => Math.max(0, Math.min(1, v));
const edge = (d) => clamp01(0.5 - d / 0.004);
const R = 0.34;

function shade(u, v) {
  let c = mix([16, 16, 18], [8, 8, 9], clamp01(v));
  // soft shadow under the key and a faint lift above it
  c = mix(c, [0, 0, 0], 0.75 * Math.exp(-Math.pow(Math.max(0, Math.hypot(u - 0.515, v - 0.54) - R) / 0.07, 2)));
  c = mix(c, [46, 46, 50], 0.35 * Math.exp(-Math.pow(Math.max(0, Math.hypot(u - 0.485, v - 0.46) - R) / 0.045, 2)));
  const d = Math.hypot(u - 0.5, v - 0.5) - R;
  const light = clamp01(0.5 - ((u - 0.5) + (v - 0.5)) * 0.9);
  let key = mix([20, 20, 22], [44, 44, 48], light);
  // bevelled rim: lit top-left, dark bottom-right
  const rim = clamp01(1 + d / 0.016);
  key = mix(key, mix([6, 6, 7], [98, 98, 104], light), rim * rim);
  c = mix(c, key, edge(d));
  let l = Infinity;
  for (const s of SEGS) l = Math.min(l, dist(u, v, s));
  // engraved letter: shadow offset up, highlight offset down
  let above = Infinity, below = Infinity;
  for (const s of SEGS) { above = Math.min(above, dist(u, v + 0.011, s)); below = Math.min(below, dist(u, v - 0.009, s)); }
  c = mix(c, [4, 4, 5], 0.85 * edge(above - W));
  c = mix(c, [112, 112, 118], 0.55 * edge(below - W));
  c = mix(c, [236, 234, 228], edge(l - W));
  const dot = Math.hypot(u - 0.5, v - 0.625) - 0.027;
  c = mix(c, [235, 35, 48], Math.exp(-Math.max(0, dot) / 0.025) * 0.35);
  return mix(c, [235, 35, 48], edge(dot));
}

function png(size) {
  const row = size * 3 + 1, raw = Buffer.alloc(row * size), N = 2;
  for (let y = 0; y < size; y++) {
    raw[y * row] = 0;
    for (let x = 0; x < size; x++) {
      let r = 0, g = 0, b = 0;
      for (let sy = 0; sy < N; sy++) for (let sx = 0; sx < N; sx++) {
        const [cr, cg, cb] = shade((x + (sx + 0.5) / N) / size, (y + (sy + 0.5) / N) / size);
        r += cr; g += cg; b += cb;
      }
      const o = y * row + 1 + x * 3, k = N * N;
      raw[o] = Math.round(r / k); raw[o + 1] = Math.round(g / k); raw[o + 2] = Math.round(b / k);
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

const dir = fileURLToPath(new URL('../assets/icons/', import.meta.url));
mkdirSync(dir, { recursive: true });
for (const s of [180, 192, 512]) writeFileSync(dir + `icon-${s}.png`, png(s));
console.log('icons written');
