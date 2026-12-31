#!/usr/bin/env node
// scripts/sim/life-probe.mjs — S59 Phase 3 balance probe: routine scenes + SENSES relief.
// Reuses the same sensible `steward` auto-policy as scripts/balance-sim.mjs (canonical) and the
// `absent` S16 mode (no home/visitor answers) and adds daily OUTPOST LIFE usage:
//
//   steward      — no scenes at all (= the canonical `npm run sim` steward baseline)
//   life-senses  — completes SENSES once per game day at 13:00 (stress −4, once/day)
//   life-routine — completes WAKE 05–06 (stress −2 + clock moves to 07:00), SHOWER 11 (−1),
//                  GARDEN 16 (−2), KITCHEN 20 (−1), NIGHT 23 (−2) every game day
//   life-all     — both of the above
//
// It never touches the canonical 4-strategy baseline (`npm run sim`); it is a separate probe.
// Usage: node scripts/sim/life-probe.mjs [--days N] [--seed N] [--json] [--only MODE]
// npm script: npm run sim:life

import { loadSeed } from '../../src/seed.js';
import { createInitialState } from '../../src/state.js';
import {
  applyCompost,
  buyFeed,
  computeRunway,
  harvestPlot,
  meditate,
  replantPlot,
  rest6h,
  setRelay,
  startCompostBatch,
  stepMinute,
  studySkill,
} from '../../src/simulation.js';
import { resolveCrisis } from '../../src/events.js';
import { acceptDirective } from '../../src/directives.js';
import { visitorChoose } from '../../src/visitors.js';
import { runRestoreDrill } from '../../src/ops.js';
import { dayOf, hourOf } from '../../src/util.js';
import { applySceneRelief, sceneClockTarget } from '../../src/scenes/effects.js';
import { runStrategy } from '../balance-sim.mjs';

const MODES = ['steward', 'life-senses', 'life-routine', 'life-all'];
// Compared fields must match `runStrategy('steward', ...)` from scripts/balance-sim.mjs. The
// canonical numbers are computed live (not hard-coded) so balance changes never leave a stale
// baseline behind; a mismatch now means the hand-kept stewardPolicy here drifted from canonical.
const BASELINE_FIELDS = ['daysLived', 'runwayDays', 'hp', 'stress', 'harvests', 'spoiledKcal', 'blackouts'];

function parseArgs(argv) {
  const out = { days: 90, seedInt: undefined, json: false, only: null };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--json') out.json = true;
    else if (a === '--days') out.days = Number(argv[++i]);
    else if (a === '--seed') out.seedInt = Number(argv[++i]);
    else if (a === '--only') out.only = argv[++i];
    else throw new Error(`unknown argument: ${a}`);
  }
  if (out.only && !MODES.includes(out.only)) throw new Error(`--only must be one of ${MODES.join(', ')}`);
  if (!Number.isFinite(out.days) || out.days < 1 || out.days > 3650) throw new Error('--days must be 1..3650');
  return out;
}

function badWeather(w) {
  return w === 'HEAVY_RAIN' || w === 'STORM';
}

function stewardCrisisChoice(state, active) {
  if (active.id === 'storm_outage') return 'shed';
  if (active.id === 'thermal_spike') return 'cool';
  if (active.id === 'service_crash') return state.ops.restoreDrill.verified ? 'rollback' : 'restart';
  if (active.id === 'backup_corrupt') return 'rebuild'; // S42: rollback is not an option here
  if (active.id === 'battery_thermal') return 'shade';
  if (active.id === 'perimeter_breach') return 'lights';
  if (active.id === 'sensor_drift') return 'recalibrate';
  if (active.id === 'supply_freeze') return 'ration';
  if (active.id === 'blight_outbreak') {
    const b = state.farm.compost && state.farm.compost.batch;
    return b && b.status === 'ready' ? 'compost' : 'isolate';
  }
  return null;
}

