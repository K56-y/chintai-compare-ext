// Packages dist/ into release/chintai-compare-ext-v<version>.zip for Chrome Web Store upload.
// Files are stored at the ZIP root (manifest.json is top-level — no wrapping folder).
// Zero dependencies: writes the ZIP format directly using node:zlib (deflate).
import { deflateRawSync } from 'node:zlib';
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');
const releaseDir = join(root, 'release');

if (!existsSync(join(dist, 'manifest.json'))) {
  console.error('✗ dist/manifest.json not found — run `npm run build` first.');
  process.exit(1);
}
const { version } = JSON.parse(readFileSync(join(dist, 'manifest.json'), 'utf8'));
const outFile = join(releaseDir, `chintai-compare-ext-v${version}.zip`);

// Junk that must never ship.
const IGNORE = new Set(['.DS_Store', 'Thumbs.db', 'desktop.ini']);
const IGNORE_EXT = ['.map'];

function walk(dir) {
  return readdirSync(dir)
    .sort()
    .flatMap((name) => {
      if (IGNORE.has(name) || name.startsWith('._') || IGNORE_EXT.some((e) => name.endsWith(e))) return [];
      const full = join(dir, name);
      return statSync(full).isDirectory() ? walk(full) : [full];
    });
}

const CRC_TABLE = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function dosDateTime(d) {
  const time = (d.getHours() << 11) | (d.getMinutes() << 5) | Math.floor(d.getSeconds() / 2);
  const date = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
  return { time, date };
}

const files = walk(dist);
const locals = [];
const centrals = [];
let offset = 0;

for (const full of files) {
  const name = relative(dist, full).split(sep).join('/'); // forward slashes, relative to dist root
  const nameBuf = Buffer.from(name, 'utf8');
  const data = readFileSync(full);
  const crc = crc32(data);
  const deflated = deflateRawSync(data, { level: 9 });
  const useDeflate = deflated.length < data.length;
  const body = useDeflate ? deflated : data;
  const method = useDeflate ? 8 : 0;
  const { time, date } = dosDateTime(statSync(full).mtime);
  const flags = 0x0800; // UTF-8 file names

  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50, 0);
  local.writeUInt16LE(20, 4); // version needed
  local.writeUInt16LE(flags, 6);
  local.writeUInt16LE(method, 8);
  local.writeUInt16LE(time, 10);
  local.writeUInt16LE(date, 12);
  local.writeUInt32LE(crc, 14);
  local.writeUInt32LE(body.length, 18);
  local.writeUInt32LE(data.length, 22);
  local.writeUInt16LE(nameBuf.length, 26);
  local.writeUInt16LE(0, 28);
  locals.push(local, nameBuf, body);

  const central = Buffer.alloc(46);
  central.writeUInt32LE(0x02014b50, 0);
  central.writeUInt16LE(0x0314, 4); // made by: UNIX, v2.0
  central.writeUInt16LE(20, 6);
  central.writeUInt16LE(flags, 8);
  central.writeUInt16LE(method, 10);
  central.writeUInt16LE(time, 12);
  central.writeUInt16LE(date, 14);
  central.writeUInt32LE(crc, 16);
  central.writeUInt32LE(body.length, 20);
  central.writeUInt32LE(data.length, 24);
  central.writeUInt16LE(nameBuf.length, 28);
  central.writeUInt16LE(0, 30); // extra
  central.writeUInt16LE(0, 32); // comment
  central.writeUInt16LE(0, 34); // disk
  central.writeUInt16LE(0, 36); // internal attrs
  central.writeUInt32LE(((0o100644 << 16) >>> 0), 38); // -rw-r--r--
  central.writeUInt32LE(offset, 42);
  centrals.push(central, nameBuf);

  offset += local.length + nameBuf.length + body.length;
}

const centralSize = centrals.reduce((n, b) => n + b.length, 0);
const eocd = Buffer.alloc(22);
eocd.writeUInt32LE(0x06054b50, 0);
eocd.writeUInt16LE(files.length, 8);
eocd.writeUInt16LE(files.length, 10);
eocd.writeUInt32LE(centralSize, 12);
eocd.writeUInt32LE(offset, 16);

mkdirSync(releaseDir, { recursive: true });
writeFileSync(outFile, Buffer.concat([...locals, ...centrals, eocd]));

const names = files.map((f) => relative(dist, f).split(sep).join('/'));
if (!names.includes('manifest.json')) {
  console.error('✗ manifest.json is not at the ZIP root');
  process.exit(1);
}
console.log(`✓ ${relative(root, outFile)} (${statSync(outFile).size} B, ${files.length} files)`);
for (const n of names) console.log(`  ${n}`);
