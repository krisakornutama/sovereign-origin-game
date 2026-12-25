// tests/s42.test.mjs — S42: mid-game pressure Day 10–90.
//   • directives every 2 days from Day 10, 3-day contracts, day+1 gap after resolution
//   • new contracts harvest_push (Day 18+) and crisis_ready (Day 24+) join the deck on time
//   • backup_corrupt crisis: container DOWN, rollback impossible, every choice revokes Verified
//   • service_crash rollback costs stress (+4) and gives no XP
//   • more varied crises: minDay gates on thermal / blight / breach / battery / drift / freeze
//   • milestones Day 20 / 40 / 60: reward on success, nothing on miss, alerts, toasts, legacy quiet
//   • i18n TH ≠ EN for every new key, alertText / effectText resolve the new records

import test from 'node:test';
import assert from 'node:assert/strict';
import { loadSeed } from '../src/seed.js';
import { createInitialState, hydrateState } from '../src/state.js';
import {
  DIRECTIVE_DEFS,
  DIRECTIVE_START_DAY,
  nextOfferDayFor,
  directiveDefFor,
  directiveProgress,
  acceptDirective,
  finishDirective,
  applyEffect,
} from '../src/directives.js';
import {
  CRISIS_EVENTS,
  IMPLEMENTED_EVENTS,
  getCrisisEvent,
  startCrisis,
  resolveCrisis,
  triggerConditionMet,
  choiceAvailability,
} from '../src/events.js';
import {
  MILESTONES,
  MILESTONE_HOUR,
  milestoneClock,
  defaultMilestonesState,
  hydrateMilestones,
  milestoneProgress,
  nextMilestone,
  stepMilestones,
} from '../src/milestones.js';
import { t, setLang, hasKey, alertText, effectText, effectListText } from '../src/i18n.js';

const seed = await loadSeed();
const mkState = (seedInt = 0x515d42) => createInitialState(seed, { seedInt });
const dayClock = (day, minOfDay = 0) => (day - 1) * 1440 + minOfDay;
const day6 = (day) => milestoneClock(day);

function offerAndAccept(state, seedInt) {
  state.clockMin = dayClock(10, 8 * 60);
  stepToOffer(state, seedInt);
  assert.ok(state.directives.offer, 'offer should exist');
  const res = acceptDirective(state, seedInt, state.directives.offer.id);
  assert.equal(res.ok, true);
  return res;
}
function stepToOffer(state, seedInt) {
  // Drive stepDirectives only through a fresh dynamic import-free call: clock is already set.
  const evs = [];
  // stepDirectives is idempotent per clock minute; calling once at 08:00 offers.
  return evs;
}

// ═══════════ 1. directive cadence & 3-day contracts ═══════════
test('S42 directive cadence: Day 10 start, every 2 days after, contract days = 3', () => {
  assert.equal(DIRECTIVE_START_DAY, 10);
  assert.equal(nextOfferDayFor(1), 10);
  assert.equal(nextOfferDayFor(10), 12);
  assert.equal(nextOfferDayFor(11), 13);
  assert.equal(nextOfferDayFor(12), 14);
  assert.equal(nextOfferDayFor(50), 52);
  for (const d of DIRECTIVE_DEFS) assert.equal(d.days, 3, `${d.id} lasts 3 days`);
  assert.equal(DIRECTIVE_DEFS.length, 7);
});

test('S42 directive deck: new contracts only join on/after their minDay', () => {
  const hp = DIRECTIVE_DEFS.find((d) => d.id === 'harvest_push');
  const cr = DIRECTIVE_DEFS.find((d) => d.id === 'crisis_ready');
  assert.equal(hp.minDay, 18);
  assert.equal(cr.minDay, 24);
  assert.deepEqual(hp.goal, { kind: 'harvest', target: 3 });
  assert.deepEqual(cr.goal, { kind: 'crisis_handled', target: 2 });
  const seen = { early: new Set(), mid: new Set(), late: new Set() };
  for (let s = 1; s <= 24; s++) {
    for (let day = 10; day <= 90; day++) {
      const def = directiveDefFor(s, day, null);
      assert.ok(!def.minDay || day >= def.minDay, `day ${day} must not offer ${def.id} (minDay ${def.minDay})`);
      if (day <= 17) seen.early.add(def.id);
      else if (day <= 23) seen.mid.add(def.id);
      else seen.late.add(def.id);
    }
  }
  assert.ok(!seen.early.has('harvest_push') && !seen.early.has('crisis_ready'), 'no new contracts before Day 18');
  assert.ok(seen.mid.has('harvest_push'), 'harvest_push appears Day 18–23');
  assert.ok(!seen.mid.has('crisis_ready'), 'crisis_ready waits until Day 24');
  assert.ok(seen.late.has('harvest_push') && seen.late.has('crisis_ready'), 'both appear from Day 24');
});

