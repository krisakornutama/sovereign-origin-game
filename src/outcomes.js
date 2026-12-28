// src/outcomes.js — S74: visible consequences (read-only views over the existing state).
//
// Every helper here DERIVES what the player sees from fields that already exist in the save —
// no balance formula, no save field, no schema change (SAVE_VERSION stays 1). Pure, Node-safe,
// no DOM: the FARM cold chain card, the COMMAND freezer KPI, the WAR-ROOM home card, the LIFE
// operator card and the victory modal read these, and the unit tests + qa:s74 check the numbers.
//
//   pantryItems(state)       per-item food stock (dry + fresh shares), condition + loss per day
//   freezerView(state)       "melting" status, temp series for the graph, short-term trend
//   repairProgress(state)    elapsed / total / remaining minutes of the active repair task
//   operatorSignal(state)    high-stress signal for the operator card (warn >= 45, high >= 70)
//   epiloguePick(state)      deterministic epilogue variant + real run stats for the victory modal

import { summarizeRun } from './state.js';
import { LEAK_STEP_MIN } from './homeEvents.js';

const clamp01 = (v) => Math.min(1, Math.max(0, v));
const num = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);

function s74Hash(n) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

// ── 1. Pantry ledger — real food stock broken into items ────────────────────────────────────

/** Item shares of the two real stock pools (dry stores / fresh stores); shares sum to 1 each. */
export const PANTRY_STOCK = Object.freeze([
  { id: 'rice', kind: 'dry', share: 0.5, nameKey: 'food.item.rice' },
  { id: 'beans', kind: 'dry', share: 0.3, nameKey: 'food.item.beans' },
  { id: 'dry_other', kind: 'dry', share: 0.2, nameKey: 'food.item.dry_other' },
  { id: 'greens', kind: 'fresh', share: 0.35, nameKey: 'food.item.greens' },
  { id: 'eggs', kind: 'fresh', share: 0.25, nameKey: 'food.item.eggs' },
  { id: 'protein', kind: 'fresh', share: 0.4, nameKey: 'food.item.protein' },
]);

/**
 * Per-item stock derived from state.food. Each row: { id, kind, nameKey, kcal, share,
 * status: 'dry' | 'fresh' | 'spoiling' | 'critical' | 'empty', statusKey, lossPerDayKcal, pct }.
 * `lossPerDayKcal` = kcal × state.food.spoilageRate (the real rate the sim applies today) and is
 * 0 when the freezer is below its spoil threshold. Sum of kcal equals kcalDry + kcalFresh.
 */
export function pantryItems(state) {
  const food = (state && state.food) || {};
  const F = (state && state.freezer) || {};
  const dry = Math.max(0, num(food.kcalDry));
  const fresh = Math.max(0, num(food.kcalFresh));
  const rate = clamp01(num(food.spoilageRate));
  const temp = num(F.tempC, 0);
  const spoilC = num(F.spoilC, 8);
  const criticalC = num(F.criticalC, 12);
  const freshStatus = fresh <= 0 ? 'empty' : temp > criticalC ? 'critical' : temp > spoilC ? 'spoiling' : 'fresh';
  const freshKey = { empty: 'food.status.empty', critical: 'food.status.spoiled', spoiling: 'food.status.spoiling', fresh: 'food.status.fresh' }[freshStatus];
  const total = dry + fresh;
  return PANTRY_STOCK.map((it) => {
    const pool = it.kind === 'dry' ? dry : fresh;
    const kcal = pool * it.share;
    const status = it.kind === 'dry' ? 'dry' : freshStatus;
    return {
      id: it.id,
      kind: it.kind,
      nameKey: it.nameKey,
      kcal: Math.round(kcal),
      share: it.share,
      status,
      statusKey: it.kind === 'dry' ? 'food.status.dry' : freshKey,
      lossPerDayKcal: it.kind === 'fresh' && rate > 0 ? Math.round(kcal * rate) : 0,
      pct: total > 0 ? Math.round((kcal / total) * 100) : 0,
    };
  });
}

// ── 2. Freezer — melting status + temperature series for the graph ───────────────────────────

/** S74: freezer view for the card + graph: status, "melting" flag, recent series and trend. */
export function freezerView(state) {
  const F = (state && state.freezer) || {};
  const food = (state && state.food) || {};
  const hist = (state && state.energy && Array.isArray(state.energy.history) && state.energy.history) || [];
  const series = [];
  for (let i = Math.max(0, hist.length - 96); i < hist.length; i++) {
    const p = hist[i];
    if (p && Number.isFinite(Number(p.freezerC)) && Number.isFinite(Number(p.t))) series.push({ t: Number(p.t), c: Number(p.freezerC) });
  }
  const tempC = num(F.tempC, 0);
  const spoilC = num(F.spoilC, 8);
  const criticalC = num(F.criticalC, 12);
  const melting = tempC > spoilC;
  const tone = tempC > criticalC ? 'crit' : melting ? 'warn' : 'safe';
  let rateCPerMin = 0;
  if (series.length >= 2) {
    const a = series[series.length - 2];
    const b = series[series.length - 1];
    const dt = b.t - a.t;
    if (dt > 0) rateCPerMin = (b.c - a.c) / dt;
  }
  return {
    tempC,
    spoilC,
    criticalC,
    cooling: !!F.cooling,
    melting,
    tone,
    statusKey: melting ? 'farm.cold.melting' : 'farm.cold.safe',
    chipKey: melting ? 'farm.cold.meltingChip' : F.cooling ? 'common.cooling' : 'common.idle',
    series,
    samples: series.length,
    rateCPerMin,
    lossKcalPerDay: Math.round(Math.max(0, num(food.kcalFresh)) * clamp01(num(food.spoilageRate))),
  };
}

