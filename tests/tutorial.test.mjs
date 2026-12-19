// tests/tutorial.test.mjs — Sprint S13b difficulty tiers + basic tutorial model.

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
  TUTORIAL_TABS,
  TUTORIAL_TARGETS,
  advanceTutorial,
  currentTutorialStep,
  defaultTutorial,
  endTutorial,
  hydrateTutorial,
  isTutorialTabLocked,
  normalizeTutorialMode,
  startTutorial,
  tutorialActive,
  tutorialAllowedTabs,
  tutorialProgress,
  tutorialStepDone,
  tutorialSteps,
  tutorialStepsFor,
  tutorialTargetSelector,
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
  for (const s of [easy, extreme]) {
    s.energy.relays.FREEZER.on = true;
    s.freezer.tempC = 4;
  }
  for (let i = 0; i < 120; i++) {
    stepMinute(easy, seed);
    stepMinute(extreme, seed);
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

test('hydrateState: valid difficulty + basic tutorial round-trip; legacy modes collapse to basic; garbage is repaired', () => {
  const s = createInitialState(seed);
  s.difficulty = 'extreme';
  startTutorial(s, 'basic');
  s.tutorial.step = 2;
  const h = hydrateState(JSON.parse(JSON.stringify(s)), seed);
  assert.equal(h.difficulty, 'extreme');
  assert.equal(h.tutorial.mode, 'basic');
  assert.equal(h.tutorial.step, 2);
  assert.equal(h.tutorial.active, true);
  const legacyFull = hydrateTutorial({ active: true, mode: 'full', step: 1, done: false });
  assert.equal(legacyFull.mode, 'basic');
  assert.equal(legacyFull.active, true);
  assert.equal(legacyFull.step, 1);
  const bad = hydrateTutorial({ active: true, mode: 'wat', step: 999 });
  assert.equal(bad.mode, 'off');
  assert.equal(bad.active, false);
  assert.equal(bad.done, true);
});

test('tutorial: one basic track of 4 steps + off; legacy full/quick normalize to basic', () => {
  assert.deepEqual(TUTORIAL_MODES, ['basic', 'off']);
  assert.equal(tutorialStepsFor('basic').length, 4);
  assert.equal(tutorialStepsFor('off').length, 0);
  assert.equal(normalizeTutorialMode('full'), 'basic');
  assert.equal(normalizeTutorialMode('quick'), 'basic');
  assert.equal(normalizeTutorialMode('off'), 'off');
  assert.equal(normalizeTutorialMode('bogus'), 'off');
  assert.deepEqual(
    tutorialStepsFor('basic').map((s) => `${s.id}:${s.kind}`),
    ['survive:read', 'energy:energy', 'farm:tab', 'goal:read']
  );
  for (const id of ['survive', 'energy', 'farm', 'goal']) {
    assert.ok(hasKey(`tutorial.step.${id}.title`), `tutorial.step.${id}.title exists`);
    assert.ok(hasKey(`tutorial.step.${id}.body`), `tutorial.step.${id}.body exists`);
  }
  for (const k of ['tutorial.timePaused', 'tutorial.tabLocked', 'tutorial.endAll', 'tutorial.kicker']) {
    assert.ok(hasKey(k), `${k} exists`);
  }
});

test('tutorial: off mode does nothing; basic starts active on the survive read step and pauses time', () => {
  const off = createInitialState(seed, { tutorialMode: 'off' });
  assert.equal(off.tutorial.active, false);
  assert.equal(off.tutorial.done, true);
  assert.equal(currentTutorialStep(off), null);
  assert.equal(tutorialActive(off), false);
  const s = createInitialState(seed, { tutorialMode: 'basic' });
  assert.equal(s.tutorial.active, true);
  assert.equal(s.tutorial.mode, 'basic');
  assert.equal(s.tutorial.done, false);
  assert.equal(currentTutorialStep(s).id, 'survive');
  assert.equal(tutorialActive(s), true);
  assert.deepEqual(tutorialProgress(s), { index: 0, total: 4, current: 1, active: true });
  assert.equal(tutorialSteps(s).length, 4);
});

test('tutorial: rail tabs unlock step by step (command → +energy → +farm → all)', () => {
  const s = createInitialState(seed, { tutorialMode: 'basic' });
  assert.deepEqual([...tutorialAllowedTabs(s)], ['command']);
  assert.equal(isTutorialTabLocked(s, 'energy'), true);
  assert.equal(isTutorialTabLocked(s, 'warroom'), true);
  assert.equal(isTutorialTabLocked(s, 'command'), false);
  advanceTutorial(s); // energy step
  assert.deepEqual([...tutorialAllowedTabs(s)], ['command', 'energy']);
  assert.equal(isTutorialTabLocked(s, 'energy'), false);
  assert.equal(isTutorialTabLocked(s, 'farm'), true);
  advanceTutorial(s); // farm step
  assert.deepEqual([...tutorialAllowedTabs(s)], ['command', 'energy', 'farm']);
  assert.equal(isTutorialTabLocked(s, 'farm'), false);
  assert.equal(isTutorialTabLocked(s, 'ai'), true);
  advanceTutorial(s); // goal step
  assert.deepEqual([...tutorialAllowedTabs(s)], [...TUTORIAL_TABS]);
  for (const id of TUTORIAL_TABS) assert.equal(isTutorialTabLocked(s, id), false);
  endTutorial(s);
  assert.equal(isTutorialTabLocked(off1(), 'ai'), false);
  function off1() {
    return createInitialState(seed, { tutorialMode: 'off' });
  }
});

test('tutorial: energy step completes only after opening ENERGY and toggling a relay for real', () => {
  const s = createInitialState(seed, { tutorialMode: 'basic' });
  advanceTutorial(s);
  const step = currentTutorialStep(s);
  assert.equal(step.id, 'energy');
  assert.equal(tutorialStepDone(step, s, 'command'), false);
  assert.equal(tutorialStepDone(step, s, 'energy'), false); // tab opened, no relay toggle yet
  s.stats.relayToggles += 1;
  assert.equal(tutorialStepDone(step, s, 'command'), false); // toggled, still on COMMAND
  assert.equal(tutorialStepDone(step, s, 'energy'), true);
  advanceTutorial(s);
  const farm = currentTutorialStep(s);
  assert.equal(farm.id, 'farm');
  assert.equal(tutorialStepDone(farm, s, 'energy'), false);
  assert.equal(tutorialStepDone(farm, s, 'farm'), true);
  assert.equal(tutorialStepDone({ kind: 'read', id: 'goal' }, s, 'farm'), false);
});

test('tutorial: spotlight target follows the real step + tab (and is null on the centered goal step)', () => {
  const s = createInitialState(seed, { tutorialMode: 'basic' });
  assert.equal(tutorialTargetSelector(s, 'command'), TUTORIAL_TARGETS.survive);
  assert.equal(TUTORIAL_TARGETS.survive, '.cmd-kpis');
  advanceTutorial(s);
  assert.equal(tutorialTargetSelector(s, 'command'), TUTORIAL_TARGETS.energyTab);
  assert.equal(tutorialTargetSelector(s, 'energy'), TUTORIAL_TARGETS.relay);
  advanceTutorial(s);
  assert.equal(tutorialTargetSelector(s, 'energy'), TUTORIAL_TARGETS.farmTab);
  advanceTutorial(s);
  assert.equal(tutorialTargetSelector(s, 'farm'), null);
  const off = createInitialState(seed, { tutorialMode: 'off' });
  assert.equal(tutorialTargetSelector(off, 'command'), null);
});

test('tutorial: advancing through the end marks done; endTutorial ends early; inactive advance is a no-op', () => {
  const s = createInitialState(seed, { tutorialMode: 'basic' });
  assert.equal(advanceTutorial(s).finished, false);
  assert.equal(advanceTutorial(s).finished, false);
  assert.equal(advanceTutorial(s).finished, false);
  const last = advanceTutorial(s);
  assert.equal(last.finished, true);
  assert.equal(s.tutorial.active, false);
  assert.equal(s.tutorial.done, true);
  assert.equal(s.tutorial.step, 4);
  assert.equal(currentTutorialStep(s), null);
  assert.equal(tutorialActive(s), false);

  const s2 = createInitialState(seed, { tutorialMode: 'basic' });
  advanceTutorial(s2);
  endTutorial(s2);
  assert.equal(s2.tutorial.active, false);
  assert.equal(s2.tutorial.done, true);
  assert.equal(advanceTutorial(s2).finished, false);
});