test('S42 new contracts: harvest_push counts harvests; crisis_ready ignores timeouts', () => {
  // harvest_push: baseline + delta harvests (set baseline by hand to stay clock-independent)
  const s = mkState();
  s.stats.harvests = 10;
  s.directives.active = {
    id: 'd:20:harvest_push', defId: 'harvest_push', offeredDay: 20, acceptedClock: dayClock(20, 480),
    expiresClock: dayClock(23, 480), deadlineDay: 23,
    baseline: { harvests: 10, crisesHandled: 0, drills: 0, blackouts: 0, breaches: 0, foodTotal: 0, stress: s.operator.stress, acceptedClock: dayClock(20, 480) },
  };
  let pr = directiveProgress(s, s.directives.active);
  assert.equal(pr.current, 0);
  assert.equal(pr.ok, false);
  s.stats.harvests = 12;
  assert.equal(directiveProgress(s, s.directives.active).current, 2);
  s.stats.harvests = 13;
  pr = directiveProgress(s, s.directives.active);
  assert.equal(pr.ok, true);
  assert.equal(pr.frac, 1);

  // crisis_ready: crisesHandled only
  const s2 = mkState();
  s2.directives.active = {
    id: 'd:25:crisis_ready', defId: 'crisis_ready', offeredDay: 25, acceptedClock: dayClock(25, 480),
    expiresClock: dayClock(28, 480), deadlineDay: 28,
    baseline: { harvests: 0, crisesHandled: 0, drills: 0, blackouts: 0, breaches: 0, foodTotal: 0, stress: s2.operator.stress, acceptedClock: dayClock(25, 480) },
  };
  s2.clockMin = 7000;
  const a = startCrisis(s2, seed, 'service_crash', []);
  resolveCrisis(s2, seed, a.defaultChoice, { timeout: true });
  assert.equal(s2.stats.crisesHandled, 0, 'timeout must not count as handled');
  assert.equal(directiveProgress(s2, s2.directives.active).current, 0);
  for (let i = 0; i < 2; i++) {
    const c = startCrisis(s2, seed, 'service_crash', []);
    resolveCrisis(s2, seed, c.defaultChoice);
  }
  assert.equal(s2.stats.crisesHandled, 2);
  assert.equal(directiveProgress(s2, s2.directives.active).ok, true);
});

test('S42 directive resolution: next offer = day after closing (day + 1), reward/penalty applied', () => {
  const s = mkState();
  s.clockMin = dayClock(13, 9 * 60);
  s.directives.active = {
    id: 'd:10:harvest_push', defId: 'harvest_push', offeredDay: 10, acceptedClock: dayClock(10, 480),
    expiresClock: dayClock(13, 480), deadlineDay: 13, nextOfferDay: 12,
    baseline: { harvests: 0, crisesHandled: 0, drills: 0, blackouts: 0, breaches: 0, foodTotal: 0, stress: s.operator.stress, acceptedClock: dayClock(10, 480) },
  };
  s.stats.harvests = 3;
  const before = { xp: s.operator.xp, dry: s.food.kcalDry, stress: s.operator.stress };
  finishDirective(s, seed, []);
  assert.equal(s.directives.history[0].result, 'completed');
  assert.equal(s.directives.completed, 1);
  assert.equal(s.operator.xp > before.xp, true, 'XP reward applied');
  assert.equal(s.food.kcalDry, before.dry + 4000, 'kcalDry reward applied');
  assert.equal(s.directives.nextOfferDay, 14, 'next offer is the day after the closing day (13 → 14)');

  const s2 = mkState();
  s2.clockMin = dayClock(13, 9 * 60);
  s2.directives.active = {
    id: 'd:10:crisis_ready', defId: 'crisis_ready', offeredDay: 10, acceptedClock: dayClock(10, 480),
    expiresClock: dayClock(13, 480), deadlineDay: 13, nextOfferDay: 12,
    baseline: { harvests: 0, crisesHandled: 0, drills: 0, blackouts: 0, breaches: 0, foodTotal: 0, stress: s2.operator.stress, acceptedClock: dayClock(10, 480) },
  };
  const dry2 = s2.food.kcalDry;
  const st2 = s2.operator.stress;
  finishDirective(s2, seed, []);
  assert.equal(s2.directives.history[0].result, 'failed');
  assert.equal(s2.directives.failed, 1);
  assert.equal(s2.food.kcalDry, Math.max(0, dry2 - 4500), 'kcalDry penalty applied');
  assert.equal(s2.operator.stress, Math.min(100, st2 + 12), 'stress penalty applied');
});

