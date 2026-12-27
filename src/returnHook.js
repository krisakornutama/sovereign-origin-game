// src/returnHook.js — S60 return hook: title welcome-back card, one daily goal, one-line session summary.
// Pure, Node-safe: no DOM, no timers, no storage, no state mutation, no simulation change.
// Text lives in i18n; the UI passes t() in (sessionLine) or translates the keys it gets back.

import { visitorSchedule } from './visitors.js';

export const RETURN_HOOK_VERSION = 1;
export const TOTAL_DAYS = 90;
export const GOAL_IDS = Object.freeze(['battery', 'water', 'stress', 'rested', 'food']);
export const GOAL_TARGETS = Object.freeze({ battery: 40, water: 60, stress: 25, rested: 2, food: 45 });

const EVENING_START_MIN = 18 * 60;

function num(v, dflt = 0) {
  return Number.isFinite(v) ? v : dflt;
}
function round1(v) {
  return Math.round(v * 10) / 10;
}

/** 1-based game day of a clock value (same math as dayOf). */
export function returnDay(state) {
  const clock = state && Number.isFinite(state.clockMin) ? state.clockMin : 0;
  return Math.floor(clock / 1440) + 1;
}

/** Main weather of yesterday ('SUNNY' | 'CLOUDY' | 'HEAVY_RAIN' | 'STORM'), or null on day 1 / when unknown. */
export function yesterdayWeather(state) {
  const day = returnDay(state);
  if (day <= 1) return null;
  const days = state && state.weather && Array.isArray(state.weather.days) ? state.weather.days : [];
  const row = days.find((d) => d && d.day === day - 1);
  return row && typeof row.main === 'string' && row.main ? row.main : null;
}

/**
 * How many visitors are still expected tonight (start time >= max(now, 18:00) and before midnight
 * of the current game day). Deterministic from (worldSeed, day). null when the schedule is unknown.
 */
export function tonightGuestCount(state) {
  if (!state || !Number.isFinite(state.clockMin)) return null;
  const worldSeed = state.meta && state.meta.worldSeed;
  if (!Number.isFinite(worldSeed)) return null;
  const day = returnDay(state);
  const dayStart = (day - 1) * 1440;
  const from = Math.max(state.clockMin, dayStart + EVENING_START_MIN);
  const until = dayStart + 1440;
  try {
    const rows = visitorSchedule(worldSeed, day) || [];
    return rows.filter((r) => Number.isFinite(r.startAbs) && r.startAbs >= from && r.startAbs < until).length;
  } catch {
    return null;
  }
}

/** Food runway in days from the live stock (same math as computeRunway; no spoilage helpers needed). */
function foodRunwayDays(state) {
  const f = (state && state.food) || {};
  const dry = Math.max(0, num(f.kcalDry));
  const fresh = Math.max(0, num(f.kcalFresh));
  const spoil = Math.min(1, Math.max(0, num(f.spoilageRate)));
  const burn = num(f.dailyBurnKcal);
  if (burn <= 0) return 0;
  return (dry + fresh * (1 - spoil)) / burn;
}

/** Live check for one goal id: { done, cur } where cur is a plain number (rounded for display). */
export function goalCheck(state, id) {
  if (!state) return { done: false, cur: 0 };
  if (id === 'battery') {
    const soc = Math.round(num(state.energy && state.energy.battery && state.energy.battery.soc));
    return { done: soc >= GOAL_TARGETS.battery, cur: soc };
  }
  if (id === 'water') {
    const w = (state.farm && state.farm.water) || {};
    const cap = num(w.capacityL);
    const pct = cap > 0 ? Math.round((num(w.tankL) / cap) * 100) : 0;
    return { done: pct >= GOAL_TARGETS.water, cur: pct };
  }
  if (id === 'stress') {
    const st = Math.round(num(state.operator && state.operator.stress));
    return { done: st <= GOAL_TARGETS.stress, cur: st };
  }
  if (id === 'rested') {
    const debt = round1(num(state.operator && state.operator.sleepDebtH));
    return { done: debt < GOAL_TARGETS.rested, cur: debt };
  }
  if (id === 'food') {
    const days = Math.floor(foodRunwayDays(state));
    return { done: days >= GOAL_TARGETS.food, cur: days };
  }
  return { done: false, cur: 0 };
}