/** Same steward policy as scripts/balance-sim.mjs (kept in sync by hand — that script is canonical). */
function stewardPolicy(state, seed, acc, advanced = true) {
  const E = state.energy;
  const hour = hourOf(state.clockMin);
  const day = dayOf(state.clockMin);

  if (state.crisis && state.crisis.active) {
    const pick = stewardCrisisChoice(state, state.crisis.active);
    if (pick) resolveCrisis(state, seed, pick);
  }
  if (state.directives && state.directives.offer) acceptDirective(state, seed);
  if (state.visitors && state.visitors.event) visitorChoose(state, seed, 'greet');

  for (const p of state.farm.plots) {
    if (p.dead) replantPlot(state, seed, p.id);
    else if (p.status === 'ready') {
      harvestPlot(state, seed, p.id);
      replantPlot(state, seed, p.id);
    } else if (p.status === 'fallow') replantPlot(state, seed, p.id);
  }
  const cp = state.farm.compost;
  if (cp.batch && cp.batch.status === 'ready') {
    const target = state.farm.plots
      .filter((p) => !p.dead && p.status === 'growing')
      .sort((a, b) => Math.min(a.n, a.p, a.k) - Math.min(b.n, b.p, b.k))[0];
    if (target) applyCompost(state, seed, target.id);
  } else if (!cp.batch && cp.wasteKg >= 5) {
    startCompostBatch(state, seed);
  }
  const L = state.farm.livestock;
  if (L.feedKg < 8 && state.food.kcalDry > 24000 && L.feedKg <= L.feedMaxKg - 10) buyFeed(state, seed);
  const drill = state.ops.restoreDrill;
  if (hour >= 4 && state.ops.lastBackup.status === 'OK' && drill.lastDrillDay !== day) runRestoreDrill(state, seed);

  const o = state.operator;
  if ((o.sleepDebtH > 3 || o.stamina < 25) && (hour >= 21 || hour < 3)) {
    rest6h(state, seed);
    return;
  }
  if (o.stress > 60) {
    meditate(state, seed);
    return;
  }
  if (advanced && o.stress < 40 && o.stamina > 45 && o.sleepDebtH < 2 && hour >= 9 && hour < 18) {
    if (state.clockMin - acc.lastStudy >= 180) {
      acc.lastStudy = state.clockMin;
      studySkill(state, seed);
      return;
    }
  }
  if (!advanced) return;
  const soc = E.battery.soc;
  const wxNow = state.weather.current;
  const wxNext = (state.forecast && state.forecast[0] && state.forecast[0].weather) || 'SUNNY';
  const badWx = badWeather(wxNow) || badWeather(wxNext);
  const wantLights = !badWx && soc > 40 && hour >= 18 && hour < 22;
  if (E.relays.LIGHTS.on !== wantLights) setRelay(state, seed, 'LIGHTS', wantLights, 'rule');
  let wantCam = E.relays.CAMERAS.on;
  if (badWx ? soc < 70 : soc < 26) wantCam = false;
  else if (!badWx && soc > 40) wantCam = true;
  if (E.relays.CAMERAS.on !== wantCam) setRelay(state, seed, 'CAMERAS', wantCam, 'rule');
}

/**
 * Daily OUTPOST LIFE usage, mirroring the real client:
 *  • routine scenes grant relief once per game day each; WAKE finished at 05–06 moves the clock
 *    to 07:00 by stepping the simulation minute by minute (exactly what main.js does);
 *  • SENSES completed once per game day grants its relief.
 */
function lifePolicy(state, seed, mode, acc) {
  const hour = hourOf(state.clockMin);
  const day = dayOf(state.clockMin);
  if (acc.lifeDay !== day) {
    acc.lifeDay = day;
    acc.done = {};
  }
  const d = acc.done;
  const wantSenses = mode === 'life-senses' || mode === 'life-all';
  const wantRoutine = mode === 'life-routine' || mode === 'life-all';

  if (wantRoutine && !d.WAKE && hour >= 5 && hour < 7) {
    d.WAKE = true;
    const r = applySceneRelief(state, 'WAKE');
    acc.relief += r.applied;
    const target = sceneClockTarget(state, 'WAKE');
    if (target != null) {
      let steps = 0;
      while (state.status === 'playing' && state.clockMin < target && steps < 180) {
        stepMinute(state, seed);
        steps += 1;
      }
      acc.wakeJumps += 1;
    }
    return true;
  }
  const routine = [
    ['SHOWER', 11],
    ['GARDEN', 16],
    ['KITCHEN', 20],
    ['NIGHT', 23],
  ];
  if (wantRoutine) {
    for (const [id, h] of routine) {
      if (!d[id] && hour === h) {
        d[id] = true;
        const r = applySceneRelief(state, id);
        acc.relief += r.applied;
        return true;
      }
    }
  }
  if (wantSenses && !d.senses && hour === 13) {
    d.senses = true;
    const r = applySceneRelief(state, 'senses');
    acc.relief += r.applied;
    return true;
  }
  return false;
}

