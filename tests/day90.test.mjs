// tests/day90.test.mjs — S28: Day-90 result when the run survives 90 days but does not meet
// every victory criterion. The run must never continue in silence: it gets one system/day90
// event with the shortfall (runway / containers / hp), stays playable, and victory still fires
// on a later tick once the gap closes. Endless mode and pre-Day-90 ticks stay silent.

import test from 'node:test';
import assert from 'node:assert/strict';
import { loadSeed } from '../src/seed.js';
import { createInitialState, hydrateState } from '../src/state.js';
import { stepMinute, day90Shortfall } from '../src/simulation.js';
import { computeRunwayDays } from '../src/ops.js';
import { hasKey, setLang, t } from '../src/i18n.js';

const seed = await loadSeed();
const C = seed.constants;
const THRESHOLD = C.victoryDay * 1440;
const day90Event = (events) => events.find((e) => e.type === 'system' && e.code === 'day90');
const victoryEvent = (events) => events.find((e) => e.type === 'system' && e.code === 'victory');

/** State one minute before the Day-90 threshold with a chosen food runway and healthy defaults. */
function atDay90({ runwayDays, container = 'OK', clockMin = THRESHOLD - 1 } = {}) {
  const s = createInitialState(seed, { clockMin });
  s.food.kcalDry = Math.round(s.food.dailyBurnKcal * runwayDays);
  s.food.kcalFresh = 0;
  s.food.spoilageRate = 0;
  s.operator.hp = 80;
  s.operator.stress = 20;
  for (const k of Object.keys(s.ops.containers)) s.ops.containers[k].status = k === 'VISION' ? 'ACTIVE' : 'OK';
  if (container !== 'OK') s.ops.containers.DB.status = container;
  return s;
}

test('day90: surviving 90 days with low runway fires one day90 event (not victory) with the measured RUNWAY gap, then stays playable', () => {
  const s = atDay90({ runwayDays: 12 });
  assert.equal(s.day90Seen, false);
  const ev = stepMinute(s, seed);
  assert.equal(s.status, 'playing', 'run stays playable');
  assert.equal(s.clockMin, THRESHOLD);
  const e = day90Event(ev);
  assert.ok(e, 'day90 system event fired');
  assert.equal(s.day90Seen, true);
  assert.deepEqual(e.shortfall.reasons, ['runway']);
  assert.equal(e.shortfall.minRunway, C.victoryMinRunwayDays);
  assert.ok(e.shortfall.runway > 9 && e.shortfall.runway < 15, `measured runway ${e.shortfall.runway}`);
  assert.equal(victoryEvent(ev), undefined);

  // Next ticks never repeat the event (flag persisted in state).
  for (let i = 0; i < 5; i++) assert.equal(day90Event(stepMinute(s, seed)), undefined);
  assert.equal(s.status, 'playing');
});

test('day90: fixing the runway after the Day-90 notice makes the normal victory fire on the next tick', () => {
  const s = atDay90({ runwayDays: 12 });
  stepMinute(s, seed);
  assert.equal(s.status, 'playing');
  assert.equal(s.day90Seen, true);
  s.food.kcalDry = Math.round(s.food.dailyBurnKcal * (C.victoryMinRunwayDays + 5));
  const ev = stepMinute(s, seed);
  assert.ok(victoryEvent(ev), 'victory event');
  assert.equal(s.status, 'victory');
  assert.equal(s.stats.victories, 1);
  assert.equal(day90Event(ev), undefined);
});

test('day90: a container that is DOWN blocks victory — the notice names it and reads containers as the gap', () => {
  const s = atDay90({ runwayDays: 45, container: 'DOWN' });
  assert.equal(s.ops.containers.DB.status, 'DOWN');
  const ev = stepMinute(s, seed);
  const e = day90Event(ev);
  assert.ok(e, 'day90 event fired');
  assert.equal(s.status, 'playing');
  assert.deepEqual(e.shortfall.reasons, ['containers']);
  assert.ok(e.shortfall.containers.some((c) => c.name === 'DB' && c.status === 'DOWN'), JSON.stringify(e.shortfall.containers));
  assert.equal(victoryEvent(ev), undefined);

  s.ops.containers.DB.status = 'OK';
  const ev2 = stepMinute(s, seed);
  assert.ok(victoryEvent(ev2), 'victory once the container is healthy again');
  assert.equal(s.status, 'victory');
});

test('day90: a run with runway >= 30, healthy containers and HP > 0 still wins immediately (no day90 notice)', () => {
  const s = atDay90({ runwayDays: 45 });
  assert.equal(day90Shortfall(s, seed), null);
  const ev = stepMinute(s, seed);
  assert.ok(victoryEvent(ev));
  assert.equal(day90Event(ev), undefined);
  assert.equal(s.status, 'victory');
  assert.equal(s.day90Seen, false);
});

test('day90: no notice before the threshold and none in Endless mode', () => {
  const before = atDay90({ runwayDays: 12, clockMin: THRESHOLD - 2 });
  const ev0 = stepMinute(before, seed);
  assert.equal(day90Event(ev0), undefined);
  assert.equal(before.day90Seen, false);

  const endless = atDay90({ runwayDays: 12 });
  endless.endless = true;
  const ev1 = stepMinute(endless, seed);
  assert.equal(day90Event(ev1), undefined);
  assert.equal(victoryEvent(ev1), undefined);
  assert.equal(endless.status, 'playing');
  assert.equal(endless.day90Seen, false);
});

test('day90: legacy saves get day90Seen = false (so a run already on Day 91 shows the notice once); invalid values are repaired', () => {
  const fresh = createInitialState(seed);
  assert.equal(fresh.day90Seen, false);
  const old = JSON.parse(JSON.stringify(fresh));
  delete old.day90Seen;
  const repaired = hydrateState(old, seed);
  assert.equal(repaired.day90Seen, false);
  const junk = JSON.parse(JSON.stringify(fresh));
  junk.day90Seen = 'yes';
  assert.equal(hydrateState(junk, seed).day90Seen, false);
  const kept = JSON.parse(JSON.stringify(fresh));
  kept.day90Seen = true;
  assert.equal(hydrateState(kept, seed).day90Seen, true);
});

test('day90: runway shortfall matches computeRunwayDays and the modal strings exist in TH and EN', () => {
  const s = atDay90({ runwayDays: 12 });
  const gap = day90Shortfall(s, seed);
  assert.ok(gap);
  assert.ok(Math.abs(gap.runway - Math.round(computeRunwayDays(s) * 10) / 10) < 0.11);

  const keys = ['modal.day90.kicker', 'modal.day90.title', 'modal.day90.desc', 'modal.day90.hint', 'modal.day90.missing.runway', 'modal.day90.missing.containers', 'modal.day90.missing.hp', 'modal.btn.keepPlaying'];
  for (const k of keys) {
    assert.ok(hasKey(k), `missing key ${k}`);
    setLang('th');
    const th = t(k, { cur: '12.0', min: 30, list: 'DB DOWN', hp: 80 });
    setLang('en');
    const en = t(k, { cur: '12.0', min: 30, list: 'DB DOWN', hp: 80 });
    assert.ok(th.length > 0 && en.length > 0 && th !== k && en !== k, `${k} translated`);
    assert.notEqual(th, en, `${k} differs TH vs EN`);
  }
  setLang('th');
  assert.ok(t('modal.day90.missing.runway', { cur: '12.0', min: 30 }).includes('12.0'));
  assert.ok(t('modal.day90.missing.containers', { list: 'DB DOWN' }).includes('DB DOWN'));
});
