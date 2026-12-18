// tests/saveio.test.mjs — save export/import envelope, validation errors, achievement merge, filename.

import test from 'node:test';
import assert from 'node:assert/strict';
import { loadSeed } from '../src/seed.js';
import { createInitialState, hydrateState, SAVE_VERSION } from '../src/state.js';
import { emptyAchievements, applyUnlocks, hydrateAchievements } from '../src/achievements.js';
import {
  EXPORT_FORMAT,
  EXPORT_VERSION,
  buildExport,
  serializeExport,
  parseImport,
  mergeAchievements,
  exportFileName,
  isCurrentSave,
} from '../src/saveio.js';

const seed = await loadSeed();

function sampleSave(mut = () => {}) {
  const state = createInitialState(seed, { seedInt: 0x0badf00d });
  mut(state);
  return state;
}

test('saveio: buildExport wraps the save + achievements in a versioned envelope', () => {
  const state = sampleSave((s) => {
    s.clockMin = 1440 + 360;
    s.settings.volume = 0.45;
  });
  const ach = emptyAchievements();
  applyUnlocks(ach, ['first_harvest', 'day_7'], 720);
  const doc = buildExport(state, ach, { appVersion: '0.1.0', now: Date.UTC(2026, 11, 18, 12, 0, 0) });
  assert.equal(doc.format, EXPORT_FORMAT);
  assert.equal(doc.formatVersion, EXPORT_VERSION);
  assert.equal(doc.appVersion, '0.1.0');
  assert.equal(doc.exportedAt, '2026-12-18T12:00:00.000Z');
  assert.equal(doc.save, state);
  assert.deepEqual(doc.achievements, { unlocked: { first_harvest: 720, day_7: 720 } });

  const parsed = JSON.parse(serializeExport(state, ach, { appVersion: '0.1.0', now: 0 }));
  assert.equal(parsed.format, EXPORT_FORMAT);
  assert.equal(parsed.save.meta.worldSeed, 0x0badf00d);
  assert.equal(parsed.save.settings.volume, 0.45);
});

test('saveio: export → import round-trip restores state, settings and achievements', () => {
  const state = sampleSave((s) => {
    s.clockMin = 1440 * 4 + 480;
    s.settings.volume = 0.35;
    s.settings.reduceMotion = true;
    s.settings.lang = 'en';
    s.stats.harvests = 3;
    s.food.kcalDry = 123456;
  });
  const ach = emptyAchievements();
  applyUnlocks(ach, ['first_harvest', 'victory', 'perfect_victory'], 4320);
  const text = serializeExport(state, ach, { appVersion: '0.1.0' });

  const res = parseImport(text, seed);
  assert.equal(res.ok, true);
  assert.equal(res.state.clockMin, 1440 * 4 + 480);
  assert.equal(res.state.meta.worldSeed, 0x0badf00d);
  assert.equal(res.state.settings.volume, 0.35);
  assert.equal(res.state.settings.reduceMotion, true);
  assert.equal(res.state.settings.lang, 'en');
  assert.equal(res.state.stats.harvests, 3);
  assert.equal(res.state.food.kcalDry, 123456);
  assert.deepEqual(res.achievements.unlocked, { first_harvest: 4320, victory: 4320, perfect_victory: 4320 });

  // the imported state hydrates again cleanly (what the saved localStorage copy will contain)
  const again = hydrateState(JSON.parse(JSON.stringify(res.state)), seed);
  assert.ok(again);
  assert.equal(again.clockMin, res.state.clockMin);
  assert.equal(isCurrentSave(again), true);
});

test('saveio: a bare save object (no envelope) is accepted with empty achievements', () => {
  const state = sampleSave((s) => {
    s.settings.volume = 0.25;
  });
  const res = parseImport(JSON.stringify(state), seed);
  assert.equal(res.ok, true);
  assert.equal(res.state.settings.volume, 0.25);
  assert.deepEqual(res.achievements.unlocked, {});
});

