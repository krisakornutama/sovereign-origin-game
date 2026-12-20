// src/camera.js — S15c CAM-01 event engine + night easter eggs (pure, Node-safe).
//
// Everything here is a *deterministic function of (worldSeed, clockMin)* — no state shape,
// no save fields, no game logic. The WAR-ROOM paint layer (src/ui/charts.js) and the camera
// ticker (src/ui/warRoom.js) read the same helpers, and main.js plays the intrusion siren
// when the camera actually sees an intruder (CAMERAS relay on, inverter not in blackout).
//
// Kinds: passerby (walks the road), visitor (comes up to the gate), observer (stands at the
// fence watching), intruder (crosses the beds at night; rare per night, seed + day driven).
// Night eggs: eyes at the fence, a lamp inside the "empty" greenhouse, a figure by the shed.

const MIN_PER_DAY = 1440;

/** Stable pseudo-random 0..1 from an integer. */
function hash(n) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

/** Day index from an absolute clock minute (Day 1 starts at 0). */
function dayOfClock(clockMin) {
  return Math.floor((Number(clockMin) || 0) / MIN_PER_DAY) + 1;
}

/**
 * Core per-day event table. Times are minutes-of-day; `jitter` is deterministic from the
 * run's world seed so two runs (and two days) never replay the same schedule exactly.
 */
export const CAM_EVENT_DEFS = [
  { kind: 'passerby', base: 420, jitter: 45, dur: 18, night: false }, // 07:00
  { kind: 'visitor', base: 750, jitter: 35, dur: 20, night: false }, // 12:30
  { kind: 'observer', base: 900, jitter: 55, dur: 24, night: false }, // 15:00
  { kind: 'intruder', base: 60, jitter: 40, dur: 13, night: true }, // 01:00
];

/** Optional extra events (rolled per day; keep them rare so the camera stays mostly calm). */
const RARE_DEFS = [
  { kind: 'observer', base: 1280, jitter: 40, dur: 22, night: true, chance: 0.3 }, // 21:20
  { kind: 'passerby', base: 1150, jitter: 45, dur: 16, night: false, chance: 0.22 }, // 19:10
  { kind: 'visitor', base: 480, jitter: 30, dur: 16, night: false, chance: 0.18 }, // 08:00
];

/** All events for one calendar day, sorted by start minute. */
export function camSchedule(worldSeed, day) {
  const seed = Number(worldSeed) || 0;
  const d = Math.max(1, Math.floor(Number(day) || 1));
  const out = [];
  const push = (def, idx) => {
    const j = hash(seed * 0.37 + d * 97.13 + idx * 13.7);
    const startMin = def.base + Math.floor(j * def.jitter);
    out.push({
      id: `${def.kind}:${d}:${startMin}`,
      kind: def.kind,
      day: d,
      startMin,
      endMin: startMin + def.dur,
      durMin: def.dur,
      night: !!def.night,
      rare: !!def.rare,
      seed: Math.round(j * 1000) / 1000,
    });
  };
  CAM_EVENT_DEFS.forEach((def, i) => push(def, i + 1));
  RARE_DEFS.forEach((def, i) => {
    const roll = hash(seed * 1.91 + d * 57.31 + (i + 9) * 23.3);
    if (roll < def.chance) push({ ...def, rare: true }, i + 20);
  });
  // Intruders don't visit every night; a hash gate keeps them rare but recurring.
  return out
    .filter((e) => {
      if (e.kind !== 'intruder') return true;
      const gate = hash(seed * 3.17 + d * 41.9);
      return gate < 0.5 || d % 4 === 0;
    })
    .sort((a, b) => a.startMin - b.startMin);
}

/**
 * The camera event live at `clockMin`, with progress 0..1, or null.
 * `key` is stable for the whole event (used to fire the siren once).
 */