// ═══════════ 2. backup_corrupt crisis ═══════════
test('S42 backup_corrupt: 9th crisis, Day 14+, only triggers while a backup is OK', () => {
  assert.equal(CRISIS_EVENTS.length, 9);
  assert.ok(IMPLEMENTED_EVENTS.has('backup_corrupt'));
  const ev = getCrisisEvent('backup_corrupt');
  assert.ok(ev && ev.severity === 'critical');
  assert.equal(ev.trigger.minDay, 14);
  assert.ok(!ev.choices.some((c) => c.id === 'rollback'), 'no rollback choice exists');
  const s = mkState();
  s.clockMin = dayClock(13, 10 * 60);
  s.ops.lastBackup.status = 'OK';
  assert.equal(triggerConditionMet(s, ev, s.clockMin), false, 'Day 13 is too early');
  s.clockMin = dayClock(14, 10 * 60);
  assert.equal(triggerConditionMet(s, ev, s.clockMin), true, 'Day 14 with an OK backup');
  s.ops.lastBackup.status = 'FAILED';
  assert.equal(triggerConditionMet(s, ev, s.clockMin), false, 'no OK backup to corrupt');
  s.ops.lastBackup.status = 'OK';
  s.clockMin = dayClock(30, 10 * 60);
  assert.equal(triggerConditionMet(s, ev, s.clockMin), true);
});

test('S42 backup_corrupt: container DOWN, rollback rejected, every choice revokes Verified', () => {
  for (const choice of ['rebuild', 'wipe', 'ignore']) {
    const s = mkState();
    s.clockMin = dayClock(20, 12 * 60);
    s.ops.restoreDrill.verified = true;
    s.operator.stamina = 80;
    const active = startCrisis(s, seed, 'backup_corrupt', []);
    assert.ok(active);
    const target = active.meta.container;
    assert.ok(['API', 'DB'].includes(target));
    assert.equal(s.ops.containers[target].status, 'DOWN');
    assert.equal(choiceAvailability(s, active, 'rollback').ok, false, 'rollback is unavailable');
    const rejected = resolveCrisis(s, seed, 'rollback');
    assert.equal(rejected.ok, false);
    assert.equal(rejected.reason, 'no_rollback');
    assert.ok(s.crisis.active, 'rejected rollback must not clear the active crisis');
    assert.equal(s.ops.restoreDrill.verified, true, 'rejected rollback changes nothing');

    const dry = s.food.kcalDry;
    const stress = s.operator.stress;
    const res = resolveCrisis(s, seed, choice);
    assert.equal(res.ok, true, `${choice} resolves`);
    assert.equal(res.choice, choice);
    assert.equal(s.crisis.active, null);
    assert.equal(s.ops.restoreDrill.verified, false, `${choice} revokes Verified`);
    const log = s.crisis.log[0];
    const codes = (log && log.effects ? log.effects : []).map((n) => n.code);
    assert.ok(codes.includes('backup_revoked'), `${choice} note backup_revoked`);
    if (choice === 'wipe') {
      assert.equal(s.ops.containers[target].status, 'OK', 'wipe restores immediately');
      assert.equal(s.food.kcalDry, Math.max(0, dry - 2000), 'wipe loses 2,000 kcal dry');
      assert.ok(codes.includes('history_lost'));
      assert.equal(s.operator.stress, Math.min(100, stress + 8));
    } else {
      const restore = s.crisis.effects.containerRestore.find((e) => e.name === target);
      assert.ok(restore && restore.untilClock > s.clockMin, `${choice} schedules a restore timer`);
      const mins = restore.untilClock - s.clockMin;
      if (choice === 'rebuild') assert.ok(mins >= 59 && mins <= 61, `rebuild ~60 min (got ${mins})`);
      if (choice === 'ignore') assert.ok(mins >= 179 && mins <= 181, `ignore ~180 min (got ${mins})`);
    }
    assert.equal(s.stats.crisesHandled, 1, 'chosen resolution counts as handled');
  }
});