test('saveio: malformed / wrong-version / corrupted imports are rejected with a reason', () => {
  const state = sampleSave();
  assert.equal(parseImport('', seed).error, 'empty');
  assert.equal(parseImport('   ', seed).error, 'empty');
  assert.equal(parseImport(null, seed).error, 'empty');
  assert.equal(parseImport('{not json', seed).error, 'json');
  assert.equal(parseImport('[]', seed).error, 'format');
  assert.equal(parseImport('"text"', seed).error, 'format');
  assert.equal(parseImport(JSON.stringify({ format: 'other-game', formatVersion: 1, save: state }), seed).error, 'format');
  assert.equal(parseImport(JSON.stringify({ format: EXPORT_FORMAT, formatVersion: 0, save: state }), seed).error, 'formatVersion');
  assert.equal(parseImport(JSON.stringify({ format: EXPORT_FORMAT, formatVersion: EXPORT_VERSION + 1, save: state }), seed).error, 'newer');
  assert.equal(parseImport(JSON.stringify({ format: EXPORT_FORMAT, formatVersion: 1, save: null }), seed).error, 'invalid');
  assert.equal(parseImport(JSON.stringify({ foo: 1 }), seed).error, 'invalid');
  const oldVersion = sampleSave((s) => {
    s.meta.saveVersion = SAVE_VERSION + 1;
  });
  assert.equal(parseImport(JSON.stringify(oldVersion), seed).error, 'invalid');

  // envelope with junk achievements still imports; unknown achievement ids are dropped
  const res = parseImport(
    JSON.stringify({ format: EXPORT_FORMAT, formatVersion: 1, save: state, achievements: { unlocked: { victory: 10, bogus_id: 1 } } }),
    seed
  );
  assert.equal(res.ok, true);
  assert.deepEqual(res.achievements.unlocked, { victory: 10 });
});

test('saveio: import repairs older saves missing newer settings fields', () => {
  const old = sampleSave();
  delete old.settings.volume;
  delete old.settings.reduceMotion;
  delete old.stats.victories;
  const res = parseImport(JSON.stringify(old), seed);
  assert.equal(res.ok, true);
  assert.equal(res.state.settings.volume, 0.7);
  assert.equal(res.state.settings.reduceMotion, false);
  // missing stats counters stay absent and are read defensively by achievements / the sim
  assert.equal(Number.isFinite(res.state.stats.victories), false);

  const bogus = sampleSave((s) => {
    s.settings.volume = 'loud';
  });
  assert.equal(parseImport(JSON.stringify(bogus), seed).state.settings.volume, 0.7);
});

test('saveio: mergeAchievements unions unlocks, keeps the earliest local stamps and drops unknown ids', () => {
  const base = emptyAchievements();
  applyUnlocks(base, ['first_harvest', 'victory'], 100);
  const incoming = hydrateAchievements({ unlocked: { victory: 50, day_7: 200, not_a_real_achievement: 5 } });
  const merged = mergeAchievements(base, incoming);
  assert.deepEqual(merged.unlocked, { first_harvest: 100, victory: 100, day_7: 200 });
  // base is not mutated and merging in reverse keeps the base stamps
  assert.deepEqual(base.unlocked, { first_harvest: 100, victory: 100 });
  const reverse = mergeAchievements(incoming, base);
  assert.deepEqual(reverse.unlocked, { victory: 50, first_harvest: 100, day_7: 200 });
  // junk inputs never throw
  assert.deepEqual(mergeAchievements(null, undefined).unlocked, {});
});

test('saveio: exportFileName uses the run seed and in-game day', () => {
  const state = sampleSave((s) => {
    s.meta.worldSeed = 0x0050c0a1;
    s.clockMin = 360;
  });
  assert.equal(exportFileName(state), 'sovereign-origin-save-0x0050C0A1-day01.json');
  state.meta.worldSeed = 0xffffffff;
  state.clockMin = 1440 * 12 + 10;
  assert.equal(exportFileName(state), 'sovereign-origin-save-0xFFFFFFFF-day13.json');
  assert.equal(exportFileName(null), 'sovereign-origin-save-0x00000000-day01.json');
  assert.equal(exportFileName({}), 'sovereign-origin-save-0x00000000-day01.json');

  assert.equal(isCurrentSave(state), true);
  assert.equal(isCurrentSave(null), false);
  assert.equal(isCurrentSave({ meta: { saveVersion: SAVE_VERSION + 1 } }), false);
});
