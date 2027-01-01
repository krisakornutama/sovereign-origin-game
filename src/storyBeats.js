// src/storyBeats.js — Phase P1: the story layer of the hybrid event system (pure, Node-safe).
//
// 14 quiet story beats, each with a day window [openDay, closeDay] and its own minute-of-day
// (fireMin). A beat's planned day is deterministic per (worldSeed, beat id) inside its window;
// if `when(state)` is false on the planned day the beat retries at the same minute on later
// days of the window, and is silently marked missed once the window closes. At most one beat
// fires per day and two fires are always at least STORY_MIN_GAP_DAYS apart.
//
// Design rules:
//   - feed-only: each fire is one info alert (key `STORY:<id>`, source 'story', force true) —
//     no popup, no toast, no balance/resource effect, no RNG draw;
//   - every beat writes one flag `beat_<id>` (day fired; 0 = missed), bumps `story_beats_fired`,
//     records `story_last_beat_day` and appends one evidence entry (source 'story');
//   - legacy saves (no story flags yet) never burst: windows already behind the clock are
//     marked missed silently on the first tick;
//   - the story reads what the player actually did through P0 state: gate posture (gateStyle)
//     and the flags written by homeEvents.js / visitors.js hooks (answered_knock,
//     greeted_visitor, …) plus live outpost telemetry.
//
// SAVE_VERSION stays 1: progress lives in state.story.flags, already hydrated by storyState.js.

import { pushAlert } from './alerts.js';
import {
  addEvidence,
  bumpFlag,
  evidenceOf,
  flagCount,
  gateStyleOf,
  getFlag,
  hasFlag,
  setFlag,
} from './storyState.js';
import { dayOf } from './util.js';

export const STORY_MIN_GAP_DAYS = 2;
export const STORY_LAST_DAY_FLAG = 'story_last_beat_day';
export const STORY_FIRED_FLAG = 'story_beats_fired';

const DAY_MIN = 1440;
const MINUTE_MAX = 1439;

// ── pure reads of live state (never throw on partial / legacy objects) ───────
const num = (v, f = 0) => (Number.isFinite(Number(v)) ? Number(v) : f);
const batterySoc = (s) => num(s && s.energy && s.energy.battery && s.energy.battery.soc, 0);
const isBlackout = (s) => !!(s && s.energy && s.energy.inverter && s.energy.inverter.blackout);
const weatherNow = (s) => String((s && s.weather && (s.weather.current || s.weather.main)) || '').toUpperCase();
const statOf = (s, key) => num(s && s.stats && s.stats[key], 0);
const gateToneOf = (s) => gateStyleOf(s).tone;
const hasClueEvidence = (s) => evidenceOf(s).some((e) => e && e.source === 'visitor' && e.kind === 'clue');
export const foodRunwayDays = (s) => {
  const f = (s && s.food) || {};
  return (num(f.kcalDry) + num(f.kcalFresh)) / Math.max(1, num(f.dailyBurnKcal, 1));
};
const freezerHolding = (s) => {
  const relay = s && s.energy && s.energy.relays && s.energy.relays.FREEZER;
  const fr = (s && s.freezer) || {};
  return !!(relay && relay.on) && num(fr.tempC, 99) <= num(fr.spoilC, 8);
};

