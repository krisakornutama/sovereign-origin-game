// tests/polish.test.mjs — S29 legibility + motion polish layer (static contract).
// Verifies the layer loads last, stays offline and copy-free, enforces Thai-safe
// typography minimums, lifts faint text contrast, and stops its own motion in both
// reduced-motion paths. Every selector touched for sizing must exist in the shipped CSS.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(join(ROOT, rel), 'utf8').replace(/\r\n/g, '\n');

const css = read('styles/polish.css');
const html = read('index.html');
const sw = read('sw.js');
const tokens = read('styles/tokens.css');
const others = readdirSync(join(ROOT, 'styles'))
  .filter((f) => f.endsWith('.css') && f !== 'polish.css')
  .map((f) => read(`styles/${f}`))
  .join('\n');

test('S29 polish layer is linked last and precached offline', () => {
  assert.ok(existsSync(join(ROOT, 'styles/polish.css')));
  assert.match(html, /<link\s+rel="stylesheet"\s+href="\.\/styles\/polish\.css"\s*\/>/);
  assert.ok(html.indexOf('styles/notify.css') < html.indexOf('styles/polish.css'), 'polish.css loads after notify.css');
  assert.ok(sw.includes("'./styles/polish.css'"), 'PRECACHE lists ./styles/polish.css');
});

test('S29 layer is offline, paint-only and carries no user-facing copy', () => {
  assert.ok(!/url\(|@import|https?:\/\//i.test(css), 'no external assets or imports');
  assert.ok(!/position:s*fixed|display:s*grid|grid-template|(?<![-w])width:s*d|(?<![-w])height:s*d/.test(css), 'no layout primitives');
  assert.ok(!/content:\s*['"][^'"]+['"]/.test(css), 'no copy injected through content');
});

test('S29 tokens expose Thai fallbacks in both font stacks', () => {
  assert.match(tokens, /--font-sans: 'Segoe UI', 'Noto Sans Thai', 'Leelawadee UI', Sarabun, Tahoma/);
  assert.match(tokens, /--font-mono: [^;]*'Noto Sans Thai', 'Leelawadee UI'/);
});

test('S29 small text gets readable minimums (11px labels, 10px micro tags)', () => {
  const block = (startMarker, endMarker) => {
    const a = css.indexOf(startMarker);
    const b = css.indexOf(endMarker, a);
    assert.ok(a >= 0 && b > a, `${startMarker} block present`);
    return css.slice(a, b);
  };
  const labels = block('/* 1a.', '/* 1b.');
  const micro = block('/* 1b.', '/* 1c.');
  assert.match(labels, /font-size: 11px;/);
  assert.match(micro, /font-size: 10px;/);
  for (const cls of ['.card-sub', '.kpi-label', '.chart-stat span', '.modal-kicker', '.rail-label', '.set-audio .set-label', '.sv-cap', '.ach-stars']) {
    assert.ok(labels.includes(cls) || micro.includes(cls), `${cls} covered`);
  }
  // every class named in the sizing blocks must exist in the shipped stylesheets
  for (const part of [labels, micro]) {
    const sel = part.slice(part.indexOf('*/') + 2, part.indexOf('{'));
    const names = [...sel.matchAll(/\.([a-zA-Z][\w-]*)/g)].map((m) => m[1]);
    const missing = [...new Set(names)].filter((n) => !new RegExp(`\\.${n}(?![\\w-])`).test(others));
    assert.deepEqual(missing, [], `stale selectors: ${missing.join(', ')}`);
  }
});

test('S29 Thai text drops wide display tracking; Latin brand keeps it', () => {
  assert.match(css, /html\[lang='th'\] body \*,\s*\nhtml\[data-lang='th'\] body \* \{\s*\n\s*letter-spacing: 0\.01em;\s*\n\}/);
  assert.match(css, /html\[lang='th'\] \.tb-title,\s*\nhtml\[data-lang='th'\] \.tb-title \{\s*\n\s*letter-spacing: 0\.07em;\s*\n\}/);
});

test('S29 contrast: faint tokens and hardcoded faint captions are lifted, glow removed from small text', () => {
  assert.match(css, /--text-dim: #b6cbe9;/);
  assert.match(css, /--text-faint: #a4bbdd;/);
  assert.match(css, /\.empty,\s*\n\.log-when,\s*\n\.know-src,[\s\S]*?\{\s*\n\s*color: #a9c2e4;\s*\n\}/);
  assert.match(css, /\.card-sub,\s*\n\.card-foot,\s*\n\.btn,[\s\S]*?\{\s*\n\s*text-shadow: none;\s*\n\}/);
});

test('S29 effects: calmer ambient layers, KPI sheen and stronger focus ring', () => {
  assert.match(css, /@keyframes pl-aurora/);
  assert.match(css, /@keyframes pl-deck/);
  assert.match(css, /body::after \{\s*\n\s*background:[\s\S]*?opacity: 0\.5;\s*\n\}/);
  assert.match(css, /\.kpi::after \{[^}]*background-position: 130% 0;/s);
  assert.match(css, /\.kpi:hover::after \{[^}]*background-position: -40% 0;/s);
  assert.match(css, /button:focus-visible,[\s\S]*?outline: 2px solid #8fefff;\s*\n\s*outline-offset: 2px;/);
  assert.match(css, /--m-fast: 120ms|var\(--m-fast\)/);
});

test('S29 reduced motion stops the new motion in both OS and in-game paths', () => {
  const rm = css.slice(css.indexOf('@media (prefers-reduced-motion: reduce)'));
  assert.match(rm, /body::before,\s*\n\s*#app::before \{\s*\n\s*animation: none !important;/);
  assert.match(rm, /\.kpi::after \{\s*\n\s*display: none;/);
  assert.match(rm, /html\[data-reduce-motion='on'\] body::before,\s*\nhtml\[data-reduce-motion='on'\] #app::before \{\s*\n\s*animation: none !important;/);
  assert.match(rm, /html\[data-reduce-motion='on'\] \.kpi::after \{\s*\n\s*display: none;/);
});
