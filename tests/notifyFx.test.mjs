// tests/notifyFx.test.mjs — S25 cinematic notification effects (static contract).
// Verifies the paint-only layer is wired last, every toast/modal/banner effect exists,
// tone classes are connected from UI code, reduced motion kills all motion in both the
// OS and in-game paths, and the layer stays offline + copy-free + layout-safe.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(join(ROOT, rel), 'utf8').replace(/\r\n/g, '\n');

const css = read('styles/notify.css');
const html = read('index.html');
const sw = read('sw.js');
const shell = read('src/ui/shell.js');
const decision = read('src/ui/decisionPopup.js');
const knock = read('src/ui/knockDecision.js');
const aiReport = read('src/ui/aiReport.js');
const pkg = JSON.parse(read('package.json'));

test('S25 notify layer is linked last and precached offline', () => {
  assert.ok(existsSync(join(ROOT, 'styles/notify.css')));
  assert.match(html, /<link\s+rel="stylesheet"\s+href="\.\/styles\/notify\.css"\s*\/>/);
  assert.ok(html.indexOf('styles/prologue.css') < html.indexOf('styles/notify.css'), 'notify.css loads after prologue.css');
  assert.ok(html.indexOf('styles/holo.css') < html.indexOf('styles/notify.css'), 'notify.css loads after the holo layer');
  assert.ok(sw.includes("'./styles/notify.css'"), 'PRECACHE lists ./styles/notify.css');
  assert.ok(html.includes('id="toast-root"') && html.includes('id="modal-root"'), 'shell mounts untouched');
});

test('S25 keyframes cover toast, backdrop, modal, art and banner motion', () => {
  const frames = [
    'nt-toast-in', 'nt-toast-in-crit', 'nt-toast-breathe', 'nt-toast-out',
    'nt-toast-sheen', 'nt-toast-life', 'nt-icon-in', 'nt-medal-in',
    'nt-backdrop-in', 'nt-backdrop-scan', 'nt-modal-in', 'nt-modal-in-crit',
    'nt-knock-in', 'nt-modal-in-victory', 'nt-rise', 'nt-modal-scan',
    'nt-art-scan', 'nt-art-in', 'nt-banner-sweep', 'nt-banner-pulse',
  ];
  for (const name of frames) assert.match(css, new RegExp(`@keyframes\\s+${name}\\s*\\{`), name);
});

