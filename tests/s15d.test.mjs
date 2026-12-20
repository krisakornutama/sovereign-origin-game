// tests/s15d.test.mjs — S15d challenge & consequences: opt-in Base Directives, crisis-choice effect summaries.

import test from 'node:test';
import assert from 'node:assert/strict';
import { loadSeed } from '../src/seed.js';
import { createInitialState, hydrateState } from '../src/state.js';
import {
  DIRECTIVE_DEFS,
  DIRECTIVE_START_DAY,
  DIRECTIVE_FAST_DAY,
  MAX_DIRECTIVE_HISTORY,
  defaultDirectivesState,
  hydrateDirectives,
  getDirectiveDef,
  nextOfferDayFor,
  directiveDefFor,
  directiveEffects,
  directiveProgress,
  acceptDirective,
  declineDirective,
  finishDirective,
  stepDirectives,
} from '../src/directives.js';
import { startCrisis, resolveCrisis } from '../src/events.js';
import { hasKey, setLang, t, alertText, effectListText, directiveName, effectText } from '../src/i18n.js';

const seed = await loadSeed();
const mkState = (seedInt = 0x515d01) => createInitialState(seed, { seedInt });
const dayClock = (day, minOfDay = 0) => (day - 1) * 1440 + minOfDay;

test('s15d: offer cadence — starts Day 10 every 3 days, tightens to every 2 days after Day 20', () => {
  assert.equal(DIRECTIVE_START_DAY, 10);
  assert.equal(DIRECTIVE_FAST_DAY, 20);
  assert.equal(nextOfferDayFor(1), 10);
  assert.equal(nextOfferDayFor(9), 10);
  assert.equal(nextOfferDayFor(10), 13);
  assert.equal(nextOfferDayFor(13), 16);
  assert.equal(nextOfferDayFor(16), 19);
  assert.equal(nextOfferDayFor(19), 21);
  assert.equal(nextOfferDayFor(20), 22);
  assert.equal(nextOfferDayFor(21), 23);
  // Deterministic per (seed, day) and never the same contract twice in a row.
  const a = directiveDefFor(123, 10, null);
  assert.deepEqual(a, directiveDefFor(123, 10, null));
  for (let d = 10; d < 40; d++) {
    for (const def of DIRECTIVE_DEFS) {
      const pick = directiveDefFor(777, d, def.id);
      assert.notEqual(pick.id, def.id, `never repeats ${def.id} immediately`);
    }
  }
  // Different days cover more than one contract across the deck.
  const seen = new Set();
  for (let d = 10; d < 40; d++) seen.add(directiveDefFor(0x515d01, d, null).id);
  assert.ok(seen.size >= 3, `contracts rotate (${[...seen].join(',')})`);
  // Every definition has a measurable goal + real reward and penalty numbers.
  for (const def of DIRECTIVE_DEFS) {
    assert.ok(def.days >= 2, `${def.id} has a multi-day deadline`);
    assert.ok(directiveEffects(def, true).length >= 1, `${def.id} rewards something`);
    assert.ok(directiveEffects(def, false).length >= 1, `${def.id} penalises something`);
    assert.equal(getDirectiveDef(def.id), def);
  }
  assert.equal(getDirectiveDef('nope'), null);
});

test('s15d: no offer before Day 10 08:00; offer appears on schedule, expires after 24h without touching stats or alerts', () => {
  const state = mkState();
  const events = [];
  state.clockMin = dayClock(10, 7 * 60 + 59);
  stepDirectives(state, seed, events);
  assert.equal(state.directives.offer, null, 'no offer before 08:00');
  state.clockMin = dayClock(10, 8 * 60);
  stepDirectives(state, seed, events);
  const offer = state.directives.offer;
  assert.ok(offer, 'offer created at Day 10 08:00');
  assert.equal(offer.offeredDay, 10);
  assert.equal(offer.id, `dir:10:${offer.defId}`);
  assert.equal(offer.expiresClock, state.clockMin + 1440);
  assert.equal(state.directives.nextOfferDay, 13);
  assert.ok(events.some((e) => e.type === 'directive' && e.kind === 'offer' && e.id === offer.id));
  // Sim-neutral while ignored: no alerts, no stats changes, only directives bookkeeping moves.
  const before = JSON.stringify({ alerts: state.alerts.length, stats: state.stats, food: state.food, op: state.operator, energy: state.energy, farm: state.farm });
  state.clockMin = offer.expiresClock;
  stepDirectives(state, seed, events);
  assert.equal(state.directives.offer, null, 'offer expires after its TTL');
  assert.equal(state.directives.expired, 1);
  assert.equal(state.directives.history[0].result, 'expired');
  assert.equal(state.directives.nextOfferDay, 13, 'next slot stays on schedule');
  const after = JSON.stringify({ alerts: state.alerts.length, stats: state.stats, food: state.food, op: state.operator, energy: state.energy, farm: state.farm });
  assert.equal(after, before, 'expiry is silent: no alert, no stat, no food/operator/energy/farm change');
  // Next offer lands on Day 13 08:00, then Day 16, 19, 21 (after Day 20 → every 2 days).
  const days = [];
  for (let d = 11; d <= 24; d++) {
    state.clockMin = dayClock(d, 8 * 60);
    const evs = [];
    stepDirectives(state, seed, evs);
    if (state.directives.offer) {
      days.push(d);
      // let it expire one minute before the next day's check window
      state.clockMin = state.directives.offer.expiresClock;
      stepDirectives(state, seed, []);
    }
  }
  assert.deepEqual(days, [13, 16, 19, 21, 23], 'offer days follow the 3-day → 2-day cadence');
});