// ── 3. Repair progress — elapsed / total / remaining minutes of the working step ─────────────

/**
 * S74: progress of the leak repair task that is running right now (home.event.step === 'working').
 * Total comes from the same LEAK_STEP_MIN table the sim uses; remaining is derived from
 * stepDoneClock (which already pauses during a crisis). Returns null when nothing is being worked on.
 */
export function repairProgress(state) {
  const ev = state && state.home && state.home.event;
  if (!ev || ev.kind !== 'leak' || ev.step !== 'working' || !ev.task) return null;
  const total = Number(LEAK_STEP_MIN[ev.task]) || 0;
  const done = num(ev.stepDoneClock, 0);
  if (!(total > 0) || !(done > 0)) return null;
  const clock = num(state.clockMin, 0);
  const remainMin = Math.max(0, Math.min(total, Math.ceil(done - clock)));
  const elapsedMin = Math.max(0, Math.min(total, total - remainMin));
  return {
    task: ev.task,
    stepKey: `home.step.${ev.task}`,
    totalMin: total,
    elapsedMin,
    remainMin,
    pct: Math.round((elapsedMin / total) * 100),
    risky: !!ev.risky,
  };
}

// ── 4. Operator stress signal — high stress gets a visible warning on the operator card ──────

/** S74: stress level for the operator card signal (ok < 45, warn >= 45, high >= 70). */
export function operatorSignal(state) {
  const o = (state && state.operator) || {};
  const stress = Math.round(clamp01(num(o.stress) / 100) * 100);
  const sleepDebtH = num(o.sleepDebtH, 0);
  const impaired = num(o.stress) > 70 || sleepDebtH > 4;
  const level = stress >= 70 || sleepDebtH > 4 ? 'high' : stress >= 45 ? 'warn' : 'ok';
  const key = level === 'high' ? 'life.stressSignal.high' : level === 'warn' ? 'life.stressSignal.warn' : null;
  return { stress, sleepDebtH, impaired, level, key, params: { n: stress, h: sleepDebtH.toFixed(1) } };
}

// ── 5. Epilogue variants — many endings, chosen deterministically from the real run stats ────

export const EPILOGUE_VARIANT_IDS = Object.freeze(['steward', 'gate', 'shut', 'hard', 'quiet', 'spare', 'road']);

/**
 * S74: pick one epilogue variant for the victory modal. Candidates come from what really happened
 * in the run (harvests, knocks answered vs ignored, stress/HP, spoilage, visitor traffic) and the
 * pick inside the candidate pool is a deterministic hash of (worldSeed, day, stats) so the same
 * save always shows the same ending. Params carry the real numbers the copy quotes.
 */
export function epiloguePick(state) {
  if (!state || typeof state !== 'object') return { id: 'road', key: 'modal.victory.epilogue.road', params: {} };
  const s = summarizeRun(state);
  const home = state.home || {};
  const hstats = home.stats || {};
  const log = Array.isArray(home.log) ? home.log : [];
  let answered = 0;
  for (const e of log) if (e && e.kind === 'knock' && (e.choice === 'open' || e.choice === 'talk')) answered += 1;
  const knocks = Math.max(0, num(hstats.knock));
  answered = Math.min(knocks || answered, answered);
  const ignored = Math.max(0, knocks - answered);
  const v = (state.visitors && state.visitors.stats) || {};
  const visits = Math.max(0, num(v.visits));
  const o = state.operator || {};
  const stress = Math.round(num(o.stress));
  const hp = Math.round(num(o.hp));
  const pool = [];
  if (s.harvests >= 10) pool.push('steward', 'steward');
  if (answered > 0 && answered >= ignored) pool.push('gate');
  if (ignored > 0 && ignored > answered) pool.push('shut');
  if (stress >= 60 || hp <= 40) pool.push('hard');
  if (s.harvests === 0 && knocks === 0 && visits === 0) pool.push('quiet');
  if (s.spoilagePct >= 10) pool.push('spare');
  if (!pool.length) pool.push('road');
  const ws = num(state.meta && state.meta.worldSeed);
  const roll = s74Hash(ws * 0.37 + s.day * 13.7 + s.harvests * 3.1 + knocks * 5.3 + visits * 2.7 + stress * 0.61);
  const id = pool[Math.floor(roll * pool.length) % pool.length];
  return {
    id,
    key: `modal.victory.epilogue.${id}`,
    params: {
      d: s.day,
      h: s.harvests,
      k: knocks,
      a: answered,
      i: ignored,
      v: visits,
      g: Math.round(num(v.gifts)),
      s: s.spoilagePct,
      r: s.runwayDays,
      st: stress,
      hp,
      al: s.alertsSent,
      rf: s.ruleFires,
    },
  };
}
