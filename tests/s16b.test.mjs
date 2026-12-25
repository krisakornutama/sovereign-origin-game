// tests/s16b.test.mjs — S16b home events: knock at the door in the dark + water leak with a repair mini-flow.
// Pure logic: deterministic schedule, choice card state machine, heavy penalties, per-minute leak drain,
// crisis freeze, timeout, save hydration and i18n / headless audio.

import test from 'node:test';
import assert from 'node:assert/strict';
import { loadSeed } from '../src/seed.js';
import { createInitialState, hydrateState } from '../src/state.js';
import {
  HOME_START_DAY,
  HOME_EVENT_DEFS,
  KNOCK_VARIANTS,
  KNOCK_OUTCOMES,
  LEAK_RATE_FULL,
  LEAK_RATE_VALVE,
  LEAK_STEP_MIN,
  LEAK_FIX_XP,
  LEAK_SKIP_XP,
  homeSchedule,
  defaultHomeState,
  hydrateHome,
  homeChoices,
  homeChoiceAvailability,
  homeChoose,
  stepHomeEvents,
  homeLeakRate,
  knockOutcome,
} from '../src/homeEvents.js';
import { setLang, t, alertText, effectListText, effectText, hasKey } from '../src/i18n.js';
import { AudioEngine } from '../src/audio.js';

const seed = await loadSeed();
const mkState = (seedInt = 0x516b01) => createInitialState(seed, { seedInt });
const findEvent = (ws, kind, fromDay = HOME_START_DAY, maxDay = 200, variant = null) => {
  for (let d = fromDay; d <= maxDay; d++) {
    const s = homeSchedule(ws, d).find((e) => e.kind === kind && (!variant || e.variant === variant));
    if (s) return s;
  }
  return null;
};

/** Start the scheduled event for (ws, kind, variant) on a fresh state at its exact start minute. */
function startEvent(ws, kind, variant = null, tweak = null) {
  const st = mkState();
  st.meta.worldSeed = ws;
  st.home = defaultHomeState();
  st.crisis.active = null;
  if (st.crisis.queue) st.crisis.queue = [];
  st.energy.inverter.blackout = false;
  if (tweak) tweak(st);
  const s = findEvent(ws, kind, HOME_START_DAY, 400, variant);
  assert.ok(s, `${kind}${variant ? `/${variant}` : ''} is scheduled for seed ${ws}`);
  st.clockMin = s.startAbs;
  const events = [];
  stepHomeEvents(st, seed, events);
  assert.ok(st.home.event && st.home.event.kind === kind, `${kind} became active`);
  return { st, ev: st.home.event, sched: s, events };
}

/** Advance the state by n minutes, calling stepHomeEvents once per minute. */
function advance(st, n, events = []) {
  for (let i = 0; i < n; i++) {
    st.clockMin += 1;
    stepHomeEvents(st, seed, events);
  }
}

test('s16b: schedule is deterministic, quiet on days 1–2, knock 00:00–02:30, leak 08:00–17:00', () => {
  const ws = 424242;
  assert.deepEqual(homeSchedule(ws, 1), []);
  assert.deepEqual(homeSchedule(ws, 2), []);
  assert.deepEqual(homeSchedule(ws, 7), homeSchedule(ws, 7), 'same seed + day → identical schedule');
  const sig = (seedInt) => JSON.stringify(Array.from({ length: 24 }, (_, i) => homeSchedule(seedInt, i + HOME_START_DAY)));
  assert.notEqual(sig(ws), sig(ws + 7919), 'different worlds get different schedules');

  for (let d = HOME_START_DAY; d <= 60; d++) {
    for (const e of homeSchedule(ws, d)) {
      if (e.kind === 'knock') {
        assert.ok(e.startMin >= 0 && e.startMin < 150, 'knock window 00:00–02:30');
        assert.ok(KNOCK_VARIANTS.includes(e.variant), 'knock has a valid variant');
        assert.equal(e.deadlineMin, HOME_EVENT_DEFS.knock.deadlineMin);
      } else {
        assert.ok(e.startMin >= 480 && e.startMin < 1020, 'leak window 08:00–17:00');
        assert.equal(e.variant, null);
        assert.equal(e.deadlineMin, HOME_EVENT_DEFS.leak.deadlineMin);
      }
      assert.equal(e.startAbs, (e.day - 1) * 1440 + e.startMin);
    }
  }
  const seen = { knock: 0, leak: 0, neighbor: 0, stranger: 0, thief: 0 };
  for (let d = HOME_START_DAY; d <= 90; d++) {
    for (const e of homeSchedule(ws, d)) {
      seen[e.kind] += 1;
      if (e.variant) seen[e.variant] += 1;
    }
  }
  assert.ok(seen.knock >= 15 && seen.leak >= 15, `both events occur regularly (knock ${seen.knock}, leak ${seen.leak})`);
  assert.ok(seen.neighbor > 0 && seen.stranger > 0 && seen.thief > 0, 'all three knock variants occur');
});