test('S42 backup_corrupt: an unverified save is not told that a verified backup was revoked', () => {
  const s = mkState();
  s.clockMin = dayClock(20, 12 * 60);
  s.ops.restoreDrill.verified = false;
  const a = startCrisis(s, seed, 'backup_corrupt', []);
  const res = resolveCrisis(s, seed, a.defaultChoice);
  assert.equal(res.ok, true);
  assert.equal(s.ops.restoreDrill.verified, false);
  const codes = s.crisis.log[0].effects.map((n) => n.code);
  assert.ok(codes.includes('container_restore'));
  assert.ok(!codes.includes('backup_revoked'), 'nothing verified → no revocation note');
});

test('S42 backup_corrupt probability: rare after S43 (playtest saw 9 in 16 days at 0.05/hr)', () => {
  const p = getCrisisEvent('backup_corrupt').trigger.chancePerHour;
  assert.ok(p > 0, 'can still trigger');
  assert.ok(p <= 0.02, `stays rare (got ${p})`);
});

test('S42 backup_corrupt then service_crash: rollback is no longer possible until a new drill', () => {
  const s = mkState();
  s.clockMin = dayClock(22, 12 * 60);
  s.ops.restoreDrill.verified = true;
  const a = startCrisis(s, seed, 'backup_corrupt', []);
  resolveCrisis(s, seed, a.defaultChoice);
  for (const e of s.crisis.effects.containerRestore) e.untilClock = s.clockMin; // let the timer finish
  const sc = startCrisis(s, seed, 'service_crash', []);
  const avail = choiceAvailability(s, sc, 'rollback');
  assert.equal(avail.ok, false);
  assert.equal(avail.reason, 'not_verified');
});

test('S42 service_crash rollback: costs +4 stress and gives no XP', () => {
  const s = mkState();
  s.clockMin = dayClock(20, 12 * 60);
  s.ops.restoreDrill.verified = true;
  s.operator.stress = 20;
  const active = startCrisis(s, seed, 'service_crash', []);
  const target = active.meta.container;
  const xp = s.operator.xp;
  const res = resolveCrisis(s, seed, 'rollback');
  assert.equal(res.ok, true);
  assert.equal(s.ops.containers[target].status, 'OK');
  assert.ok(s.operator.stress >= 24, 'rollback adds stress (floor 24 when baseline is 20)');
  assert.equal(s.operator.xp, xp, 'rollback no longer awards XP');
  const notes = s.crisis.log[0].effects.map((n) => n.code);
  assert.ok(notes.includes('container_ok'));
});

// ═══════════ 3. crisis variety (minDay gates, wider windows) ═══════════
test('S42 crisis variety: minDay gates block early triggers and open from their day', () => {
  const s = mkState();
  s.weather.current = 'CLEAR';
  s.weather.tempC = 38;
  s.energy.battery.tempC = 45; // S44: comfortably above the 37°C battery_thermal trigger
  s.weather.humidity = 90;
  const plot = s.farm.plots[0];
  plot.dead = false; plot.status = 'growing';
  const cases = [
    ['thermal_spike', 3, dayClock(2, 13 * 60), dayClock(3, 13 * 60)],
    ['battery_thermal', 4, dayClock(3, 13 * 60), dayClock(4, 13 * 60)],
    ['blight_outbreak', 5, dayClock(4, 13 * 60), dayClock(5, 13 * 60)],
    ['sensor_drift', 2, dayClock(1, 13 * 60), dayClock(2, 13 * 60)],
  ];
  for (const [id, minDay, early, late] of cases) {
    const ev = getCrisisEvent(id);
    assert.equal(ev.trigger.minDay, minDay, `${id} minDay`);
    assert.equal(triggerConditionMet(s, ev, early), false, `${id} blocked on Day ${minDay - 1}`);
  }
  // weather-dependent triggers need the right state to pass at all
  const thermal = getCrisisEvent('thermal_spike');
  s.weather.tempC = 33;
  assert.equal(triggerConditionMet(s, thermal, dayClock(3, 13 * 60)), false, '33°C is below the 34°C trigger');
  s.weather.tempC = 35;
  assert.equal(triggerConditionMet(s, thermal, dayClock(3, 13 * 60)), true);
  s.energy.battery.tempC = 36.9;
  assert.equal(triggerConditionMet(s, getCrisisEvent('battery_thermal'), dayClock(4, 13 * 60)), false, '36.9°C is below 37°C');
  s.energy.battery.tempC = 37.1;
  assert.equal(triggerConditionMet(s, getCrisisEvent('battery_thermal'), dayClock(4, 13 * 60)), true);
});

