// tests/seasonMix.test.mjs — S68 pure mix tests: weather season and inverter blackout gently
// reshape the piano loop, procedural piano, electrical hum and outdoor nature beds.
// Pure, Node-safe, reads state nothing and never touches simulation/balance/save schema.

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SEASON_MIX,
  BLACKOUT_MIX,
  isSeasonId,
  seasonMix,
  mixProfile,
  natureGains,
  PIANO_VOICINGS,
} from '../src/audio.js';
import { seasonForDay } from '../src/weather.js';

const approx = (a, b, eps = 1e-9, msg = '') => assert.ok(Math.abs(a - b) <= eps, `${msg} ${a} ≉ ${b}`);
const r3 = (x) => Math.round(x * 1000) / 1000;
const r4 = (x) => Math.round(x * 10000) / 10000;

test('S68: every seasonForDay(1..90) id has a gentle SEASON_MIX row, early_dry stays neutral', () => {
  const ids = new Set();
  for (let d = 1; d <= 90; d++) ids.add(seasonForDay(d).id);
  assert.deepEqual([...ids].sort(), Object.keys(SEASON_MIX).sort(), 'SEASON_MIX covers the exact 90-day season set');
  assert.equal(Object.keys(SEASON_MIX).length, 6);
  assert.deepEqual(SEASON_MIX.early_dry, { piano: 1, hum: 1, breeze: 1, cricket: 1 });
  for (const [id, row] of Object.entries(SEASON_MIX)) {
    for (const bed of ['piano', 'hum', 'breeze', 'cricket']) {
      assert.ok(Number.isFinite(row[bed]) && row[bed] >= 0.5 && row[bed] <= 1.2, `${id}.${bed} stays a gentle multiplier (${row[bed]})`);
    }
  }
  assert.equal(isSeasonId('monsoon'), true);
  assert.equal(isSeasonId('toString'), false);
  assert.equal(isSeasonId(null), false);
  assert.equal(seasonMix('monsoon'), SEASON_MIX.monsoon);
  assert.equal(seasonMix('toString'), SEASON_MIX.early_dry, 'prototype keys fall back safely');
  assert.equal(seasonMix(undefined), SEASON_MIX.early_dry);
  assert.equal(seasonMix('nope'), SEASON_MIX.early_dry);
  assert.ok(BLACKOUT_MIX.hum > 0 && BLACKOUT_MIX.hum < 0.5, 'blackout keeps a quiet hum instead of silence');
  assert.ok(BLACKOUT_MIX.pianoBgm > 0.4 && BLACKOUT_MIX.pianoBgm < 0.7);
  assert.ok(BLACKOUT_MIX.piano > 0.6 && BLACKOUT_MIX.piano < 0.9);
});

test('S68: missing / unknown season keeps the exact old early_dry numbers and key', () => {
  const base = mixProfile({ clockMin: 12 * 60, weather: 'SUNNY', stress: 20 });
  assert.equal(base.season, 'early_dry');
  assert.equal(base.blackout, false);
  assert.equal(base.power, 'on');
  assert.equal(base.humGain, 0.022);
  assert.equal(base.pianoBgmGain, 0.21);
  assert.equal(base.pianoGain, PIANO_VOICINGS.day.gain);
  assert.equal(base.breezeGain, 0.1);
  assert.equal(base.cricketGain, 0);
  assert.equal(base.rainGain, 0);
  assert.equal(base.windGain, 0);
  assert.deepEqual(mixProfile({ clockMin: 12 * 60, weather: 'SUNNY', stress: 20, season: 'early_dry' }), base);
  assert.deepEqual(mixProfile({ clockMin: 12 * 60, weather: 'SUNNY', stress: 20, season: 'unknown' }), base);
  assert.deepEqual(mixProfile({ clockMin: 12 * 60, weather: 'SUNNY', stress: 20, season: 'toString' }), base);
  assert.match(base.key, /\|early_dry\|p$/);
});