test('s15d: accept turns the offer into a timed contract with a baseline; decline records history and costs nothing', () => {
  const state = mkState(0x515d02);
  state.clockMin = dayClock(10, 8 * 60);
  stepDirectives(state, seed, []);
  const offer = state.directives.offer;
  const def = getDirectiveDef(offer.defId);
  const res = acceptDirective(state, seed, offer.id);
  assert.equal(res.ok, true);
  assert.equal(state.directives.offer, null);
  const active = state.directives.active;
  assert.equal(active.defId, def.id);
  assert.equal(active.acceptedClock, state.clockMin);
  assert.equal(active.deadlineClock, state.clockMin + def.days * 1440);
  assert.ok(active.baseline && Number.isFinite(active.baseline.foodTotal));
  assert.ok(state.alerts.some((a) => a.titleKey === 'alert.directive_accepted'));
  assert.ok(res.events.some((e) => e.type === 'alert'));
  assert.equal(acceptDirective(state, seed).ok, false, 'nothing to accept twice');

  // Decline path on the next offer.
  state.directives.active = null;
  state.clockMin = dayClock(13, 8 * 60);
  stepDirectives(state, seed, []);
  const offer2 = state.directives.offer;
  assert.ok(offer2);
  const core = () => JSON.stringify({ food: state.food, op: state.operator, stats: { ...state.stats, alertsSent: 0 }, energy: state.energy, farm: state.farm });
  const snapshot = core();
  const d = declineDirective(state, seed, offer2.id);
  assert.equal(d.ok, true);
  assert.equal(state.directives.offer, null);
  assert.equal(state.directives.declined, 1);
  assert.equal(state.directives.history[0].result, 'declined');
  assert.ok(state.alerts.some((a) => a.titleKey === 'alert.directive_declined'));
  assert.equal(core(), snapshot, 'declining changes nothing (only adds an info alert)');
  assert.equal(declineDirective(state, seed).ok, false);
  assert.equal(acceptDirective(state, seed).ok, false);
});

