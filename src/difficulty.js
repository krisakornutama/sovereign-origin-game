// src/difficulty.js — Sprint S13b "Tutorial & Difficulty": four difficulty tiers.
// Pure + Node-safe. `normal` is the identity tier: every multiplier is exactly 1
// (and every starting value equals the original defaults), so balance sims,
// existing tests and legacy saves keep their numbers unchanged.
//
// Multipliers:
//   burn       — daily operator kcal burn (state.food.dailyBurnKcal)
//   startFood  — starting dry + fresh food kcal
//   startSoc   — starting battery state of charge (%)
//   spoilage   — fresh-food spoilage lambda when the freezer is above 8 °C
//   crisis     — crisis trigger chance per hour (events.js rollCrisis)
//   stress     — awake stress creep per minute (operator)

export const DIFFICULTY_IDS = ['easy', 'normal', 'hard', 'extreme'];
export const DEFAULT_DIFFICULTY = 'normal';

export const DIFFICULTIES = Object.freeze({
  easy: Object.freeze({ id: 'easy', burn: 0.85, startFood: 1.3, startSoc: 68, spoilage: 0.75, crisis: 0.7, stress: 0.8 }),
  normal: Object.freeze({ id: 'normal', burn: 1, startFood: 1, startSoc: 58, spoilage: 1, crisis: 1, stress: 1 }),
  hard: Object.freeze({ id: 'hard', burn: 1.15, startFood: 0.8, startSoc: 50, spoilage: 1.25, crisis: 1.3, stress: 1.15 }),
  extreme: Object.freeze({ id: 'extreme', burn: 1.3, startFood: 0.6, startSoc: 42, spoilage: 1.5, crisis: 1.6, stress: 1.3 }),
});

/** Coerce any stored/unknown value to a valid difficulty id (fallback: normal). */
export function normalizeDifficulty(id) {
  return DIFFICULTY_IDS.includes(id) ? id : DEFAULT_DIFFICULTY;
}

/** Pure multiplier set for a difficulty id. */
export function difficultyMods(id) {
  return DIFFICULTIES[normalizeDifficulty(id)];
}

/** Starting kcal values for a difficulty (dry, fresh) — pure helper for tests/UI. */
export function startingFoodKcal(id, baseDry = 66000, baseFresh = 26400) {
  const m = difficultyMods(id);
  return { kcalDry: Math.round(baseDry * m.startFood), kcalFresh: Math.round(baseFresh * m.startFood) };
}

/** Daily kcal burn for a difficulty (normal → the seed constant exactly). */
export function dailyBurnFor(id, baseBurn) {
  return Math.round(baseBurn * difficultyMods(id).burn);
}