/**
 * One goal for the current game day. If something is in bad shape the goal targets that need
 * (stress >= 60, battery < 30%, water < 35%, food < 14 days, sleep debt >= 3.5 h); otherwise it
 * rotates by day across GOAL_IDS so different days ask different things. Purely derived from
 * state — never written to the save.
 */
export function dailyGoal(state) {
  if (!state || !Number.isFinite(state.clockMin)) return null;
  const day = returnDay(state);
  const o = state.operator || {};
  const soc = num(state.energy && state.energy.battery && state.energy.battery.soc);
  const water = goalCheck(state, 'water').cur;
  const runway = foodRunwayDays(state);
  let id;
  if (num(o.stress) >= 60) id = 'stress';
  else if (soc < 30) id = 'battery';
  else if (water < 35) id = 'water';
  else if (runway < 14) id = 'food';
  else if (num(o.sleepDebtH) >= 3.5) id = 'rested';
  else id = GOAL_IDS[(Math.max(1, day) - 1) % GOAL_IDS.length];
  const chk = goalCheck(state, id);
  return { id, day, key: `goal.${id}`, target: GOAL_TARGETS[id], cur: chk.cur, done: chk.done };
}

/** Baseline captured when the player enters the run (in memory only — never saved). */
export function sessionBaseline(state) {
  if (!state) return null;
  const st = state.stats || {};
  return {
    clockMin: Number.isFinite(state.clockMin) ? state.clockMin : 0,
    harvests: Number(st.harvests) || 0,
    crisesHandled: Number(st.crisesHandled) || 0,
  };
}

/** What happened since the baseline: day from → to, minutes, harvests and crises deltas (≥ 0). */
export function sessionDelta(state, base) {
  if (!state || !base || !Number.isFinite(state.clockMin)) return null;
  const st = state.stats || {};
  const minutes = Math.floor(Math.max(0, state.clockMin - num(base.clockMin)));
  return {
    fromDay: Math.floor(num(base.clockMin) / 1440) + 1,
    toDay: returnDay(state),
    minutes,
    hours: Math.floor(minutes / 60),
    harvests: Math.max(0, (Number(st.harvests) || 0) - num(base.harvests)),
    crises: Math.max(0, (Number(st.crisesHandled) || 0) - num(base.crisesHandled)),
  };
}

/**
 * One-line end-of-session summary ('' when nothing has happened yet). `tr` is the translator
 * (i18n t()), so the module stays language-neutral.
 */
export function sessionLine(state, base, tr) {
  const d = sessionDelta(state, base);
  if (!d) return '';
  const parts = [];
  if (d.toDay !== d.fromDay) parts.push(tr('session.day', { from: d.fromDay, to: d.toDay }));
  if (d.hours >= 1) parts.push(tr('session.hours', { h: d.hours }));
  else if (d.minutes >= 1) parts.push(tr('session.minutes', { m: d.minutes }));
  if (d.harvests > 0) parts.push(tr('session.harvest', { n: d.harvests }));
  if (d.crises > 0) parts.push(tr('session.crisis', { n: d.crises }));
  if (!parts.length) return '';
  return tr('session.line', { parts: parts.join(' · ') });
}

/**
 * Model for the title welcome-back card: only for a run in progress (status 'playing').
 * Returns { day, totalDays, yesterday, guests, goal } or null.
 */
export function welcomeBack(state) {
  if (!state || state.status !== 'playing' || !Number.isFinite(state.clockMin)) return null;
  return {
    day: returnDay(state),
    totalDays: TOTAL_DAYS,
    yesterday: yesterdayWeather(state),
    guests: tonightGuestCount(state),
    goal: dailyGoal(state),
  };
}