test('S25 toast effects: glass card, sheen, lifetime bar, icon pop, critical shake/breathe, exit', () => {
  assert.match(css, /#toast-root \.toast\s*\{[^}]*backdrop-filter:\s*blur\(12px\)/s);
  assert.match(css, /#toast-root \.toast\s*\{[^}]*animation:\s*nt-toast-in\s+420ms/s);
  assert.match(css, /#toast-root \.toast::before\s*\{[^}]*animation:\s*nt-toast-sheen/s);
  assert.match(css, /#toast-root \.toast::after\s*\{[^}]*animation:\s*nt-toast-life var\(--toast-life,\s*4200ms\)\s+linear both/s);
  assert.match(css, /#toast-root \.toast > svg\s*\{[^}]*animation:\s*nt-icon-in/s);
  assert.match(css, /#toast-root \.toast \.toast-medal\s*\{[^}]*animation:\s*nt-medal-in/s);
  assert.match(css, /#toast-root \.toast\.is-critical\s*\{[^}]*nt-toast-in-crit[^}]*nt-toast-breathe/s);
  assert.match(css, /#toast-root \.toast\.is-out\s*\{[^}]*animation:\s*nt-toast-out\s+240ms/s);
});

test('S25 JS wiring: toast lifetime matches the dismiss timer; backdrops carry tone classes', () => {
  assert.match(shell, /el\.style\.setProperty\('--toast-life',\s*`\$\{ms\}ms`\)/);
  assert.match(shell, /class="modal-backdrop\$\{tone \? ` is-\$\{esc\(tone\)\}` : ''\}"/);
  assert.match(decision, /class="modal-backdrop decision-backdrop is-\$\{esc\(dec\.severity \|\| 'info'\)\}"/);
  assert.ok(knock.includes('class="modal-backdrop knock-backdrop"'));
  assert.ok(aiReport.includes('class="modal-backdrop ai-report-backdrop"'));
  // toast timer still removes the element at the same ms passed to --toast-life.
  assert.match(shell, /const timer = setTimeout\(\(\) => \{[\s\S]{0,220}el\.remove\(\), 260\);[\s\S]{0,40}\}, ms\);/);
});

test('S25 tone tokens: info cyan, warn amber, critical crimson, info report cyan/violet, victory emerald', () => {
  assert.match(css, /\.toast\.is-warn,\s*\n\.toast\.has-medal,\s*\n\.modal\.decision-modal,\s*\n\.modal\.knock-modal,\s*\n\.modal-backdrop\.is-warn,\s*\n\.modal-backdrop\.decision-backdrop,\s*\n\.modal-backdrop\.knock-backdrop,\s*\n\.crisis-banner\.is-watch\s*\{[^}]*--nt-a:\s*var\(--amber\)[^}]*--nt-a2:\s*var\(--amber-2\)/s);
  assert.match(css, /\.toast\.is-critical,\s*\n\.modal\.is-critical,\s*\n\.modal-backdrop\.is-critical,\s*\n\.crisis-banner\.is-critical\s*\{[^}]*--nt-a:\s*var\(--crimson\)[^}]*--nt-a2:\s*var\(--crimson-2\)/s);
  assert.match(css, /\.modal\.ai-report,\s*\n\.modal\.decision-modal\.is-info,\s*\n\.modal-backdrop\.ai-report-backdrop,\s*\n\.modal-backdrop\.decision-backdrop\.is-info\s*\{[^}]*--nt-a:\s*var\(--cyan\)[^}]*--nt-glow2:\s*rgba\(167, 139, 250, 0\.26\)/s);
  assert.match(css, /\.modal\.is-victory,\s*\n\.modal-backdrop\.is-victory\s*\{[^}]*--nt-a:\s*var\(--emerald\)/s);
  // tone order: amber base for decision backdrop, crimson critical after it, info after that.
  const iAmber = css.indexOf('.modal-backdrop.decision-backdrop,');
  const iCrit = css.indexOf('.modal-backdrop.is-critical,');
  const iInfo = css.indexOf('.modal-backdrop.decision-backdrop.is-info');
  assert.ok(iAmber > 0 && iCrit > iAmber && iInfo > iCrit, 'tone cascade order amber -> critical -> info');
});

test('S25 modal + backdrop: glass entry, heavy critical entry, knock nudge, victory bloom, staggered children', () => {
  assert.match(css, /#modal-root \.modal-backdrop\s*\{[^}]*animation:\s*nt-backdrop-in\s+360ms/s);
  assert.match(css, /#modal-root \.modal-backdrop::after\s*\{[^}]*animation:\s*nt-backdrop-scan\s+820ms/s);
  assert.match(css, /#modal-root \.modal\s*\{[^}]*animation:\s*nt-modal-in\s+440ms/s);
  assert.match(css, /#modal-root \.modal::before\s*\{[^}]*animation:\s*nt-modal-scan\s+720ms/s);
  assert.match(css, /#modal-root \.modal\.is-critical\s*\{[^}]*animation:\s*nt-modal-in-crit/s);
  assert.match(css, /#modal-root \.modal\.knock-modal\s*\{[^}]*animation:\s*nt-knock-in/s);
  assert.match(css, /#modal-root \.modal\.is-victory\s*\{[^}]*animation:\s*nt-modal-in-victory/s);
  assert.match(css, /#modal-root \.modal > \*\s*\{[^}]*animation:\s*nt-rise\s+380ms/s);
  for (const n of [1, 2, 3, 4, 5, 6]) {
    assert.match(css, new RegExp(`#modal-root \\.modal > \\*:nth-child\\(${n}\\) \\{ animation-delay: \\d+ms; \\}`), `nth-child ${n}`);
  }
  assert.match(css, /#modal-root \.modal > \*:nth-child\(n \+ 7\) \{ animation-delay: 320ms; \}/);
});

test('S25 canvas art frames and crisis banner have their own sweeps', () => {
  for (const sel of ['.decision-canvas-wrap', '.knock-canvas-wrap', '.ai-report-canvas-wrap']) {
    assert.ok(css.includes(`#modal-root ${sel}::before`), `${sel}::before`);
    assert.ok(css.includes(`#modal-root ${sel}::after`), `${sel}::after`);
  }
  assert.match(css, /#modal-root \.decision-canvas-wrap::before,\s*\n#modal-root \.knock-canvas-wrap::before,\s*\n#modal-root \.ai-report-canvas-wrap::before\s*\{[^}]*animation:\s*nt-art-scan\s+1400ms/s);
  assert.match(css, /#modal-root \.decision-canvas,\s*\n#modal-root \.knock-canvas,\s*\n#modal-root \.ai-report-canvas\s*\{[^}]*animation:\s*nt-art-in\s+6500ms/s);
  assert.match(css, /\.crisis-banner\.is-watch::before,\s*\n\.crisis-banner\.is-critical::before\s*\{[^}]*animation:\s*nt-banner-sweep\s+1250ms/s);
  assert.match(css, /\.crisis-banner\.is-critical::after\s*\{[^}]*animation:\s*nt-banner-pulse\s+1\.9s ease-in-out infinite/s);
  assert.match(css, /\.crisis-banner > \*\s*\{[^}]*z-index:\s*1/s);
});

test('S25 reduced motion kills every effect for OS preference and the in-game setting', () => {
  const mediaAt = css.indexOf('@media (prefers-reduced-motion: reduce)');
  assert.ok(mediaAt > 0, 'media query present');
  const mediaBlock = css.slice(mediaAt, css.indexOf("html[data-reduce-motion='on'] #toast-root .toast"));
  const attrBlock = css.slice(css.indexOf("html[data-reduce-motion='on'] #toast-root .toast"));
  assert.match(mediaBlock, /animation:\s*none !important;/);
  assert.match(mediaBlock, /#toast-root \.toast\.is-out[^}]*transition:\s*none !important;/s);
  for (const sel of [
    '#toast-root .toast,', '#toast-root .toast.is-critical,', '#toast-root .toast.is-out,',
    '#toast-root .toast::before,', '#toast-root .toast::after,', '#toast-root .toast > svg,',
    '#toast-root .toast .toast-medal,', '#modal-root .modal-backdrop,', '#modal-root .modal-backdrop::after,',
    '#modal-root .modal,', '#modal-root .modal.is-critical,', '#modal-root .modal.knock-modal,',
    '#modal-root .modal.is-victory,', '#modal-root .modal::before,', '#modal-root .modal > *,',
    '#modal-root .decision-canvas,', '#modal-root .knock-canvas,', '#modal-root .ai-report-canvas,',
    '#modal-root .decision-canvas-wrap::before,', '#modal-root .knock-canvas-wrap::before,',
    '#modal-root .ai-report-canvas-wrap::before,', '.crisis-banner.is-watch::before,', '.crisis-banner.is-critical::before,',
    '.crisis-banner.is-critical::after,', '.decision-kicker-dot,', '.vision-toast-dot {',
  ]) {
    assert.ok(mediaBlock.includes(sel), `media block covers ${sel}`);
    assert.ok(attrBlock.includes(`html[data-reduce-motion='on'] ${sel}`), `attr block covers ${sel}`);
  }
  assert.match(attrBlock, /animation:\s*none !important;/);
  assert.match(attrBlock, /html\[data-reduce-motion='on'\] #toast-root \.toast\.is-out \{\s*transition:\s*none !important;\s*\}/);
});

test('S25 layer is offline, copy-free and motion-only', () => {
  assert.ok(!/url\(|@import|https?:\/\//i.test(css), 'no external assets or imports');
  const contentMatches = [...css.matchAll(/content:\s*([^;]+);/g)].map((m) => m[1].trim());
  assert.ok(contentMatches.length > 0 && contentMatches.every((v) => v === "''"), 'all pseudo content is decorative empty');
  // keyframes must not animate layout/paint geometry (background-position is allowed for scan sweeps).
  const kfBlocks = [...css.matchAll(/@keyframes\s+([a-z0-9-]+)\s*\{([\s\S]*?)\n\}/gi)];
  assert.ok(kfBlocks.length >= 20);
  for (const [, name, body] of kfBlocks) {
    assert.ok(!/\b(width|height|top|right|bottom|left|margin|padding|font-size|line-height|inset)\s*:/i.test(body), `${name} animates layout`);
  }
});

test('S25 package script + QA script are registered', () => {
  assert.equal(pkg.scripts['qa:notify'], 'node scripts/qa/run-notify-fx.mjs');
  assert.ok(existsSync(join(ROOT, 'scripts/qa/run-notify-fx.mjs')));
});