test('s15d: completing a contract pays its real reward; failing applies its real penalty', () => {
  // ── stockpile: success pays XP + fresh food ──
  {
    const state = mkState(0x515d03);
    // Force the stockpile contract into the offer slot.
    state.clockMin = dayClock(10, 8 * 60);
    state.directives.offer = { id: 'dir:10:stockpile', defId: 'stockpile', offeredDay: 10, offeredClock: state.clockMin, expiresClock: state.clockMin + 1440, deadlineDay: 14 };
    assert.equal(acceptDirective(state, seed).ok, true);
    const def = getDirectiveDef('stockpile');
    const xp0 = state.operator.xp;
    const fresh0 = state.food.kcalFresh;
    state.food.kcalFresh += def.goal.target; // grow stores by the target
    const p = directiveProgress(state, state.directives.active);
    assert.equal(p.ok, true);
    assert.equal(p.frac, 1);
    state.clockMin = state.directives.active.deadlineClock;
    const evs = [];
    stepDirectives(state, seed, evs);
    assert.equal(state.directives.active, null, 'contract closed at the deadline');
    assert.equal(state.directives.completed, 1);
    assert.equal(state.operator.xp, xp0 + def.reward.xp);
    assert.equal(state.food.kcalFresh, fresh0 + def.goal.target + def.reward.kcalFresh);
    const h = state.directives.history[0];
    assert.equal(h.result, 'completed');
    assert.deepEqual(h.gains, directiveEffects(def, true));
    assert.ok(evs.some((e) => e.type === 'directive' && e.kind === 'completed'));
    assert.ok(state.alerts.some((a) => a.titleKey === 'alert.directive_done'));
    assert.ok(state.directives.nextOfferDay >= 17, 'next slot leaves a gap after resolution');
  }
  // ── stockpile: failure takes dry stores + adds stress ──
  {
    const state = mkState(0x515d04);
    state.food.kcalDry = 9000;
    state.operator.stress = 20;
    state.clockMin = dayClock(10, 8 * 60);
    state.directives.offer = { id: 'dir:10:stockpile', defId: 'stockpile', offeredDay: 10, offeredClock: state.clockMin, expiresClock: state.clockMin + 1440, deadlineDay: 14 };
    acceptDirective(state, seed);
    const def = getDirectiveDef('stockpile');
    state.clockMin = state.directives.active.deadlineClock; // never grew the stores
    const evs = [];
    stepDirectives(state, seed, evs);
    assert.equal(state.directives.failed, 1);
    assert.equal(state.food.kcalDry, 9000 - def.penalty.kcalDry);
    assert.equal(state.operator.stress, 20 + def.penalty.stress);
    assert.equal(state.directives.history[0].result, 'failed');
    assert.deepEqual(
      state.directives.history[0].losses,
      directiveEffects(def, false).map((e) => ({ k: e.k, v: e.k === 'stress' ? e.v : -e.v })),
      'losses are stored signed for display (stores −, stress +)'
    );
    assert.ok(evs.some((e) => e.type === 'directive' && e.kind === 'failed'));
    assert.ok(state.alerts.some((a) => a.titleKey === 'alert.directive_failed'));
  }
  // ── blackout_free: one blackout breaches immediately and fails at the deadline ──
  {
    const state = mkState(0x515d05);
    state.clockMin = dayClock(10, 8 * 60);
    state.directives.offer = { id: 'dir:10:blackout_free', defId: 'blackout_free', offeredDay: 10, offeredClock: state.clockMin, expiresClock: state.clockMin + 1440, deadlineDay: 14 };
    acceptDirective(state, seed);
    assert.equal(directiveProgress(state, state.directives.active).breached, false);
    state.stats.blackouts = (state.stats.blackouts || 0) + 1;
    const p = directiveProgress(state, state.directives.active);
    assert.equal(p.breached, true);
    assert.equal(p.ok, false);
    const dry0 = state.food.kcalDry;
    state.food.kcalDry = 8000;
    const res = finishDirective(state, seed, []);
    assert.equal(res.result, 'failed');
    assert.equal(state.food.kcalDry, 8000 - directiveEffects(getDirectiveDef('blackout_free'), false).find((e) => e.k === 'kcalDry').v);
    assert.ok(dry0 >= 0);
  }
  // ── steady_hands: stress <= 40 at the deadline succeeds, battery bonus is real ──
  {
    const state = mkState(0x515d06);
    state.clockMin = dayClock(10, 8 * 60);
    state.directives.offer = { id: 'dir:10:steady_hands', defId: 'steady_hands', offeredDay: 10, offeredClock: state.clockMin, expiresClock: state.clockMin + 1440, deadlineDay: 14 };
    acceptDirective(state, seed);
    state.operator.stress = 35;
    state.energy.battery.soc = 50;
    assert.equal(directiveProgress(state, state.directives.active).ok, true);
    const def = getDirectiveDef('steady_hands');
    const res = finishDirective(state, seed, []);
    assert.equal(res.result, 'completed');
    assert.equal(state.energy.battery.soc, 50 + def.reward.batterySoc);
    assert.equal(state.operator.xp >= def.reward.xp, true);
  }
});

