// tests/s37.test.mjs — S37–S39 reliability/polish: title-save guard, toast grouping/cap,
// INCIDENT ZERO guided prompt + enable-all, backup failure reasons, rule-editor close/Esc,
// audio hint once per profile, farm legend + feed feedback, copy fixes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { AUDIO_HINT_KEY, loadFlag, saveFlag } from '../src/store.js';
import { hasKey, setLang, t } from '../src/i18n.js';
import { createInitialState, hydrateState } from '../src/state.js';
import { loadSeed } from '../src/seed.js';
import { runRestoreDrill, stepOps } from '../src/ops.js';
import { buyFeed } from '../src/simulation.js';

const read = (rel) => readFileSync(new URL('../' + rel, import.meta.url), 'utf8').split(String.fromCharCode(13, 10)).join(String.fromCharCode(10));
const main = read('src/main.js');
const shell = read('src/ui/shell.js');
const css = read('styles/components.css');

test('S37: fresh title gate and open prologue never write the save; real start arms saving', () => {
  assert.match(main, /if \(titleVisible\(\) && titleGateFresh\(\) && !runStarted\) return;\n  if \(prologue\.isOpen\(\)\) return;/);
  assert.match(main, /runStarted = !\(wantTitle && freshRun\);/);
  assert.match(main, /function titleContinue\(\) \{\n  if \(!booted \|\| !state\) return;\n  runStarted = true;/);
  assert.match(main, /runStarted = true;\n  saveNow\(\);/);
  // A reload while the prologue is still due re-opens it instead of skipping the intro.
  assert.ok(!/if \(freshRun && originPrologueDue\(\)/.test(main), 'prologue no longer requires freshRun');
  assert.match(main, /if \(originPrologueDue\(\) && !prologue\.isOpen\(\) && !blocked\) \{/);
});

test('S37: toast stack caps at 2, groups repeats with a ×N counter and sits in the bottom-bar lane (S41)', () => {
  assert.match(shell, /const MAX_TOASTS = 2;/);
  assert.match(shell, /while \(toastRoot\.children\.length >= MAX_TOASTS\)/);
  assert.match(shell, /last\.dataset\.text === text && last\.dataset\.severity === severity/);
  assert.match(shell, /countEl\.textContent = `×\$\{meta\.count\}`;/);
  assert.match(shell, /<span class="toast-count" hidden><\/span>/);
  const polish = read('styles/polish.css');
  assert.match(polish, /#toast-root \{[^}]*bottom: 4px;[^}]*left: 50%;[^}]*transform: translateX\(-50%\);/s);
  assert.match(polish, /#toast-root \{[^}]*flex-direction: row;/s);
  assert.match(polish, /#toast-root \.toast \{[^}]*white-space: nowrap;/s);
});

test('S38: INCIDENT ZERO has a COMMAND guide banner and a one-click enable-all action', () => {
  assert.match(read('src/ui/command.js'), /data-b="incidentGuide"/);
  assert.match(read('src/ui/command.js'), /data-action="cyber-enable-all"/);
  assert.match(read('src/ui/command.js'), /data-action="incident-guide"/);
  assert.match(read('src/ui/cyber.js'), /data-action="cyber-enable-all"/);
  assert.match(main, /cyberEnableAll\(\) \{/);
  for (const key of ['incident.guide.title', 'incident.guide.body', 'incident.guide.left', 'incident.guide.fixAll', 'incident.guide.go', 'cyber.defense.enableAll', 'cyber.defense.allOn', 'toast.cyber_enable_all', 'toast.cyber_all_on']) {
    assert.ok(hasKey(key), `${key} exists`);
  }
});

test('S38: failed backup records its reason and the drill explains the block with the next 03:00', async () => {
  const seed = await loadSeed();
  const st = createInitialState(seed, { seedInt: 4242 });
  st.clockMin = 1440 + 180; // Day 2 03:00
  st.energy.inverter.blackout = true;
  stepOps(st, seed, []);
  assert.equal(st.ops.lastBackup.status, 'FAILED');
  assert.equal(st.ops.lastBackup.reason, 'blackout');
  st.clockMin = 2 * 1440 + 12 * 60; // Day 3 12:00
  const ev = runRestoreDrill(st, seed);
  assert.ok(ev.some((e) => e.type === 'toast' && e.code === 'drill_no_backup' && e.params.day === 4), 'drill blocked toast names the next backup day');
  const life = read('src/ui/lifeOps.js');
  assert.match(life, /life\.ops\.backupFail/);
  assert.match(life, /life\.ops\.backupReason\./);
  assert.match(life, /life\.ops\.drillNeedsBackup/);
  assert.ok(hasKey('toast.drill_no_backup'));
  assert.equal(t('life.ops.drillHint').includes('ล่าสุดที่สถานะ OK'), true);
  setLang('th');
});

test('S39: rule editor closes by button + Esc; audio hint flag persists per profile', () => {
  const energy = read('src/ui/energy.js');
  assert.match(energy, /data-action="close-rule-editor"/);
  assert.match(main, /closeRuleEditor\(\) \{/);
  assert.match(main, /case 'close-rule-editor':/);
  assert.match(main, /S39: Esc closes the RULE EDITOR/);
  assert.match(main, /loadFlag\(AUDIO_HINT_KEY\)/);
  assert.match(main, /saveFlag\(AUDIO_HINT_KEY, true\)/);
  const mem = new Map();
  const storage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
  assert.equal(loadFlag(AUDIO_HINT_KEY, storage), false);
  saveFlag(AUDIO_HINT_KEY, true, storage);
  assert.equal(loadFlag(AUDIO_HINT_KEY, storage), true);
});

test('S39: farm shows a water legend, feed purchase toasts, and copy fixes are present', async () => {
  const seed = await loadSeed();
  const st = createInitialState(seed, { seedInt: 5150 });
  const before = st.food.kcalDry;
  const ev = buyFeed(st, seed);
  assert.ok(ev.some((e) => e.type === 'toast' && e.code === 'feed_bought' && e.params.kg === 10));
  assert.ok(st.food.kcalDry < before);
  const farm = read('src/ui/farm.js');
  assert.match(farm, /data-b="waterLegend"/);
  for (const key of ['farm.water.legend', 'farm.water.legendWet', 'farm.water.legendNoWater', 'farm.water.legendReady', 'toast.feed_bought']) {
    assert.ok(hasKey(key), `${key} exists`);
  }
  setLang('th');
  assert.notEqual(t('life.act.studyCooldown', { m: 12 }), 'STUDY 45m · 12m');
  assert.equal(t('life.act.studyCooldown', { m: 12 }).includes('นาที'), true);
  setLang('en');
  assert.equal(t('vision.toast.off').includes('AI_NODE'), true);
  assert.equal(t('vision.toast.off').includes('CAMERAS'), true);
  setLang('th');
  // hydrated old saves without a backup reason still work (UI falls back to "unknown").
  const legacy = JSON.parse(JSON.stringify(st));
  legacy.ops.lastBackup = { day: 2, clock: 2 * 1440 + 180, status: 'FAILED' };
  const hy = hydrateState(legacy, seed);
  assert.equal(hy.ops.lastBackup.status, 'FAILED');
});
