#!/usr/bin/env node
// scripts/balance-sim.mjs — headless balance / NaN sanity run (no DOM, no browser).
//
// Strategies:
//   idle     — never touches anything (shows the natural decline without a steward)
//   steward  — auto-policy every 15 game-min: harvest/replant, compost, feed, drill, rest, study + load discipline
//   farmer   — same farm/crisis/wellbeing care as steward, but no load discipline and no studying (casual player)
//   careless — switches the freezer off on Day 1 and does nothing else (cold-chain failure path)
//
// Usage:
//   npm run sim                        # all strategies, 90 days
//   npm run sim -- --days 30           # custom horizon
//   npm run sim -- --quick             # 10 days, used by `npm run check`
//   npm run sim -- --strategy steward  # single strategy
//   npm run sim -- --json              # machine-readable output
// Exit code is non-zero when any non-finite number appears or a strategy throws.

import { pathToFileURL } from 'node:url';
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
import { acceptDirective } from '../src/directives.js';
import { visitorChoose } from '../src/visitors.js';
import { runRestoreDrill } from '../src/ops.js';
import { firedBeatIds, storyBeatSummary } from '../src/storyBeats.js'; // P1: optional story telemetry (opts.collectStory)
import { evidenceOf, gateStyleOf } from '../src/storyState.js';
import { dayOf, fmtHM, hourOf } from '../src/util.js';

const STRATEGIES = ['idle', 'steward', 'farmer', 'careless'];
const ALLOWED = new Set(['--days', '--quick', '--strategy', '--json', '--seed', '--help', '--trace']);

function parseArgs(argv) {
  const out = { days: 90, daysSet: false, quick: false, strategy: null, json: false, seedInt: undefined, trace: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!ALLOWED.has(a)) throw new Error(`unknown argument: ${a}`);
    if (a === '--quick') out.quick = true;
    else if (a === '--json') out.json = true;
    else if (a === '--trace') out.trace = true;
    else if (a === '--days') {
      out.days = Number(argv[++i]);
      out.daysSet = true;
    } else if (a === '--strategy') out.strategy = argv[++i];
    else if (a === '--seed') out.seedInt = Number(argv[++i]);
    else if (a === '--help') out.help = true;
  }
  if (out.quick && !out.daysSet) out.days = 10;
  if (out.strategy && !STRATEGIES.includes(out.strategy)) {
    throw new Error(`unknown strategy "${out.strategy}" (expected one of: ${STRATEGIES.join(', ')})`);
  }
  if (!Number.isFinite(out.days) || out.days < 1 || out.days > 3650) throw new Error('--days must be 1..3650');
  return out;
}

function findNonFinite(state) {
  const bad = [];
  const chk = (label, v) => {
    if (typeof v !== 'number' || !Number.isFinite(v)) bad.push(label);
  };
  chk('clockMin', state.clockMin);
  const E = state.energy;
  const B = E.battery;
  chk('battery.soc', B.soc);
  chk('battery.soh', B.soh);
  chk('battery.tempC', B.tempC);
  chk('battery.voltage', B.voltage);
  chk('battery.currentA', B.currentA);
  chk('energy.solarW', E.solarW);
  chk('energy.mpptW', E.mpptW);
  chk('energy.netW', E.netW);
  chk('inverter.loadW', E.inverter.loadW);
  chk('inverter.diversionW', E.inverter.diversionW);
  chk('inverter.surplusW', E.inverter.surplusW);
  chk('freezer.tempC', state.freezer.tempC);
  chk('food.kcalDry', state.food.kcalDry);
  chk('food.kcalFresh', state.food.kcalFresh);
  chk('food.spoilageRate', state.food.spoilageRate);
  chk('operator.hp', state.operator.hp);
  chk('operator.stress', state.operator.stress);
  chk('operator.focus', state.operator.focus);
  chk('operator.stamina', state.operator.stamina);
  for (const [k, r] of Object.entries(E.relays)) {
    chk(`relay.${k}.watts`, r.watts);
    chk(`relay.${k}.drawW`, r.drawW);
  }
  for (const p of state.farm.plots) {
    chk(`plot.${p.id}.moisture`, p.moisture);
    chk(`plot.${p.id}.growth`, p.growth);
    chk(`plot.${p.id}.health`, p.health);
    chk(`plot.${p.id}.n`, p.n);
    chk(`plot.${p.id}.p`, p.p);
    chk(`plot.${p.id}.k`, p.k);
  }
  chk('farm.water.tankL', state.farm.water.tankL);
  chk('livestock.feedKg', state.farm.livestock.feedKg);
  chk('ops.sysHealthPct', state.ops.sysHealthPct);
  chk('ops.uptimePct', state.ops.uptimePct);
  const h = E.history[E.history.length - 1];
  if (h) {
    chk('history.soc', h.soc);
    chk('history.solarW', h.solarW);
    chk('history.loadW', h.loadW);
  }
  return bad;
}

