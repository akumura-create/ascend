// Writes the app icons (black square, white "A", red underline) as PNGs. No dependencies.
import { deflateSync } from 'node:zlib';
import { writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const GLYPH = [
  '................',
  '................',
  '.......##.......',
  '......####......',
  '......#..#......',
  '.....##..##.....',
  '.....#....#.....',
  '....##....##....',
  '....########....',
  '...##......##...',
  '...#........#...',
  '..##........##..',
  '................',
  '....RRRRRRRR....',
  '................',
  '................',
];

const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = (buf) => { let c = 0xffffffff; for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const chunk = (type, data) => {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const c = Buffer.alloc(4); c.writeUInt32BE(crc(td));
  return Buffer.concat([len, td, c]);
};

function png(size) {
  const raw = Buffer.alloc((size * 3 + 1) * size);
  const pad = Math.round(size * 0.12), cell = (size - 2 * pad) / 16;
  for (let y = 0; y < size; y++) {
    raw[y * (size * 3 + 1)] = 0;
    for (let x = 0; x < size; x++) {
      const gx = Math.floor((x - pad) / cell), gy = Math.floor((y - pad) / cell);
      const ch = GLYPH[gy]?.[gx];
      const [r, g, b] = ch === '#' ? [255, 255, 255] : ch === 'R' ? [255, 69, 58] : [0, 0, 0];
      const o = y * (size * 3 + 1) + 1 + x * 3;
      raw[o] = r; raw[o + 1] = g; raw[o + 2] = b;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 2; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

const dir = fileURLToPath(new URL('../assets/icons/', import.meta.url));
mkdirSync(dir, { recursive: true });
for (const s of [180, 192, 512]) writeFileSync(dir + `icon-${s}.png`, png(s));
console.log('icons written');
