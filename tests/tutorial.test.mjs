// tests/tutorial.test.mjs — Sprint S13b difficulty tiers + player-chosen tutorial model.

import test from 'node:test';
import assert from 'node:assert/strict';
import { loadSeed } from '../src/seed.js';
import { createInitialState, hydrateState } from '../src/state.js';
import { stepMinute } from '../src/simulation.js';
import {
  DIFFICULTIES,
  DIFFICULTY_IDS,
  dailyBurnFor,
  difficultyMods,
  normalizeDifficulty,
  startingFoodKcal,
} from '../src/difficulty.js';
import {
  TUTORIAL_MODES,
  advanceTutorial,
  currentTutorialStep,
  defaultTutorial,
  endTutorial,
  hydrateTutorial,
  normalizeTutorialMode,
  startTutorial,
  tutorialStepsFor,
  tutorialProgress,
  tutorialStepDone,
  tutorialSteps,
} from '../src/tutorial.js';
import { hasKey } from '../src/i18n.js';

const seed = await loadSeed();

test('difficulty: four tiers in order easy → normal → hard → extreme', () => {
  assert.deepEqual(DIFFICULTY_IDS, ['easy', 'normal', 'hard', 'extreme']);
  const burn = DIFFICULTY_IDS.map((id) => DIFFICULTIES[id].burn);
  assert.deepEqual(burn, [...burn].sort((a, b) => a - b));
  const food = DIFFICULTY_IDS.map((id) => DIFFICULTIES[id].startFood);
  assert.deepEqual(food, [...food].sort((a, b) => b - a));
  const crisis = DIFFICULTY_IDS.map((id) => DIFFICULTIES[id].crisis);
  assert.deepEqual(crisis, [...crisis].sort((a, b) => a - b));
  for (const id of DIFFICULTY_IDS) {
    assert.ok(hasKey(`diff.${id}.name`), `diff.${id}.name exists`);
    assert.ok(hasKey(`diff.${id}.desc`), `diff.${id}.desc exists`);
  }
});

test('difficulty: normalizeDifficulty falls back to normal; normal is the identity tier', () => {
  assert.equal(normalizeDifficulty(undefined), 'normal');
  assert.equal(normalizeDifficulty('nope'), 'normal');
  assert.equal(normalizeDifficulty('extreme'), 'extreme');
  const m = difficultyMods('normal');
  assert.equal(m.burn, 1);
  assert.equal(m.startFood, 1);
  assert.equal(m.spoilage, 1);
  assert.equal(m.crisis, 1);
  assert.equal(m.stress, 1);
  assert.equal(m.startSoc, 58);
});

test('createInitialState: default difficulty is normal and keeps the original numbers', () => {
  const s = createInitialState(seed);
  assert.equal(s.difficulty, 'normal');
  assert.equal(s.food.kcalDry, 66000);
  assert.equal(s.food.kcalFresh, 26400);
  assert.equal(s.food.dailyBurnKcal, seed.constants.dailyBurnKcal);
  assert.equal(s.energy.battery.soc, 58);
  assert.deepEqual(s.tutorial, defaultTutorial());
});

test('createInitialState: difficulty changes the start (easy > normal > hard > extreme food / SOC)', () => {
  const easy = createInitialState(seed, { difficulty: 'easy' });
  const normal = createInitialState(seed, { difficulty: 'normal' });
  const hard = createInitialState(seed, { difficulty: 'hard' });
  const extreme = createInitialState(seed, { difficulty: 'extreme' });
  assert.equal(easy.difficulty, 'easy');
  assert.equal(extreme.difficulty, 'extreme');
  assert.ok(easy.food.kcalDry > normal.food.kcalDry && normal.food.kcalDry > hard.food.kcalDry && hard.food.kcalDry > extreme.food.kcalDry);
  assert.ok(easy.food.kcalFresh > extreme.food.kcalFresh);
  assert.ok(easy.energy.battery.soc > extreme.energy.battery.soc);
  assert.ok(easy.food.dailyBurnKcal < normal.food.dailyBurnKcal && normal.food.dailyBurnKcal < extreme.food.dailyBurnKcal);
  assert.equal(easy.food.kcalDry, startingFoodKcal('easy').kcalDry);
  assert.equal(extreme.food.kcalDry, startingFoodKcal('extreme').kcalDry);
  assert.equal(hard.food.dailyBurnKcal, dailyBurnFor('hard', seed.constants.dailyBurnKcal));
});

test('difficulty: burn + spoilage modifiers are monotonic across tiers', () => {
  assert.ok(DIFFICULTIES.easy.spoilage < DIFFICULTIES.normal.spoilage && DIFFICULTIES.normal.spoilage < DIFFICULTIES.hard.spoilage && DIFFICULTIES.hard.spoilage < DIFFICULTIES.extreme.spoilage);
  assert.ok(DIFFICULTIES.easy.stress < DIFFICULTIES.normal.stress && DIFFICULTIES.normal.stress < DIFFICULTIES.extreme.stress);
});

test('difficulty: extreme eats through food faster than easy with the same seed', () => {
  const easy = createInitialState(seed, { seedInt: 12345, difficulty: 'easy' });
  const extreme = createInitialState(seed, { seedInt: 12345, difficulty: 'extreme' });
  // Freeze the freezer full so spoilage does not confound the burn comparison.
  for (const s of [easy, extreme]) {
    s.energy.relays.FREEZER.on = true;
    s.freezer.tempC = 4;
  }
  for (let i = 0; i < 120; i++) {
    const e1 = stepMinute(easy, seed);
    const e2 = stepMinute(extreme, seed);
    if (e1.length) void e1;
    if (e2.length) void e2;
    easy.freezer.tempC = 4;
    extreme.freezer.tempC = 4;
  }
  const usedEasy = 66000 * 1.3 - easy.food.kcalDry;
  const usedExtreme = 66000 * 0.6 - extreme.food.kcalDry;
  assert.ok(usedExtreme > usedEasy, `extreme used ${usedExtreme} vs easy ${usedEasy}`);
});

