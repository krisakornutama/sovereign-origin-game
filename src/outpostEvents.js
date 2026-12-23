// src/outpostEvents.js — S20: outpost side events (around-the-outpost decisions that are not
// the night knock or the greenhouse leak). Pure logic (Node-safe, no DOM), deterministic per
// (worldSeed, day), stepped once per game minute from simulation.js and resolved from the
// WAR-ROOM decision card (main.js -> outpostChoose). `state.outpost` hydrates defensively so
// old saves keep working without bumping SAVE_VERSION.
//
// Five "suitable part" events, one scheduled at most per day (first matching roll wins):
//   gate_dog       (GATE,   17:00–21:00) — a stray dog waits at the gate
//   parcel_drop    (GATE,   09:00–15:00) — an unmarked parcel was left outside the fence
//   greenhouse_tarp(FARM,   06:00–10:00) — a tarp on the greenhouse is flapping before bad weather
//   inverter_fan   (ENERGY, 11:00–16:00) — the inverter cooling fan is rattling
//   radio_call     (COMMS,  19:00–23:00) — a weak voice on the old radio
//
// Design rules:
//   - immediate choices only (no multi-step repair chain);
//   - timeout AND "leave/ignore/off" choices never change resources, so headless sims that
//     do not answer the card stay numerically identical to the S16 baseline;
//   - the event freezes while a crisis, home event or visitor stay is active (one emergency
//     at a time) and never starts on top of them;
//   - the hidden variant of the parcel (parts / food / empty) is never shown in the card —
//     only the outcome after it is opened is logged.

import { pushAlert } from './alerts.js';
import { addOperatorXp, clamp, dayOf } from './util.js';

export const OUTPOST_START_DAY = 4; // first three days stay quiet
export const OUTPOST_DEADLINE_MIN = 120;
export const MAX_OUTPOST_LOG = 16;

export const OUTPOST_EVENT_DEFS = {
  gate_dog: { id: 'gate_dog', category: 'gate', base: 1020, jitter: 240, chance: 0.16, window: '17:00–21:00', choices: ['feed', 'water', 'shoo'] },
  parcel_drop: { id: 'parcel_drop', category: 'gate', base: 540, jitter: 360, chance: 0.14, window: '09:00–15:00', choices: ['open', 'leave'] },
  greenhouse_tarp: { id: 'greenhouse_tarp', category: 'farm', base: 360, jitter: 240, chance: 0.3, window: '06:00–10:00', choices: ['tie', 'weight', 'ignore'], weatherGate: true },
  inverter_fan: { id: 'inverter_fan', category: 'energy', base: 660, jitter: 300, chance: 0.18, window: '11:00–16:00', choices: ['clean', 'tap', 'ignore'] },
  radio_call: { id: 'radio_call', category: 'comms', base: 1140, jitter: 240, chance: 0.15, window: '19:00–23:00', choices: ['answer', 'listen', 'off'] },
};
export const OUTPOST_KINDS = Object.keys(OUTPOST_EVENT_DEFS);
export const OUTPOST_CHOICES = Object.fromEntries(OUTPOST_KINDS.map((k) => [k, OUTPOST_EVENT_DEFS[k].choices]));
export const OUTPOST_CATEGORIES = ['gate', 'farm', 'energy', 'comms'];

/** Stable pseudo-random 0..1 (same family as homeEvents.js / camera.js). */
function hash(n) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

function isBadWeather(state) {
  const w = state && state.weather && state.weather.current;
  const f = state && state.forecast && state.forecast[0] && state.forecast[0].weather;
  const bad = (x) => x === 'HEAVY_RAIN' || x === 'STORM';
  return bad(w) || bad(f);
}

/**
 * Deterministic per-day schedule for (worldSeed, day). Empty before OUTPOST_START_DAY.
 * At most one event per day. Each event: { id, kind, category, day, startMin, deadlineMin,
 * variant, weatherGate, startAbs, seed }.
 */
export function outpostSchedule(worldSeed, day) {
  const ws = Number(worldSeed) || 0;
  const d = Math.max(1, Math.floor(Number(day) || 1));
  if (d < OUTPOST_START_DAY) return [];
  const out = [];
  for (let i = 0; i < OUTPOST_KINDS.length; i++) {
    const def = OUTPOST_EVENT_DEFS[OUTPOST_KINDS[i]];
    const roll = hash(ws * 0.91 + d * 53.17 + (i + 1) * 23.3);
    if (roll >= def.chance) continue;
    const j = hash(ws * 1.43 + d * 37.71 + (i + 1) * 9.7);
    const startMin = def.base + Math.floor(j * def.jitter);
    let variant = null;
    if (def.id === 'parcel_drop') {
      const v = hash(ws * 2.47 + d * 19.13 + 6.2);
      variant = v < 0.4 ? 'parts' : v < 0.75 ? 'food' : 'empty';
    }
    out.push({
      id: `${def.id}:${d}:${startMin}`,
      kind: def.id,
      category: def.category,
      day: d,
      startMin,
      deadlineMin: OUTPOST_DEADLINE_MIN,
      variant,
      weatherGate: !!def.weatherGate,
      startAbs: (d - 1) * 1440 + startMin,
      seed: Math.round(j * 1000) / 1000,
    });
    break; // one side event per day
  }
  return out;
}