test('s15d: history is capped and hydration repairs old / broken saves without throwing', () => {
  const st = mkState();
  assert.deepEqual(st.directives, defaultDirectivesState(), 'fresh runs start idle');
  assert.equal(hydrateDirectives(undefined).offer, null);
  assert.deepEqual(hydrateDirectives(null), defaultDirectivesState());
  assert.deepEqual(hydrateDirectives('junk'), defaultDirectivesState());
  const bad = hydrateDirectives({
    active: { id: 'x', defId: 'nope', deadlineClock: 5, baseline: {} },
    offer: { id: 'y', defId: 'stockpile' },
    history: 'not-an-array',
    nextOfferDay: 2,
    completed: 'oops',
  });
  assert.equal(bad.active, null, 'unknown active contract dropped');
  assert.equal(bad.offer, null, 'malformed offer dropped');
  assert.deepEqual(bad.history, []);
  assert.equal(bad.nextOfferDay, 10, 'schedule never starts before Day 10');
  assert.equal(bad.completed, 0);
  // Legacy save (no directives field at all) hydrates to a clean idle schedule.
  const raw = JSON.parse(JSON.stringify(st));
  delete raw.directives;
  const hydrated = hydrateState(raw, seed);
  assert.deepEqual(hydrated.directives, defaultDirectivesState());
  // History cap.
  let state = mkState(0x515d07);
  state.clockMin = dayClock(10, 8 * 60);
  for (let i = 0; i < MAX_DIRECTIVE_HISTORY + 5; i++) {
    state.directives.offer = { id: `dir:x:${i}`, defId: 'stockpile', offeredDay: 10, offeredClock: state.clockMin, expiresClock: state.clockMin + 1440, deadlineDay: 14 };
    state.clockMin += 1;
    state.directives.offer.id = `dir:x:${i}:${state.clockMin}`;
    declineDirective(state, seed);
  }
  assert.equal(state.directives.history.length, MAX_DIRECTIVE_HISTORY);
});

test('s15d: crisis choices record numeric + structural consequences on the log entry and the resolved alert', () => {
  // forage: +3600 dry kcal, −18 stamina, +8 stress, −4 focus — all measured by diffing the real state.
  {
    const state = mkState(0x515d08);
    state.clockMin = dayClock(30, 10 * 60);
    state.operator.stamina = 80;
    state.operator.stress = 20;
    state.operator.focus = 60;
    state.food.kcalDry = 5000;
    const evs = [];
    assert.ok(startCrisis(state, seed, 'supply_freeze', evs));
    const res = resolveCrisis(state, seed, 'forage');
    assert.equal(res.ok, true);
    const entry = state.crisis.log[0];
    assert.ok(Array.isArray(entry.effects), 'log entry carries effects');
    const byK = Object.fromEntries(entry.effects.filter((e) => e.k).map((e) => [e.k, e.v]));
    assert.equal(byK.kcalDry, 3600);
    assert.equal(byK.stamina, -18);
    assert.equal(byK.stress, 8);
    assert.equal(byK.focus, -4);
    const done = state.alerts.find((a) => a.titleKey === 'alert.crisis_resolved');
    assert.ok(done, 'resolved alert pushed');
    assert.deepEqual(done.titleParams.effects, entry.effects, 'alert carries the same effect list');
    setLang('en');
    const txt = alertText(done, state);
    assert.match(txt, /dry stores \+3,600 kcal/, `EN alert shows the number (${txt})`);
    assert.match(txt, /stress \+8/, `EN alert shows stress (${txt})`);
    setLang('th');
    const th = alertText(done, state);
    assert.match(th, /−18/, `TH alert shows stamina loss (${th})`);
    assert.notEqual(th, txt);
    // UI helper renders every entry to a non-empty fragment.
    assert.equal(effectText(null), '');
    assert.equal(effectText({ k: 'unknown', v: 1 }), '');
    assert.match(effectListText(entry.effects), /3,600/);
  }
  // shed: structural relay consequences (not numeric) are captured as notes.
  {
    const state = mkState(0x515d09);
    state.clockMin = dayClock(31, 10 * 60);
    state.energy.relays.AI_NODE.on = true;
    state.energy.relays.LIGHTS.on = true;
    state.energy.relays.WATER_PUMP.on = true;
    startCrisis(state, seed, 'storm_outage', []);
    assert.equal(resolveCrisis(state, seed, 'shed').ok, true);
    const entry = state.crisis.log[0];
    const note = entry.effects.find((e) => e.code === 'relays_off');
    assert.ok(note, 'relays_off note recorded');
    assert.deepEqual(note.keys, ['AI_NODE', 'LIGHTS', 'WATER_PUMP']);
    assert.equal(note.min, 180);
    assert.equal(state.energy.relays.AI_NODE.on, false);
    setLang('en');
    const txt = effectListText(entry.effects);
    assert.match(txt, /AI NODE \+ LIGHTS \+ WATER PUMP off for 180m/, `EN structural consequence (${txt})`);
  }
  // restore drill / sensor drift / blight notes resolve in both languages.
  {
    setLang('th');
    const list = [
      { code: 'override_on' },
      { code: 'cool_boost', min: 180 },
      { code: 'container_ok', name: 'API' },
      { code: 'container_restore', name: 'DB', min: 45 },
      { code: 'container_restore', name: 'DB', min: 63, slow: true },
      { code: 'charge_throttle', min: 240 },
      { code: 'relay_on', key: 'CAMERAS', min: 240 },
      { code: 'sensor_fixed' },
      { code: 'diet', pct: 15, days: 7 },
      { code: 'plot_isolated' },
      { code: 'compost_used' },
      { code: 'plot_burned' },
    ];
    for (const e of list) {
      setLang('th');
      const th = effectText(e);
      setLang('en');
      const en = effectText(e);
      assert.ok(th && th !== '—', `TH label for ${e.code}`);
      assert.ok(en && en !== '—', `EN label for ${e.code}`);
      assert.notEqual(th, en, `${e.code} localized`);
    }
    setLang('th');
  }
});