test('s16b: state.home defaults, old saves hydrate without a SAVE_VERSION bump, broken active is dropped', () => {
  const st = mkState();
  assert.deepEqual(st.home, defaultHomeState());
  const raw = JSON.parse(JSON.stringify(st));
  delete raw.home;
  assert.equal(raw.meta.saveVersion, 1);
  const h = hydrateState(raw, seed);
  assert.equal(h.meta.saveVersion, 1, 'save version stays 1');
  assert.equal(h.home.parts, 2);
  assert.equal(h.home.event, null);
  assert.deepEqual(h.home.stats, defaultHomeState().stats);
  assert.deepEqual(h.home.log, []);

  assert.equal(hydrateHome({ parts: 99 }).parts, 9);
  assert.equal(hydrateHome({ parts: -4 }).parts, 0);
  assert.equal(hydrateHome({ event: { kind: 'knock' } }).event, null, 'invalid active dropped');
  const valid = { parts: 1, event: { kind: 'knock', variant: 'thief', startClock: 100, deadlineClock: 500, step: 'decide' } };
  const hv = hydrateHome(valid);
  assert.equal(hv.event.kind, 'knock');
  assert.equal(hv.event.variant, 'thief');
  assert.equal(hv.event.deadlineClock, 130, 'knock deadline is repaired');
  assert.ok(Array.isArray(hv.event.accFx));
  const brokenLeak = hydrateHome({ event: { kind: 'leak', variant: 'pipe', startClock: 500, deadlineClock: 920, step: 'working' } });
  assert.equal(brokenLeak.event.step, 'patch', 'working leak without a timer falls back to the patch step');
});

