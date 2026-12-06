import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// 1. Syntax check all JS files
const jsFiles = [
  'js/data/collocations-lv1.js',
  'js/data/collocations-lv2.js',
  'js/data/collocations-lv3.js',
  'js/data/index.js',
  'js/storage.js',
  'js/audio-engine.js',
  'js/photo-loader.js',
  'js/collocation-hl.js',
  'js/ui-practice.js',
  'js/ui-library.js',
  'js/ui-mock.js',
  'js/ui-print.js',
  'js/ui-progress.js',
  'js/app.js',
];

for (const rel of jsFiles) {
  execFileSync(process.execPath, ['--check', path.join(ROOT, rel)], { stdio: 'inherit' });
}
console.log(`[OK] Syntax verified across ${jsFiles.length} ES modules.`);

// 2. Verify all static getElementById(...) references exist in index.html
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const htmlIds = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]));

const missingIds = [];
for (const rel of jsFiles) {
  const src = fs.readFileSync(path.join(ROOT, rel), 'utf8');
  for (const m of src.matchAll(/getElementById\(\s*['"]([^'"]+)['"]\s*\)/g)) {
    const id = m[1];
    if (!htmlIds.has(id)) {
      missingIds.push(`${rel} -> #${id}`);
    }
  }
}
if (missingIds.length > 0) {
  throw new Error(`Missing DOM IDs in index.html:\n${missingIds.join('\n')}`);
}
console.log(`[OK] All static getElementById references matched against ${htmlIds.size} IDs in index.html.`);

// 3. Verify audio packs & manifest if generated
const manifestPath = path.join(ROOT, 'audio/manifest.json');
if (fs.existsSync(manifestPath)) {
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const clipEntries = Object.entries(manifest.clips || {});
  if (clipEntries.length !== 600) {
    throw new Error(`Expected 600 packed clips, got ${clipEntries.length}`);
  }
  const packs = {};
  for (const g of ['us', 'uk', 'ja']) {
    const p = path.join(ROOT, `audio/${g}.pack`);
    if (!fs.existsSync(p)) throw new Error(`Missing audio/${g}.pack`);
    packs[g] = fs.readFileSync(p);
  }
  for (const [key, [group, offset, length]] of clipEntries) {
    const buf = packs[group];
    if (!buf || offset < 0 || length < 150 || offset + length > buf.length) {
      throw new Error(`Invalid bounds for clip ${key}: ${group}[${offset}..${offset + length}]`);
    }
    const b0 = buf[offset];
    const b1 = buf[offset + 1];
    const isId3 = b0 === 0x49 && b1 === 0x44 && buf[offset + 2] === 0x33;
    const isMpegSync = b0 === 0xff && (b1 & 0xe0) === 0xe0;
    if (!isId3 && !isMpegSync) {
      throw new Error(`Invalid MP3 header on ${key}: 0x${b0.toString(16)} 0x${b1.toString(16)}`);
    }
  }
  console.log(`[OK] Verified all ${clipEntries.length} neural MP3 clips across us.pack, uk.pack, ja.pack!`);
} else {
  console.log('[WAIT] audio/manifest.json not yet written (audio pack task still running).');
}

// 4. Verify packed photos if generated
const photoManifestPath = path.join(ROOT, 'images/manifest.json');
if (fs.existsSync(photoManifestPath)) {
  const pm = JSON.parse(fs.readFileSync(photoManifestPath, 'utf8'));
  const packBuf = fs.readFileSync(path.join(ROOT, 'images/photos.pack'));
  const entries = Object.entries(pm.photos || {});
  for (const [k, [offset, length]] of entries) {
    if (offset < 0 || length < 500 || offset + length > packBuf.length) {
      throw new Error(`Invalid photo slice for ${k}`);
    }
    if (packBuf[offset] !== 0xff || packBuf[offset + 1] !== 0xd8) {
      throw new Error(`Invalid JPEG SOI marker on photo ${k}`);
    }
  }
  console.log(`[OK] Verified ${entries.length} packed JPEG scene photos in images/photos.pack (${(packBuf.length / (1024 * 1024)).toFixed(2)} MB)!`);
}
