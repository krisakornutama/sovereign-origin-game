// tests/achievements.test.mjs — achievement catalogue/evaluation/persistence, platform bridge,
// random run seeds and new settings (volume / reduce-motion) hydration.

import test from 'node:test';
import assert from 'node:assert/strict';
import { loadSeed } from '../src/seed.js';
import { createInitialState, hydrateState, DEFAULT_SETTINGS, DEFAULT_SEED_INT } from '../src/state.js';
import { stepMinute } from '../src/simulation.js';
import {
  ACHIEVEMENTS,
  ACHIEVEMENT_KEY,
  achievementDef,
  applyUnlocks,
  emptyAchievements,
  evaluateAchievements,
  hydrateAchievements,
  isUnlocked,
  loadAchievements,
  saveAchievements,
  unlockedCount,
} from '../src/achievements.js';
import { getPlatform, platformName, platformReady, platformSetStat, platformUnlockAchievement, platformQuit } from '../src/platform.js';
import { formatSeedInt, randomSeedInt } from '../src/util.js';
import { AudioEngine } from '../src/audio.js';
import { hasKey, setLang, t } from '../src/i18n.js';

const seed = await loadSeed();

function fakeStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    map,
    getItem(k) {
      return map.has(k) ? map.get(k) : null;
    },
    setItem(k, v) {
      map.set(k, String(v));
    },
    removeItem(k) {
      map.delete(k);
    },
  };
}

test('achievements: catalogue is unique, substantial and fully localized in TH + EN', () => {
  assert.ok(ACHIEVEMENTS.length >= 20, `catalogue size ${ACHIEVEMENTS.length}`);
  const ids = new Set();
  for (const a of ACHIEVEMENTS) {
    assert.ok(a.id && typeof a.id === 'string');
    assert.equal(ids.has(a.id), false, `duplicate id ${a.id}`);
    ids.add(a.id);
    assert.ok(['bronze', 'silver', 'gold'].includes(a.tier), `tier for ${a.id}`);
    assert.equal(typeof a.test, 'function');
    assert.equal(typeof a.icon, 'string');
    assert.equal(hasKey(`ach.${a.id}.name`), true, `name key for ${a.id}`);
    assert.equal(hasKey(`ach.${a.id}.desc`), true, `desc key for ${a.id}`);
  }
  assert.equal(achievementDef('victory').id, 'victory');
  assert.equal(achievementDef('nope'), null);
  setLang('en');
  assert.equal(t('ach.first_harvest.name'), 'First Harvest');
  setLang('th');
  assert.notEqual(t('ach.first_harvest.name'), 'ach.first_harvest.name');
});

test('achievements: a fresh run unlocks nothing; stats/flags trigger the right ids once', () => {
  const state = createInitialState(seed);
  const store = emptyAchievements();
  assert.deepEqual(evaluateAchievements(state, store), []);
  assert.equal(unlockedCount(store), 0);

  state.stats.harvests = 1;
  state.stats.ruleFires = 1;
  state.stats.drills = 1;
  state.stats.compostApplied = 1;
  state.stats.crises = 1;
  state.stats.eggsProduced = 24;
  state.stats.aiJobs = 1;
  state.stats.daysCompleted = 7;
  let newly = evaluateAchievements(state, store);
  for (const id of ['first_harvest', 'rule_first_fire', 'drill_verified', 'compost_first', 'crisis_first', 'eggs_24', 'ai_first_job', 'day_7']) {
    assert.ok(newly.includes(id), `expected ${id} in ${newly.join(',')}`);
  }
  assert.equal(newly.includes('harvests_10'), false);
  assert.equal(newly.includes('victory'), false);

  // persist → no repeats, count matches
  assert.equal(applyUnlocks(store, newly, 360), newly.length);
  assert.equal(applyUnlocks(store, newly, 360), 0, 'idempotent');
  assert.deepEqual(evaluateAchievements(state, store), []);
  assert.equal(unlockedCount(store), newly.length);
  assert.equal(isUnlocked(store, 'first_harvest'), true);
  assert.equal(isUnlocked(store, 'harvests_10'), false);
});