test('s16b: knock choices — neighbor gift, stranger thanks, thief in the dark is the heavy outcome (light scares him off)', () => {
  // neighbor + open → parts +2, dry food +800, stress −4
  let { st } = startEvent(5150, 'knock', 'neighbor', (s) => { s.energy.relays.LIGHTS.on = false; });
  let res = homeChoose(st, seed, 'open');
  assert.equal(res.ok, true);
  assert.equal(res.done, true);
  assert.equal(res.sfx, 'info');
  assert.equal(res.tone, 'good');
  assert.equal(st.home.event, null);
  assert.equal(st.home.parts, 4);
  assert.equal(st.food.kcalDry, 66000 + 800);
  assert.equal(st.operator.stress, 22 - 4);
  assert.ok(res.effects.some((e) => e.k === 'parts' && e.v === 2));
  assert.ok(res.effects.some((e) => e.k === 'kcalDry' && e.v === 800));
  assert.ok(res.events.some((e) => e.type === 'alert' && e.alert.event_key.startsWith('HOME_DONE:')));
  assert.equal(st.home.log[0].choice, 'open');
  assert.equal(st.home.log[0].variant, 'neighbor');
  assert.equal(st.home.log[0].timeout, false);
  assert.equal(res.outcome, 'gift');
  assert.equal(st.home.log[0].outcome, 'gift');
  assert.equal(st.home.log[0].narrative && typeof st.home.log[0].narrative.signalKey, 'string');

  // thief + open in the dark → HP −18, stress +24, dry −8 %, parts −2
  const dark = startEvent(5151, 'knock', 'thief', (s) => { s.energy.relays.LIGHTS.on = false; });
  st = dark.st;
  assert.ok(dark.events.some((e) => e.type === 'alert' && e.alert.event_key.startsWith('HOME_START:knock')));
  assert.ok(dark.events.some((e) => e.type === 'home' && e.kind === 'start' && e.event === 'knock'));
  res = homeChoose(st, seed, 'open');
  assert.equal(res.tone, 'bad');
  assert.equal(res.sfx, 'warn');
  assert.equal(res.done, true);
  assert.equal(res.outcome, 'robbed_injured');
  assert.equal(res.entry.outcome, 'robbed_injured');
  assert.equal(st.operator.hp, 84 - 18);
  assert.equal(st.operator.stress, 22 + 24);
  assert.equal(st.home.parts, 0);
  assert.equal(st.food.kcalDry, 66000 - Math.round(66000 * 0.08));
  assert.equal(st.home.stats.robbed, 1);
  assert.ok(res.effects.some((e) => e.k === 'hp' && e.v === -18));
  assert.ok(res.effects.some((e) => e.k === 'stress' && e.v === 24));

  // thief + open with the porch LIGHTS on → he bolts: HP −5, nothing stolen
  const lit = startEvent(5151, 'knock', 'thief', (s) => { s.energy.relays.LIGHTS.on = true; });
  st = lit.st;
  res = homeChoose(st, seed, 'open');
  assert.equal(res.outcome, 'repelled_injured');
  assert.equal(st.operator.hp, 84 - 5);
  assert.equal(st.operator.stress, 22 + 10);
  assert.equal(st.home.parts, 2, 'nothing stolen when the floodlight is on');
  assert.equal(st.food.kcalDry, 66000);
  assert.equal(st.home.stats.robbed, 0);
  assert.equal(res.sfx, 'warn');

  // thief + talk → safe (stress +4 only)
  ({ st } = startEvent(5151, 'knock', 'thief'));
  res = homeChoose(st, seed, 'talk');
  assert.equal(res.outcome, 'scared');
  assert.equal(st.operator.hp, 84);
  assert.equal(st.operator.stress, 22 + 4);
  assert.equal(st.home.parts, 2);
  assert.equal(res.sfx, 'info');

  // neighbor + talk → small bundle (parts +1)
  ({ st } = startEvent(5150, 'knock', 'neighbor'));
  res = homeChoose(st, seed, 'talk');
  assert.equal(res.outcome, 'talk_gift');
  assert.equal(st.home.parts, 3);
  assert.equal(st.operator.stress, 22 + 2);

  // stranger + open → stress −6, stamina −4, +8 XP
  ({ st } = startEvent(5152, 'knock', 'stranger'));
  const stam0 = st.operator.stamina;
  const xp0 = st.operator.xp;
  res = homeChoose(st, seed, 'open');
  assert.equal(res.outcome, 'shared');
  assert.equal(res.tone, 'good');
  assert.equal(st.operator.stress, 22 - 6);
  assert.equal(st.operator.stamina, stam0 - 4);
  assert.equal(st.operator.xp, xp0 + 8);

  // invalid choices are rejected without touching state
  ({ st } = startEvent(5150, 'knock', 'neighbor'));
  const bad = homeChoose(st, seed, 'patch');
  assert.equal(bad.ok, false);
  assert.equal(bad.reason, 'invalid');
  assert.equal(bad.outcome, null, 'rejected choices carry no outcome');
  assert.equal(bad.entry, null);
  assert.ok(st.home.event);
  assert.deepEqual(homeChoices(st).map((c) => c.id), ['open', 'talk', 'ignore']);
  assert.equal(homeChoose(mkState(), seed, 'open').reason, 'none');
  assert.equal(homeChoose(mkState(), seed, 'open').outcome, null);
});

test('s16b (S26): opening the door in the dark at low HP is fatal — defeat COLLAPSED + system event', () => {
  const { st } = startEvent(5151, 'knock', 'thief', (s) => {
    s.energy.relays.LIGHTS.on = false;
    s.operator.hp = 10; // the −18 beating empties the last HP
  });
  const res = homeChoose(st, seed, 'open');
  assert.equal(res.outcome, 'killed');
  assert.equal(res.entry.outcome, 'killed');
  assert.equal(st.operator.hp, 0);
  assert.equal(st.status, 'defeat');
  assert.equal(st.defeatReason, 'COLLAPSED');
  assert.ok(res.events.some((e) => e.type === 'system' && e.code === 'defeat' && e.reason === 'COLLAPSED'));
  assert.equal(knockOutcome('thief', 'open', { lightsOn: true, hpAfter: 0 }), 'killed', 'a shove can be fatal too');
  assert.ok(KNOCK_OUTCOMES.length === 10 && KNOCK_OUTCOMES.includes(res.outcome));
});

