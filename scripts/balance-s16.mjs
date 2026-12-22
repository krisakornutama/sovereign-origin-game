#!/usr/bin/env node
// scripts/balance-s16.mjs — S16d balance probe for the Living Outpost systems
// (home events + visitors). It reuses the same sensible `steward` auto-policy as
// scripts/balance-sim.mjs and adds three ways of *answering* the S16 decision cards:
//
//   absent   — never answers the S16 cards (timeout only) = the `npm run sim` steward baseline
//   careful  — reads the room: knocks are answered from inside (safe), leaks are shut off and
//              repaired properly, visitors are reviewed and only greeted on a friendly `feed`
//              clue without a `scout` clue
//   trusting — opens the door at night (porch lights on first) and greets every visitor
//
// Output shows how the S16 systems move 90-day outcomes for a thoughtful vs. a gullible player.
// It never touches the canonical 4-strategy baseline (`npm run sim`); it is a separate probe.
//
// Usage: node scripts/balance-s16.mjs [--days N] [--seed N] [--json] [--only absent|careful|trusting]

import { loadSeed } from '../src/seed.js';
import { createInitialState } from '../src/state.js';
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
} from '../src/simulation.js';
import { resolveCrisis } from '../src/events.js';
import { runRestoreDrill } from '../src/ops.js';
import { dayOf, hourOf } from '../src/util.js';
import { homeChoose } from '../src/homeEvents.js';
import { markVisitorClipViewed, visitorChoose } from '../src/visitors.js';

const MODES = ['absent', 'careful', 'trusting'];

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

/** S16d: how a player answers the S16b home cards and the S16c visitor cards. */
function s16Policy(state, seed, mode, counters) {
  if (mode === 'absent') return;

  // Home events
  const he = state.home && state.home.event;
  if (he) {
    if (he.kind === 'knock' && he.step === 'decide') {
      if (mode === 'careful') {
        homeChoose(state, seed, 'talk'); // safe: neighbor leaves a part, thief only rattles the door
      } else {
        // trusting: light the porch first, then open the door (bypass the 2-min relay guard — an emergency switch)
        if (state.energy.relays.LIGHTS) state.energy.relays.LIGHTS.on = true;
        homeChoose(state, seed, 'open');
      }
    } else if (he.kind === 'leak' && he.step !== 'working') {
      const order = { decide: 'shutoff', locate: 'trace', isolate: 'valve', patch: (state.home.parts || 0) >= 1 ? 'patch' : 'tape', test: 'test' };
      const pick = order[he.step];
      if (pick) {
        const r = homeChoose(state, seed, pick);
        if (r && r.ok) counters.homeChoices += 1;
      }
    }
  }

  // Visitors
  const ve = state.visitors && state.visitors.event;
  if (ve) {
    if (!ve.viewed) markVisitorClipViewed(state);
    let choice = 'greet';
    if (mode === 'careful') {
      const clues = (ve.clues || []).map((c) => c.id);
      choice = clues.includes('feed') ? 'greet' : 'turn_away'; // feed is the friendly tell; help / scout alone are too risky
    }
    const r = visitorChoose(state, seed, choice);
    if (r && r.ok) counters.visitorChoices += 1;
  }
}

function runMode(name, seed, days, seedInt) {
  const state = createInitialState(seed, seedInt != null ? { seedInt } : {});
  const endClock = state.clockMin + days * 1440;
  const acc = { lastStudy: -1e9 };
  const counters = { homeChoices: 0, visitorChoices: 0 };
  let nextThink = state.clockMin;
  let minSoc = state.energy.battery.soc;
  let maxStress = state.operator.stress;
  let error = null;
  try {
    while (state.status === 'playing' && state.clockMin < endClock) {
      if (state.clockMin >= nextThink) {
        stewardPolicy(state, seed, acc, true);
        if (state.status !== 'playing') break;
        s16Policy(state, seed, name, counters);
        nextThink = state.clockMin + 15;
        if (state.status !== 'playing') break;
      }
      stepMinute(state, seed);
      minSoc = Math.min(minSoc, state.energy.battery.soc);
      maxStress = Math.max(maxStress, state.operator.stress);
    }
  } catch (err) {
    error = err && err.stack ? err.stack : String(err);
  }
  const V = state.visitors || {};
  const H = state.home || {};
  return {
    mode: name,
    daysLived: Number(((state.clockMin - 360) / 1440).toFixed(2)),
    status: state.status,
    reason: state.defeatReason || '',
    runwayDays: Number(computeRunway(state).toFixed(1)),
    hp: Math.round(state.operator.hp),
    stress: Math.round(state.operator.stress),
    maxStress: Math.round(maxStress),
    xp: state.operator.xp,
    parts: H.parts | 0,
    kcalDry: Math.round(state.food.kcalDry),
    kcalFresh: Math.round(state.food.kcalFresh),
    waterL: Math.round(state.farm.water.tankL),
    minSoc: Number(minSoc.toFixed(1)),
    blackouts: state.stats.blackouts,
    crises: state.stats.crises || 0,
    home: { ...(H.stats || {}) },
    visitors: { ...(V.stats || {}) },
    trust: JSON.parse(JSON.stringify(V.trust || {})),
    heat: JSON.parse(JSON.stringify(V.heat || {})),
    choices: counters,
    error,
  };
}

function fmt(r) {
  const v = r.visitors || {};
  const h = r.home || {};
  return [
    r.mode.padEnd(9),
    `${r.daysLived.toFixed(1)}/90`.padEnd(10),
    r.status.padEnd(8),
    (r.reason || '—').padEnd(11),
    `runway ${String(r.runwayDays).padStart(6)}d`,
    `hp ${String(r.hp).padStart(3)}`,
    `stress ${String(r.stress).padStart(2)}`,
    `dry ${String(r.kcalDry).padStart(6)}`,
    `water ${String(r.waterL).padStart(4)}`,
    `parts ${r.parts}`,
    `| visit ${String(v.visits || 0).padStart(2)} greet ${String(v.greeted || 0).padStart(2)} turn ${String(v.turned || 0).padStart(2)} miss ${String(v.ignored || 0).padStart(2)} robbed ${String(v.robbed || 0).padStart(2)} gifts ${String(v.gifts || 0).padStart(2)} rare ${v.rare || 0}`,
    `| home knock ${String(h.knock || 0).padStart(2)} leak ${String(h.leak || 0).padStart(2)} fixed ${String(h.fixed || 0).padStart(2)} taped ${h.taped || 0} robbed ${h.robbed || 0} injured ${h.injured || 0} miss ${h.ignored || 0}`,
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
    if (!args.json) console.log(fmt(r));
  }
  const failed = results.filter((r) => r.error);
  if (args.json) console.log(JSON.stringify({ days: args.days, ok: failed.length === 0, results }, null, 2));
  else {
    console.log('');
    console.log(`S16 Living Outpost balance probe · horizon ${args.days}d · ${failed.length ? 'FAIL' : 'PASS'} — home events + visitors vs. the steward baseline`);
  }
  return failed.length ? 1 : 0;
}

process.exitCode = await main();
