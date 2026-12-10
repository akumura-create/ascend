// Draws the app icon (violet-to-cyan gradient, glowing "A" that rises like an arrow) and writes PNGs. No dependencies.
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

// Unit-square geometry: the "A" legs, a chevron crossbar and a small rising spark.
const SEGS = [[0.2, 0.8, 0.5, 0.2], [0.8, 0.8, 0.5, 0.2], [0.34, 0.62, 0.5, 0.48], [0.66, 0.62, 0.5, 0.48]];
const W = 0.082;
const dist = (px, py, [x1, y1, x2, y2]) => {
  const dx = x2 - x1, dy = y2 - y1;
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
};
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const clamp01 = (v) => Math.max(0, Math.min(1, v));

function shade(u, v) {
  // background: deep indigo -> violet -> cyan corner, with a soft glow behind the A
  let c = mix([14, 9, 38], [76, 29, 149], clamp01((u + v) * 0.62));
  c = mix(c, [14, 165, 233], clamp01((u - 0.45) * (v - 0.35) * 2.6));
  const g = Math.exp(-Math.hypot(u - 0.5, v - 0.52) * 4.2);
  c = mix(c, [167, 139, 250], g * 0.5);
  let d = Infinity;
  for (const s of SEGS) d = Math.min(d, dist(u, v, s));
  const spark = Math.hypot(u - 0.5, v - 0.2) - 0.0;
  d = Math.min(d, spark + W * 0.2);
  const glow = Math.exp(-Math.max(0, d - W) * 22) * 0.55;
  c = mix(c, [125, 211, 252], glow);
  const edge = clamp01((W - d) / 0.012 + 0.5);              // antialiased stroke
  const letter = mix([255, 255, 255], [190, 230, 255], clamp01(v * 1.1 - 0.15));
  return mix(c, letter, edge);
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
