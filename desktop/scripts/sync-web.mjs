// desktop/scripts/sync-web.mjs — copy the static web game into desktop/web/ for packaging.
//
// Zero build step: plain file copy of the files a packaged Electron build needs. Run via
// `npm run sync` inside desktop/ before bundling with electron-builder/Forge (packaging config
// is not added yet — see desktop/README.md). The output folder is gitignored.
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const DESKTOP = resolve(HERE, '..');
const ROOT = resolve(DESKTOP, '..');
const OUT = join(DESKTOP, 'web');

const FILES = ['index.html', 'manifest.webmanifest', 'sw.js', 'assets/icon.svg', 'LICENSE', 'README.md'];
const DIRS = ['styles', 'src', 'data/seed', 'assets/art'];

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });

for (const file of FILES) {
  const src = join(ROOT, file);
  if (!existsSync(src)) throw new Error(`sync-web: missing ${file}`);
  cpSync(src, join(OUT, file));
}
for (const dir of DIRS) {
  const src = join(ROOT, dir);
  if (!existsSync(src)) throw new Error(`sync-web: missing ${dir}/`);
  cpSync(src, join(OUT, dir), { recursive: true });
}

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}

const files = walk(OUT);
const rel = (p) => relative(OUT, p).replace(/\\/g, '/');
const hasGame = ['index.html', 'src/main.js', 'styles/tokens.css', 'data/seed/sovereign-origin.seed.json', 'assets/icon.svg'].every(
  (f) => files.some((p) => rel(p) === f)
);
console.log(`sync-web: ${files.length} files → ${relative(ROOT, OUT).replace(/\\/g, '/')}/ (game shell ${hasGame ? 'present' : 'MISSING'})`);
if (!hasGame) process.exit(1);