test('S68: seasons reshape piano, hum and outdoor beds gently while rain / wind / roof stay untouched', () => {
  const noon = { clockMin: 12 * 60, weather: 'SUNNY', stress: 20 };
  const early = mixProfile({ ...noon, season: 'early_dry' });
  const byId = {};
  for (const id of Object.keys(SEASON_MIX)) {
    const sx = SEASON_MIX[id];
    const p = mixProfile({ ...noon, season: id });
    byId[id] = p;
    assert.equal(p.season, id);
    assert.ok(p.key.includes(`|${id}|`), `${id} is part of the mix key`);
    approx(p.humGain, 0.022 * sx.hum, 1e-12, `${id} hum`);
    assert.equal(p.pianoBgmGain, r3(0.21 * sx.piano), `${id} piano BGM loop`);
    approx(p.pianoGain, PIANO_VOICINGS.day.gain * sx.piano, 1e-12, `${id} procedural piano`);
    assert.equal(p.breezeGain, r4(0.1 * sx.breeze), `${id} breeze`);
    assert.equal(p.cricketGain, 0, `${id} no crickets at noon`);
    if (id !== 'early_dry') assert.notEqual(p.key, early.key, `${id} changes the mix key`);
  }
  // heat ducks the outdoor breeze and the piano, raises the fan/inverter hum slightly.
  assert.ok(byId.heat_wave.breezeGain < early.breezeGain);
  assert.ok(byId.heat_wave.pianoBgmGain < early.pianoBgmGain);
  assert.ok(byId.heat_wave.pianoGain < early.pianoGain);
  assert.ok(byId.heat_wave.humGain > early.humGain);
  assert.ok(byId.dry_heat.breezeGain < early.breezeGain && byId.dry_heat.pianoBgmGain < early.pianoBgmGain);
  // monsoon / storm season bring more breeze and slightly less hum/piano.
  assert.ok(byId.monsoon.breezeGain > early.breezeGain);
  assert.ok(byId.storm_season.breezeGain > early.breezeGain);
  assert.ok(byId.late_monsoon.breezeGain > early.breezeGain);
  assert.ok(byId.monsoon.pianoBgmGain < early.pianoBgmGain && byId.monsoon.humGain < early.humGain);

  // Night crickets and the softer night piano/breeze follow the season too.
  const night = { clockMin: 23 * 60, weather: 'SUNNY', stress: 20 };
  const nEarly = mixProfile({ ...night, season: 'early_dry' });
  const nMonsoon = mixProfile({ ...night, season: 'monsoon' });
  const nHeat = mixProfile({ ...night, season: 'heat_wave' });
  assert.equal(nEarly.cricketGain, 0.3);
  assert.equal(nEarly.breezeGain, 0.072);
  assert.equal(nEarly.pianoBgmGain, 0.15);
  assert.equal(nMonsoon.cricketGain, r4(0.3 * SEASON_MIX.monsoon.cricket));
  assert.equal(nHeat.cricketGain, r4(0.3 * SEASON_MIX.heat_wave.cricket));
  assert.ok(nMonsoon.cricketGain > nEarly.cricketGain && nEarly.cricketGain > nHeat.cricketGain, 'monsoon > early > heat wave crickets');
  assert.equal(nMonsoon.breezeGain, r4(0.1 * 0.72 * SEASON_MIX.monsoon.breeze));
  assert.equal(nHeat.breezeGain, r4(0.1 * 0.72 * SEASON_MIX.heat_wave.breeze));
  assert.ok(nMonsoon.breezeGain > nEarly.breezeGain && nHeat.breezeGain < nEarly.breezeGain);
  assert.equal(nMonsoon.pianoBgmGain, r3(0.15 * SEASON_MIX.monsoon.piano));
  assert.ok(nMonsoon.pianoBgmGain < nEarly.pianoBgmGain && nHeat.pianoBgmGain < nMonsoon.pianoBgmGain);

  // Every season keeps the beds alive (nothing is zeroed) and weather beds are identical in a storm.
  for (const id of Object.keys(SEASON_MIX)) {
    const p = byId[id];
    assert.ok(p.pianoBgmGain > 0.15, `${id} piano loop stays audible (${p.pianoBgmGain})`);
    assert.ok(p.pianoGain > 0.03, `${id} procedural piano stays audible`);
    assert.ok(p.humGain > 0.015, `${id} hum stays audible`);
    assert.ok(p.breezeGain > 0.05, `${id} breeze stays audible`);
    const storm = mixProfile({ clockMin: 12 * 60, weather: 'STORM', stress: 20, season: id, rainLevel: 0.6 });
    const stormEarly = mixProfile({ clockMin: 12 * 60, weather: 'STORM', stress: 20, season: 'early_dry', rainLevel: 0.6 });
    assert.deepEqual(
      { rainGain: storm.rainGain, windGain: storm.windGain, roofGain: storm.roofGain, thunder: storm.thunder, gust: storm.gust, sfx: storm.sfx, rainLevel: storm.rainLevel, rainTone: storm.rainTone },
      { rainGain: stormEarly.rainGain, windGain: stormEarly.windGain, roofGain: stormEarly.roofGain, thunder: stormEarly.thunder, gust: stormEarly.gust, sfx: stormEarly.sfx, rainLevel: stormEarly.rainLevel, rainTone: stormEarly.rainTone },
      `${id}: storm rain/wind/roof/thunder/gust/sfx are not touched by season`,
    );
    assert.ok(storm.pianoBgmGain < stormEarly.pianoBgmGain || SEASON_MIX[id].piano === 1, `${id}: storm piano still follows season`);
  }
});

