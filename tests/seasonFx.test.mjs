// tests/seasonFx.test.mjs — S70 seasonal effects: the multiplier table, the neutral (×1.0) contract
// that preserves the pre-S70 baseline, and the real effect on solar / freezer / rain / soil + why text.

import test from 'node:test';
import assert from 'node:assert/strict';
import { loadSeed } from '../src/seed.js';
import { createInitialState } from '../src/state.js';
import {
  NEUTRAL_SEASON_FX,
  SEASON_FX,
  SEASON_FX_KEYS,
  isNeutralSeasonFx,
  seasonFxFor,
  solarIdealW,
  solarRawW,
  stepMinute,
} from '../src/simulation.js';
import { whyFacts, whyLines, whyTitle } from '../src/rationale.js';
import { setLang, hasKey } from '../src/i18n.js';

const seed = await loadSeed();
const clone = (x) => JSON.parse(JSON.stringify(x));
const cloneSeed = (seasonFx) => ({ ...seed, constants: { ...seed.constants, seasonFx } });
const seedNeutral = cloneSeed({});
const near = (a, b, eps = 1e-9) => Math.abs(a - b) <= eps;

/** Put a fabricated weather day into state.weather.days (replaces any same-day entry). */
function forceDay(st, day, weather, season, baseTempC = 27) {
  st.weather.days = st.weather.days.filter((d) => d.day !== day);
  st.weather.days.push({ day, main: weather, blocks: [weather, weather, weather, weather], season, baseTempC });
  st.weather.days.sort((a, b) => a.day - b.day);
}

function atClock(seedObj, clockMin, seedInt = 0x570001) {
  const st = createInitialState(seedObj, { seedInt });
  st.clockMin = clockMin;
  return st;
}

test('seasonFx: six-season table is finite, early_dry is neutral, plan solar factors are fixed', () => {
  assert.deepEqual(SEASON_FX_KEYS, ['solar', 'freezerLoad', 'ambientC', 'rainWater', 'soilDry']);
  assert.deepEqual(Object.keys(SEASON_FX), ['early_dry', 'dry_heat', 'monsoon', 'storm_season', 'heat_wave', 'late_monsoon']);
  for (const [id, row] of Object.entries(SEASON_FX)) {
    for (const k of SEASON_FX_KEYS) assert.ok(Number.isFinite(row[k]), `${id}.${k} finite`);
  }
  assert.equal(SEASON_FX.early_dry.solar, 1);
  assert.ok(isNeutralSeasonFx(SEASON_FX.early_dry));
  assert.equal(SEASON_FX.monsoon.solar, 0.8);
  assert.equal(SEASON_FX.storm_season.solar, 0.75);
  assert.equal(SEASON_FX.heat_wave.solar, 1.05);
  // all other solar factors stay neutral (only the three plan seasons change solar)
  assert.equal(SEASON_FX.dry_heat.solar, 1);
  assert.equal(SEASON_FX.late_monsoon.solar, 1);
  // heat wave is the harshest on the freezer/soil; storm season brings the most rain
  assert.ok(SEASON_FX.heat_wave.freezerLoad > SEASON_FX.dry_heat.freezerLoad && SEASON_FX.dry_heat.freezerLoad > 1);
  assert.ok(SEASON_FX.heat_wave.ambientC > SEASON_FX.dry_heat.ambientC && SEASON_FX.dry_heat.ambientC > 0);
  assert.ok(SEASON_FX.heat_wave.soilDry > SEASON_FX.dry_heat.soilDry && SEASON_FX.dry_heat.soilDry > 1);
  assert.ok(SEASON_FX.storm_season.rainWater > SEASON_FX.monsoon.rainWater && SEASON_FX.monsoon.rainWater > 1);
  assert.ok(SEASON_FX.monsoon.soilDry < 1 && SEASON_FX.storm_season.soilDry < 1, 'wet seasons dry slower');
});

test('seasonFx: neutral fallback, empty/custom override and partial merge over neutral', () => {
  assert.deepEqual(NEUTRAL_SEASON_FX, { solar: 1, freezerLoad: 1, ambientC: 0, rainWater: 1, soilDry: 1 });
  assert.ok(isNeutralSeasonFx(seasonFxFor('unknown_season', seed)));
  assert.ok(isNeutralSeasonFx(seasonFxFor('monsoon', seedNeutral)), 'empty override table → neutral');
  assert.ok(isNeutralSeasonFx(seasonFxFor('monsoon', cloneSeed(null))), 'null override table → neutral');
  const partial = seasonFxFor('heat_wave', cloneSeed({ heat_wave: { solar: 0.5 } }));
  assert.deepEqual(partial, { solar: 0.5, freezerLoad: 1, ambientC: 0, rainWater: 1, soilDry: 1 });
  const garbage = seasonFxFor('monsoon', cloneSeed({ monsoon: { solar: 'x', rainWater: 2 } }));
  assert.deepEqual(garbage, { solar: 1, freezerLoad: 1, ambientC: 0, rainWater: 2, soilDry: 1 });
  // returns a fresh object (callers may mutate it)
  const a = seasonFxFor('heat_wave', seed);
  a.solar = 99;
  assert.equal(seasonFxFor('heat_wave', seed).solar, 1.05);
});

