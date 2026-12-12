// Verifies the Chrome Web Store images are 24-bit RGB PNGs (8 bits × 3 channels, no alpha, no tRNS)
// with the exact required dimensions.
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const EXPECTED = [
  ['store/screenshot-1.png', 1280, 800],
  ['store/screenshot-2.png', 1280, 800],
  ['store/promo-small-440x280.png', 440, 280],
];

const errors = [];
for (const [rel, w, h] of EXPECTED) {
  const file = join(root, rel);
  if (!existsSync(file)) {
    errors.push(`${rel}: missing`);
    continue;
  }
  const b = readFileSync(file);
  if (b.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a' || b.toString('ascii', 12, 16) !== 'IHDR') {
    errors.push(`${rel}: not a PNG`);
    continue;
  }
  const width = b.readUInt32BE(16);
  const height = b.readUInt32BE(20);
  const depth = b[24];
  const color = b[25];
  let hasTrns = false;
  for (let pos = 8; pos < b.length; ) {
    const len = b.readUInt32BE(pos);
    const type = b.toString('ascii', pos + 4, pos + 8);
    if (type === 'tRNS') hasTrns = true;
    if (type === 'IEND') break;
    pos += 12 + len;
  }
  const problems = [];
  if (width !== w || height !== h) problems.push(`size ${width}×${height} ≠ ${w}×${h}`);
  if (depth !== 8 || color !== 2) problems.push(`bit depth ${depth}, color type ${color} (need 8 / 2 = 24-bit RGB)`);
  if (hasTrns) problems.push('has tRNS transparency chunk');
  if (problems.length) errors.push(`${rel}: ${problems.join('; ')}`);
  else console.log(`✓ ${rel}  ${width}×${height}  bit depth 8, color type 2 (24-bit RGB, no alpha)`);
}
if (errors.length) {
  console.error('✗ ' + errors.join('\n✗ '));
  process.exit(1);
}
