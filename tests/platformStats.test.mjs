// tests/platformStats.test.mjs — S3b: progress-stat mirror mapping (state.stats → platform.setStat).

import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { loadSeed } from '../src/seed.js';
import { createInitialState } from '../src/state.js';
import { PLATFORM_STAT_FIELDS, platformStatPayload, platformStatSignature } from '../src/platformStats.js';

const require = createRequire(import.meta.url);
const steam = require('../desktop/src/steam.cjs');

test('platform stats: keys match desktop/src/steam.cjs STAT_NAMES exactly', () => {
  const keys = PLATFORM_STAT_FIELDS.map((f) => f.key).sort();
  assert.deepEqual(keys, Object.keys(steam.STAT_NAMES).sort());
  for (const { key } of PLATFORM_STAT_FIELDS) {
    assert.match(steam.toSteamStatName(key), /^STAT_[A-Z0-9_]+$/);
  }
});

test('platform stats: payload reads real state.stats fields (new run is all zeros)', async () => {
  const seed = await loadSeed();
  const s = createInitialState(seed);
  const payload = platformStatPayload(s);
  assert.equal(payload.length, PLATFORM_STAT_FIELDS.length);
  assert.deepEqual(payload.map((p) => p.key), PLATFORM_STAT_FIELDS.map((f) => f.key));
  for (const p of payload) assert.equal(p.value, 0);
  assert.equal(platformStatSignature(s), PLATFORM_STAT_FIELDS.map((f) => `${f.key}:0`).join('|'));
});

test('platform stats: values are rounded, clamped at 0 and missing/garbage fields become 0', () => {
  const s = {
    stats: {
      daysCompleted: 12.6,
      victories: 2,
      blackouts: -3,
      harvests: 140,
      spoiledKcal: 1234.4,
      ruleFires: Number.NaN,
      aiJobs: 7,
      crises: 5,
    },
  };
  const byKey = Object.fromEntries(platformStatPayload(s).map((p) => [p.key, p.value]));
  assert.deepEqual(byKey, {
    days_completed: 13,
    victories: 2,
    blackouts: 0,
    harvests: 140,
    spoiled_kcal: 1234,
    rule_fires: 0,
    ai_jobs: 7,
    crises: 5,
  });
  assert.deepEqual(
    platformStatPayload(null).map((p) => p.value),
    PLATFORM_STAT_FIELDS.map(() => 0)
  );
  assert.deepEqual(
    platformStatPayload({}).map((p) => p.value),
    PLATFORM_STAT_FIELDS.map(() => 0)
  );
});

test('platform stats: signature changes only when a mirrored counter changes', () => {
  const s = { stats: { daysCompleted: 3, victories: 1, harvests: 10, crises: 2, aiJobs: 4, ruleFires: 1, spoiledKcal: 50, blackouts: 0 } };
  const sigA = platformStatSignature(s);
  // Non-mirrored stats (ticks, eggsProduced, ...) must not change the signature.
  s.stats.ticks = 999;
  s.stats.eggsProduced = 44;
  assert.equal(platformStatSignature(s), sigA);
  s.stats.harvests += 1;
  assert.notEqual(platformStatSignature(s), sigA);
  assert.equal(platformStatSignature(s), platformStatSignature(JSON.parse(JSON.stringify(s))));
});