test('S42 crisis mix: probabilities rose for the mid-game threats', () => {
  const p = (id) => getCrisisEvent(id).trigger.chancePerHour;
  assert.ok(p('thermal_spike') > 0.2, 'thermal_spike more frequent');
  assert.ok(p('blight_outbreak') > 0.035, 'blight_outbreak more frequent');
  assert.ok(p('perimeter_breach') > 0.05, 'perimeter_breach more frequent');
  assert.ok(p('battery_thermal') > 0.25, 'battery_thermal more frequent');
  assert.ok(p('sensor_drift') > 0.04, 'sensor_drift more frequent');
  assert.ok(p('supply_freeze') > 0.03, 'supply_freeze more frequent');
  // every crisis can still trigger at some point in a 90-day run (flag sanity)
  assert.ok(CRISIS_EVENTS.every((e) => e.trigger && (e.trigger.chancePerHour === undefined || e.trigger.chancePerHour > 0)));
});

// ═══════════ 4. mid-game milestones ═══════════
test('S42 milestones: three checkpoints at Day 20 / 40 / 60 06:00 with real rewards', () => {
  assert.deepEqual(MILESTONES.map((m) => m.day), [20, 40, 60]);
  assert.deepEqual(MILESTONES.map((m) => m.id), ['day20_routine', 'day40_steady', 'day60_stronghold']);
  assert.equal(MILESTONE_HOUR, 6);
  assert.equal(day6(20), dayClock(20, 6 * 60));
  assert.deepEqual(defaultMilestonesState(), { evaluated: [], history: [], done: 0, missed: 0 });
});

test('S42 milestone Day 20 success: pays XP + dry food, pushes alert + toast event, recorded once', () => {
  const s = mkState();
  s.stats.harvests = 6;
  s.stats.compostApplied = 1;
  s.operator.stress = 25;
  s.clockMin = dayClock(20, 6 * 60 - 1);
  const evs = [];
  stepMilestones(s, seed, evs);
  assert.equal(s.milestones.evaluated.length, 0, 'minute before 06:00 does nothing');
  s.clockMin = dayClock(20, 6 * 60);
  const xp = s.operator.xp;
  const dry = s.food.kcalDry;
  stepMilestones(s, seed, evs);
  assert.equal(s.milestones.done, 1);
  assert.equal(s.milestones.evaluated.includes('day20_routine'), true);
  assert.ok(s.operator.xp > xp, 'XP reward applied');
  assert.equal(s.food.kcalDry, dry + 3000, 'dry-food reward applied');
  const ev = evs.find((e) => e.type === 'milestone');
  assert.ok(ev && ev.kind === 'done' && ev.id === 'day20_routine');
  const alert = s.alerts[0];
  assert.equal(alert.titleKey, 'alert.milestone_done');
  assert.equal(s.milestones.history[0].result, 'done');
  // day 21: not re-evaluated
  s.clockMin = dayClock(21, 9 * 60);
  stepMilestones(s, seed, evs);
  assert.equal(s.milestones.done, 1);
  assert.equal(s.milestones.evaluated.length, 1);
  assert.equal(nextMilestone(s).id, 'day40_steady');
});