test('s15d: i18n keys for directives, effects and alerts exist in TH and EN and resolve dynamic ids', () => {
  const keys = [
    'directive.title', 'directive.sub', 'directive.chip.offer', 'directive.chip.active', 'directive.chip.idle', 'directive.idle',
    'directive.offerLeft', 'directive.remaining', 'directive.reward', 'directive.penalty', 'directive.accept', 'directive.decline',
    'directive.lastResult', 'toast.directive_offer', 'toast.directive_done', 'toast.directive_failed', 'toast.crisis_effects',
    'alert.directive_accepted', 'alert.directive_declined', 'alert.directive_done', 'alert.directive_failed',
    'directive.prog.food_delta', 'directive.prog.stress_cap', 'directive.prog.count', 'directive.prog.clear', 'directive.prog.breached',
    ...['completed', 'failed', 'declined', 'expired'].map((r) => `directive.result.${r}`),
    ...DIRECTIVE_DEFS.flatMap((d) => [`directive.${d.id}.name`, `directive.${d.id}.goal`]),
  ];
  // Keys that must be localized (readable in both languages, TH ≠ EN).
  const localized = [
    'directive.title', 'directive.sub', 'directive.chip.offer', 'directive.chip.active', 'directive.chip.idle', 'directive.idle',
    'directive.offerLeft', 'directive.remaining', 'directive.reward', 'directive.penalty', 'directive.accept', 'directive.decline',
    'directive.lastResult', 'toast.directive_offer', 'toast.directive_done', 'toast.directive_failed', 'toast.crisis_effects',
    'alert.directive_accepted', 'alert.directive_declined', 'alert.directive_done', 'alert.directive_failed',
    'directive.prog.stress_cap', 'directive.prog.clear', 'directive.prog.breached',
    'directive.result.completed', 'directive.result.failed', 'directive.result.declined', 'directive.result.expired',
    ...DIRECTIVE_DEFS.flatMap((d) => [`directive.${d.id}.name`, `directive.${d.id}.goal`]),
  ];
  for (const k of keys) {
    assert.ok(hasKey(k), `missing ${k}`);
    setLang('th');
    const th = t(k);
    setLang('en');
    const en = t(k);
    assert.ok(th && en && th !== k && en !== k, `${k} translated`);
    if (localized.includes(k)) assert.notEqual(th, en, `${k} differs TH vs EN`);
  }
  setLang('en');
  const done = alertText(
    { titleKey: 'alert.directive_done', titleParams: { directive: 'stockpile', gains: [{ k: 'xp', v: 120 }, { k: 'kcalFresh', v: 2000 }] } },
    null
  );
  assert.match(done, /STOCKPILE/, 'directive id resolved to its EN name');
  assert.match(done, /\+120 XP/, 'gain summary rendered');
  assert.match(done, /\+2,000/, 'gain number rendered');
  const failed = alertText(
    { titleKey: 'alert.directive_failed', titleParams: { directive: 'cyber_shield', losses: [{ k: 'kcalDry', v: -3500 }, { k: 'stress', v: 8 }] } },
    null
  );
  assert.match(failed, /CYBER SHIELD/);
  assert.match(failed, /−3,500/, 'loss shown negative');
  assert.match(failed, /\+8/, 'stress penalty shown as a gain in stress');
  assert.equal(directiveName('stockpile'), t('directive.stockpile.name'));
  assert.equal(dirDefNameFallback(), 'missing_id');
  setLang('th');
});

function dirDefNameFallback() {
  return directiveName('missing_id');
}