test('s16b: knock timeout — no answer counts as ignore; a thief pries the shed and the alert says so', () => {
  const ws = 5160;
  const { st } = startEvent(ws, 'knock', 'thief');
  const ev = st.home.event;
  st.clockMin = ev.deadlineClock;
  const out = [];
  stepHomeEvents(st, seed, out);
  assert.equal(st.home.event, null);
  assert.equal(st.home.log[0].choice, 'ignore');
  assert.equal(st.home.log[0].timeout, true);
  assert.equal(st.home.log[0].outcome, 'robbed_shed');
  assert.equal(st.home.parts, 0);
  assert.equal(st.food.kcalDry, 66000 - 400);
  assert.equal(st.operator.stress, 22 + 8);
  assert.ok(out.some((e) => e.type === 'sound' && e.name === 'warn'));
  const al = out.find((e) => e.type === 'alert' && e.alert.event_key.startsWith('HOME_DONE:'));
  assert.ok(al, 'HOME_DONE alert emitted');
  assert.equal(al.alert.titleKey, 'alert.home_timeout');
  assert.equal(al.alert.titleParams.outcome, 'robbed_shed', 'timeout alert carries the named outcome');

  // a neighbor or stranger left unanswered simply walks away: no stress, no loss (only a missed chance)
  for (const variant of ['neighbor', 'stranger']) {
    const r = startEvent(ws + 1, 'knock', variant);
    const e = r.st.home.event;
    const parts0 = r.st.home.parts;
    const dry0 = r.st.food.kcalDry;
    const stress0 = r.st.operator.stress;
    r.st.clockMin = e.deadlineClock;
    const out2 = [];
    stepHomeEvents(r.st, seed, out2);
    assert.equal(r.st.home.event, null);
    assert.equal(r.st.home.log[0].choice, 'ignore');
    assert.equal(r.st.home.log[0].timeout, true);
    assert.equal(r.st.home.log[0].outcome, 'missed', `${variant} timeout: a missed chance`);
    assert.equal(r.st.home.parts, parts0, `${variant} timeout: no parts lost`);
    assert.equal(r.st.food.kcalDry, dry0, `${variant} timeout: no food lost`);
    assert.equal(r.st.operator.stress, stress0, `${variant} timeout: no stress added`);
    assert.deepEqual(r.st.home.log[0].effects, []);
  }
});

