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
import { LEAK_STEP_MIN, homeSchedule, KNOCK_LATEST_MIN } from './homeEvents.js';
import { camSchedule, regularVisitorId, VISITOR_TIME_SHIFT, VISITOR_LATEST_REGULAR_MIN, VISITOR_LATEST_RARE_MIN } from './camera.js';
import { visitorSchedule } from './visitors.js';
import { WEATHER_DELAY_MIN, weatherDelay, worldWeatherAt } from './weather.js';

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

// ── 6. S71 timing reasons — why a visit / knock came late or was cancelled ───────────────────

/**
 * S71: timing reason for the visitor waiting on the card. Reads the live schedule row for the
 * event (worldSeed + day + startMin) — weatherShift / personaShiftMin / baseStartMin already exist
 * on the schedule rows, so nothing is added to the save. Returns null when the event is not from
 * the schedule (e.g. a hand-staged save) or when nothing shifted.
 */
export function visitorTiming(state) {
  const ev = state && state.visitors && state.visitors.event;
  if (!ev || !Number.isFinite(Number(ev.day)) || !Number.isFinite(Number(ev.startMin))) return null;
  const ws = num(state.meta && state.meta.worldSeed);
  const rows = visitorSchedule(ws, ev.day);
  const row = rows.find((r) => r.startMin === ev.startMin && !!r.rare === !!ev.rare) || rows.find((r) => r.startMin === ev.startMin);
  if (!row) return null;
  const delayMin = row.weatherShift === "heavy_rain" ? WEATHER_DELAY_MIN : 0;
  return {
    delayed: delayMin > 0,
    delayMin,
    weatherShift: row.weatherShift || null,
    personaShiftMin: row.personaShiftMin || 0,
    baseStartMin: row.baseStartMin,
    startMin: row.startMin,
    visitorId: row.visitorId,
    rare: !!row.rare,
  };
}

/** S71: timing reason for the active knock (heavy rain delay), from the live knock schedule row. */
export function knockTiming(state) {
  const ev = state && state.home && state.home.event;
  if (!ev || ev.kind !== "knock" || !Number.isFinite(Number(ev.day))) return null;
  // The knock event stores its start minute in the id (`knock:<day>:<startMin>`), not as a field.
  const startMin = Number.isFinite(Number(ev.startMin)) ? Number(ev.startMin) : Number(String(ev.id || "").split(":")[2]);
  if (!Number.isFinite(startMin)) return null;
  const ws = num(state.meta && state.meta.worldSeed);
  const row = homeSchedule(ws, ev.day).find((r) => r.kind === "knock" && r.startMin === startMin);
  if (!row) return null;
  const delayMin = row.weatherShift === "heavy_rain" ? WEATHER_DELAY_MIN : 0;
  return { delayed: delayMin > 0, delayMin, weatherShift: row.weatherShift || null, baseStartMin: row.baseStartMin, startMin: row.startMin };
}

/**
 * S71: visitor slots that the weather cancelled (compare the live schedule with the neutral
 * base schedule), whose base slot already ended before `clockMin`. Used by the CAM ticker to
 * show "cancelled: storm / heavy rain". Deterministic, read-only.
 */
export function cancelledVisits(worldSeed, clockMin, count = 2, lookbackDays = 2) {
  const ws = num(worldSeed);
  const clock = Math.max(0, num(clockMin));
  const day = Math.floor(clock / 1440) + 1;
  const out = [];
  for (let d = day; d >= Math.max(1, day - Math.max(1, lookbackDays)); d--) {
    const base = camSchedule(ws, d, { weather: false, persona: false }).filter((e) => e.kind === "visitor");
    const live = camSchedule(ws, d).filter((e) => e.kind === "visitor");
    for (const b of base) {
      if (live.some((l) => !!l.rare === !!b.rare)) continue;
      const pid = b.rare ? "courier" : regularVisitorId(ws, d);
      const shift = VISITOR_TIME_SHIFT[pid] || 0;
      const latest = b.rare ? VISITOR_LATEST_RARE_MIN : VISITOR_LATEST_REGULAR_MIN;
      const plan = weatherDelay(b.startMin + shift, latest, (m) => worldWeatherAt(ws, d, m));
      if (!plan.cancelled) continue;
      const endAbs = (d - 1) * 1440 + b.startMin + b.durMin;
      if (endAbs > clock) continue;
      out.push({ day: d, baseStartMin: b.startMin, endMin: b.durMin, endAbs, reason: plan.reason, visitorId: pid, rare: !!b.rare });
    }
  }
  return out.sort((a, b) => b.endAbs - a.endAbs).slice(0, Math.max(1, Math.floor(Number(count) || 1)));
}

/** S71: knocks the weather cancelled (storm, or heavy rain past the 02:30 slot) for the ticker/standby. */
export function cancelledKnocks(worldSeed, clockMin, count = 1, lookbackDays = 1) {
  const ws = num(worldSeed);
  const clock = Math.max(0, num(clockMin));
  const day = Math.floor(clock / 1440) + 1;
  const out = [];
  for (let d = day; d >= Math.max(1, day - Math.max(1, lookbackDays)); d--) {
    const base = homeSchedule(ws, d, { weather: false }).filter((r) => r.kind === "knock");
    const live = homeSchedule(ws, d).filter((r) => r.kind === "knock");
    for (const b of base) {
      if (live.some((l) => l.startMin === b.startMin)) continue;
      const plan = weatherDelay(b.startMin, KNOCK_LATEST_MIN, (m) => worldWeatherAt(ws, d, m));
      if (!plan.cancelled) continue;
      const startAbs = (d - 1) * 1440 + b.startMin;
      if (startAbs > clock) continue;
      out.push({ day: d, baseStartMin: b.startMin, startAbs, reason: plan.reason });
    }
  }
  return out.sort((a, b) => b.startAbs - a.startAbs).slice(0, Math.max(1, Math.floor(Number(count) || 1)));
}