test('hydrateState: legacy save gets difficulty=normal and a finished tutorial', () => {
  const s = createInitialState(seed);
  const raw = JSON.parse(JSON.stringify(s));
  delete raw.difficulty;
  delete raw.tutorial;
  const h = hydrateState(raw, seed);
  assert.equal(h.difficulty, 'normal');
  assert.equal(h.tutorial.active, false);
  assert.equal(h.tutorial.done, true);
  assert.equal(h.tutorial.mode, 'off');
});

test('hydrateState: valid difficulty + tutorial round-trip; garbage is repaired', () => {
  const s = createInitialState(seed);
  s.difficulty = 'extreme';
  startTutorial(s, 'full');
  s.tutorial.step = 2;
  const h = hydrateState(JSON.parse(JSON.stringify(s)), seed);
  assert.equal(h.difficulty, 'extreme');
  assert.equal(h.tutorial.mode, 'full');
  assert.equal(h.tutorial.step, 2);
  assert.equal(h.tutorial.active, true);
  const bad = hydrateTutorial({ active: true, mode: 'wat', step: 999 });
  assert.equal(bad.mode, 'off');
  assert.equal(bad.active, false);
  assert.equal(bad.done, true);
});

test('tutorial: modes full (8 steps) / quick (3) / off (0)', () => {
  assert.deepEqual(TUTORIAL_MODES, ['full', 'quick', 'off']);
  assert.equal(tutorialStepsFor('full').length, 8);
  assert.equal(tutorialStepsFor('quick').length, 3);
  assert.equal(tutorialStepsFor('off').length, 0);
  assert.equal(normalizeTutorialMode('bogus'), 'off');
  for (const m of TUTORIAL_MODES) {
    assert.ok(hasKey(`tut.mode.${m}.name`), `tut.mode.${m}.name exists`);
    assert.ok(hasKey(`tut.mode.${m}.desc`), `tut.mode.${m}.desc exists`);
  }
  for (const st of tutorialStepsFor('full')) {
    assert.ok(hasKey(`tutorial.step.${st.id}.title`), `tutorial.step.${st.id}.title exists`);
    assert.ok(hasKey(`tutorial.step.${st.id}.body`), `tutorial.step.${st.id}.body exists`);
  }
});

test('tutorial: off mode does nothing; full mode starts active on the overview read step', () => {
  const s = createInitialState(seed, { tutorialMode: 'off' });
  assert.equal(s.tutorial.active, false);
  assert.equal(s.tutorial.done, true);
  assert.equal(currentTutorialStep(s), null);
  const s2 = createInitialState(seed, { tutorialMode: 'full' });
  assert.equal(s2.tutorial.active, true);
  assert.equal(s2.tutorial.done, false);
  assert.equal(currentTutorialStep(s2).id, 'overview');
  assert.deepEqual(tutorialProgress(s2), { index: 0, total: 8, current: 1, active: true });
  assert.equal(tutorialSteps(s2).length, 8);
});

test('tutorial: action steps complete from real state (tab, relay toggle, rule editor)', () => {
  const s = createInitialState(seed, { tutorialMode: 'full' });
  advanceTutorial(s); // overview → energy (tab)
  let step = currentTutorialStep(s);
  assert.equal(step.id, 'energy');
  assert.equal(tutorialStepDone(step, s, 'command'), false);
  assert.equal(tutorialStepDone(step, s, 'energy'), true);
  advanceTutorial(s); // energy → relay
  step = currentTutorialStep(s);
  assert.equal(step.id, 'relay');
  assert.equal(tutorialStepDone(step, s, 'energy'), false);
  s.stats.relayToggles += 1;
  assert.equal(tutorialStepDone(step, s, 'energy'), true);
  advanceTutorial(s); // relay → rules
  step = currentTutorialStep(s);
  assert.equal(step.id, 'rules');
  assert.equal(tutorialStepDone(step, s, 'energy'), false);
  s.settings.ruleEditorOpen = true;
  assert.equal(tutorialStepDone(step, s, 'energy'), true);
  // read steps never auto-complete
  assert.equal(tutorialStepDone({ kind: 'read' }, s, 'energy'), false);
});

test('tutorial: advancing through the end marks done; endTutorial ends early; quick has 3 steps', () => {
  const s = createInitialState(seed, { tutorialMode: 'quick' });
  assert.equal(tutorialProgress(s).total, 3);
  assert.equal(advanceTutorial(s).finished, false);
  assert.equal(advanceTutorial(s).finished, false);
  const last = advanceTutorial(s);
  assert.equal(last.finished, true);
  assert.equal(s.tutorial.active, false);
  assert.equal(s.tutorial.done, true);
  assert.equal(currentTutorialStep(s), null);

  const s2 = createInitialState(seed, { tutorialMode: 'full' });
  advanceTutorial(s2);
  endTutorial(s2);
  assert.equal(s2.tutorial.active, false);
  assert.equal(s2.tutorial.done, true);
  // advancing an inactive tutorial is a no-op
  assert.equal(advanceTutorial(s2).finished, false);
});
