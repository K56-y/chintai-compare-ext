// Post-build check: dist/manifest.json is valid MV3 and every file it references exists.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const dist = resolve(dirname(fileURLToPath(import.meta.url)), '../dist');
const errors = [];
const fail = (m) => errors.push(m);

const manifestPath = join(dist, 'manifest.json');
if (!existsSync(manifestPath)) {
  console.error('✗ dist/manifest.json is missing');
  process.exit(1);
}
const m = JSON.parse(readFileSync(manifestPath, 'utf8'));

if (m.manifest_version !== 3) fail('manifest_version must be 3');
for (const k of ['name', 'version', 'description']) if (!m[k]) fail(`manifest.${k} is missing`);
if (m.name?.length > 75) fail('name exceeds 75 chars');
if (m.description?.length > 132) fail('description exceeds 132 chars');
const perms = [...(m.permissions ?? []), ...(m.optional_permissions ?? [])];
if (perms.some((p) => p !== 'storage')) fail(`unexpected permissions: ${perms.join(', ')}`);
if (m.host_permissions?.length || m.optional_host_permissions?.length) fail('host_permissions must not be declared');
const EXPECTED_MATCHES = [
  'https://suumo.jp/chintai/*',
  'https://suumo.jp/jj/chintai/*',
  'https://www.homes.co.jp/chintai/*',
  'https://www.athome.co.jp/chintai/*',
];
const matches = (m.content_scripts ?? []).flatMap((c) => c.matches ?? []);
if (JSON.stringify([...matches].sort()) !== JSON.stringify([...EXPECTED_MATCHES].sort())) {
  fail(`content_scripts.matches must be exactly: ${EXPECTED_MATCHES.join(', ')} (got ${matches.join(', ')})`);
}
if (m.background || m.web_accessible_resources) fail('unexpected background / web_accessible_resources');
const hosts = [...(m.host_permissions ?? []), ...(m.content_scripts ?? []).flatMap((c) => c.matches)];
if (hosts.some((h) => h === '<all_urls>' || h.startsWith('*://*/') || h.includes('://*/'))) fail('broad host match found');

const referenced = new Set([
  ...Object.values(m.icons ?? {}),
  ...Object.values(m.action?.default_icon ?? {}),
  m.action?.default_popup,
  ...(m.content_scripts ?? []).flatMap((c) => [...(c.js ?? []), ...(c.css ?? [])]),
].filter(Boolean));

for (const size of ['16', '48', '128']) if (!m.icons?.[size]) fail(`icons.${size} not declared`);

for (const rel of referenced) {
  const p = join(dist, rel);
  if (!existsSync(p) || statSync(p).size === 0) fail(`referenced file missing/empty: ${rel}`);
}

// PNG sanity: signature + declared dimensions match.
for (const [size, rel] of Object.entries(m.icons ?? {})) {
  const p = join(dist, rel);
  if (!existsSync(p)) continue;
  const b = readFileSync(p);
  const sig = b.subarray(0, 8).toString('hex');
  if (sig !== '89504e470d0a1a0a') fail(`${rel} is not a PNG`);
  else if (b.readUInt32BE(16) !== Number(size) || b.readUInt32BE(20) !== Number(size)) fail(`${rel} is not ${size}x${size}`);
}

// Popup's own script/style references must resolve.
if (m.action?.default_popup && existsSync(join(dist, m.action.default_popup))) {
  const html = readFileSync(join(dist, m.action.default_popup), 'utf8');
  for (const [, ref] of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
    if (/^(https?:|data:|#)/.test(ref)) {
      if (/^https?:/.test(ref)) fail(`popup references remote resource: ${ref}`);
      continue;
    }
    const p = join(dist, dirname(m.action.default_popup), ref.replace(/^\.?\//, ''));
    if (!existsSync(p)) fail(`popup asset missing: ${ref}`);
  }
}

// No remote endpoints / trackers may be referenced by shipped code.
for (const f of listAll(dist).filter((f) => /\.(js|html)$/.test(f))) {
  const src = readFileSync(join(dist, f), 'utf8');
  if (/\b(?:fetch|XMLHttpRequest|sendBeacon|WebSocket)\s*\(/.test(src)) fail(`${f} contains a network API call`);
  if (/google-analytics|googletagmanager|gtag\(/.test(src)) fail(`${f} references analytics`);
}

// Content scripts must be classic scripts (no top-level import/export).
for (const js of (m.content_scripts ?? []).flatMap((c) => c.js ?? [])) {
  const p = join(dist, js);
  if (existsSync(p) && /^\s*(import|export)\s/m.test(readFileSync(p, 'utf8'))) fail(`${js} contains ES module syntax`);
}

function listAll(dir, prefix = '') {
  return readdirSync(dir).flatMap((f) => {
    const full = join(dir, f);
    return statSync(full).isDirectory() ? listAll(full, `${prefix}${f}/`) : [`${prefix}${f}`];
  });
}

const list = (dir, prefix = '') =>
  readdirSync(dir).flatMap((f) => {
    const full = join(dir, f);
    return statSync(full).isDirectory() ? list(full, `${prefix}${f}/`) : [`${prefix}${f}`];
  });

if (errors.length) {
  console.error('✗ dist verification failed:\n  - ' + errors.join('\n  - '));
  process.exit(1);
}
console.log('✓ dist verified — loadable MV3 extension:');
for (const f of list(dist)) console.log(`  dist/${f}  (${statSync(join(dist, f)).size} B)`);
