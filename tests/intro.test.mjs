// tests/intro.test.mjs — S13 cinematic boot: pure scheduling + localized steps.
import test from 'node:test';
import assert from 'node:assert/strict';

import { BOOT_INTRO_MS, bootIntroSteps, planBootSteps } from '../src/ui/bootIntro.js';
import { setLang, t } from '../src/i18n.js';

test('planBootSteps returns an empty plan for zero steps', () => {
  assert.deepEqual(planBootSteps(0, 1650), []);
});

test('planBootSteps is monotonic, inside [0, totalMs] and hits leadIn/tail anchors', () => {
  const times = planBootSteps(5, 1650);
  assert.equal(times.length, 5);
  assert.equal(times[0], 140);
  assert.equal(times[4], 1650 - 160);
  for (let i = 1; i < times.length; i++) assert.ok(times[i] > times[i - 1], `times[${i}] > times[${i - 1}]`);
  for (const x of times) assert.ok(x >= 0 && x <= 1650);
});

test('planBootSteps handles single-step and degenerate durations safely', () => {
  assert.deepEqual(planBootSteps(1, 800), [140]);
  assert.deepEqual(planBootSteps(1, 50), [50]);
  assert.deepEqual(planBootSteps(3, 0), [0, 0, 0]);
  assert.deepEqual(planBootSteps(-2, 100), []);
  assert.deepEqual(planBootSteps(2.9, 1000).length, 2);
});

test('bootIntroSteps localizes all five system-check lines in TH and EN', () => {
  for (const lang of ['th', 'en']) {
    setLang(lang);
    const steps = bootIntroSteps();
    assert.equal(steps.length, 5);
    const keys = new Set(steps.map((s) => s.key));
    assert.equal(keys.size, 5);
    for (const s of steps) {
      assert.ok(s.label.length > 0, `${lang} label for ${s.key}`);
      assert.ok(t(`boot.log.${s.key}`) === s.label, `label resolves from the dictionary (${lang})`);
    }
  }
  setLang('th');
});

test('BOOT_INTRO_MS keeps the cinematic under the 2.5 s boot budget', () => {
  assert.ok(BOOT_INTRO_MS >= 1200 && BOOT_INTRO_MS <= 2400, `BOOT_INTRO_MS=${BOOT_INTRO_MS}`);
});