// ── beat table (chronological by openDay; `ord` breaks ties deterministically) ─
const RAW_BEATS = [
  {
    id: 'first_morning',
    openDay: 2,
    closeDay: 5,
    fireMin: 430, // 07:10
    evidenceKind: 'log',
    when: (s) => !isBlackout(s) && batterySoc(s) >= 40,
  },
  {
    id: 'cold_chain',
    openDay: 3,
    closeDay: 8,
    fireMin: 900, // 15:00
    evidenceKind: 'log',
    when: (s) => freezerHolding(s),
  },
  {
    id: 'first_harvest',
    openDay: 5,
    closeDay: 18,
    fireMin: 1060, // 17:40
    evidenceKind: 'artifact',
    when: (s) => statOf(s, 'harvests') >= 1,
  },
  {
    id: 'answered_door',
    openDay: 6,
    closeDay: 26,
    fireMin: 450, // 07:30
    evidenceKind: 'testimony',
    when: (s) => hasFlag(s, 'answered_knock'),
  },
  {
    id: 'first_visitor',
    openDay: 7,
    closeDay: 28,
    fireMin: 810, // 13:30
    evidenceKind: 'testimony',
    when: (s) => hasFlag(s, 'greeted_visitor'),
  },
  {
    id: 'first_storm',
    openDay: 8,
    closeDay: 36,
    fireMin: 1160, // 19:20
    evidenceKind: 'log',
    when: (s) => {
      const w = weatherNow(s);
      return w === 'HEAVY_RAIN' || w === 'STORM';
    },
  },
  {
    id: 'first_crisis',
    openDay: 10,
    closeDay: 45,
    fireMin: 540, // 09:00
    evidenceKind: 'log',
    when: (s) => statOf(s, 'crises') >= 1,
  },
  {
    id: 'quiet_gate',
    openDay: 12,
    closeDay: 34,
    fireMin: 1090, // 18:10
    evidenceKind: 'testimony',
    when: (s) => {
      const tone = gateToneOf(s);
      return tone === 'guarded' || tone === 'closed';
    },
  },
  {
    id: 'open_gate',
    openDay: 14,
    closeDay: 40,
    fireMin: 740, // 12:20
    evidenceKind: 'testimony',
    when: (s) => gateToneOf(s) === 'open',
  },
  {
    id: 'stored_light',
    openDay: 16,
    closeDay: 44,
    fireMin: 1290, // 21:30
    evidenceKind: 'log',
    when: (s) => !isBlackout(s) && batterySoc(s) >= 70,
  },
  {
    id: 'visitor_evidence',
    openDay: 18,
    closeDay: 48,
    fireMin: 960, // 16:00
    evidenceKind: 'clue',
    when: (s) => hasClueEvidence(s),
  },
  {
    id: 'first_compost',
    openDay: 20,
    closeDay: 50,
    fireMin: 675, // 11:15
    evidenceKind: 'log',
    when: (s) => statOf(s, 'compostApplied') >= 1,
  },
  {
    id: 'pantry_midrun',
    openDay: 35,
    closeDay: 65,
    fireMin: 1120, // 18:40
    evidenceKind: 'log',
    when: (s) => foodRunwayDays(s) >= 10,
  },
  {
    id: 'last_stretch',
    openDay: 74,
    closeDay: 89,
    fireMin: 440, // 07:20
    evidenceKind: 'log',
    when: (s) => {
      const o = (s && s.operator) || {};
      return num(o.hp, 0) >= 25 && num(o.stress, 100) < 90;
    },
  },
];

/** Stable beat table (frozen). `flag`, `alertKey` and `evidenceKey` are precomputed. */
export const STORY_BEATS = Object.freeze(
  RAW_BEATS.map((b, i) =>
    Object.freeze({
      ...b,
      ord: i + 1,
      flag: `beat_${b.id}`,
      alertKey: `alert.story.${b.id}`,
      evidenceKey: `story.evidence.${b.id}`,
      timeWindow: `${String(Math.floor(b.fireMin / 60)).padStart(2, '0')}:${String(b.fireMin % 60).padStart(2, '0')}`,
    })
  )
);
export const STORY_BEAT_IDS = Object.freeze(STORY_BEATS.map((b) => b.id));
export const STORY_BEAT_COUNT = STORY_BEATS.length;

const BY_ID = new Map(STORY_BEATS.map((b) => [b.id, b]));

// ── deterministic planning ───────────────────────────────────────────────────
/** Stable pseudo-random 0..1 (same family as outpostEvents.js / homeEvents.js). */
function hash(n) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

function strSeed(s) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 1000003;
  return h;
}