/** A sensible human-like auto-policy (does NOT touch anything privileged). */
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

function stewardPolicy(state, seed, acc, advanced = true) {
  const E = state.energy;
  const hour = hourOf(state.clockMin);
  const day = dayOf(state.clockMin);

  // 0) Respond to an active crisis immediately
  if (state.crisis && state.crisis.active) {
    const pick = stewardCrisisChoice(state, state.crisis.active);
    if (pick) resolveCrisis(state, seed, pick);
  }

  // 0b) S42: automated mid-game loop — accept any directive offer and greet visitors.
  if (state.directives && state.directives.offer) acceptDirective(state, seed);
  if (state.visitors && state.visitors.event) visitorChoose(state, seed, 'greet');

  // 1) Harvest ready beds and immediately replant; recover dead beds
  for (const p of state.farm.plots) {
    if (p.dead) {
      replantPlot(state, seed, p.id);
    } else if (p.status === 'ready') {
      harvestPlot(state, seed, p.id);
      replantPlot(state, seed, p.id);
    } else if (p.status === 'fallow') {
      replantPlot(state, seed, p.id);
    }
  }

  // 2) Compost loop
  const cp = state.farm.compost;
  if (cp.batch && cp.batch.status === 'ready') {
    const target = state.farm.plots
      .filter((p) => !p.dead && p.status === 'growing')
      .sort((a, b) => Math.min(a.n, a.p, a.k) - Math.min(b.n, b.p, b.k))[0];
    if (target) applyCompost(state, seed, target.id);
  } else if (!cp.batch && cp.wasteKg >= 5) {
    startCompostBatch(state, seed);
  }

  // 3) Keep the coop fed with dry stores (leave a buffer for the operator)
  const L = state.farm.livestock;
  if (L.feedKg < 8 && state.food.kcalDry > 24000 && L.feedKg <= L.feedMaxKg - 10) {
    buyFeed(state, seed);
  }

  // 4) Daily restore drill once the 03:00 backup is green
  const drill = state.ops.restoreDrill;
  if (hour >= 4 && state.ops.lastBackup.status === 'OK' && drill.lastDrillDay !== day) {
    runRestoreDrill(state, seed);
  }

  // 5) Operator wellbeing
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

  // 6) Load discipline (the core energy-management lesson): shed non-essential loads at night
  //    and ahead of bad-weather days; restore them once the battery is healthy again.
  //    The casual `farmer` strategy skips this step to show what happens without energy management.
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

function badWeather(w) {
  return w === 'HEAVY_RAIN' || w === 'STORM';
}

export function runStrategy(name, seed, days, seedInt, trace = false, opts = {}) {
  const state = createInitialState(seed, seedInt != null ? { seedInt } : {});
  const endClock = state.clockMin + days * 1440;
  const acc = { lastStudy: -1e9 };
  const nan = [];
  const storyOn = !!(opts && opts.collectStory); // P1: opt-in story telemetry; default result shape unchanged
  const crisisStarts = [];
  let minSoc = state.energy.battery.soc;
  let maxFreezer = state.freezer.tempC;
  let maxBattery = state.energy.battery.tempC; // S44: battery thermal reachability telemetry
  const crisisMix = {}; // S44: full 90-day crisis start counts (crisis.log is capped at 20)
  let nextThink = state.clockMin;
  let ticks = 0;
  let error = null;
  let traceDay = 0;

  if (name === 'careless') setRelay(state, seed, 'FREEZER', false, 'rule');

  try {
    while (state.status === 'playing' && state.clockMin < endClock) {
      if ((name === 'steward' || name === 'farmer') && state.clockMin >= nextThink) {
        stewardPolicy(state, seed, acc, name === 'steward');
        nextThink = state.clockMin + 15;
        if (state.status !== 'playing') break;
      }
      const tickEvs = stepMinute(state, seed);
      for (const e of tickEvs) {
        if (e.type === 'alert' && e.alert && e.alert.titleKey === 'alert.crisis_start') {
          const id = e.alert.titleParams && e.alert.titleParams.event;
          if (id) crisisMix[id] = (crisisMix[id] || 0) + 1;
          if (storyOn) crisisStarts.push(state.clockMin);
        }
      }
      ticks += 1;
      minSoc = Math.min(minSoc, state.energy.battery.soc);
      maxFreezer = Math.max(maxFreezer, state.freezer.tempC);
      maxBattery = Math.max(maxBattery, state.energy.battery.tempC);
      if (trace && dayOf(state.clockMin) !== traceDay) {
        traceDay = dayOf(state.clockMin);
        const E = state.energy;
        console.log(
          `  [${name}] D${String(traceDay).padStart(2)} ${fmtHM(state.clockMin)} soc=${E.battery.soc.toFixed(1)}% wx=${state.weather.current.padEnd(9)} ` +
            `frz=${state.freezer.tempC.toFixed(1)}°C stress=${state.operator.stress.toFixed(0)} sleep=${state.operator.sleepDebtH.toFixed(1)}h ` +
            `hp=${state.operator.hp.toFixed(0)} food=${Math.round((state.food.kcalDry + state.food.kcalFresh) / 1000)}k ` +
            `runway=${computeRunway(state).toFixed(1)}d harv=${state.stats.harvests} spoiled=${Math.round(state.stats.spoiledKcal / 1000)}k ` +
            `blackouts=${state.stats.blackouts} plots=${state.farm.plots.map((p) => (p.dead ? 'X' : p.status[0]) + Math.round(p.moisture)).join(',')}`
        );
      }
      if (ticks % 30 === 0 && nan.length < 6) {
        for (const label of findNonFinite(state)) {
          if (nan.length < 6) nan.push(`${label}@t${state.clockMin}`);
        }
      }
      if (state.clockMin > endClock + 15 * 1440) {
        nan.push('clock-runaway');
        break;
      }
    }
    if (nan.length < 6) {
      for (const label of findNonFinite(state)) if (nan.length < 6) nan.push(`${label}@end`);
    }
  } catch (err) {
    error = err && err.stack ? err.stack : String(err);
  }

  return {
    strategy: name,
    requestedDays: days,
    daysLived: Number(((state.clockMin - 360) / 1440).toFixed(2)),
    day: dayOf(state.clockMin),
    ticks,
    status: state.status,
    reason: state.defeatReason || '',
    runwayDays: Number(computeRunway(state).toFixed(1)),
    minSoc: Number(minSoc.toFixed(1)),
    finalSoc: Number(state.energy.battery.soc.toFixed(1)),
    maxBatteryC: Number(maxBattery.toFixed(2)), // S44
    maxFreezerC: Number(maxFreezer.toFixed(1)),
    blackouts: state.stats.blackouts,
    harvests: state.stats.harvests,
    compostApplied: state.stats.compostApplied,
    drills: state.stats.drills,
    spoiledKcal: Math.round(state.stats.spoiledKcal),
    harvestedKcal: Math.round(state.stats.harvestedKcal),
    eggsProduced: Number(state.stats.eggsProduced.toFixed(1)),
    kcalDry: Math.round(state.food.kcalDry),
    kcalFresh: Math.round(state.food.kcalFresh),
    feedKg: Number(state.farm.livestock.feedKg.toFixed(1)),
    alerts: state.stats.alertsSent,
    ruleFires: state.stats.ruleFires,
    crises: state.stats.crises || 0,
    crisesHandled: state.stats.crisesHandled || 0,
    crisesByType: (state.crisis && Array.isArray(state.crisis.log) ? state.crisis.log : []).reduce((m, e) => {
      const k = `${e.event}${e.timeout ? ':timeout' : ''}`;
      m[k] = (m[k] || 0) + 1;
      return m;
    }, {}),
    crisisMix, // S44: every crisis started in the full run (not capped like crisis.log)
    directivesCompleted: (state.directives && state.directives.completed) || 0,
    directivesFailed: (state.directives && state.directives.failed) || 0,
    milestonesDone: (state.milestones && state.milestones.done) || 0,
    milestonesMissed: (state.milestones && state.milestones.missed) || 0,
    milestoneHistory: (state.milestones && Array.isArray(state.milestones.history) ? state.milestones.history : [])
      .slice()
      .reverse()
      .map((h) => ({ id: h.id, day: h.day, result: h.result, missed: h.missed || [] })), // S44: chronological
    crisisLog: (state.crisis && state.crisis.log ? state.crisis.log.length : 0),
    // S71: visitor + home-event outcome counts so the timing probe can show before/after deltas.
    visitorStats: { ...((state.visitors && state.visitors.stats) || {}) },
    homeStats: { ...((state.home && state.home.stats) || {}) },
    hp: Math.round(state.operator.hp),
    stress: Math.round(state.operator.stress),
    xp: state.operator.xp,
    nan,
    error,
    ...(storyOn
      ? {
          story: {
            fired: firedBeatIds(state),
            summary: storyBeatSummary(state),
            evidence: evidenceOf(state).map((e) => ({ id: e.id, kind: e.kind, source: e.source, key: e.key, clock: e.clock, day: e.day })),
            gate: gateStyleOf(state),
            flags: { ...((state.story && state.story.flags) || {}) },
            // Count from alertState, not from tick events: rest6h() inside the policy advances minutes
            // internally and discards its event array, so an outer-loop count can miss a rest-time fire.
            storyAlerts: Object.entries(state.alertState || {}).filter(([k, v]) => k.startsWith('STORY:') && v && v.active && v.lastSentClock >= 0).length,
            crisisStarts,
          },
        }
      : {}),
  };
}

export function fmtRow(r) {
  const cols = [
    r.strategy.padEnd(9),
    `${r.daysLived.toFixed(1)}/${r.requestedDays}`.padEnd(11),
    r.status.padEnd(8),
    (r.reason || '—').padEnd(16),
    `${r.runwayDays.toFixed(1)}d`.padStart(7),
    `${r.minSoc.toFixed(1)}%`.padStart(7),
    `${r.maxFreezerC.toFixed(1)}°C`.padStart(7),
    String(r.blackouts).padStart(5),
    String(r.harvests).padStart(5),
    String(r.compostApplied).padStart(4),
    String(r.spoiledKcal).padStart(9),
    String(r.alerts).padStart(5),
    String(r.ruleFires).padStart(5),
    String(r.crises).padStart(5),
    `${r.directivesCompleted}/${r.directivesFailed}`.padEnd(5),
    `${r.milestonesDone}/${r.milestonesMissed}`.padEnd(4),
    String(r.hp).padStart(4),
    r.error ? 'ERROR' : r.nan.length ? `NaN(${r.nan.length})` : 'ok',
  ];
  return cols.join('  ');
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    console.log('Usage: node scripts/balance-sim.mjs [--days N] [--quick] [--strategy idle|steward|farmer|careless] [--seed N] [--json]');
    return 0;
  }
  const seed = await loadSeed();
  const names = args.strategy ? [args.strategy] : STRATEGIES;
  const results = [];
  const t0 = Date.now();
  for (const name of names) {
    const r = runStrategy(name, seed, args.days, args.seedInt, args.trace);
    results.push(r);
    if (!args.json) console.log(fmtRow(r));
  }
  const failed = results.filter((r) => r.error || r.nan.length > 0);
  if (args.json) {
    console.log(JSON.stringify({ days: args.days, elapsedMs: Date.now() - t0, ok: failed.length === 0, results }, null, 2));
  } else {
    console.log('');
    console.log(
      `SOVEREIGN ORIGIN balance-sim · horizon ${args.days}d · ${Date.now() - t0}ms · ${
        failed.length ? `FAIL (${failed.map((r) => r.strategy).join(', ')})` : 'PASS — finite state, no exceptions'
      }`
    );
    for (const f of failed) {
      if (f.error) console.error(`[${f.strategy}] ${f.error}`);
      if (f.nan.length) console.error(`[${f.strategy}] non-finite: ${f.nan.join(', ')}`);
    }
  }
  return failed.length ? 1 : 0;
}

// S70: importable by scripts/qa/run-season-sim.mjs (before/after probe) — only run main when executed directly.
const isMain = !!process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) process.exitCode = await main();
export { STRATEGIES, main };
