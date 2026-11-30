// Zips the CONTENTS of dist/ (index.html at the zip root) for upload to itch.io.
// Usage: npm run package
import AdmZip from 'adm-zip';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

const dist = resolve('dist');
const out = resolve('hexapod-hammer-itch.zip');

if (!existsSync(resolve(dist, 'index.html'))) {
  console.error('dist/index.html not found - run `npm run build` first.');
  process.exit(1);
}

const zip = new AdmZip();
zip.addLocalFolder(dist); // no wrapper folder: index.html lands at the zip root
zip.writeZip(out);
console.log('wrote', out);