test('achievements: tiered + conditional achievements (blackout-free, perfect victory, custom rule, max skill)', () => {
  const state = createInitialState(seed);
  const store = emptyAchievements();

  // blackout-free 30 only when there are zero blackouts
  state.stats.daysCompleted = 30;
  assert.ok(evaluateAchievements(state, store).includes('day_30'));
  assert.ok(evaluateAchievements(state, store).includes('blackout_free_30'));
  state.stats.blackouts = 1;
  assert.equal(evaluateAchievements(state, store).includes('blackout_free_30'), false);

  // perfect victory needs victories >= 1 AND spoiledKcal === 0
  state.stats.victories = 1;
  state.stats.spoiledKcal = 50;
  let newly = evaluateAchievements(state, store);
  assert.ok(newly.includes('victory'));
  assert.equal(newly.includes('perfect_victory'), false);
  state.stats.spoiledKcal = 0;
  newly = evaluateAchievements(state, store);
  assert.ok(newly.includes('perfect_victory'));

  // 10 harvests / 25 rule fires / 5 AI jobs / 10 crises
  state.stats.harvests = 10;
  state.stats.ruleFires = 25;
  state.stats.aiJobs = 5;
  state.stats.crises = 10;
  state.stats.daysCompleted = 60;
  newly = evaluateAchievements(state, store);
  for (const id of ['harvests_10', 'rule_fires_25', 'ai_jobs_5', 'crisis_10', 'day_60']) assert.ok(newly.includes(id), id);

  // custom rule is detected from state.rules[].custom
  assert.equal(evaluateAchievements(state, store).includes('custom_rule'), false);
  state.rules.push({ id: 'rule-custom-1', custom: true });
  assert.ok(evaluateAchievements(state, store).includes('custom_rule'));

  // max skill: any skill at SKILL_MAX_LEVEL (10)
  assert.equal(evaluateAchievements(state, store).includes('max_skill'), false);
  state.operator.skills.solar.lv = 10;
  assert.ok(evaluateAchievements(state, store).includes('max_skill'));

  // endless only after choosing Continue
  assert.ok(evaluateAchievements(state, store).includes('endless') === false);
  state.endless = true;
  assert.ok(evaluateAchievements(state, store).includes('endless'));
});

test('achievements: unlock store persists in its own key and survives corrupt data', () => {
  const storage = fakeStorage();
  const store = emptyAchievements();
  applyUnlocks(store, ['first_harvest', 'day_7'], 720);
  assert.equal(saveAchievements(store, storage), true);
  assert.ok(storage.map.has(ACHIEVEMENT_KEY));
  const loaded = loadAchievements(storage);
  assert.deepEqual(loaded.unlocked, { first_harvest: 720, day_7: 720 });
  assert.equal(unlockedCount(loaded), 2);

  // unknown ids / junk values are dropped, bad JSON falls back to empty
  assert.deepEqual(hydrateAchievements({ unlocked: { first_harvest: 1, made_up: 1, victory: false } }).unlocked, { first_harvest: 1 });
  assert.deepEqual(hydrateAchievements(null).unlocked, {});
  storage.map.set(ACHIEVEMENT_KEY, '{broken');
  assert.deepEqual(loadAchievements(storage).unlocked, {});
  // throwing storage degrades safely
  const throwing = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('quota'); } };
  assert.deepEqual(loadAchievements(throwing).unlocked, {});
  assert.equal(saveAchievements(store, throwing), false);
});

test('simulation: victory increments stats.victories and unlocks victory + perfect_victory', () => {
  const state = createInitialState(seed);
  const C = seed.constants;
  state.clockMin = C.victoryDay * 1440 - 1;
  state.food.kcalDry = 5_000_000; // plenty of runway
  state.food.kcalFresh = 0;
  state.stats.spoiledKcal = 0;
  let victoryEv = null;
  for (let i = 0; i < 2; i++) {
    const ev = stepMinute(state, seed);
    const v = ev.find((e) => e.type === 'system' && e.code === 'victory');
    if (v) victoryEv = v;
  }
  assert.ok(victoryEv, 'victory event fired');
  assert.equal(state.status, 'victory');
  assert.equal(state.stats.victories, 1);
  const newly = evaluateAchievements(state, emptyAchievements());
  assert.ok(newly.includes('victory'));
  assert.ok(newly.includes('perfect_victory'));
});