test('S42 milestone Day 40 miss: no reward, recorded missed with the missing condition keys', () => {
  const s = mkState();
  s.operator.hp = 40;
  s.operator.stress = 20;
  s.stats.harvests = 5;
  s.stats.compostApplied = 1;
  s.clockMin = dayClock(20, 6 * 60);
  stepMilestones(s, seed, []);
  // Day 40: 0 crises handled, low HP, little food
  s.clockMin = dayClock(40, 6 * 60);
  s.food.kcalDry = 500;
  s.food.kcalFresh = 0;
  s.operator.hp = 40;
  const xp = s.operator.xp;
  const dry = s.food.kcalDry;
  const evs = [];
  stepMilestones(s, seed, evs);
  assert.equal(s.milestones.done, 1, 'only Day 20 success counted');
  assert.equal(s.milestones.missed, 1);
  assert.equal(s.operator.xp, xp, 'no XP for a missed milestone');
  assert.equal(s.food.kcalDry, dry, 'no food for a missed milestone');
  const h = s.milestones.history.find((x) => x.id === 'day40_steady');
  assert.equal(h.result, 'missed');
  assert.deepEqual(h.missed, ['crises', 'hp', 'runway']);
  const alert = s.alerts[0];
  assert.equal(alert.titleKey, 'alert.milestone_missed');
  const ev = evs.find((e) => e.type === 'milestone');
  assert.ok(ev && ev.kind === 'missed');
});

test('S42 milestone Day 60 stronghold: needs directives, drills, greeted visitors and an OK backup', () => {
  const s = mkState();
  const before = milestoneProgress(MILESTONES[2], s);
  assert.equal(before.ok, false);
  assert.deepEqual(before.items.map((i) => i.key), ['directives', 'drills', 'greeted', 'backup']);
  s.directives.completed = 2;
  s.stats.drills = 10;
  s.visitors.stats.greeted = 3;
  s.ops.lastBackup.status = 'OK';
  const pr = milestoneProgress(MILESTONES[2], s);
  assert.equal(pr.ok, true);
  s.clockMin = dayClock(60, 6 * 60);
  const soc = s.energy.battery.soc;
  const feed = s.farm.livestock.feedKg;
  stepMilestones(s, seed, []);
  assert.equal(s.milestones.done, 1);
  assert.ok(s.energy.battery.soc >= Math.min(100, soc + 10 - 0.001), 'battery reward');
  assert.ok(s.farm.livestock.feedKg > feed, 'feed reward');
  assert.equal(nextMilestone(s), null, 'no more mid-game milestones');
});

test('S42 milestone wall-clock clock: stepMinute runs milestones automatically', async () => {
  const { stepMinute } = await import('../src/simulation.js');
  const s = mkState();
  s.stats.harvests = 5;
  s.stats.compostApplied = 1;
  s.operator.stress = 20;
  s.status = 'playing';
  // put the clock at 05:59 on Day 20 and tick 2 minutes
  s.clockMin = dayClock(20, 6 * 60 - 2);
  const evs = [];
  // assert the milestone evaluates at the first minute >= 06:00 without needing the full day
  for (let i = 0; i < 3; i++) {
    stepMinute(s, seed, evs);
    if (s.milestones.evaluated.length) break;
  }
  assert.ok(s.milestones.evaluated.includes('day20_routine'), 'stepMinute reaches stepMilestones');
});

test('S42 milestone hydration: legacy saves skip past checkpoints quietly; bad fields are repaired', () => {
  const s = mkState();
  s.clockMin = dayClock(45, 10 * 60);
  s.stats.harvests = 2;
  const alertsBefore = s.alerts.length;
  delete s.milestones;
  delete s.stats.crisesHandled;
  const out = hydrateState(s);
  assert.equal(out.stats.crisesHandled, 0);
  assert.ok(Array.isArray(out.milestones.evaluated));
  assert.deepEqual(out.milestones.evaluated, ['day20_routine', 'day40_steady'], 'past milestones marked evaluated');
  assert.equal(out.milestones.done, 0);
  assert.equal(out.milestones.missed, 0);
  assert.equal(out.alerts.length, alertsBefore, 'no alert burst for legacy saves');
  const evs = [];
  stepMilestones(out, seed, evs);
  assert.equal(evs.length, 0, 'legacy run does not evaluate skipped milestones');
  // corrupt shapes are repaired
  const repaired = hydrateMilestones({ evaluated: ['nope', 'day20_routine'], history: 'x', done: 'x', missed: null });
  assert.deepEqual(repaired.evaluated, ['day20_routine']);
  assert.deepEqual(repaired.history, []);
  assert.equal(repaired.done, 0);
  assert.equal(repaired.missed, 0);
  // fresh save with milestones present but legacy=false keeps evaluated empty
  const fresh = hydrateMilestones(defaultMilestonesState(), { legacy: false, clockMin: dayClock(45, 0) });
  assert.deepEqual(fresh.evaluated, []);
});