/** Fresh outpost-event state (also used by hydrateState for saves created before S20). */
export function defaultOutpostState() {
  return {
    event: null,
    log: [],
    stats: { gate_dog: 0, parcel_drop: 0, greenhouse_tarp: 0, inverter_fan: 0, radio_call: 0, resolved: 0, ignored: 0 },
  };
}

/** Defensive fill / repair for state.outpost. Never throws. */
export function hydrateOutpost(raw) {
  const out = defaultOutpostState();
  if (!raw || typeof raw !== 'object') return out;
  if (Array.isArray(raw.log)) out.log = raw.log.filter((e) => e && typeof e === 'object').slice(0, MAX_OUTPOST_LOG);
  if (raw.stats && typeof raw.stats === 'object') {
    for (const k of Object.keys(out.stats)) if (Number.isFinite(raw.stats[k])) out.stats[k] = raw.stats[k];
  }
  const ev = raw.event;
  if (ev && typeof ev === 'object' && OUTPOST_KINDS.includes(ev.kind) && Number.isFinite(ev.startClock) && Number.isFinite(ev.deadlineClock)) {
    const e = { ...ev };
    const def = OUTPOST_EVENT_DEFS[e.kind];
    if (!OUTPOST_CATEGORIES.includes(e.category)) e.category = def.category;
    if (!Number.isFinite(e.startClock) || !Number.isFinite(e.deadlineClock) || e.deadlineClock < e.startClock) {
      e.deadlineClock = e.startClock + OUTPOST_DEADLINE_MIN;
    }
    e.step = 'decide';
    e.choicesUsed = Number.isFinite(e.choicesUsed) ? e.choicesUsed : 0;
    e.accFx = Array.isArray(e.accFx) ? e.accFx.filter((x) => x && typeof x === 'object') : [];
    out.event = e;
  }
  return out;
}

/** Active side event (or null). */
export function activeOutpost(state) {
  const ev = state && state.outpost && state.outpost.event;
  return ev && typeof ev === 'object' ? ev : null;
}

/** Choices the player can pick right now. */
export function outpostChoices(state) {
  const ev = activeOutpost(state);
  if (!ev) return [];
  const def = OUTPOST_EVENT_DEFS[ev.kind];
  if (!def) return [];
  return def.choices.map((id) => ({ id, ok: true, reason: null }));
}

/** Whether a choice id is valid for the active side event. */
export function outpostChoiceAvailability(state, choiceId) {
  const ev = activeOutpost(state);
  if (!ev) return { ok: false, reason: 'none' };
  const def = OUTPOST_EVENT_DEFS[ev.kind];
  if (!def) return { ok: false, reason: 'none' };
  if (!def.choices.includes(choiceId)) return { ok: false, reason: 'invalid' };
  return { ok: true, reason: null };
}

// ── effect helpers ──────────────────────────────────────────────────────────
function fxFx(state, key, d) {
  if (!d) return;
  if (key === 'hp') state.operator.hp = clamp(state.operator.hp + d, 0, state.operator.maxHp || 100);
  else if (key === 'stress') state.operator.stress = clamp(state.operator.stress + d, 0, 100);
  else if (key === 'stamina') state.operator.stamina = clamp(state.operator.stamina + d, 0, 100);
  else if (key === 'kcalDry') state.food.kcalDry = Math.max(0, state.food.kcalDry + d);
  else if (key === 'kcalFresh') state.food.kcalFresh = Math.max(0, state.food.kcalFresh + d);
  else if (key === 'parts') state.home.parts = clamp((state.home.parts || 0) + d, 0, 9);
  else if (key === 'waterL') {
    const w = state.farm.water;
    w.tankL = Math.round(clamp(w.tankL + d, 0, w.capacityL) * 100) / 100;
  }
}

function snapshot(state) {
  return {
    hp: state.operator.hp,
    stress: state.operator.stress,
    stamina: state.operator.stamina,
    xp: state.operator.xp,
    kcalDry: state.food.kcalDry,
    kcalFresh: state.food.kcalFresh,
    parts: state.home.parts || 0,
    waterL: state.farm.water.tankL,
  };
}