test('seasonFx: solarRawW default and ×1.0 factor are identical; the factor scales linearly', () => {
  const C = seed.constants;
  const noon = solarRawW(12, 'SUNNY', C);
  assert.ok(noon > 0);
  assert.equal(solarRawW(12, 'SUNNY', C, 1), noon);
  assert.equal(solarRawW(12, 'CLOUDY', C, 1), solarRawW(12, 'CLOUDY', C));
  assert.ok(near(solarRawW(12, 'SUNNY', C, 0.75), noon * 0.75));
  assert.ok(near(solarRawW(12, 'SUNNY', C, 1.05), noon * 1.05));
  assert.equal(solarRawW(23, 'SUNNY', C, 0.8), 0, 'night stays 0');
  assert.equal(solarIdealW(12, C), solarRawW(12, 'SUNNY', C));
});

test('seasonFx: a day-1 run (early_dry) is byte-identical with the default seed and the all-neutral override', () => {
  const a = createInitialState(seed, { seedInt: 0x570010 });
  const b = createInitialState(seedNeutral, { seedInt: 0x570010 });
  for (let i = 0; i < 240; i++) {
    stepMinute(a, seed);
    stepMinute(b, seedNeutral);
  }
  assert.deepEqual(a, b);
});

test('seasonFx: monsoon day 40 at noon cuts solar to 0.8× while storm_season cuts it to 0.75×', () => {
  for (const [day, seasonId, factor] of [[40, 'monsoon', 0.8], [52, 'storm_season', 0.75]]) {
    const clock = (day - 1) * 1440 + 12 * 60;
    const a = atClock(seed, clock, 0x570020 + day);
    const b = atClock(seedNeutral, clock, 0x570020 + day);
    for (const st of [a, b]) {
      forceDay(st, day, 'SUNNY', seasonId);
      st.energy.relays.LIGHTS.on = false; // keep load identical
      st.energy.relays.CAMERAS.on = false;
      st.energy.relays.FREEZER.on = false;
      st.energy.relays.AI_NODE.on = false;
    }
    stepMinute(a, seed);
    stepMinute(b, seedNeutral);
    assert.equal(a.weather.current, 'SUNNY');
    assert.ok(b.energy.solarW > 0);
    assert.ok(near(a.energy.solarW / b.energy.solarW, factor, 1e-9), `${seasonId}: ratio ${a.energy.solarW / b.energy.solarW}`);
    assert.ok(near(a.energy.mpptW / b.energy.mpptW, factor, 1e-9));
  }
});

test('seasonFx: heat_wave raises freezer ambient by +2.0 °C and compressor draw by ×1.1', () => {
  const day = 64;
  const clock = (day - 1) * 1440 + 12 * 60;
  const a = atClock(seed, clock, 0x570030);
  const b = atClock(seedNeutral, clock, 0x570030);
  for (const st of [a, b]) {
    forceDay(st, day, 'SUNNY', 'heat_wave');
    st.energy.relays.FREEZER.on = true;
    st.energy.relays.LIGHTS.on = false;
    st.energy.relays.CAMERAS.on = false;
    st.freezer.tempC = 10; // well above idleStopC → the thermostat keeps cooling this tick
    st.freezer.cooling = true;
  }
  stepMinute(a, seed);
  stepMinute(b, seedNeutral);
  assert.ok(near(a.freezer.ambientC - b.freezer.ambientC, 2, 1e-9), `ambient ${a.freezer.ambientC} vs ${b.freezer.ambientC}`);
  assert.ok(a.energy.relays.FREEZER.drawW > 0 && b.energy.relays.FREEZER.drawW > 0);
  assert.ok(near(a.energy.relays.FREEZER.drawW / b.energy.relays.FREEZER.drawW, 1.1, 1e-9), `draw ${a.energy.relays.FREEZER.drawW} vs ${b.energy.relays.FREEZER.drawW}`);
  // a neutral early_dry tick keeps the exact old compressor draw
  const c = atClock(seed, 11 * 60, 0x570031);
  c.energy.relays.FREEZER.on = true;
  c.energy.relays.LIGHTS.on = false;
  c.energy.relays.CAMERAS.on = false;
  c.freezer.tempC = 10;
  c.freezer.cooling = true;
  const d = atClock(seedNeutral, 11 * 60, 0x570031);
  Object.assign(d.energy.relays, clone(c.energy.relays));
  Object.assign(d.freezer, clone(c.freezer));
  stepMinute(c, seed);
  stepMinute(d, seedNeutral);
  assert.deepEqual(c.freezer, d.freezer);
  assert.deepEqual(c.energy.relays.FREEZER, d.energy.relays.FREEZER);
});