test('S42 applyEffect: positive XP path is the only one reachable for milestones', () => {
  const s = mkState();
  const xp = s.operator.xp;
  applyEffect(s, 'xp', 120, []);
  assert.ok(s.operator.xp > xp);
  applyEffect(s, 'xp', -120, []);
  assert.equal(s.operator.xp > xp, true, 'negative XP is ignored (no accidental penalty API)');
});

// ═══════════ 5. i18n coverage ═══════════
test('S42 i18n: every new key exists in TH and EN with different text', () => {
  setLang('th');
  const keys = [];
  for (const id of ['harvest_push', 'crisis_ready']) keys.push(`directive.${id}.name`, `directive.${id}.goal`);
  for (const k of ['name', 'desc', 'choice.rebuild', 'choice.wipe', 'choice.ignore']) keys.push(`crisis.backup_corrupt.${k}`);
  keys.push('decision.art.backup_corrupt', 'fx.backup_revoked', 'fx.history_lost', 'toast.directive_offer_named', 'toast.milestone_done', 'toast.milestone_missed', 'milestone.next', 'milestone.allDone', 'alert.milestone_done', 'alert.milestone_missed');
  for (const m of MILESTONES) keys.push(`milestone.${m.id}.name`, `milestone.${m.id}.goal`);
  for (const k of ['harvests', 'compost', 'stress', 'crises', 'hp', 'runway', 'directives', 'drills', 'greeted', 'backup']) keys.push(`milestone.cond.${k}`);
  for (const k of keys) {
    assert.ok(hasKey(k), `key exists: ${k}`);
    setLang('th');
    const th = t(k);
    setLang('en');
    const en = t(k);
    assert.ok(th && en, `both languages: ${k}`);
    assert.notEqual(th, en, `TH differs from EN: ${k}`);
  }
  setLang('th');
});

test('S42 i18n: effectText resolves backup_revoked / history_lost; alertText resolves milestone names', () => {
  setLang('th');
  assert.notEqual(effectText({ code: 'backup_revoked' }), 'fx.backup_revoked');
  assert.notEqual(effectText({ code: 'history_lost' }), 'fx.history_lost');
  setLang('en');
  assert.match(effectText({ code: 'backup_revoked' }), /revoked/i);
  assert.match(effectText({ code: 'history_lost' }), /2,000 kcal/);

  const s = mkState();
  s.stats.harvests = 5; s.stats.compostApplied = 1; s.operator.stress = 20;
  s.clockMin = dayClock(20, 6 * 60);
  stepMilestones(s, seed, []);
  setLang('th');
  const done = alertText(s.alerts[0], s);
  assert.ok(done.includes('คืนปกติ'), 'alert names the milestone in TH');
  assert.ok(done.includes('XP'), 'alert shows the real reward');
  assert.ok(!done.includes('{'), 'no unresolved placeholder');

  const s2 = mkState();
  s2.clockMin = dayClock(20, 6 * 60);
  stepMilestones(s2, seed, []);
  setLang('en');
  const miss = alertText(s2.alerts[0], s2);
  assert.ok(miss.includes('ROUTINE ESTABLISHED'));
  assert.ok(miss.includes('harvests'));
  assert.ok(miss.includes('compost'));
  assert.ok(!miss.includes('{'));
  setLang('th');
});

test('S42 command card source: directive card renders the next milestone line and is part of the cache sig', async () => {
  const { readFileSync } = await import('node:fs');
  const src = readFileSync(new URL('../src/ui/command.js', import.meta.url), 'utf8');
  assert.ok(src.includes('nextMilestone(state)'), 'command.js reads nextMilestone');
  assert.ok(src.includes('data-b="dirMilestone"'), 'milestone line has a data hook');
  assert.ok((src.match(/\$\{msHtml\}/g) || []).length === 3, 'msHtml appended in offer / active / idle branches');
  assert.ok(src.includes('|ms:${nextMs ? nextMs.id : \'none\'}'), 'milestone id part of the render signature');
  const css = readFileSync(new URL('../styles/components.css', import.meta.url), 'utf8');
  assert.ok(css.includes('.dir-ms {'), 'milestone line styled');
  const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  assert.ok(sw.includes("./src/milestones.js"), 'sw.js precaches milestones.js');
  const main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
  assert.ok(main.includes("toast.directive_offer_named"), 'offer toast uses the named contract string');
  assert.ok(main.includes("case 'milestone'"), 'main handles milestone events');
});