export function camEventAt(worldSeed, clockMin) {
  const clock = Number(clockMin);
  if (!Number.isFinite(clock) || clock < 0) return null;
  const day = dayOfClock(clock);
  const base = (day - 1) * MIN_PER_DAY;
  for (const ev of camSchedule(worldSeed, day)) {
    const startAbs = base + ev.startMin;
    const endAbs = base + ev.endMin;
    if (clock >= startAbs && clock < endAbs) {
      const p = Math.max(0, Math.min(1, (clock - startAbs) / ev.durMin));
      return { ...ev, startAbs, endAbs, progress: Math.round(p * 1000) / 1000, key: `${ev.id}:${worldSeed}` };
    }
  }
  return null;
}

/**
 * Most recent finished events before `clockMin` (newest first), for the camera ticker.
 * Looks back two days so the strip is never empty just after midnight.
 */
export function camTicker(worldSeed, clockMin, count = 4, lookbackDays = 2) {
  const clock = Math.max(0, Number(clockMin) || 0);
  const limit = Math.max(1, Math.floor(Number(count) || 4));
  const day = dayOfClock(clock);
  const done = [];
  for (let d = day; d >= Math.max(1, day - Math.max(1, lookbackDays)); d--) {
    const base = (d - 1) * MIN_PER_DAY;
    for (const ev of camSchedule(worldSeed, d)) {
      const endAbs = base + ev.endMin;
      if (endAbs <= clock) done.push({ ...ev, startAbs: base + ev.startMin, endAbs });
    }
  }
  done.sort((a, b) => b.endAbs - a.endAbs || (a.kind < b.kind ? -1 : 1));
  return done.slice(0, limit);
}

/**
 * Rare night easter eggs. Only 00:00–04:00, one kind per night, deterministic by seed + day:
 *   eyes   — two pale eyes at the fence line (night % 3 === 1, 01:35–02:05)
 *   lamp   — a warm lamp glowing inside the "empty" greenhouse (night % 4 === 2, 02:20–02:50)
 *   figure — a thin silhouette standing by the guard shed (night % 5 === 3, 03:05–03:25)
 * Returns { kind, x, y, key } with normalised scene coordinates, or null.
 */
export const NIGHT_EGGS = [
  { kind: 'eyes', mod: 3, rem: 1, from: 95, to: 125, x: 0.7, y: 0.62 },
  { kind: 'lamp', mod: 4, rem: 2, from: 140, to: 170, x: 0.255, y: 0.575 },
  { kind: 'figure', mod: 5, rem: 3, from: 185, to: 205, x: 0.795, y: 0.6 },
];

export function nightEggAt(worldSeed, clockMin) {
  const clock = Number(clockMin);
  if (!Number.isFinite(clock) || clock < 0) return null;
  const minute = clock % MIN_PER_DAY;
  if (minute >= 240) return null; // 04:00 → daylight soon; eggs are night-only
  const day = dayOfClock(clock);
  for (const egg of NIGHT_EGGS) {
    if (day % egg.mod !== egg.rem) continue;
    if (minute < egg.from || minute >= egg.to) continue;
    const p = (minute - egg.from) / (egg.to - egg.from);
    return { kind: egg.kind, x: egg.x, y: egg.y, phase: Math.round(p * 1000) / 1000, key: `${egg.kind}:${day}` };
  }
  return null;
}

/** True when the LIGHTS relay is actually powering the floodlights (no blackout). */
export function floodlit(state) {
  const e = state && state.energy;
  if (!e || !e.relays || !e.relays.LIGHTS || !e.relays.LIGHTS.on) return false;
  return !(e.inverter && e.inverter.blackout);
}

/** True when CAM-01 can actually see (relay on, inverter not blacked out). */
export function cameraLive(state) {
  const e = state && state.energy;
  if (!e || !e.relays || !e.relays.CAMERAS || !e.relays.CAMERAS.on) return false;
  return !(e.inverter && e.inverter.blackout);
}