test('s16b: leak drains every minute, the valve slows it, and the full repair flow ends fixed (+XP, part used, pump restored)', () => {
  const ws = 5170;
  const { st } = startEvent(ws, 'leak', null, (s) => { s.energy.relays.WATER_PUMP.on = false; });
  assert.equal(homeLeakRate(st), LEAK_RATE_FULL);
  assert.deepEqual(homeChoices(st).map((c) => c.id), ['attend', 'shutoff', 'ignore_leak']);
  const tank0 = st.farm.water.tankL;

  // 5 minutes open: 0.9 L/min straight out of the tank
  advance(st, 5);
  assert.ok(Math.abs(st.home.event.leakL - 5 * LEAK_RATE_FULL) < 1e-3);
  assert.ok(Math.abs(tank0 - st.farm.water.tankL - 5 * LEAK_RATE_FULL) < 1e-3);

  // shutoff → valve closed (pump switched off and remembered), residual 0.08 L/min, choices move to locate
  st.energy.relays.WATER_PUMP.on = true;
  let res = homeChoose(st, seed, 'shutoff');
  assert.equal(res.ok, true);
  assert.equal(res.sfx, 'valve');
  assert.equal(res.done, false);
  assert.equal(st.home.event.valveClosed, true);
  assert.equal(st.home.event.pumpPrevOn, true, 'pump state before the repair is remembered');
  assert.equal(st.energy.relays.WATER_PUMP.on, false, 'WATER_PUMP off while the valve is closed');
  assert.equal(homeLeakRate(st), LEAK_RATE_VALVE);
  assert.equal(st.home.event.step, 'locate');
  advance(st, 5);
  assert.ok(Math.abs(st.home.event.leakL - (5 * LEAK_RATE_FULL + 5 * LEAK_RATE_VALVE)) < 1e-3, `leakL=${st.home.event.leakL}`);
  assert.ok(Math.abs(tank0 - st.farm.water.tankL - (5 * LEAK_RATE_FULL + 5 * LEAK_RATE_VALVE)) < 1e-3, `tank=${st.farm.water.tankL}`);

  // locate → trace (15 min, safe)
  res = homeChoose(st, seed, 'trace');
  assert.equal(st.home.event.step, 'working');
  assert.equal(st.home.event.task, 'locate');
  assert.equal(st.home.event.stepDoneClock, st.clockMin + LEAK_STEP_MIN.locate);
  assert.deepEqual(homeChoices(st), [], 'no choices while working');
  assert.equal(homeChoose(st, seed, 'valve').reason, 'working');
  advance(st, LEAK_STEP_MIN.locate - 1);
  assert.equal(st.home.event.step, 'working');
  advance(st, 1);
  assert.equal(st.home.event.step, 'isolate');

  // isolate → valve (10 min): the valve is already shut, the pump stays off until the repair ends
  res = homeChoose(st, seed, 'valve');
  assert.equal(res.sfx, 'valve');
  assert.equal(st.home.event.pumpPrevOn, true);
  assert.equal(st.energy.relays.WATER_PUMP.on, false, 'WATER_PUMP stays off during the repair');
  advance(st, LEAK_STEP_MIN.valve);
  assert.equal(st.home.event.step, 'patch');
  assert.deepEqual(homeChoices(st).map((c) => c.id), ['patch', 'tape']);

  // patch → uses 1 spare part, 20 min → test
  const partsBefore = st.home.parts;
  res = homeChoose(st, seed, 'patch');
  assert.equal(res.sfx, 'wrench');
  assert.equal(st.home.parts, partsBefore - 1);
  advance(st, LEAK_STEP_MIN.patch);
  assert.equal(st.home.event.step, 'test');
  assert.deepEqual(homeChoices(st).map((c) => c.id), ['test', 'skip']);

  // test → 10 min → fixed: +12 XP, stress −4, pump restored, log entry has the whole story
  const xp0 = st.operator.xp;
  const stress0 = st.operator.stress;
  res = homeChoose(st, seed, 'test');
  assert.equal(res.sfx, 'valve');
  assert.equal(res.done, false);
  const out = [];
  advance(st, LEAK_STEP_MIN.test, out);
  assert.equal(st.home.event, null, 'leak resolved');
  assert.equal(st.energy.relays.WATER_PUMP.on, true, 'pump relay restored');
  assert.equal(st.home.stats.fixed, 1);
  assert.equal(st.operator.xp, xp0 + LEAK_FIX_XP);
  assert.equal(st.operator.stress, stress0 - 4);
  const entry = st.home.log[0];
  assert.equal(entry.choice, 'fixed');
  assert.equal(entry.timeout, false);
  assert.ok(entry.effects.some((e) => e.k === 'parts' && e.v === -1), 'part use recorded');
  assert.ok(entry.effects.some((e) => e.k === 'xp' && e.v === LEAK_FIX_XP), 'XP recorded');
  assert.ok(entry.effects.some((e) => e.k === 'waterL' && e.v <= -9), 'leak water loss recorded');
  assert.ok(out.some((e) => e.type === 'sound' && e.name === 'repairDone'), 'repairDone cue');
  assert.ok(out.some((e) => e.type === 'alert' && e.alert.event_key.startsWith('HOME_DONE:')));
  assert.equal(homeLeakRate(st), 0);
});

