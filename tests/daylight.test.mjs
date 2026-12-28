// tests/daylight.test.mjs — S69 pure daylight key: day part of the game clock, weather season of
// the current day and the interior LIGHTS relay, mirrored onto <html> by main.js and painted by
// styles/daylight.css. Pure, Node-safe, never mutates the state it reads.

import test from 'node:test';
import assert from 'node:assert/strict';
import { daylightKey } from '../src/daylight.js';
import { periodOf } from '../src/audio.js';

const st = (clockMin, lightsOn = false) => ({
  clockMin,
  energy: { relays: { LIGHTS: { on: lightsOn, watts: 40 } } },
});

test('S69: daylightKey follows the S15b day-part buckets exactly (dawn/day/dusk/night)', () => {
  assert.equal(periodOf(5 * 60), 'dawn');
  const cases = [
    [0, 'night'], [299, 'night'], [300, 'dawn'], [419, 'dawn'],
    [420, 'day'], [1019, 'day'], [1020, 'dusk'], [1169, 'dusk'],
    [1170, 'night'], [1439, 'night'], [1440 + 350, 'dawn'], [2 * 1440 + 719, 'day'],
  ];
  for (const [clockMin, part] of cases) assert.equal(daylightKey(st(clockMin)).split('|')[0], part, `clockMin ${clockMin}`);
  // The daylight buckets stay locked to periodOf — a drift here would desync the mix and the paint.
  for (let m = 0; m < 1440; m += 7) assert.equal(daylightKey(st(m)).split('|')[0], periodOf(m), `minute ${m}`);
});

test('S69: season comes from seasonForDay of the current day, lights from the LIGHTS relay', () => {
  assert.equal(daylightKey(st(12 * 60)), 'day|early_dry|off');
  assert.equal(daylightKey(st(29 * 1440 + 23 * 60)), 'night|monsoon|off', 'day 30 is monsoon');
  assert.equal(daylightKey(st(63 * 1440 + 12 * 60)), 'day|heat_wave|off', 'day 64 is heat_wave');
  assert.equal(daylightKey(st(4 * 1440 + 19 * 60, true)), 'dusk|early_dry|on');
  assert.equal(daylightKey(st(0, true)), 'night|early_dry|on');
  assert.equal(daylightKey(st(4 * 1440, true)).split('|')[2], 'on');
  assert.equal(daylightKey(st(4 * 1440, false)).split('|')[2], 'off');
});

test('S69: broken / missing state falls back to the boot default and never throws', () => {
  assert.equal(daylightKey(null), 'dawn|early_dry|off');
  assert.equal(daylightKey({}), 'dawn|early_dry|off');
  assert.equal(daylightKey({ clockMin: NaN }), 'dawn|early_dry|off', 'broken clock falls back to the 06:00 boot default');
  assert.equal(daylightKey({ clockMin: 720, energy: null }), 'day|early_dry|off');
  assert.equal(daylightKey({ clockMin: 720, energy: {} }), 'day|early_dry|off');
  assert.equal(daylightKey({ clockMin: 720, energy: { relays: { LIGHTS: null } } }), 'day|early_dry|off');
});

test('S69: daylightKey is pure — the state it reads is not mutated', () => {
  const s = st(1380, true);
  s.energy.relays.LIGHTS.watts = 44;
  const before = JSON.stringify(s);
  daylightKey(s);
  daylightKey(s);
  assert.equal(JSON.stringify(s), before);
});