test('S68: blackout ducks hum + piano loop + procedural piano gently and leaves weather beds alone', () => {
  const noon = { clockMin: 12 * 60, weather: 'SUNNY', stress: 20, season: 'early_dry' };
  const on = mixProfile({ ...noon, blackout: false });
  const out = mixProfile({ ...noon, blackout: true });
  assert.equal(out.blackout, true);
  assert.equal(out.power, 'out');
  assert.notEqual(out.key, on.key);
  assert.match(out.key, /\|early_dry\|bo$/);
  assert.equal(out.pianoOn, true, 'piano loop still runs on battery, just quieter');
  approx(out.humGain, on.humGain * BLACKOUT_MIX.hum, 1e-12, 'hum × blackout');
  approx(out.humGain, 0.0055, 1e-12, 'day hum 0.022 -> 0.0055');
  assert.equal(out.pianoBgmGain, r3(on.pianoBgmGain * BLACKOUT_MIX.pianoBgm));
  assert.equal(out.pianoBgmGain, 0.105);
  approx(out.pianoGain, on.pianoGain * BLACKOUT_MIX.piano, 1e-12, 'piano × blackout');
  assert.ok(out.humGain > 0.004 && out.pianoBgmGain > 0.1 && out.pianoGain > 0.03, 'blackout never silences the ambience or piano');
  assert.equal(out.breezeGain, on.breezeGain, 'outdoor breeze is not an electrical appliance');
  assert.equal(out.cricketGain, on.cricketGain);
  assert.deepEqual(out.nature, on.nature, 'bird/owl cadence unchanged by power');
  assert.deepEqual(out.sfx, on.sfx);
  assert.equal(out.rainGain, on.rainGain);
  assert.equal(out.windGain, on.windGain);

  // Night blackout: quieter hum still present, softer loop still audible; crickets keep singing.
  const night = { clockMin: 23 * 60, weather: 'SUNNY', stress: 20, season: 'early_dry' };
  const nOn = mixProfile({ ...night, blackout: false });
  const nOut = mixProfile({ ...night, blackout: true });
  approx(nOut.humGain, 0.015 * BLACKOUT_MIX.hum, 1e-12);
  assert.equal(nOut.pianoBgmGain, r3(0.15 * BLACKOUT_MIX.pianoBgm));
  approx(nOut.pianoGain, PIANO_VOICINGS.night.gain * BLACKOUT_MIX.piano, 1e-12);
  assert.equal(nOut.cricketGain, nOn.cricketGain);
  assert.equal(nOut.cricketGain, 0.3);
  assert.ok(nOut.humGain > 0.003 && nOut.pianoBgmGain > 0.07);

  // Season × blackout multiply; storm weather beds are untouched by the blackout.
  const heatOn = mixProfile({ ...noon, season: 'heat_wave', blackout: false });
  const heatOut = mixProfile({ ...noon, season: 'heat_wave', blackout: true });
  assert.equal(heatOut.pianoBgmGain, r3(heatOn.pianoBgmGain * BLACKOUT_MIX.pianoBgm));
  approx(heatOut.humGain, heatOn.humGain * BLACKOUT_MIX.hum, 1e-12);
  approx(heatOut.pianoGain, heatOn.pianoGain * BLACKOUT_MIX.piano, 1e-12);
  assert.equal(heatOut.breezeGain, heatOn.breezeGain);
  const storm = { clockMin: 12 * 60, weather: 'STORM', stress: 20, season: 'monsoon', rainLevel: 0.6 };
  const sOn = mixProfile({ ...storm, blackout: false });
  const sOut = mixProfile({ ...storm, blackout: true });
  assert.deepEqual(
    { rainGain: sOut.rainGain, windGain: sOut.windGain, roofGain: sOut.roofGain, thunder: sOut.thunder, gust: sOut.gust, sfx: sOut.sfx, rainLevel: sOut.rainLevel, rainTone: sOut.rainTone, breezeGain: sOut.breezeGain },
    { rainGain: sOn.rainGain, windGain: sOn.windGain, roofGain: sOn.roofGain, thunder: sOn.thunder, gust: sOn.gust, sfx: sOn.sfx, rainLevel: sOn.rainLevel, rainTone: sOn.rainTone, breezeGain: sOn.breezeGain },
    'storm rain/wind/roof/thunder/gust/sfx/breeze are not touched by blackout',
  );
  assert.ok(sOut.pianoBgmGain < sOn.pianoBgmGain && sOut.humGain < sOn.humGain);

  // Reduce-motion still wins: every looping bed is zero even during a blackout.
  const rm = mixProfile({ ...noon, blackout: true, reduceMotion: true });
  assert.equal(rm.humGain, 0);
  assert.equal(rm.pianoBgmGain, 0);
  assert.equal(rm.pianoOn, false);
  assert.equal(rm.rainGain, 0);
  assert.equal(rm.windGain, 0);
  assert.equal(rm.breezeGain, 0);
  assert.equal(rm.blackout, true);
  assert.equal(rm.power, 'out');
});

