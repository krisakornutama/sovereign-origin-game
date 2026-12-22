// tests/s17b.test.mjs — S17b watering feel: waterPlot feedback event (numbers unchanged) + pour cue + i18n.

import test from 'node:test';
import assert from 'node:assert/strict';
import { loadSeed } from '../src/seed.js';
import { createInitialState } from '../src/state.js';
import { waterPlot } from '../src/simulation.js';
import { AudioEngine, MOODED_SFX } from '../src/audio.js';
import { setLang, t, hasKey } from '../src/i18n.js';

const seed = await loadSeed();
const mkState = () => createInitialState(seed, { seedInt: 0x517b01 });
const growingPlot = (state, moisture = 50) => {
  const p = state.farm.plots.find((x) => x.status === 'growing' && !x.dead) || state.farm.plots[0];
  p.status = 'growing';
  p.dead = false;
  p.moisture = moisture;
  return p;
};

test('s17b: waterPlot keeps its numbers and returns exactly one water event with before → after', () => {
  const st = mkState();
  const p = growingPlot(st, 50);
  const tank0 = st.farm.water.tankL;
  const stam0 = st.operator.stamina;
  const ev = waterPlot(st, seed, p.id);
  assert.equal(ev.length, 1);
  assert.deepEqual(ev[0], { type: 'water', plotId: p.id, moistureBefore: 50, moistureAfter: 62, liters: 6 });
  assert.equal(p.moisture, 62);
  assert.equal(st.farm.water.tankL, tank0 - 6);
  assert.equal(st.operator.stamina, stam0 - 1);
  // cap at 84: 76 → 84, before/after reported honestly
  p.moisture = 76;
  const ev2 = waterPlot(st, seed, p.id);
  assert.equal(p.moisture, 84);
  assert.equal(ev2[0].moistureBefore, 76);
  assert.equal(ev2[0].moistureAfter, 84);
  assert.equal(ev2[0].liters, 6);
});

test('s17b: no water event (and no state change) when the bed is wet enough, the tank is dry or the bed is not growing', () => {
  const st = mkState();
  const p = growingPlot(st, 80);
  const tank0 = st.farm.water.tankL;
  let ev = waterPlot(st, seed, p.id);
  assert.deepEqual(ev, [{ type: 'toast', code: 'water_full' }]);
  assert.equal(p.moisture, 80);
  assert.equal(st.farm.water.tankL, tank0);

  p.moisture = 50;
  st.farm.water.tankL = 5;
  ev = waterPlot(st, seed, p.id);
  assert.deepEqual(ev, [{ type: 'toast', code: 'water_no_water' }]);
  assert.equal(p.moisture, 50);
  assert.equal(st.farm.water.tankL, 5);

  st.farm.water.tankL = 400;
  p.status = 'ready';
  ev = waterPlot(st, seed, p.id);
  assert.deepEqual(ev, []);
  assert.equal(st.farm.water.tankL, 400);

  assert.deepEqual(waterPlot(st, seed, 'missing-bed'), []);
});

test('s17b: pour cue is headless-safe and the mooded-SFX list is unchanged', () => {
  const a = new AudioEngine();
  assert.doesNotThrow(() => a.play('pour'));
  assert.equal(a.ctx, null, 'no AudioContext in Node');
  assert.deepEqual(a.history.map((h) => h.name), ['pour']);
  assert.deepEqual(MOODED_SFX, ['click', 'relay', 'info', 'warn', 'jobDone', 'levelup', 'backup', 'backupArpeggio', 'fanfare']);
});

test('s17b: watering aria label exists in TH and EN', () => {
  assert.ok(hasKey('farm.waterAria'));
  setLang('th');
  const th = t('farm.waterAria', { name: 'Bed A' });
  setLang('en');
  const en = t('farm.waterAria', { name: 'Bed A' });
  setLang('th');
  assert.notEqual(th, en);
  assert.ok(th.includes('Bed A') && en.includes('Bed A'));
});
