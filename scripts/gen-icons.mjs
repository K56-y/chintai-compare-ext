// Generates public/icons/icon{16,48,128}.png with zero dependencies (raw RGBA → PNG via zlib).
// Design: blue rounded square with a white house and a gold yen coin.
import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const outDir = resolve(dirname(fileURLToPath(import.meta.url)), '../public/icons');
mkdirSync(outDir, { recursive: true });

const CRC_TABLE = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function encodePng(size, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0; // filter: none
    rgba.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// Shapes in a unit square (0..1). Returns [r,g,b,a] for a sample point or null.
function roundedRect(x, y, x0, y0, x1, y1, r) {
  const cx = Math.min(Math.max(x, x0 + r), x1 - r);
  const cy = Math.min(Math.max(y, y0 + r), y1 - r);
  return (x - cx) ** 2 + (y - cy) ** 2 <= r * r && x >= x0 && x <= x1 && y >= y0 && y <= y1;
}

function inTriangle(x, y, ax, ay, bx, by, cx, cy) {
  const s = (px, py, qx, qy, rx, ry) => (px - rx) * (qy - ry) - (qx - rx) * (py - ry);
  const d1 = s(x, y, ax, ay, bx, by), d2 = s(x, y, bx, by, cx, cy), d3 = s(x, y, cx, cy, ax, ay);
  return !((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0));
}

function sample(x, y, size) {
  // Smaller icons get chunkier geometry so they stay legible.
  const small = size <= 16;
  const pad = small ? 0 : 0.04;
  if (!roundedRect(x, y, pad, pad, 1 - pad, 1 - pad, small ? 0.18 : 0.22)) return [0, 0, 0, 0];

  // Background: vertical gradient blue.
  const t = y;
  let col = [Math.round(47 + (24 - 47) * t), Math.round(127 + (78 - 127) * t), Math.round(214 + (150 - 214) * t), 255];
  const white = [255, 255, 255, 255];

  // House: roof triangle + body.
  const roof = small ? [0.5, 0.12, 0.1, 0.5, 0.9, 0.5] : [0.5, 0.16, 0.14, 0.48, 0.86, 0.48];
  if (inTriangle(x, y, ...roof)) col = white;
  const body = small ? [0.2, 0.46, 0.8, 0.88] : [0.24, 0.45, 0.76, 0.84];
  if (roundedRect(x, y, ...body, 0.02)) col = white;
  // Door cut-out (shows background) — gives the house shape at 16px.
  const door = small ? [0.42, 0.62, 0.58, 0.88] : [0.44, 0.62, 0.56, 0.84];
  if (roundedRect(x, y, ...door, 0.01)) col = [Math.round(47 + (24 - 47) * t), Math.round(127 + (78 - 127) * t), Math.round(214 + (150 - 214) * t), 255];

  // Gold yen coin at the bottom-right (skip at 16px for clarity).
  if (!small) {
    const [dx, dy, dr] = [0.76, 0.76, 0.16];
    const d2 = (x - dx) ** 2 + (y - dy) ** 2;
    if (d2 <= dr * dr) col = [255, 196, 46, 255];
    if (d2 <= dr * dr && d2 >= (dr * 0.82) ** 2) col = [214, 150, 20, 255];
  }
  return col;
}

function render(size) {
  const ss = 4; // supersampling
  const buf = Buffer.alloc(size * size * 4);
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let sy = 0; sy < ss; sy++) {
        for (let sx = 0; sx < ss; sx++) {
          const [cr, cg, cb, ca] = sample((px + (sx + 0.5) / ss) / size, (py + (sy + 0.5) / ss) / size, size);
          r += cr * ca; g += cg * ca; b += cb * ca; a += ca;
        }
      }
      const i = (py * size + px) * 4;
      const n = ss * ss;
      buf[i] = a ? Math.round(r / a) : 0;
      buf[i + 1] = a ? Math.round(g / a) : 0;
      buf[i + 2] = a ? Math.round(b / a) : 0;
      buf[i + 3] = Math.round(a / n);
    }
  }
  return encodePng(size, buf);
}

for (const size of [16, 48, 128]) {
  const file = resolve(outDir, `icon${size}.png`);
  writeFileSync(file, render(size));
  console.log(`wrote ${file}`);
}
