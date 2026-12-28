// tests/s71Timing.test.mjs — S71b: why a visit / knock came late or was cancelled.
// Pure read-only views over the existing schedule timing fields (weatherShift, personaShiftMin,
// baseStartMin). No save field, no balance change.
import test from 'node:test';
import assert from 'node:assert/strict';
import { visitorTiming, knockTiming, cancelledVisits, cancelledKnocks } from '../src/outcomes.js';
import { camSchedule } from '../src/camera.js';
import { homeSchedule } from '../src/homeEvents.js';
import { tIn } from '../src/i18n.js';

const evState = (ws, event) => ({ meta: { worldSeed: ws }, visitors: { event }, home: { event: null } });
const hState = (ws, event) => ({ meta: { worldSeed: ws }, visitors: { event: null }, home: { event } });

test('s71b: visitorTiming reports the heavy-rain delay + persona habit from the live schedule row', () => {
  // seed 1, day 3: base 757, fah habit +35 → 792, heavy rain +45 → 837
  const s = evState(1, { id: 'visitor:3:837', day: 3, startMin: 837, rare: false });
  const before = JSON.stringify(s);
  const r = visitorTiming(s);
  assert.equal(JSON.stringify(s), before, 'read-only');
  assert.deepEqual(r, {
    delayed: true,
    delayMin: 45,
    weatherShift: 'heavy_rain',
    personaShiftMin: 35,
    baseStartMin: 757,
    startMin: 837,
    visitorId: 'fah',
    rare: false,
  });
});

test('s71b: visitorTiming reports a persona-only shift (no rain delay)', () => {
  // seed 1, day 1: base 751, somsak habit -10 → 741, no rain
  const r = visitorTiming(evState(1, { id: 'visitor:1:741', day: 1, startMin: 741, rare: false }));
  assert.equal(r.delayMin, 0);
  assert.equal(r.delayed, false);
  assert.equal(r.personaShiftMin, -10);
  assert.equal(r.baseStartMin, 751);
  assert.equal(r.weatherShift, null);
});

test('s71b: visitorTiming returns null for a staged event that is not in the schedule', () => {
  assert.equal(visitorTiming(evState(1, { id: 'visitor:1:999', day: 1, startMin: 999, rare: false })), null);
  assert.equal(visitorTiming(evState(1, null)), null);
  assert.equal(visitorTiming(null), null);
});

test('s71b: knockTiming reports the heavy-rain delay for the active knock (id carries startMin)', () => {
  // seed 1, day 5: knock base 70 → heavy rain +45 → 115
  const s = hState(1, { id: 'knock:5:115', kind: 'knock', day: 5 });
  const before = JSON.stringify(s);
  const r = knockTiming(s);
  assert.equal(JSON.stringify(s), before, 'read-only');
  assert.deepEqual(r, { delayed: true, delayMin: 45, weatherShift: 'heavy_rain', baseStartMin: 70, startMin: 115 });
  // not a knock / not in the schedule
  assert.equal(knockTiming(hState(1, { id: 'leak:5:70', kind: 'leak', day: 5 })), null);
  assert.equal(knockTiming(hState(1, { id: 'knock:5:999', kind: 'knock', day: 5 })), null);
});

test('s71b: cancelledVisits lists weather-cancelled visitor windows that already passed (never overlaps the live schedule)', () => {
  const clock = 10 * 1440;
  const list = cancelledVisits(4, clock, 5, 9);
  assert.ok(list.length >= 1, 'seed 4 has a cancelled visit within 9 days');
  for (const c of list) {
    assert.ok(c.reason === 'storm' || c.reason === 'heavy_rain', `reason ${c.reason}`);
    assert.ok(c.endAbs <= clock, 'window already ended');
    assert.ok(Number.isFinite(c.baseStartMin) && Number.isFinite(c.endMin));
    // the live schedule indeed has no visitor on that day anymore
    const live = camSchedule(4, c.day).filter((e) => e.kind === 'visitor');
    assert.ok(!live.some((l) => !!l.rare === !!c.rare), `day ${c.day} live ${c.rare ? 'rare' : 'regular'} visitor cancelled`);
    // and the neutral schedule does have the window
    const base = camSchedule(4, c.day, { weather: false, persona: false }).filter((e) => e.kind === 'visitor');
    assert.ok(base.some((b) => b.startMin === c.baseStartMin), 'base window exists');
  }
  assert.deepEqual(cancelledVisits(4, clock, 5, 9), list, 'deterministic');
  assert.equal(cancelledVisits(1, clock, 5, 9).length, 0, 'seed 1 has no cancelled visit in days 2..10');
});

test('s71b: cancelledKnocks lists weather-cancelled knock nights, never those in the live schedule', () => {
  const clock = 10 * 1440;
  const list = cancelledKnocks(8, clock, 3, 9);
  assert.ok(list.length >= 1, 'seed 8 has a cancelled knock');
  for (const c of list) {
    assert.ok(c.reason === 'storm' || c.reason === 'heavy_rain');
    assert.ok(c.startAbs <= clock);
    const live = homeSchedule(8, c.day).filter((r) => r.kind === 'knock');
    assert.ok(!live.some((l) => l.startMin === c.baseStartMin));
    const base = homeSchedule(8, c.day, { weather: false }).filter((r) => r.kind === 'knock');
    assert.ok(base.some((b) => b.startMin === c.baseStartMin));
  }
  assert.deepEqual(cancelledKnocks(8, clock, 3, 9), list, 'deterministic');
});

test('s71b: timing copy exists in Thai and English with the used params', () => {
  for (const k of [
    'timing.label',
    'visitor.timing.delay',
    'visitor.timing.persona',
    'home.timing.delay',
    'war.cam.ticker.delayed',
    'war.cam.ticker.cancelled',
    'war.cam.ticker.cancelledHeavy',
    'home.knock.cancelled.storm',
    'home.knock.cancelled.heavy_rain',
  ]) {
    for (const l of ['th', 'en']) {
      const s = tIn(l, k, { m: 45, d: '-10', base: '12:37' });
      assert.ok(typeof s === 'string' && s.length > 2 && s !== k, `${l} ${k}`);
    }
  }
  assert.match(tIn('th', 'visitor.timing.delay', { m: 45, base: '12:37' }), /\+45/);
  assert.match(tIn('th', 'home.timing.delay', { m: 45, base: '01:10' }), /\+45/);
  assert.match(tIn('en', 'war.cam.ticker.cancelled'), /storm/i);
});
