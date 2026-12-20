// tests/s15c.test.mjs — S15c camera & night: deterministic CAM-01 event engine, ticker, night eggs, floodlights.

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CAM_EVENT_DEFS,
  NIGHT_EGGS,
  camSchedule,
  camEventAt,
  camTicker,
  nightEggAt,
  floodlit,
  cameraLive,
} from '../src/camera.js';
import { hasKey, setLang, t } from '../src/i18n.js';

const SEED = 0x50c0a1;

test('s15c: camSchedule is deterministic per (seed, day), sorted, and always has the four core kinds', () => {
  const a = camSchedule(SEED, 1);
  const b = camSchedule(SEED, 1);
  assert.deepEqual(a, b, 'same seed + day → identical schedule');
  const kinds = a.map((e) => e.kind);
  for (const core of CAM_EVENT_DEFS) {
    if (core.kind === 'intruder') continue; // intruder is night-gated by the hash roll (see next test)
    assert.ok(kinds.includes(core.kind), `day 1 has ${core.kind}`);
  }
  // Intruder is always in the table on its nights (every 4th day), never more than once per night.
  const d4 = camSchedule(SEED, 4).filter((e) => e.kind === 'intruder');
  assert.equal(d4.length, 1);
  assert.equal(new Set(a.map((e) => e.id)).size, a.length, 'ids unique');
  for (let i = 1; i < a.length; i++) assert.ok(a[i].startMin >= a[i - 1].startMin, 'sorted by start');
  for (const e of a) {
    assert.ok(e.startMin >= 0 && e.endMin <= 1440, `inside the day (${e.kind} ${e.startMin}-${e.endMin})`);
    assert.equal(e.endMin - e.startMin, e.durMin);
    assert.equal(e.id, `${e.kind}:${e.day}:${e.startMin}`);
  }
  // The schedule actually depends on the run seed (jitter) and on the day.
  const schedules = [SEED, SEED + 1, SEED + 2, SEED + 3].map((s) => JSON.stringify(camSchedule(s, 2).map((e) => [e.kind, e.startMin])));
  assert.ok(new Set(schedules).size > 1, 'different world seeds jitter the schedule');
  assert.notDeepEqual(
    camSchedule(SEED, 2).map((e) => `${e.kind}@${e.startMin}`),
    camSchedule(SEED, 3).map((e) => `${e.kind}@${e.startMin}`),
    'consecutive days differ'
  );
  // Garbage input still yields a valid day-1 schedule.
  assert.equal(camSchedule(SEED, 0).length, camSchedule(SEED, 1).length);
  assert.equal(camSchedule(SEED, -5).length, camSchedule(SEED, 1).length);
});

test('s15c: intruders are night-only and rare (not every night, but recurring on every 4th day)', () => {
  let nights = 0;
  let withIntruder = 0;
  for (let d = 1; d <= 40; d++) {
    const list = camSchedule(SEED, d);
    const intr = list.filter((e) => e.kind === 'intruder');
    if (d % 4 === 0) assert.equal(intr.length, 1, `day ${d} is an intruder night`);
    for (const e of intr) {
      nights++;
      assert.ok(e.night, 'intruder flagged as night event');
      assert.ok(e.startMin >= 60 && e.startMin < 140, `intruder around 01:00–02:20 (got ${e.startMin})`);
    }
    if (intr.length) withIntruder++;
    for (const e of list) {
      if (e.kind === 'intruder') continue;
      if (e.kind === 'passerby' || e.kind === 'visitor') assert.equal(e.night, false);
    }
  }
  assert.ok(nights >= 10, `intruders recur (${nights} in 40 days)`);
  assert.ok(withIntruder < 40, 'not every night has an intruder');
});

test('s15c: camEventAt returns the live event with progress 0..1 and a stable key; quiet times return null', () => {
  // Find a day with a passerby and walk through its window.
  const sched = camSchedule(SEED, 2);
  const pass = sched.find((e) => e.kind === 'passerby' && e.startMin < 500);
  assert.ok(pass, 'morning passerby exists');
  const base = 1440; // day 2
  assert.equal(camEventAt(SEED, base + pass.startMin - 1), null, 'nothing before the start');
  const e0 = camEventAt(SEED, base + pass.startMin);
  assert.equal(e0.kind, 'passerby');
  assert.equal(e0.progress, 0);
  assert.equal(e0.key, `${pass.id}:${SEED}`);
  const mid = camEventAt(SEED, base + pass.startMin + Math.floor(pass.durMin / 2));
  assert.equal(mid.kind, 'passerby');
  assert.ok(mid.progress > 0.4 && mid.progress < 0.6, `mid progress ≈ 0.5 (${mid.progress})`);
  assert.equal(mid.key, e0.key, 'key is stable through the whole event');
  const late = camEventAt(SEED, base + pass.endMin - 1);
  assert.ok(late.progress > 0.9 && late.progress < 1);
  assert.equal(camEventAt(SEED, base + pass.endMin), null, 'event ends at endMin');
  // 03:00 has no core event (intruder is around 01:00–02:20)
  assert.equal(camEventAt(SEED, base + 180), null);
  // Invalid clocks never throw.
  assert.equal(camEventAt(SEED, -10), null);
  assert.equal(camEventAt(SEED, NaN), null);
});