function diffFx(before, state) {
  const after = snapshot(state);
  const out = [];
  for (const k of Object.keys(before)) {
    let d = (Number(after[k]) || 0) - (Number(before[k]) || 0);
    if (!d) continue;
    d = k === 'xp' || k === 'kcalDry' || k === 'kcalFresh' || k === 'parts' ? Math.round(d) : Math.round(d * 10) / 10;
    if (d) out.push({ k, v: d });
  }
  return out;
}

function runFx(state, ev, fn, events) {
  const before = snapshot(state);
  fn();
  const fx = diffFx(before, state);
  if (fx.length) ev.accFx = [...(ev.accFx || []), ...fx];
  void events;
}

// ── start / resolve ─────────────────────────────────────────────────────────
function startOutpost(state, sched, events) {
  const H = state.outpost;
  const clock = state.clockMin;
  const def = OUTPOST_EVENT_DEFS[sched.kind];
  const ev = {
    id: sched.id,
    kind: sched.kind,
    category: def.category,
    variant: sched.variant || null,
    day: sched.day,
    startClock: clock,
    deadlineClock: clock + OUTPOST_DEADLINE_MIN,
    step: 'decide',
    accFx: [],
    choicesUsed: 0,
  };
  H.event = ev;
  H.stats[sched.kind] = (H.stats[sched.kind] || 0) + 1;
  pushAlert(state, events, {
    key: `OUTPOST_START:${sched.kind}:${sched.id}`,
    severity: 'info',
    channel: 'SYSTEM',
    titleKey: 'alert.outpost_start',
    titleParams: { event: sched.kind, category: def.category },
    source: 'outpost',
    cooldownMin: 0,
  });
  events.push({ type: 'outpost', kind: 'start', event: sched.kind, id: sched.id });
  return ev;
}

function finishOutpost(state, ev, choice, timeout, events) {
  const H = state.outpost;
  const clock = state.clockMin;
  const merged = [];
  const add = (e) => {
    const ex = merged.find((m) => m.k === e.k);
    if (ex) ex.v = Math.round((ex.v + e.v) * 10) / 10;
    else merged.push({ k: e.k, v: e.v });
  };
  for (const e of ev.accFx || []) add(e);
  const entry = {
    id: ev.id,
    kind: ev.kind,
    category: ev.category,
    variant: ev.variant || null,
    choice,
    startedClock: ev.startClock,
    resolvedClock: clock,
    timeout: !!timeout,
    effects: merged,
  };
  H.log.unshift(entry);
  if (H.log.length > MAX_OUTPOST_LOG) H.log.length = MAX_OUTPOST_LOG;
  if (timeout) H.stats.ignored = (H.stats.ignored || 0) + 1;
  else H.stats.resolved = (H.stats.resolved || 0) + 1;
  H.event = null;
  pushAlert(state, events, {
    key: `OUTPOST_DONE:${ev.id}:${clock}`,
    severity: 'info',
    channel: 'SYSTEM',
    titleKey: timeout ? 'alert.outpost_timeout' : 'alert.outpost_done',
    titleParams: { event: ev.kind, choice, effects: merged, timeout: !!timeout },
    source: 'outpost',
    cooldownMin: 0,
  });
  events.push({ type: 'outpost', kind: 'resolved', event: ev.kind, choice, effects: merged, entry });
  return entry;
}

/**
 * Apply one choice to the active outpost event. Shared by player clicks and timeout.
 * Returns { done, sfx, tone, choice }.
 */