test('s16b: leak heavy paths — ignore (tank −35 %), timeout (tank −20 %, part, stress, HP, pump restored), patch blocked without parts', () => {
  // ignore_leak immediately: −350 L, part −1, stress +14, HP −6
  let { st } = startEvent(5171, 'leak', null, (s) => { s.energy.relays.WATER_PUMP.on = false; });
  let res = homeChoose(st, seed, 'ignore_leak');
  assert.equal(res.done, true);
  assert.equal(res.tone, 'bad');
  assert.equal(res.sfx, 'warn');
  assert.equal(st.home.event, null);
  assert.equal(st.farm.water.tankL, 620 - 350);
  assert.equal(st.home.parts, 1);
  assert.equal(st.operator.stress, 22 + 14);
  assert.equal(st.operator.hp, 84 - 6);
  assert.equal(st.home.stats.ignored, 1);
  assert.equal(st.home.log[0].choice, 'ignore_leak');

  // timeout: shutoff first (pump off), then let the 7 h deadline pass → heavy
  ({ st } = startEvent(5172, 'leak', null, (s) => { s.energy.relays.WATER_PUMP.on = true; }));
  homeChoose(st, seed, 'shutoff');
  assert.equal(st.energy.relays.WATER_PUMP.on, false);
  const ev = st.home.event;
  st.clockMin = ev.deadlineClock - 1;
  stepHomeEvents(st, seed, []);
  const tankA = st.farm.water.tankL;
  st.clockMin = ev.deadlineClock;
  const out = [];
  stepHomeEvents(st, seed, out);
  assert.equal(st.home.event, null, 'timed out');
  const tankB = st.farm.water.tankL;
  assert.ok(Math.abs(tankA - tankB - (200 + LEAK_RATE_VALVE)) < 0.01, `timeout tank drop ≈ 200 L + last drip (was ${tankA - tankB})`);
  assert.equal(st.home.parts, 1);
  assert.equal(st.operator.stress, 22 + 10);
  assert.equal(st.operator.hp, 84 - 4);
  assert.equal(st.energy.relays.WATER_PUMP.on, true, 'pump relay restored after timeout');
  assert.equal(st.home.log[0].choice, 'timeout');
  assert.equal(st.home.log[0].timeout, true);
  assert.equal(st.home.stats.ignored, 1);
  const al = out.find((e) => e.type === 'alert' && e.alert.event_key.startsWith('HOME_DONE:'));
  assert.ok(al && al.alert.titleKey === 'alert.home_timeout');
  assert.ok(out.some((e) => e.type === 'sound' && e.name === 'warn'));

  // no spare parts → patch is disabled with reason need_parts, tape is the way out
  ({ st } = startEvent(5173, 'leak', null, (s) => { s.home.parts = 0; }));
  homeChoose(st, seed, 'attend');
  homeChoose(st, seed, 'trace');
  advance(st, LEAK_STEP_MIN.locate);
  homeChoose(st, seed, 'valve');
  advance(st, LEAK_STEP_MIN.valve);
  assert.equal(st.home.event.step, 'patch');
  assert.deepEqual(homeChoiceAvailability(st, 'patch'), { ok: false, reason: 'need_parts' });
  assert.equal(homeChoose(st, seed, 'patch').reason, 'need_parts');
  assert.deepEqual(homeChoices(st).map((c) => [c.id, c.ok]), [['patch', false], ['tape', true]]);
});