function runMode(name, seed, days, seedInt) {
  const state = createInitialState(seed, seedInt != null ? { seedInt } : {});
  const endClock = state.clockMin + days * 1440;
  const acc = { lastStudy: -1e9, lifeDay: 0, done: {}, relief: 0, wakeJumps: 0 };
  let nextThink = state.clockMin;
  let minSoc = state.energy.battery.soc;
  let maxStress = state.operator.stress;
  let minStress = state.operator.stress;
  let error = null;
  try {
    while (state.status === 'playing' && state.clockMin < endClock) {
      if (state.clockMin >= nextThink) {
        stewardPolicy(state, seed, acc, true);
        if (state.status !== 'playing') break;
        if (name !== 'steward') lifePolicy(state, seed, name, acc);
        nextThink = state.clockMin + 15;
        if (state.status !== 'playing') break;
      }
      stepMinute(state, seed);
      minSoc = Math.min(minSoc, state.energy.battery.soc);
      maxStress = Math.max(maxStress, state.operator.stress);
      minStress = Math.min(minStress, state.operator.stress);
      if (state.clockMin > endClock + 15 * 1440) {
        error = 'clock-runaway';
        break;
      }
    }
  } catch (err) {
    error = err && err.stack ? err.stack : String(err);
  }
  return {
    mode: name,
    daysLived: Number(((state.clockMin - 360) / 1440).toFixed(2)),
    status: state.status,
    reason: state.defeatReason || '',
    runwayDays: Number(computeRunway(state).toFixed(1)),
    hp: Math.round(state.operator.hp),
    stress: Math.round(state.operator.stress),
    maxStress: Number(maxStress.toFixed(1)),
    minStress: Number(minStress.toFixed(1)),
    xp: state.operator.xp,
    harvests: state.stats.harvests,
    harvestKcal: Math.round(state.stats.harvestedKcal),
    spoiledKcal: Math.round(state.stats.spoiledKcal),
    blackouts: state.stats.blackouts,
    crises: state.stats.crises || 0,
    crisesHandled: state.stats.crisesHandled || 0,
    reliefTotal: Number(acc.relief.toFixed(1)),
    wakeJumps: acc.wakeJumps,
    finalStressRaw: Number(state.operator.stress.toFixed(2)),
    minSoc: Number(minSoc.toFixed(1)),
    error,
  };
}

function fmt(r, base) {
  const d = base && base !== r ? (v, b) => `${v - b >= 0 ? '+' : ''}${(v - b).toFixed(1)}` : () => '';
  return [
    r.mode.padEnd(12),
    `${r.daysLived.toFixed(1)}/90`.padEnd(11),
    r.status.padEnd(8),
    (r.reason || '—').padEnd(11),
    `runway ${String(r.runwayDays).padStart(6)}d`,
    `hp ${String(r.hp).padStart(3)}`,
    `stress ${String(r.stress).padStart(3)} (${r.minStress}..${r.maxStress})`,
    `harv ${String(r.harvests).padStart(2)}`,
    `spoiled ${String(r.spoiledKcal).padStart(6)}`,
    `blackout ${r.blackouts}`,
    `crises ${r.crises}/${r.crisesHandled}`,
    `relief ${String(r.reliefTotal).padStart(5)}`,
    `wake→07:00 ${String(r.wakeJumps).padStart(2)}`,
    base ? `Δ ${d(r.runwayDays, base.runwayDays)} runway · Δ ${d(r.stress, base.stress)} stress · Δ ${d(r.hp, base.hp)} hp` : '',
    r.error ? 'ERROR' : 'ok',
  ].join('  ');
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const seed = await loadSeed();
  const modes = args.only ? [args.only] : MODES;
  const results = [];
  for (const m of modes) {
    const r = runMode(m, seed, args.days, args.seedInt);
    results.push(r);
  }
  const base = results.find((r) => r.mode === 'steward') || null;
  const failed = results.filter((r) => r.error);
  // Live canonical baseline (same seed / horizon / seedInt as the probe rows).
  const canonical = base ? runStrategy('steward', seed, args.days, args.seedInt) : null;
  const diffFields = base && canonical ? BASELINE_FIELDS.filter((k) => base[k] !== canonical[k]) : [];
  const canonicalOk = !!base && !!canonical && diffFields.length === 0;
  if (args.json) {
    console.log(JSON.stringify({
      days: args.days,
      canonicalBaselineMatch: base ? canonicalOk : null,
      canonical: canonical ? Object.fromEntries(BASELINE_FIELDS.map((k) => [k, canonical[k]])) : null,
      diffFields,
      ok: failed.length === 0,
      results,
    }, null, 2));
  } else {
    for (const r of results) console.log(fmt(r, base));
    console.log('');
    if (base) {
      const shown = BASELINE_FIELDS.map((k) => `${k} ${canonical[k]}`).join(', ');
      console.log(`baseline check: steward row ${canonicalOk ? 'matches' : `DIFFERS FROM (${diffFields.join(', ')})`} the canonical balance-sim steward (${shown})`);
    }
    console.log(`LIFE phase-3 balance probe · horizon ${args.days}d · ${failed.length ? 'FAIL' : 'PASS'} — routine scenes + SENSES relief vs. the steward baseline`);
    for (const f of failed) console.error(`[${f.mode}] ${f.error}`);
  }
  return failed.length || (base && !canonicalOk) ? 1 : 0;
}

process.exitCode = await main();