test('S68: natureGains applies the season row to breeze/crickets only and is neutral for legacy profiles', () => {
  const legacy = { sky: 'clear', period: 'day', reduceMotion: false };
  assert.deepEqual(natureGains(legacy, 1), { breezeGain: 0.1, roofGain: 0, cricketGain: 0 });
  assert.deepEqual(natureGains({ ...legacy, season: 'unknown' }, 1), natureGains(legacy, 1));
  assert.deepEqual(natureGains({ ...legacy, season: 'early_dry' }, 1), natureGains(legacy, 1));
  assert.deepEqual(natureGains({ ...legacy, season: 'heat_wave' }, 1), { breezeGain: 0.072, roofGain: 0, cricketGain: 0 });
  assert.deepEqual(natureGains({ ...legacy, season: 'monsoon' }, 1), { breezeGain: 0.112, roofGain: 0, cricketGain: 0 });
  assert.deepEqual(natureGains({ sky: 'clear', period: 'night', season: 'monsoon' }, 1), { breezeGain: 0.0806, roofGain: 0, cricketGain: 0.33 });
  assert.deepEqual(natureGains({ sky: 'clear', period: 'night', season: 'heat_wave' }, 1), { breezeGain: 0.0518, roofGain: 0, cricketGain: 0.165 });
  assert.deepEqual(natureGains({ sky: 'heavy', period: 'day', season: 'heat_wave' }, 0.5), { breezeGain: 0.0468, roofGain: 0.17, cricketGain: 0 });
  assert.deepEqual(natureGains({ ...legacy, season: 'monsoon', nature: false }, 1), { breezeGain: 0, roofGain: 0, cricketGain: 0 });
  assert.deepEqual(natureGains({ ...legacy, season: 'monsoon', reduceMotion: true }, 1), { breezeGain: 0, roofGain: 0, cricketGain: 0 });
  // The profile produced by mixProfile carries the normalized season, so the bed gains agree.
  const p = mixProfile({ clockMin: 23 * 60, weather: 'SUNNY', season: 'late_monsoon' });
  assert.equal(p.cricketGain, natureGains(p, 1).cricketGain);
  assert.equal(p.breezeGain, natureGains(p, 1).breezeGain);
  assert.equal(p.cricketGain, 0.324);
});

test('S68: mixProfile is pure and accepts frozen options', () => {
  const opts = Object.freeze({ clockMin: 23 * 60, weather: 'CLOUDY', stress: 45, season: 'monsoon', blackout: true, rainLevel: 0 });
  const a = mixProfile(opts);
  const b = mixProfile(opts);
  assert.deepEqual(a, b);
  assert.equal(opts.season, 'monsoon');
  assert.equal(opts.blackout, true);
  assert.ok(Object.values(a).every((v) => typeof v === 'object' || typeof v === 'boolean' || typeof v === 'string' || Number.isFinite(v)));
});