test('s16b: tape is temporary (leaks again in ~2 days), skip can fail, risky work hurts (plug_wet always, rush 40 %)', () => {
  // tape → taped after 8 min, schedules a repeat leak 2 days later that fires as variant "repeat"
  let { st } = startEvent(5180, 'leak', null, (s) => { s.energy.relays.WATER_PUMP.on = true; });
  homeChoose(st, seed, 'attend');
  homeChoose(st, seed, 'trace');
  advance(st, LEAK_STEP_MIN.locate);
  homeChoose(st, seed, 'valve');
  advance(st, LEAK_STEP_MIN.valve);
  homeChoose(st, seed, 'tape');
  assert.equal(st.home.event.task, 'tape');
  const tapeClock = st.clockMin + LEAK_STEP_MIN.tape;
  advance(st, LEAK_STEP_MIN.tape);
  assert.equal(st.home.event, null);
  assert.equal(st.home.log[0].choice, 'taped');
  assert.equal(st.home.stats.taped, 1);
  assert.equal(st.energy.relays.WATER_PUMP.on, true, 'pump restored after tape');
  const p = st.home.pendingLeakClock;
  assert.ok(p >= tapeClock + 2880 && p <= tapeClock + 3480, `repeat leak scheduled ~2 days later (${p - tapeClock} min)`);
  st.clockMin = p;
  stepHomeEvents(st, seed, []);
  assert.ok(st.home.event && st.home.event.kind === 'leak' && st.home.event.variant === 'repeat', 'repeat leak starts');
  assert.equal(st.home.pendingLeakClock, 0);

  // plug_wet always injures (HP −12, stress +8, stamina −5) and does not close the valve
  ({ st } = startEvent(5181, 'leak', null, (s) => { s.energy.relays.WATER_PUMP.on = false; }));
  homeChoose(st, seed, 'attend');
  homeChoose(st, seed, 'trace');
  advance(st, LEAK_STEP_MIN.locate);
  const stam0 = st.operator.stamina;
  const hv = homeChoose(st, seed, 'plug_wet');
  assert.equal(hv.sfx, 'wrench');
  assert.equal(st.home.event.valveClosed, false, 'plug_wet does not close the valve');
  advance(st, LEAK_STEP_MIN.plug_wet);
  assert.equal(st.home.event.step, 'patch');
  assert.equal(st.operator.hp, 84 - 12);
  assert.equal(st.operator.stress, 22 + 8);
  assert.equal(st.operator.stamina, stam0 - 5);
  assert.equal(st.home.stats.injured, 1);

  // skip: 35 % leaks again in ~1 day, otherwise fixed with the smaller +4 XP bonus — find one of each across seeds
  let failedSkip = false;
  let passedSkip = false;
  for (let ws = 5190; ws < 5260 && !(failedSkip && passedSkip); ws++) {
    const r = startEvent(ws, 'leak', null, (s) => { s.energy.relays.WATER_PUMP.on = false; });
    const s2 = r.st;
    homeChoose(s2, seed, 'attend');
    homeChoose(s2, seed, 'trace');
    advance(s2, LEAK_STEP_MIN.locate);
    homeChoose(s2, seed, 'valve');
    advance(s2, LEAK_STEP_MIN.valve);
    homeChoose(s2, seed, 'patch');
    advance(s2, LEAK_STEP_MIN.patch);
    const xpBefore = s2.operator.xp;
    homeChoose(s2, seed, 'skip');
    advance(s2, LEAK_STEP_MIN.skip);
    assert.equal(s2.home.event, null);
    assert.equal(s2.home.log[0].choice, 'skip');
    if (s2.home.pendingLeakClock) {
      failedSkip = true;
      assert.equal(s2.home.stats.fixed, 0, 'a failed skip is not counted as fixed');
      assert.ok(s2.home.pendingLeakClock > s2.clockMin + 1439, 'repeat leak due ~1 day later');
    } else {
      passedSkip = true;
      assert.equal(s2.operator.xp, xpBefore + LEAK_SKIP_XP);
      assert.equal(s2.home.stats.fixed, 1);
    }
  }
  assert.ok(failedSkip, 'a failed skip (leak returns) was found');
  assert.ok(passedSkip, 'a lucky skip (stays fixed, +4 XP) was found');

  // rush: 5-minute locate with a 40 % injury roll — outcomes are deterministic per seed (HP loss is 0 or 10)
  const rushOutcomes = new Set();
  for (let ws = 5300; ws < 5340 && rushOutcomes.size < 2; ws++) {
    const s3 = startEvent(ws, 'leak', null, (s) => { s.energy.relays.WATER_PUMP.on = false; }).st;
    homeChoose(s3, seed, 'attend');
    homeChoose(s3, seed, 'rush');
    assert.equal(s3.home.event.stepDoneClock, s3.clockMin + LEAK_STEP_MIN.rush);
    advance(s3, LEAK_STEP_MIN.rush);
    assert.equal(s3.home.event.step, 'isolate');
    const loss = 84 - s3.operator.hp;
    assert.ok(loss === 0 || loss === 10, `rush injury is 0 or 10 HP (got ${loss})`);
    rushOutcomes.add(loss);
    assert.equal(s3.home.stats.injured, loss === 10 ? 1 : 0);
  }
  assert.equal(rushOutcomes.size, 2, 'both rush outcomes (safe / injured) occur across seeds');
});

test('s16b: home events freeze while a crisis is active (deadline, work timer and leak drain pause)', () => {
  const { st } = startEvent(5400, 'leak', null, (s) => { s.energy.relays.WATER_PUMP.on = false; });
  homeChoose(st, seed, 'attend');
  homeChoose(st, seed, 'trace');
  const ev = st.home.event;
  const dl = ev.deadlineClock;
  const done = ev.stepDoneClock;
  const tank = st.farm.water.tankL;
  const leakL = ev.leakL;
  st.crisis.active = { id: 'blizzard', startClock: st.clockMin, deadlineClock: st.clockMin + 600, meta: {} };
  advance(st, 12);
  assert.equal(st.home.event.deadlineClock, dl + 12, 'deadline pushed out');
  assert.equal(st.home.event.stepDoneClock, done + 12, 'work timer pushed out');
  assert.equal(st.farm.water.tankL, tank, 'no leak drain during the crisis');
  assert.equal(st.home.event.leakL, leakL);
  assert.equal(st.home.event.step, 'working');
  st.crisis.active = null;
  advance(st, 1);
  assert.ok(st.farm.water.tankL < tank, 'drain resumes when the crisis ends');
});

