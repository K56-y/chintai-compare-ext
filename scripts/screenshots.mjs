// Renders Chrome Web Store images with headless Chrome:
//   store/screenshot-1.png       1280×800  mock listing page + cost panel (real panel code)
//   store/screenshot-2.png       1280×800  popup comparison + CSV export (real popup code, sample data)
//   store/promo-small-440x280.png 440×280  small promo tile
// Output PNGs are flattened to 24-bit RGB (no alpha) as the store requires.
//
// Usage: npm run screenshots   (env CHROME_PATH=/path/to/chrome to override the browser)
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync, inflateSync } from 'node:zlib';
import { build } from 'vite';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const storeDir = join(root, 'store');
const tmpDir = join(storeDir, '.tmp');
const outDir = join(tmpDir, 'build');

const SHOTS = [
  { page: 'store/mock/listing.html', out: 'screenshot-1.png', w: 1280, h: 800 },
  { page: 'store/mock/popup-shot.html', out: 'screenshot-2.png', w: 1280, h: 800 },
  { page: 'store/mock/promo.html', out: 'promo-small-440x280.png', w: 440, h: 280 },
];

function findChrome() {
  const candidates = [
    process.env.CHROME_PATH,
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
  ].filter(Boolean);
  const found = candidates.find((p) => existsSync(p));
  if (!found) throw new Error('Chrome not found. Set CHROME_PATH.');
  return found;
}

// ---------- 1. build mock pages with the real extension code ----------
rmSync(tmpDir, { recursive: true, force: true });
mkdirSync(tmpDir, { recursive: true });

// The popup page is generated from the real popup.html, with a chrome.storage stub injected first.
const popupHtml = readFileSync(join(root, 'popup.html'), 'utf8').replace(
  '<script type="module" src="/src/popup/main.ts"></script>',
  '<script type="module" src="/store/mock/popup-stub.ts"></script>\n    <script type="module" src="/src/popup/main.ts"></script>',
);
if (!popupHtml.includes('popup-stub.ts')) throw new Error('could not inject popup stub into popup.html');
writeFileSync(join(tmpDir, 'popup.html'), popupHtml);

await build({
  root,
  base: '/',
  configFile: false,
  logLevel: 'warn',
  build: {
    outDir,
    emptyOutDir: true,
    rollupOptions: {
      input: {
        listing: join(root, 'store/mock/listing.html'),
        popupShot: join(root, 'store/mock/popup-shot.html'),
        promo: join(root, 'store/mock/promo.html'),
        popup: join(tmpDir, 'popup.html'),
      },
    },
  },
});

// ---------- 2. serve the build locally (module scripts don't run from file://) ----------
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.json': 'application/json' };
const server = createServer((req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^([/\\])+/, '');
  const file = join(outDir, path);
  if (!file.startsWith(outDir) || !existsSync(file)) {
    res.writeHead(404).end();
    return;
  }
  res.writeHead(200, { 'content-type': MIME[extname(file)] ?? 'application/octet-stream' });
  res.end(readFileSync(file));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const port = server.address().port;

// ---------- PNG helpers: decode Chrome's output, flatten onto white, re-encode as RGB ----------
const CRC_TABLE = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (buf) => {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};

function decodePng(buf) {
  if (buf.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a') throw new Error('not a PNG');
  let pos = 8;
  let width, height, bitDepth, colorType, interlace;
  const idat = [];
  while (pos < buf.length) {
    const len = buf.readUInt32BE(pos);
    const type = buf.toString('ascii', pos + 4, pos + 8);
    const data = buf.subarray(pos + 8, pos + 8 + len);
    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      bitDepth = data[8];
      colorType = data[9];
      interlace = data[12];
    } else if (type === 'IDAT') idat.push(data);
    else if (type === 'IEND') break;
    pos += 12 + len;
  }
  if (bitDepth !== 8 || interlace !== 0 || ![2, 6].includes(colorType)) {
    throw new Error(`unsupported PNG (depth ${bitDepth}, color ${colorType}, interlace ${interlace})`);
  }
  const bpp = colorType === 6 ? 4 : 3;
  const raw = inflateSync(Buffer.concat(idat));
  const stride = width * bpp;
  const px = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    const line = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    const out = px.subarray(y * stride, (y + 1) * stride);
    const prev = y > 0 ? px.subarray((y - 1) * stride, y * stride) : null;
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? out[x - bpp] : 0;
      const b = prev ? prev[x] : 0;
      const c = prev && x >= bpp ? prev[x - bpp] : 0;
      let v = line[x];
      if (filter === 1) v += a;
      else if (filter === 2) v += b;
      else if (filter === 3) v += (a + b) >> 1;
      else if (filter === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
        v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      }
      out[x] = v & 0xff;
    }
  }
  return { width, height, bpp, px };
}

function encodeRgbPng({ width, height, bpp, px }) {
  const raw = Buffer.alloc((width * 3 + 1) * height);
  for (let y = 0; y < height; y++) {
    const o = y * (width * 3 + 1);
    raw[o] = 0;
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * bpp;
      const alpha = bpp === 4 ? px[i + 3] / 255 : 1;
      for (let ch = 0; ch < 3; ch++) raw[o + 1 + x * 3 + ch] = Math.round(px[i + ch] * alpha + 255 * (1 - alpha));
    }
  }
  const chunk = (type, data) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(td));
    return Buffer.concat([len, td, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // 8 bits per channel
  ihdr[9] = 2; // truecolor RGB, no alpha → 24-bit
  return Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// ---------- 3. capture ----------
const chrome = findChrome();
const profile = mkdtempSync(join(tmpdir(), 'chintai-shot-'));
const failures = [];
try {
  for (const shot of SHOTS) {
    const rawFile = join(tmpDir, `raw-${shot.out}`);
    const args = [
      '--headless=new',
      '--disable-gpu',
      '--hide-scrollbars',
      '--no-first-run',
      '--no-default-browser-check',
      '--force-device-scale-factor=1',
      '--force-color-profile=srgb',
      `--user-data-dir=${profile}`,
      `--window-size=${shot.w},${shot.h}`,
      '--virtual-time-budget=5000',
      `--screenshot=${rawFile}`,
      `http://127.0.0.1:${port}/${shot.page}`,
    ];
    // Async spawn so the local server keeps answering Chrome's requests.
    const code = await new Promise((res) => {
      const p = spawn(chrome, args, { stdio: 'ignore' });
      p.on('exit', res);
      p.on('error', () => res(-1));
    });
    if (code !== 0 || !existsSync(rawFile)) {
      failures.push(`${shot.out}: Chrome exited with ${code}`);
      continue;
    }
    const img = decodePng(readFileSync(rawFile));
    if (img.width !== shot.w || img.height !== shot.h) {
      failures.push(`${shot.out}: got ${img.width}×${img.height}, expected ${shot.w}×${shot.h}`);
      continue;
    }
    const png = encodeRgbPng(img);
    writeFileSync(join(storeDir, shot.out), png);
    console.log(`✓ store/${shot.out}  ${shot.w}×${shot.h} RGB 24-bit  (${png.length} B)`);
  }
} finally {
  server.close();
  rmSync(profile, { recursive: true, force: true });
  rmSync(tmpDir, { recursive: true, force: true });
}

if (failures.length) {
  console.error('✗ ' + failures.join('\n✗ '));
  process.exit(1);
}