test('seasonFx: monsoon heavy rain fills the tank ×1.3; heat_wave dries the beds ×1.15', () => {
  // Monsoon day 40, HEAVY_RAIN, noon: tank 100 → +1.8 × 1.3 = +2.34 L per tick vs +1.8 L neutral
  const clock = 39 * 1440 + 12 * 60;
  const a = atClock(seed, clock, 0x570040);
  const b = atClock(seedNeutral, clock, 0x570040);
  for (const st of [a, b]) {
    forceDay(st, 40, 'HEAVY_RAIN', 'monsoon');
    st.farm.water.tankL = 100;
    st.energy.relays.WATER_PUMP.on = false;
    for (const p of st.farm.plots) p.status = 'fallow'; // no pump / growth side effects
  }
  stepMinute(a, seed);
  stepMinute(b, seedNeutral);
  assert.ok(near(a.farm.water.tankL - 100, 2.34, 1e-6), `tank +${a.farm.water.tankL - 100}`);
  assert.ok(near(b.farm.water.tankL - 100, 1.8, 1e-6), `neutral tank +${b.farm.water.tankL - 100}`);

  // Heat wave day 64, SUNNY, noon: same starting moisture, the heat_wave bed loses ×1.15 more water
  const hclock = 63 * 1440 + 12 * 60;
  const h = atClock(seed, hclock, 0x570041);
  const n = atClock(seedNeutral, hclock, 0x570041);
  for (const st of [h, n]) {
    forceDay(st, 64, 'SUNNY', 'heat_wave', 34);
    st.energy.relays.WATER_PUMP.on = false;
    for (const p of st.farm.plots) { p.status = 'growing'; p.moisture = 50; }
  }
  const plotId = h.farm.plots[0].id;
  stepMinute(h, seed);
  stepMinute(n, seedNeutral);
  const mh = h.farm.plots.find((p) => p.id === plotId).moisture;
  const mn = n.farm.plots.find((p) => p.id === plotId).moisture;
  const lossH = 50 - mh;
  const lossN = 50 - mn;
  assert.ok(lossN > 0 && lossH > lossN);
  assert.ok(near(lossH / lossN, 1.15, 1e-6), `evap ratio ${lossH / lossN}`);
});

test('seasonFx: why season explainer names the live season and its multipliers (TH/EN), neutral note only in early_dry', () => {
  setLang('th');
  for (const id of ['season']) {
    assert.ok(hasKey(`why.${id}.title`));
    assert.ok(hasKey(`why.${id}.l4`));
  }
  for (const s of ['early_dry', 'dry_heat', 'monsoon', 'storm_season', 'heat_wave', 'late_monsoon']) {
    assert.ok(hasKey(`season.${s}`), `season.${s} i18n`);
  }
  const st = createInitialState(seed, { seedInt: 0x570050 });
  const early = whyLines('season', st, seed);
  assert.equal(early.length, 4);
  assert.match(early[0], /แล้งต้นฤดู/);
  assert.match(early[0], /วันที่ 1 ของรอบ 90 วัน/);
  assert.match(early[0], /โซลาร์ ×1\.0 \(100%/);
  assert.match(early[1], /\+0\.0 °C/);
  assert.ok(/1\.0/.test(early[2]));
  assert.equal(whyFacts(st, seed).seasonId, 'early_dry');
  assert.equal(whyFacts(st, seed).seasonNeutral, true);

  // monsoon day 40
  st.clockMin = 39 * 1440 + 12 * 60;
  const mon = whyLines('season', st, seed).join('\n');
  assert.equal(st.clockMin, 39 * 1440 + 12 * 60);
  const monLines = whyLines('season', st, seed);
  assert.equal(monLines.length, 3, 'no onboarding note outside early_dry');
  assert.match(mon, /มรสุม/);
  assert.match(mon, /โซลาร์ ×0\.8 \(80%/);
  assert.match(mon, /เติมน้ำในถังและความชื้นดิน ×1\.3/);
  assert.match(mon, /ดินแห้งเร็ว ×0\.92/);
  assert.equal(whyFacts(st, seed).seasonNeutral, false);

  // heat wave day 64 — ambient +2.0, compressor ×1.1, soil drying ×1.15
  st.clockMin = 63 * 1440 + 12 * 60;
  const heat = whyLines('season', st, seed).join('\n');
  assert.match(heat, /คลื่นความร้อน/);
  assert.match(heat, /โซลาร์ ×1\.05 \(105%/);
  assert.match(heat, /\+2\.0 °C/);
  assert.match(heat, /คอมเพรสเซอร์กินไฟ ×1\.1/);
  assert.match(heat, /ดินแห้งเร็ว ×1\.15/);

  // EN + neutral override: the explainer follows the override table, not just the built-in one
  setLang('en');
  const en = whyLines('season', st, seedNeutral).join('\n');
  assert.match(en, /Heat wave — day 64 of the 90-day loop · solar ×1\.0 \(100% of normal yield\)/);
  assert.match(en, /compressor draws ×1\.0 while cooling/);
  assert.match(en, /onboarding window/);
  assert.equal(whyTitle('season'), 'Seasons and how they hit the outpost');
  setLang('th');
});