test('s16b: i18n keys exist in TH/EN, home alerts read in plain language, new audio cues are headless-safe', () => {
  const keys = [
    'home.knock.name', 'home.leak.name', 'home.knock.decide.desc', 'home.leak.decide.desc', 'home.leak.locate.desc',
    'home.leak.isolate.desc', 'home.leak.patch.desc', 'home.leak.patch.descNoParts', 'home.leak.test.desc',
    'home.leak.working', 'home.leak.leakNote', 'home.leak.workingChip', 'home.needParts', 'home.busy',
    'alert.home_start', 'alert.home_done', 'alert.home_timeout', 'toast.home_knock', 'toast.home_leak',
    'toast.home_effects', 'fx.parts', 'fx.waterL',
    'home.step.decide', 'home.step.locate', 'home.step.isolate', 'home.step.patch', 'home.step.test',
    'home.step.skip', 'home.step.tape', 'home.step.working',
  ];
  for (const c of ['open', 'talk', 'ignore', 'attend', 'shutoff', 'ignore_leak', 'trace', 'rush', 'valve', 'plug_wet', 'patch', 'tape', 'test', 'skip', 'fixed', 'taped', 'timeout']) {
    keys.push(`home.choice.${c}`);
  }
  for (const k of keys) assert.ok(hasKey(k), `i18n key ${k}`);

  const alert = {
    event_key: 'HOME_DONE:knock:5:120',
    titleKey: 'alert.home_done',
    titleParams: { event: 'knock', choice: 'open', effects: [{ k: 'hp', v: -18 }, { k: 'waterL', v: -120 }] },
  };
  setLang('th');
  const thName = t('home.knock.name');
  const alertTh = alertText(alert, null);
  setLang('en');
  const enName = t('home.knock.name');
  const alertEn = alertText(alert, null);
  setLang('th');
  assert.notEqual(thName, enName, 'bilingual names differ');
  assert.ok(alertTh.includes(thName) && alertTh.includes('18') && alertTh.includes('120'), `TH alert reads: ${alertTh}`);
  assert.ok(alertEn.includes(enName) && alertEn.includes('120'), `EN alert reads: ${alertEn}`);
  // S26: with a named outcome the alert headlines it; legacy alerts (above) keep the plain choice
  for (const id of KNOCK_OUTCOMES) assert.ok(hasKey(`home.outcome.${id}`), `i18n key home.outcome.${id}`);
  const ocAlert = {
    event_key: 'HOME_DONE:knock:5:120',
    titleKey: 'alert.home_done',
    titleParams: { event: 'knock', choice: 'open', outcome: 'robbed_injured', effects: [{ k: 'hp', v: -18 }] },
  };
  setLang('en');
  const ocEn = alertText(ocAlert, null);
  assert.ok(ocEn.includes(t('home.outcome.robbed_injured')), `EN alert with outcome: ${ocEn}`);
  setLang('th');
  const ocTh = alertText(ocAlert, null);
  assert.ok(ocTh.includes(t('home.outcome.robbed_injured')), `TH alert with outcome: ${ocTh}`);
  assert.ok(effectText({ k: 'parts', v: 2 }).includes('2'));
  assert.ok(effectListText([{ k: 'parts', v: -1 }, { k: 'waterL', v: -9 }]).includes('9'));
  // every choice/card description renders in both languages without leaving a raw key
  for (const lang of ['th', 'en']) {
    setLang(lang);
    for (const k of ['home.leak.locate.desc', 'home.leak.test.desc', 'home.choice.plug_wet', 'home.step.isolate']) {
      const s = t(k, { m: 12, parts: 2, xp: LEAK_FIX_XP });
      assert.ok(s && !s.includes(k), `${lang} ${k}`);
    }
  }
  setLang('th');

  const a = new AudioEngine();
  for (const n of ['knock', 'drip', 'valve', 'wrench', 'repairDone']) assert.doesNotThrow(() => a.play(n), `play(${n})`);
  assert.equal(a.ctx, null, 'no AudioContext in Node');
  assert.deepEqual(a.history.map((h) => h.name), ['knock', 'drip', 'valve', 'wrench', 'repairDone']);
});
