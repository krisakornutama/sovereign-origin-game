// scripts/qa/store-state.mjs — deterministic progressed save states for S14 store screenshots.
//
// Runs the real game core in Node (same seed, same stepMinute) with a simple steward policy so
// the screenshots show real gameplay state: grown plots, harvests, history graphs, a crisis in
// progress and healthy-but-not-perfect metrics. No DOM, no privileged hooks, no gameplay change.
import { loadSeed } from '../../src/seed.js';
import { createInitialState } from '../../src/state.js';
import {
  applyCompost,
  buyFeed,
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
import { runRestoreDrill } from '../../src/ops.js';
import { dayOf, hourOf } from '../../src/util.js';

const STORE_SEED_INT = 0x50c0a1; // documented deterministic seed for the store kit

function badWeather(w) {
  return w === 'HEAVY_RAIN' || w === 'STORM';
}

function crisisChoice(state, active) {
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

/** Same shape as scripts/balance-sim.mjs stewardPolicy (kept local so this stays deterministic). */
function policy(state, seed, acc) {
  const E = state.energy;
  const hour = hourOf(state.clockMin);
  const day = dayOf(state.clockMin);

  if (state.crisis && state.crisis.active) {
    const pick = crisisChoice(state, state.crisis.active);
    if (pick) resolveCrisis(state, seed, pick);
  }
  for (const p of state.farm.plots) {
    if (p.dead || p.status === 'fallow') replantPlot(state, seed, p.id);
    else if (p.status === 'ready') {
      harvestPlot(state, seed, p.id);
      replantPlot(state, seed, p.id);
    }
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
  if (o.stress < 40 && o.stamina > 45 && o.sleepDebtH < 2 && hour >= 9 && hour < 18) {
    if (state.clockMin - acc.lastStudy >= 180) {
      acc.lastStudy = state.clockMin;
      studySkill(state, seed);
      return;
    }
  }
  const soc = E.battery.soc;
  const wxNext = (state.forecast && state.forecast[0] && state.forecast[0].weather) || 'SUNNY';
  const badWx = badWeather(state.weather.current) || badWeather(wxNext);
  const wantLights = !badWx && soc > 40 && hour >= 18 && hour < 22;
  if (E.relays.LIGHTS.on !== wantLights) setRelay(state, seed, 'LIGHTS', wantLights, 'rule');
  let wantCam = E.relays.CAMERAS.on;
  if (badWx ? soc < 70 : soc < 26) wantCam = false;
  else if (!badWx && soc > 40) wantCam = true;
  if (E.relays.CAMERAS.on !== wantCam) setRelay(state, seed, 'CAMERAS', wantCam, 'rule');
}

/**
 * Simulate a real run to { day, hour, minute } and keep a snapshot of the first active crisis.
 * The returned states are plain JSON-ready objects (settings.speed = 0 so the UI is paused).
 */
export async function buildStoreStates({ day = 8, hour = 14, minute = 30 } = {}) {
  const seed = await loadSeed();
  const state = createInitialState(seed, { seedInt: STORE_SEED_INT });
  const acc = { lastStudy: -1e9 };
  const targetClock = (day - 1) * 1440 + hour * 60 + minute;
  let crisisState = null;
  let crisisAt = null;
  let firstCrisis = null;
  let nextThink = state.clockMin;
  let ticks = 0;
  while (state.status === 'playing' && state.clockMin < targetClock && ticks < 60 * 1440) {
    if (state.clockMin >= nextThink) {
      policy(state, seed, acc);
      nextThink = state.clockMin + 15;
      if (state.status !== 'playing') break;
    }
    stepMinute(state, seed);
    ticks += 1;
    if (state.crisis && state.crisis.active) {
      if (!firstCrisis) firstCrisis = { state: JSON.parse(JSON.stringify(state)), at: { day: dayOf(state.clockMin), clockMin: state.clockMin, id: state.crisis.active.id } };
      if (!crisisState && dayOf(state.clockMin) >= 4) {
        crisisState = JSON.parse(JSON.stringify(state));
        crisisAt = { day: dayOf(state.clockMin), clockMin: state.clockMin, id: state.crisis.active.id };
      }
    }
  }
  const monthDay = dayOf(state.clockMin);
  if (!crisisState && firstCrisis) {
    crisisState = firstCrisis.state;
    crisisAt = firstCrisis.at;
  }
  const baseState = JSON.parse(JSON.stringify(state));
  baseState.settings.speed = 0;
  baseState.settings.lang = 'th';
  baseState.settings.warView = 'ops';
  baseState.settings.reduceMotion = true; // stable, animation-free captures
  if (baseState.energy && baseState.energy.history) {
    // keep the last 24h window aligned with the final clock
  }
  if (crisisState) {
    crisisState.settings.speed = 0;
    crisisState.settings.lang = 'th';
    crisisState.settings.warView = 'ops';
    crisisState.settings.reduceMotion = true;
  }
  return {
    seedInt: STORE_SEED_INT,
    state: baseState,
    crisisState,
    crisisAt,
    reached: { day: monthDay, clockMin: baseState.clockMin, status: state.status, ticks },
  };
}