function applyChoice(state, ev, choiceId, timeout, events) {
  const def = OUTPOST_EVENT_DEFS[ev.kind];
  const pick = timeout ? null : choiceId;
  if (!def || (pick !== null && !def.choices.includes(pick))) return { done: false, sfx: 'warn', tone: 'info', choice: null };
  let sfx = 'click';
  let tone = 'info';
  if (timeout || pick === 'ignore' || pick === 'leave' || pick === 'shoo' || pick === 'off') {
    // quiet choices never change resources (timeout stays neutral for the canonical sim)
    if (pick === 'shoo') runFx(state, ev, () => fxFx(state, 'stress', 1), events);
    return { done: true, sfx, tone, choice: pick || 'timeout' };
  }
  if (ev.kind === 'gate_dog') {
    if (pick === 'feed') {
      runFx(state, ev, () => {
        fxFx(state, 'kcalDry', -180);
        fxFx(state, 'stamina', -1);
        fxFx(state, 'stress', -5);
        addOperatorXp(state, 4, events);
      }, events);
      tone = 'good';
      sfx = 'info';
    } else if (pick === 'water') {
      runFx(state, ev, () => {
        fxFx(state, 'waterL', -2);
        fxFx(state, 'stress', -3);
        addOperatorXp(state, 2, events);
      }, events);
      tone = 'good';
      sfx = 'info';
    }
  } else if (ev.kind === 'parcel_drop' && pick === 'open') {
    if (ev.variant === 'parts') {
      runFx(state, ev, () => {
        fxFx(state, 'parts', 1);
        addOperatorXp(state, 3, events);
      }, events);
      tone = 'good';
    } else if (ev.variant === 'food') {
      runFx(state, ev, () => {
        fxFx(state, 'kcalDry', 400);
        addOperatorXp(state, 2, events);
      }, events);
      tone = 'good';
    } else {
      runFx(state, ev, () => {
        fxFx(state, 'stress', 1);
        addOperatorXp(state, 1, events);
      }, events);
    }
    sfx = 'info';
  } else if (ev.kind === 'greenhouse_tarp') {
    if (pick === 'tie') {
      runFx(state, ev, () => {
        fxFx(state, 'stamina', -5);
        fxFx(state, 'stress', -2);
        addOperatorXp(state, 4, events);
      }, events);
      tone = 'good';
      sfx = 'wrench';
    } else if (pick === 'weight') {
      runFx(state, ev, () => {
        fxFx(state, 'stamina', -2);
        addOperatorXp(state, 2, events);
      }, events);
      tone = 'good';
    }
  } else if (ev.kind === 'inverter_fan') {
    if (pick === 'clean') {
      runFx(state, ev, () => {
        fxFx(state, 'stamina', -3);
        fxFx(state, 'stress', -1);
        addOperatorXp(state, 3, events);
      }, events);
      tone = 'good';
      sfx = 'wrench';
    } else if (pick === 'tap') {
      runFx(state, ev, () => {
        fxFx(state, 'stamina', -1);
        addOperatorXp(state, 1, events);
      }, events);
    }
  } else if (ev.kind === 'radio_call') {
    if (pick === 'answer') {
      runFx(state, ev, () => {
        fxFx(state, 'stress', 2);
        addOperatorXp(state, 6, events);
      }, events);
      sfx = 'info';
    } else if (pick === 'listen') {
      runFx(state, ev, () => {
        fxFx(state, 'stress', -2);
        addOperatorXp(state, 1, events);
      }, events);
      tone = 'good';
    }
  }
  return { done: true, sfx, tone, choice: pick };
}

/**
 * Player picks a choice on the active outpost event.
 * Returns { ok, reason?, choice, events, effects, sfx, tone, done }.
 */
export function outpostChoose(state, seed, choiceId) {
  void seed;
  const events = [];
  const ev = activeOutpost(state);
  if (!ev) return { ok: false, reason: 'none', choice: null, events, effects: [], sfx: null, tone: 'info', done: false };
  const H = state.outpost;
  const res = applyChoice(state, ev, choiceId, false, events);
  if (!res.done) return { ok: false, reason: 'invalid', choice: null, events, effects: [], sfx: null, tone: 'info', done: false };
  ev.choicesUsed = (ev.choicesUsed || 0) + 1;
  const entry = finishOutpost(state, ev, res.choice, false, events);
  if (res.sfx) events.push({ type: 'sound', name: res.sfx });
  void H;
  return { ok: true, choice: res.choice, events, effects: entry.effects, sfx: res.sfx, tone: res.tone, done: true };
}

/**
 * Per-minute tick: timeout, freeze while another emergency/visitor runs, and starting the
 * scheduled side event when the board is clear. Timeout is neutral (no resource change).
 */
export function stepOutpostEvents(state, seed, events) {
  void seed;
  if (!state || typeof state !== 'object') return;
  if (!state.outpost || typeof state.outpost !== 'object') state.outpost = defaultOutpostState();
  const H = state.outpost;
  if (!H.stats) H.stats = defaultOutpostState().stats;
  const clock = state.clockMin;
  const list = events || [];
  const frozen = !!(
    (state.crisis && state.crisis.active) ||
    (state.home && state.home.event) ||
    (state.visitors && state.visitors.event)
  );
  const ev = H.event;
  if (ev) {
    if (frozen) return; // one emergency at a time: freeze the deadline
    if (clock >= ev.deadlineClock) {
      ev.timeout = true;
      finishOutpost(state, ev, 'timeout', true, list);
      list.push({ type: 'sound', name: 'info' });
    }
    return;
  }
  if (frozen || state.status !== 'playing') return;
  const ws = (state.meta && state.meta.worldSeed) || 0;
  const day = dayOf(clock);
  for (const s of outpostSchedule(ws, day)) {
    if (s.startAbs !== clock) continue;
    if (s.weatherGate && !isBadWeather(state)) break;
    startOutpost(state, s, list);
    break;
  }
}
