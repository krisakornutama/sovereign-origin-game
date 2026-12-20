// src/achievements.js — global achievement catalogue, evaluation and storage (pure; Node-safe).
//
// Unlocks live in their own global key (NOT inside the run save) so starting a New Game
// or wiping the run save never erases what the player has earned. On the web that is
// localStorage; inside the desktop wrapper the same key is mirrored to a JSON file in userData
// via window.SovereignStorage (selected by defaultStorage() in ./store.js). A desktop wrapper
// can also mirror unlocks to a platform (see src/platform.js + docs/steam/STEAM_PLAN.md).

import { defaultStorage } from './store.js';
import { SKILL_MAX_LEVEL } from './simulation.js';

export const ACHIEVEMENT_KEY = 'sovereign-origin-os.achievements.v1';

const num = (v) => (Number.isFinite(v) ? v : 0);
const skillsAtMax = (s) => Object.values(s.operator?.skills || {}).some((sk) => sk && sk.lv >= SKILL_MAX_LEVEL);

/**
 * Master achievement list. `test(state)` is a pure predicate over the live run state;
 * an achievement unlocks once and stays unlocked in the global store.
 */
export const ACHIEVEMENTS = [
  { id: 'first_harvest', icon: 'farm', tier: 'bronze', test: (s) => num(s.stats?.harvests) >= 1 },
  { id: 'harvests_10', icon: 'farm', tier: 'silver', test: (s) => num(s.stats?.harvests) >= 10 },
  { id: 'victory', icon: 'trophy', tier: 'gold', test: (s) => num(s.stats?.victories) >= 1 },
  { id: 'perfect_victory', icon: 'shield', tier: 'gold', test: (s) => num(s.stats?.victories) >= 1 && num(s.stats?.spoiledKcal) === 0 },
  { id: 'endless', icon: 'rotate', tier: 'silver', test: (s) => s.endless === true },
  { id: 'day_7', icon: 'clock', tier: 'bronze', test: (s) => num(s.stats?.daysCompleted) >= 7 },
  { id: 'day_30', icon: 'clock', tier: 'silver', test: (s) => num(s.stats?.daysCompleted) >= 30 },
  { id: 'day_60', icon: 'clock', tier: 'gold', test: (s) => num(s.stats?.daysCompleted) >= 60 },
  { id: 'rule_first_fire', icon: 'target', tier: 'bronze', test: (s) => num(s.stats?.ruleFires) >= 1 },
  { id: 'rule_fires_25', icon: 'target', tier: 'silver', test: (s) => num(s.stats?.ruleFires) >= 25 },
  { id: 'custom_rule', icon: 'wrench', tier: 'bronze', test: (s) => Array.isArray(s.rules) && s.rules.some((r) => r && r.custom === true) },
  { id: 'ai_first_job', icon: 'ai', tier: 'bronze', test: (s) => num(s.stats?.aiJobs) >= 1 },
  { id: 'ai_jobs_5', icon: 'ai', tier: 'silver', test: (s) => num(s.stats?.aiJobs) >= 5 },
  { id: 'drill_verified', icon: 'shield', tier: 'bronze', test: (s) => num(s.stats?.drills) >= 1 },
  { id: 'compost_first', icon: 'layers', tier: 'bronze', test: (s) => num(s.stats?.compostApplied) >= 1 },
  { id: 'eggs_24', icon: 'egg', tier: 'bronze', test: (s) => num(s.stats?.eggsProduced) >= 24 },
  { id: 'crisis_first', icon: 'critical', tier: 'bronze', test: (s) => num(s.stats?.crises) >= 1 },
  { id: 'crisis_10', icon: 'critical', tier: 'silver', test: (s) => num(s.stats?.crises) >= 10 },
  { id: 'blackout_free_30', icon: 'battery', tier: 'gold', test: (s) => num(s.stats?.daysCompleted) >= 30 && num(s.stats?.blackouts) === 0 },
  { id: 'max_skill', icon: 'book', tier: 'gold', test: (s) => skillsAtMax(s) },
];

const BY_ID = new Map(ACHIEVEMENTS.map((a) => [a.id, a]));

export function achievementDef(id) {
  return BY_ID.get(id) || null;
}

/** S15a: medal tiers — stars drawn on the achievement card and unlock toast (1/2/3). */
export const ACHIEVEMENT_TIERS = Object.freeze({ bronze: 1, silver: 2, gold: 3 });

export function achievementTier(defOrId) {
  const def = typeof defOrId === 'string' ? achievementDef(defOrId) : defOrId;
  return def && ACHIEVEMENT_TIERS[def.tier] ? def.tier : 'bronze';
}

export function achievementStars(defOrId) {
  const tier = achievementTier(defOrId);
  return ACHIEVEMENT_TIERS[tier] || 1;
}

export function emptyAchievements() {
  return { unlocked: {} };
}

/** Validate a parsed achievements record; unknown ids are dropped. */
export function hydrateAchievements(raw) {
  const out = emptyAchievements();
  if (!raw || typeof raw !== 'object' || !raw.unlocked || typeof raw.unlocked !== 'object') return out;
  for (const def of ACHIEVEMENTS) {
    const v = raw.unlocked[def.id];
    if (v != null && v !== false) out.unlocked[def.id] = v;
  }
  return out;
}

/** Load the global unlock store. Any storage failure degrades to an empty store. */
export function loadAchievements(storage) {
  try {
    const s = storage || defaultStorage();
    const raw = s && s.getItem(ACHIEVEMENT_KEY);
    return hydrateAchievements(raw ? JSON.parse(raw) : null);
  } catch {
    return emptyAchievements();
  }
}

export function saveAchievements(ach, storage) {
  try {
    const s = storage || defaultStorage();
    if (!s) return false;
    s.setItem(ACHIEVEMENT_KEY, JSON.stringify(ach));
    return true;
  } catch {
    return false;
  }
}

/** Ids of achievements not yet unlocked whose predicate currently holds, in catalogue order. */
export function evaluateAchievements(state, ach) {
  if (!state) return [];
  const unlocked = (ach && ach.unlocked) || {};
  const newly = [];
  for (const def of ACHIEVEMENTS) {
    if (unlocked[def.id]) continue;
    let hit = false;
    try {
      hit = !!def.test(state);
    } catch {
      hit = false;
    }
    if (hit) newly.push(def.id);
  }
  return newly;
}

/** Mark ids as unlocked in place (idempotent); returns how many were newly added. */
export function applyUnlocks(ach, ids, stamp = 0) {
  if (!ach || !ach.unlocked) return 0;
  let n = 0;
  for (const id of ids) {
    if (!BY_ID.has(id) || ach.unlocked[id]) continue;
    ach.unlocked[id] = stamp;
    n += 1;
  }
  return n;
}

export function unlockedCount(ach) {
  if (!ach || !ach.unlocked) return 0;
  return ACHIEVEMENTS.reduce((n, def) => n + (ach.unlocked[def.id] ? 1 : 0), 0);
}

export function isUnlocked(ach, id) {
  return !!(ach && ach.unlocked && ach.unlocked[id]);
}
