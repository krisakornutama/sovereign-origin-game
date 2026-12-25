// tests/s30.test.mjs — S30 SYSTEM SETTINGS card fits its LIFE grid row (static contract).
// The card is marked with .life-settings-card and compacted only through scoped
// `.life-card.life-settings-card …` rules so the other five LIFE cards, the shared
// .card-head/.set-row defaults and every other tab stay untouched.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(join(ROOT, rel), 'utf8').replace(/\r\n/g, '\n');
const css = read('styles/components.css');
const js = read('src/ui/lifeOps.js');
const polish = read('styles/polish.css');

const rule = (sel) => {
  const i = css.indexOf(sel + ' {');
  if (i < 0) return '';
  return css.slice(i + sel.length + 2, css.indexOf('}', i));
};

test('S30 settings card has its own scope class and scoped rules', () => {
  assert.match(js, /<section class="card life-card life-settings-card">\s*\n\s*<div class="card-head">\s*\n\s*<div class="card-head-main">\s*\n\s*<div class="card-title">\$\{t\('life\.settings\.title'\)\}/);
  assert.ok((js.match(/card life-card life-settings-card/g) || []).length === 1, 'exactly one card carries the class');
});

test('S30 compact rhythm keeps every control and the hint inside the row', () => {
  assert.match(rule('.life-card.life-settings-card .card-head'), /padding:\s*4px 12px 3px/);
  const body = rule('.life-card.life-settings-card .card-body');
  assert.match(body, /gap:\s*3px/);
  assert.match(body, /padding:\s*7px 12px 5px/);
  assert.match(rule('.life-card.life-settings-card .life-kv'), /padding:\s*1px 0/);
  assert.match(rule('.life-card.life-settings-card .set-row'), /padding:\s*3px 0/);
  assert.match(rule('.life-card.life-settings-card .set-audio .set-row'), /padding:\s*1px 0/);
  assert.match(rule('.life-card.life-settings-card .set-audio .set-range'), /height:\s*14px/);
  assert.match(rule('.life-card.life-settings-card .set-sound-grid .btn'), /height:\s*20px/);
  assert.match(rule('.life-card.life-settings-card .set-toggle'), /height:\s*23px/);
  assert.match(rule('.life-card.life-settings-card .set-save-row .btn'), /height:\s*23px/);
  assert.match(rule('.life-card.life-settings-card .life-hint'), /line-height:\s*1\.45/);
});

test('S30 shorter windows fall back to an internal vertical scroll instead of clipping', () => {
  const body = rule('.life-card.life-settings-card .card-body');
  assert.match(body, /overflow-y:\s*auto/);
  assert.match(body, /overflow-x:\s*hidden/);
});

test('S30 shared defaults and other tabs are untouched', () => {
  assert.ok(existsSync(join(ROOT, 'styles/layout.css')));
  const layout = read('styles/layout.css');
  assert.match(layout, /\.tab\[data-tab='life'\] \{\s*\n\s*grid-template-columns: repeat\(3, minmax\(0, 1fr\)\);\s*\n\s*grid-template-rows: repeat\(2, minmax\(0, 1fr\)\);\s*\n\s*gap: 12px;\s*\n\}/);
  assert.match(css, /\.card-head \{\s*\n\s*display: flex;[\s\S]*?padding: 7px 12px 6px;/);
  assert.match(css, /\.set-row \{ display: flex; align-items: center; gap: 8px; padding: 5px 0;/);
  // every S30 override is scoped to the settings card only
  const start = css.indexOf('/* S30: SYSTEM SETTINGS card');
  assert.ok(start > 0, 'S30 block present');
  const s30 = css.slice(start, css.indexOf('.ach-list {', start));
  const scoped = s30.split(String.fromCharCode(10)).filter((l) => l.includes('life-settings-card'));
  assert.ok(scoped.length >= 12, `scoped S30 rule lines: ${scoped.length}`);
  for (const line of scoped) {
    assert.ok(line.trim().startsWith('.life-card.life-settings-card'), `scoped selector: ${line.trim()}`);
  }
});

test('S30 hint typography stays at the S29 legibility setting (10px, readable contrast)', () => {
  assert.match(polish, /\.life-card \.life-hint \{\s*\n\s*font-size: 10px;\s*\n\s*line-height: 1\.5;\s*\n\}/);
  // compact line-height wins by specificity (0,3,0) over the S29 rule (0,2,0)
  assert.match(css, /\.life-card\.life-settings-card \.life-hint \{ line-height: 1\.45; \}/);
});