test('s15c: sampling every game minute across 4 days surfaces all four event kinds', () => {
  const seen = new Map();
  for (let m = 0; m < 4 * 1440; m++) {
    const ev = camEventAt(SEED, m);
    if (ev && !seen.has(ev.kind)) seen.set(ev.kind, ev.id);
  }
  for (const k of ['passerby', 'visitor', 'observer', 'intruder']) assert.ok(seen.has(k), `saw ${k}`);
  // progress is always inside [0,1]
  for (let m = 0; m < 1440; m += 7) {
    const ev = camEventAt(SEED, m);
    if (ev) assert.ok(ev.progress >= 0 && ev.progress <= 1);
  }
});

test('s15c: camTicker lists only finished events, newest first, capped and deterministic', () => {
  const clock = 3 * 1440 + 23 * 60 + 59; // Day 4 23:59
  const full = camTicker(SEED, clock, 4);
  assert.equal(full.length, 4);
  assert.deepEqual(camTicker(SEED, clock, 4), full, 'deterministic');
  for (let i = 0; i < full.length; i++) {
    assert.ok(full[i].endAbs <= clock, 'only finished events');
    if (i > 0) assert.ok(full[i].endAbs <= full[i - 1].endAbs, 'newest first');
    assert.ok(['passerby', 'visitor', 'observer', 'intruder'].includes(full[i].kind));
    assert.ok(Number.isFinite(full[i].startAbs));
  }
  assert.equal(camTicker(SEED, clock, 2).length, 2, 'count cap honoured');
  // Just after midnight the ticker still looks back at yesterday.
  const early = camTicker(SEED, 2 * 1440 + 5, 4);
  assert.ok(early.length >= 1, 'ticker is not empty at 00:05');
  for (const e of early) assert.ok(e.day <= 2);
  // At the very start of the run there is nothing yet.
  assert.deepEqual(camTicker(SEED, 0, 4), []);
  // The live event itself is NOT in the ticker (it is shown separately as LIVE).
  const sched = camSchedule(SEED, 2);
  const vis = sched.find((e) => e.kind === 'visitor' && e.startMin < 800);
  const during = camTicker(SEED, 1440 + vis.startMin + 1, 8);
  assert.ok(!during.some((e) => e.id === vis.id), 'ongoing event is not listed as finished');
});

test('s15c: nightEggAt yields one rare egg per matching night, only 00:00–04:00, deterministic', () => {
  const found = { eyes: [], lamp: [], figure: [] };
  for (let d = 1; d <= 30; d++) {
    for (let m = 0; m < 300; m++) {
      const clock = (d - 1) * 1440 + m;
      const egg = nightEggAt(SEED, clock);
      if (!egg) continue;
      if (!found[egg.kind].includes(d)) found[egg.kind].push(d);
      const def = NIGHT_EGGS.find((e) => e.kind === egg.kind);
      assert.ok(m >= def.from && m < def.to, `${egg.kind} minute ${m} inside its window`);
      assert.equal(d % def.mod, def.rem, `${egg.kind} only on night % ${def.mod} === ${def.rem}`);
      assert.ok(egg.x > 0 && egg.x < 1 && egg.y > 0 && egg.y < 1, 'normalised scene coords');
      assert.ok(egg.phase >= 0 && egg.phase <= 1);
      assert.equal(egg.key, `${egg.kind}:${d}`);
      assert.deepEqual(nightEggAt(SEED, clock), egg, 'deterministic');
    }
  }
  for (const k of ['eyes', 'lamp', 'figure']) {
    assert.ok(found[k].length >= 2, `${k} recurs across nights (${found[k].join(',')})`);
    assert.ok(found[k].length <= 10, `${k} stays rare (${found[k].length} of 30 nights)`);
  }
  // Never in daylight hours (04:00 → 24:00).
  for (let m = 240; m < 1440; m += 3) assert.equal(nightEggAt(SEED, m), null, `no egg at minute ${m}`);
  assert.equal(nightEggAt(SEED, -1), null);
  assert.equal(nightEggAt(SEED, 'nope'), null);
});

test('s15c: floodlit / cameraLive follow the real LIGHTS + CAMERAS relays and the inverter blackout', () => {
  const mk = (lights, cameras, blackout = false) => ({
    energy: {
      relays: { LIGHTS: { on: lights }, CAMERAS: { on: cameras } },
      inverter: { blackout },
    },
  });
  assert.equal(floodlit(mk(true, false)), true);
  assert.equal(floodlit(mk(false, true)), false);
  assert.equal(floodlit(mk(true, true, true)), false, 'blackout kills the floodlights');
  assert.equal(cameraLive(mk(false, true)), true);
  assert.equal(cameraLive(mk(true, false)), false);
  assert.equal(cameraLive(mk(true, true, true)), false, 'blackout kills the camera feed');
  // Defensive: missing shapes never throw.
  assert.equal(floodlit(null), false);
  assert.equal(cameraLive({}), false);
  assert.equal(floodlit({ energy: {} }), false);
});

test('s15c: i18n keys for camera events, ticker and intruder toast exist in TH and EN', () => {
  const keys = [
    'war.cam.log',
    'war.cam.ticker.empty',
    'war.cam.ticker.live',
    'war.cam.intruder.toast',
    ...['passerby', 'visitor', 'observer', 'intruder'].map((k) => `war.cam.event.${k}`),
  ];
  for (const k of keys) {
    assert.ok(hasKey(k), `missing ${k}`);
    setLang('th');
    const th = t(k);
    setLang('en');
    const en = t(k);
    assert.ok(th && en && th !== k && en !== k, `${k} translated`);
    if (k.startsWith('war.cam.event.')) assert.notEqual(th, en, `${k} differs TH vs EN`);
  }
  setLang('th');
});