/** Mixed 0..1 view of the world seed so nearby seeds do not correlate. */
function worldFrac(ws) {
  let h = (Number(ws) || 0) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Flag key that stores a beat's outcome (day fired, or 0 when missed). */
export function beatFlagKey(id) {
  return `beat_${id}`;
}

/** Resolve a beat def from an id or a def object. */
export function getStoryBeat(idOrDef) {
  if (idOrDef && typeof idOrDef === 'object') return BY_ID.get(idOrDef.id) || null;
  return BY_ID.get(idOrDef) || null;
}

/** Clock minute when a beat's window opens (first chance = planned day, openDay at the earliest). */
export function beatOpenClock(defOrId) {
  const def = getStoryBeat(defOrId);
  if (!def) return null;
  return (def.openDay - 1) * DAY_MIN + def.fireMin;
}

/** Clock minute of the last chance inside a beat's window. */
export function beatCloseClock(defOrId) {
  const def = getStoryBeat(defOrId);
  if (!def) return null;
  return (def.closeDay - 1) * DAY_MIN + def.fireMin;
}

/**
 * Deterministic planned day for (beat, worldSeed) inside [openDay, closeDay].
 * Same inputs always give the same day; different seeds spread across the window.
 */
export function beatPlanDay(idOrDef, worldSeed) {
  const def = getStoryBeat(idOrDef);
  if (!def) return null;
  const span = def.closeDay - def.openDay + 1;
  const r = hash(worldFrac(worldSeed) * 977.13 + def.ord * 53.17 + strSeed(def.id) * 0.0173 + 11.7);
  const off = Math.max(0, Math.min(span - 1, Math.floor(r * span)));
  return def.openDay + off;
}

/** Absolute clock minute of a beat's planned chance for this world seed. */
export function beatPlanClock(idOrDef, worldSeed) {
  const def = getStoryBeat(idOrDef);
  if (!def) return null;
  return (beatPlanDay(def, worldSeed) - 1) * DAY_MIN + def.fireMin;
}

// ── state views ──────────────────────────────────────────────────────────────
/** One beat's progress: { id, status: 'pending'|'fired'|'missed', day, plannedDay? }. */
export function beatStatus(state, idOrDef, worldSeed = null) {
  const def = getStoryBeat(idOrDef);
  if (!def) return null;
  const v = getFlag(state, def.flag);
  const ws = worldSeed != null ? worldSeed : (state && state.meta && state.meta.worldSeed) || 0;
  const plannedDay = beatPlanDay(def, ws);
  if (v === undefined) return { id: def.id, status: 'pending', day: null, plannedDay };
  if (typeof v === 'number' && v > 0) return { id: def.id, status: 'fired', day: Math.floor(v), plannedDay };
  return { id: def.id, status: 'missed', day: null, plannedDay };
}

/** Progress of all beats in table order. */
export function storyBeatSummary(state) {
  return STORY_BEATS.map((def) => beatStatus(state, def));
}

/** Ids of beats that already fired (in fire-day order). */
export function firedBeatIds(state) {
  return storyBeatSummary(state)
    .filter((b) => b.status === 'fired')
    .sort((a, b) => (a.day || 0) - (b.day || 0))
    .map((b) => b.id);
}

// ── firing ───────────────────────────────────────────────────────────────────
function fireStoryBeat(state, def, list, clock, day) {
  setFlag(state, def.flag, day);
  setFlag(state, STORY_LAST_DAY_FLAG, day);
  bumpFlag(state, STORY_FIRED_FLAG, 1);
  addEvidence(state, {
    id: `beat:${def.id}`,
    kind: def.evidenceKind,
    source: 'story',
    key: def.evidenceKey,
    clock,
  });
  pushAlert(state, list, {
    key: `STORY:${def.id}`,
    severity: 'info',
    channel: 'SYSTEM',
    titleKey: def.alertKey,
    source: 'story',
    cooldownMin: 0,
    force: true, // local record: lands even while EMQX is down
  });
  list.push({ type: 'story_beat', beat: def.id, day });
}

/**
 * Per-minute tick: close expired windows silently, then offer at most ONE due beat at its own
 * minute-of-day (never on the same day as the previous beat, min gap STORY_MIN_GAP_DAYS).
 * Returns the fired beat id, or null. Pure: no DOM, no timers, no random draws.
 */
export function stepStoryBeats(state, seed, events) {
  void seed;
  if (!state || typeof state !== 'object' || state.status !== 'playing') return null;
  const clock = Math.max(0, Math.floor(Number(state.clockMin) || 0));
  const day = dayOf(clock);
  const mod = clock % DAY_MIN;
  const ws = (state.meta && state.meta.worldSeed) || 0;
  const list = Array.isArray(events) ? events : [];

  // 1) windows fully behind the clock are marked missed silently (legacy saves never burst)
  for (const def of STORY_BEATS) {
    if (getFlag(state, def.flag) !== undefined) continue;
    if (clock > (def.closeDay - 1) * DAY_MIN + def.fireMin) setFlag(state, def.flag, 0);
  }

  // 2) opportunities only at a beat's own minute-of-day
  const lastDay = flagCount(state, STORY_LAST_DAY_FLAG);
  for (const def of STORY_BEATS) {
    if (def.fireMin !== mod) continue;
    if (getFlag(state, def.flag) !== undefined) continue;
    const openClock = (def.openDay - 1) * DAY_MIN + def.fireMin;
    const closeClock = (def.closeDay - 1) * DAY_MIN + def.fireMin;
    if (clock < openClock || clock > closeClock) continue;
    const plan = beatPlanDay(def, ws);
    if (day < plan) continue; // planned day not reached yet
    if (day - lastDay < STORY_MIN_GAP_DAYS) continue; // min gap: never back-to-back beats
    if (def.when(state, { day, clock, planDay: plan })) {
      fireStoryBeat(state, def, list, clock, day);
      return def.id;
    }
    if (clock === closeClock) setFlag(state, def.flag, 0); // last chance failed → missed
  }
  return null;
}

/** Human-readable window of a beat, e.g. "D2–D5 · 07:10". */
export function beatWindowLabel(idOrDef) {
  const def = getStoryBeat(idOrDef);
  if (!def) return '';
  return `D${def.openDay}–D${def.closeDay} · ${def.timeWindow}`;
}

/** True when `clock` is inside a beat's window (used by QA / tests). */
export function beatInWindow(idOrDef, clock) {
  const def = getStoryBeat(idOrDef);
  if (!def) return false;
  const c = Math.floor(Number(clock) || 0);
  return c >= (def.openDay - 1) * DAY_MIN + def.fireMin && c <= (def.closeDay - 1) * DAY_MIN + def.fireMin;
}

/** Upper bound for a beat's fire clock on a window day (helper for tests). */
export function storyBeatMinuteOfDay(idOrDef) {
  const def = getStoryBeat(idOrDef);
  return def ? def.fireMin : null;
}

export const STORY_BEAT_MINUTE_MAX = MINUTE_MAX;