test('state: new settings defaults + hydration repair for old saves', () => {
  const state = createInitialState(seed);
  assert.equal(state.settings.volume, 0.7);
  assert.equal(state.settings.reduceMotion, false);
  assert.equal(state.stats.victories, 0);
  assert.equal(DEFAULT_SETTINGS.volume, 0.7);

  // old save without the new settings fields → filled with defaults
  const old = JSON.parse(JSON.stringify(state));
  delete old.settings.volume;
  delete old.settings.reduceMotion;
  delete old.stats.victories;
  const fixed = hydrateState(old, seed);
  assert.equal(fixed.settings.volume, 0.7);
  assert.equal(fixed.settings.reduceMotion, false);

  // invalid values are clamped/replaced
  const bad = JSON.parse(JSON.stringify(state));
  bad.settings.volume = 9;
  bad.settings.reduceMotion = 'yes';
  const fixedBad = hydrateState(bad, seed);
  assert.equal(fixedBad.settings.volume, 1);
  assert.equal(fixedBad.settings.reduceMotion, false);

  const neg = JSON.parse(JSON.stringify(state));
  neg.settings.volume = -3;
  assert.equal(hydrateState(neg, seed).settings.volume, 0);

  // missing settings object entirely
  const none = JSON.parse(JSON.stringify(state));
  delete none.settings;
  const fixedNone = hydrateState(none, seed);
  assert.equal(fixedNone.settings.lang, 'th');
  assert.equal(fixedNone.settings.volume, 0.7);
});

test('run seeds: randomSeedInt is a non-zero uint32 and formatSeedInt is a stable hex tag', () => {
  assert.equal(formatSeedInt(DEFAULT_SEED_INT), '0x0050C0A1');
  assert.equal(formatSeedInt(0), '0x00000000');
  assert.equal(formatSeedInt(0xffffffff), '0xFFFFFFFF');

  const seen = new Set();
  for (let i = 0; i < 32; i++) {
    const s = randomSeedInt();
    assert.ok(Number.isInteger(s) && s >= 1 && s <= 0xffffffff, `seed ${s}`);
    seen.add(s);
  }
  assert.ok(seen.size > 24, 'fresh seeds vary');

  // deterministic fake crypto host
  const fakeHost = { crypto: { getRandomValues(arr) { arr[0] = 0x12345678; return arr; } } };
  assert.equal(randomSeedInt(fakeHost), 0x12345678);

  // two fresh states with different seeds are independent
  const a = createInitialState(seed, { seedInt: 111 });
  const b = createInitialState(seed, { seedInt: 222 });
  assert.equal(a.meta.worldSeed, 111);
  assert.equal(b.meta.worldSeed, 222);
  assert.notEqual(a.weather.weatherSeed, b.weather.weatherSeed);
});

test('platform bridge: web fallback is a safe no-op; a wrapper host receives calls', () => {
  assert.equal(getPlatform({}), null);
  assert.equal(platformName({}), 'web');
  assert.equal(platformReady({}, {}), false);
  assert.equal(platformUnlockAchievement('victory', {}), false);
  assert.equal(platformSetStat('days', 3, {}), false);
  assert.equal(platformQuit({}), false);

  const calls = [];
  const host = {
    SovereignPlatform: {
      name: 'steam',
      ready(info) { calls.push(['ready', info]); },
      unlockAchievement(id) { calls.push(['unlock', id]); return true; },
      setStat(k, v) { calls.push(['stat', k, v]); return true; },
      quit() { calls.push(['quit']); return true; },
    },
  };
  assert.equal(getPlatform(host) !== null, true);
  assert.equal(platformName(host), 'steam');
  assert.equal(platformReady({ saveVersion: 1, lang: 'th', runSeed: 42 }, host), true);
  assert.equal(platformUnlockAchievement('first_harvest', host), true);
  assert.equal(platformSetStat('harvests', 3, host), true);
  assert.equal(platformQuit(host), true);
  assert.equal(calls[0][0], 'ready');
  assert.equal(calls[0][1].apiVersion, 1);
  assert.equal(calls[0][1].runSeed, 42);
  assert.deepEqual(calls[1], ['unlock', 'first_harvest']);
  assert.deepEqual(calls[2], ['stat', 'harvests', 3]);
  assert.deepEqual(calls[3], ['quit']);

  // a broken wrapper can never break gameplay
  const broken = { SovereignPlatform: { name: 'steam', ready() { throw new Error('boom'); }, unlockAchievement() { throw new Error('boom'); } } };
  assert.doesNotThrow(() => platformReady({}, broken));
  assert.equal(platformUnlockAchievement('victory', broken), false);
  assert.equal(platformSetStat('x', 1, broken), false);
});

test('audio: setVolume clamps 0..1 and stays safe without an AudioContext', () => {
  const a = new AudioEngine();
  assert.equal(a.volume, 0.7);
  a.setVolume(0.25);
  assert.equal(a.volume, 0.25);
  a.setVolume(4);
  assert.equal(a.volume, 1);
  a.setVolume(-1);
  assert.equal(a.volume, 0);
  a.setVolume('nope');
  assert.equal(a.volume, 0.7);
  a.setMuted(true);
  assert.doesNotThrow(() => a.play('click'));
  a.setMuted(false);
  assert.doesNotThrow(() => a.unlock());
});
