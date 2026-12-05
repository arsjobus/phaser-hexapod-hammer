// Release packaging (Phase 9). Checks dist/ and zips its CONTENTS (index.html at the zip root) for upload to itch.io.
// Usage: npm run package        -> release/hexapod-hammer-v<version>-itch.zip
import AdmZip from 'adm-zip';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { relative, resolve } from 'node:path';

const dist = resolve('dist');
const { version } = JSON.parse(readFileSync(resolve('package.json'), 'utf8'));
const outDir = resolve('release');
const out = resolve(outDir, `hexapod-hammer-v${version}-itch.zip`);
const LIMIT = 200 * 1024 * 1024; // itch.io's limit for a browser game upload is far above this; a sanity ceiling

const fail = (msg) => {
  console.error('PACKAGE FAILED: ' + msg);
  process.exit(1);
};

if (!existsSync(resolve(dist, 'index.html'))) fail('dist/index.html not found - run `npm run build` first.');

const files = [];
(function walk(dir) {
  for (const name of readdirSync(dir)) {
    const p = resolve(dir, name);
    if (statSync(p).isDirectory()) walk(p);
    else files.push(p);
  }
})(dist);

// The checks that matter on itch.io, where the game lives in a sub-folder of someone else's domain.
const html = readFileSync(resolve(dist, 'index.html'), 'utf8');
if (/(src|href)="\//.test(html)) fail('index.html has an absolute URL (src="/..."); it would break under itch.io. Keep `base: "./"`.');
for (const must of ['hexapod_hammer', 'iron_dirge', 'neon_siege', 'scrapyard_trap', 'steel_rain'].flatMap((t) => [`assets/audio/${t}.ogg`, `assets/audio/${t}.mp3`]).concat(['assets/font.png', 'assets/hexapod_hull_void.png', 'assets/turret_lance.png'])) {
  if (!existsSync(resolve(dist, must))) fail(`dist/${must} is missing.`);
}
const maps = files.filter((f) => f.endsWith('.map'));
if (maps.length > 0) fail('source maps are in dist/: ' + maps.map((f) => relative(dist, f)).join(', '));
const total = files.reduce((n, f) => n + statSync(f).size, 0);
if (total > LIMIT) fail(`dist/ is ${(total / 1048576).toFixed(1)} MB, over the ${LIMIT / 1048576} MB ceiling.`);

mkdirSync(outDir, { recursive: true });
const zip = new AdmZip();
zip.addLocalFolder(dist); // no wrapper folder: index.html lands at the zip root
zip.writeZip(out);
const sha = createHash('sha256').update(readFileSync(out)).digest('hex');
console.log(`wrote ${relative(process.cwd(), out)}`);
console.log(`  ${files.length} files, ${(total / 1048576).toFixed(2)} MB unpacked, ${(statSync(out).size / 1048576).toFixed(2)} MB zipped`);
console.log(`  sha256 ${sha}`);
console.log('  upload it as "HTML", tick "This file will be played in the browser", viewport 960x540 (see release/itch-page.md)');
