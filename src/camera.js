// src/camera.js — S15c CAM-01 event engine + night easter eggs + S16a rig motion (pure, Node-safe).
//
// Everything here is a *deterministic function of (worldSeed, clockMin)* — no state shape,
// no save fields, no game logic. The WAR-ROOM paint layer (src/ui/charts.js) and the camera
// ticker (src/ui/warRoom.js) read the same helpers, and main.js plays the intrusion siren
// when the camera actually sees an intruder (CAMERAS relay on, inverter not in blackout).
//
// Kinds: passerby (walks the road), visitor (comes up to the gate), observer (stands at the
// fence watching), intruder (crosses the beds at night; rare per night, seed + day driven).
// Night eggs: eyes at the fence, a lamp inside the "empty" greenhouse, a figure by the shed.

import { worldWeatherAt, weatherDelay } from './weather.js'; // S71: visitor arrivals follow the run's real weather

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

// ── S71: visitor arrival timing (persona habits + rain) ─────────────────────────────────────
// Arrival offsets per persona (minutes from the CAM-01 visitor window): mae comes early, fah/hood
// drift in later, the courier keeps its 08:00 slot. Regular cast order matches visitors.js.
const REGULAR_VISITOR_IDS = ['mae', 'somsak', 'tao', 'fah', 'kosin', 'hood'];
export const VISITOR_TIME_SHIFT = Object.freeze({ mae: -40, somsak: -10, tao: 15, fah: 35, kosin: -25, hood: 55, courier: 0 });
export const VISITOR_LATEST_REGULAR_MIN = 18 * 60; // a regular visitor never arrives after 18:00
export const VISITOR_LATEST_RARE_MIN = 11 * 60; // the rare courier never arrives after 11:00
/** S71: neutral override — seed.constants.s71TimeFx = { weather: false, persona: false } restores pre-S71 timing. */
export const S71_TIME_NEUTRAL = Object.freeze({ weather: false, persona: false });
export function s71TimeFx(seed) {
  const raw = seed && seed.constants ? seed.constants.s71TimeFx : undefined;
  if (raw === false || raw === null) return { weather: false, persona: false };
  if (!raw || typeof raw !== 'object') return { weather: true, persona: true };
  return { weather: raw.weather !== false, persona: raw.persona !== false };
}
/** S71: regular visit persona for a day — same deterministic pick as visitors.js (never repeats yesterday). */
export function regularVisitorId(worldSeed, day) {
  const n = REGULAR_VISITOR_IDS.length;
  const seed = Number(worldSeed) || 0;
  const d = Math.max(1, Math.floor(Number(day) || 1));
  let prev = -1;
  let pick = 0;
  for (let x = 1; x <= d; x++) {
    pick = Math.floor(hash(seed * 1.73 + x * 19.37 + 3.1) * n) % n;
    if (pick === prev) pick = (pick + 1 + Math.floor(hash(seed * 0.53 + x * 7.71) * (n - 1))) % n;
    prev = pick;
  }
  return REGULAR_VISITOR_IDS[pick];
}
/** Apply persona habit + rain to one base visitor row; returns null when the visit is cancelled. */
function timeVisitorRow(row, seed, F) {
  if (row.kind !== 'visitor') return row;
  const d = row.day;
  const pid = row.rare ? 'courier' : regularVisitorId(seed, d);
  const baseStartMin = row.startMin;
  let startMin = baseStartMin;
  const personaShiftMin = F.persona ? VISITOR_TIME_SHIFT[pid] || 0 : 0;
  startMin += personaShiftMin;
  let weatherShift = null;
  if (F.weather) {
    const latest = row.rare ? VISITOR_LATEST_RARE_MIN : VISITOR_LATEST_REGULAR_MIN;
    const plan = weatherDelay(startMin, latest, (m) => worldWeatherAt(seed, d, m));
    if (plan.cancelled) return null;
    startMin = plan.startMin;
    weatherShift = plan.reason;
  }
  return {
    ...row,
    id: `visitor:${d}:${startMin}`,
    startMin,
    endMin: startMin + row.durMin,
    baseStartMin,
    personaId: pid,
    personaShiftMin,
    weatherShift,
    delayed: !!weatherShift,
  };
}

/**
 * All events for one calendar day, sorted by start minute.
 * S71: visitor rows carry persona arrival offsets and follow the run's weather (storm cancels,
 * heavy rain delays 45 min) unless `fx` disables it ({ weather, persona } — probe neutral override).
 */
export function camSchedule(worldSeed, day, fx = null) {
  const seed = Number(worldSeed) || 0;
  const d = Math.max(1, Math.floor(Number(day) || 1));
  const F = fx && typeof fx === 'object' ? { weather: fx.weather !== false, persona: fx.persona !== false } : { weather: true, persona: true };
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
  const timed = [];
  for (const e of out) {
    const row = timeVisitorRow(e, seed, F);
    if (row) timed.push(row);
  }
  // Intruders don't visit every night; a hash gate keeps them rare but recurring.
  return timed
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

// ── S16a: camera rig motion, detection envelope, clip lookup (pure, paint-only) ──
// Nothing here touches state or the save: the CCTV paint layer calls these every frame so the
// camera feels like a real pan/tilt/zoom head instead of a fixed picture.

const clampP = (v) => Math.max(0, Math.min(1, v));
const round5 = (v) => Math.round(v * 100000) / 100000;

/**
 * Normalised anchor of an event figure at progress p (0..1): x = fraction of scene width,
 * y = fraction of the ground span below the horizon. Shared by the paint layer and camMotion.
 */
export function camEventPoint(kind, progress) {
  const p = clampP(Number(progress) || 0);
  if (kind === 'passerby') return { x: -0.06 + 1.12 * p, y: 0.33 + 0.05 * Math.sin(p * Math.PI) };
  if (kind === 'visitor') return { x: 0.565 - 0.055 * p, y: 0.36 };
  if (kind === 'observer') return { x: 0.635, y: 0.29 };
  if (kind === 'intruder') return { x: 0.94 - 0.72 * p, y: 0.62 };
  return { x: 0.5, y: 0.4 };
}

/**
 * S72: stereo pan for a live CAM-01 event — its screen x (camEventPoint) mapped to -0.6..+0.6.
 * Pure; 0 when the event sits at the centre or is missing (so a centred cue stays unpanned).
 */
export function camEventPan(kind, progress) {
  const p = camEventPoint(kind, progress || 0);
  const pan = (p.x - 0.5) * 1.2;
  return Math.round(Math.max(-0.6, Math.min(0.6, pan)) * 1000) / 1000;
}

/**
 * How strongly the camera "notices" a live event: 0 while it is only just entering,
 * ramps 0→1 over progress 0.06→0.20, holds at 1, then falls in the last 6 % of the window.
 */
export function camDetect(ev) {
  if (!ev) return 0;
  const p = clampP(Number(ev.progress) || 0);
  if (p < 0.06) return 0;
  if (p < 0.2) return Math.round(((p - 0.06) / 0.14) * 1000) / 1000;
  if (p > 0.94) return Math.round(((1 - p) / 0.06) * 1000) / 1000;
  return 1;
}

export const CAM_PAN_MAX = 0.18;
export const CAM_ZOOM_MAX = 1.68;

/**
 * Camera head motion for one frame — pure, deterministic function of its inputs.
 *   t        real seconds (paint clock; frozen under reduce motion)
 *   mode     effective camera mode (DAY / NV / THERMAL / PATROL)
 *   daylight real sky phase, storm = storm weather / crisis
 *   event    live event object ({kind, progress}) or null
 *   reduced  reduce motion → fixed framing (no drift, no sweep, no shake)
 *   wind     S73: 0..1 buffeting from the audio wind bed (0 = no wind → numbers unchanged)
 * Returns panX / panY (fraction of frame width / height), zoom (>= 1), roll (radians),
 * shake (fraction of width), track ('idle' | 'moving' | 'locked'), detect (0..1),
 * punch (detection kick 0..1), sweep (-1..1, PATROL only), patrol (bool), lock (anchor or null).
 */
export function camMotion(o = {}) {
  const t = Number(o.t) || 0;
  const mode = String(o.mode || 'DAY').toUpperCase();
  const seed = ((Number(o.seed) || 0) % 97) * 0.37;
  const ev = o.event && o.event.kind ? o.event : null;
  const detect = camDetect(ev);
  const patrol = mode === 'PATROL';
  const track = ev ? (detect > 0.15 ? 'locked' : 'moving') : 'idle';
  const lock = ev && detect > 0 ? camEventPoint(ev.kind, ev.progress) : null;
  const wind = clampP(Number(o.wind) || 0);

  if (o.reduced) {
    return { panX: 0, panY: 0, zoom: 1.04, roll: 0, shake: 0, track, detect, punch: 0, sweep: 0, patrol, lock, wind: Math.round(wind * 1000) / 1000 };
  }

  const amp = mode === 'NV' ? 0.8 : mode === 'THERMAL' ? 0.7 : 1;
  // slow hand-held drift + faster micro sway (incommensurate rates so it never loops on a short cycle)
  let panX = amp * (0.0055 * Math.sin(0.37 * t + seed) + 0.0022 * Math.sin(1.13 * t + seed * 0.7 + 1.3));
  let panY = amp * (0.0032 * Math.sin(0.29 * t + seed * 0.5 + 2.1) + 0.0014 * Math.sin(0.97 * t + 0.6));
  let roll = amp * (0.0028 * Math.sin(0.31 * t + seed * 1.3) + 0.0012 * Math.sin(0.89 * t));
  // zoom breathing + autofocus hunt
  let zoom = 1.035 + amp * (0.008 * Math.sin(0.21 * t + 0.4) + 0.0035 * Math.sin(1.7 * t + seed));
  let shake = 0;
  let punch = 0;
  let sweep = 0;

  if (patrol) {
    // motorised sweep: ~16 s per full left ↔ right ↔ left pass; the ease dwells at each end
    sweep = Math.sin(0.39 * t + seed * 0.1);
    const ease = sweep * (1.5 - 0.5 * sweep * sweep);
    panX += 0.15 * ease;
    panY += 0.012 * Math.sin(0.78 * t + 0.9);
    zoom += 0.06 + 0.02 * Math.abs(ease);
  }

  if (ev) {
    // detection punch: the camera snaps toward the motion (peaks half-way up the ramp), then settles on the lock
    punch = detect < 1 ? Math.sin(Math.PI * clampP(detect)) : 0;
    zoom += 0.16 * detect + 0.075 * punch;
    if (lock) {
      panX += (0.5 - lock.x) * 0.2 * detect; // swing the figure toward the centre
      panY += (0.45 - lock.y) * 0.12 * detect;
    }
    shake += punch * 0.006 + detect * (ev.kind === 'intruder' ? 0.0022 : 0.0012) * (0.6 + 0.4 * Math.sin(t * 13));
  }
  if (o.storm) {
    shake += 0.0022 + 0.0018 * Math.sin(t * 7.3 + seed) * Math.sin(t * 2.1);
    roll += 0.0015 * Math.sin(t * 3.7);
  }
  if (wind > 0) {
    // S73: gusting wind buffets the housing (same windGain as the audio wind bed; 0 = untouched)
    shake += wind * (0.0028 + 0.0016 * Math.sin(t * 6.1 + seed * 0.3) * Math.sin(t * 2.3 + 0.7));
    panX += wind * 0.0016 * Math.sin(t * 3.4 + seed) * Math.sin(t * 1.3 + 0.5);
    roll += wind * (0.0019 * Math.sin(t * 2.6 + seed * 0.6) + 0.0006 * Math.sin(t * 9.7 + 1.1));
  }

  panX = Math.max(-CAM_PAN_MAX, Math.min(CAM_PAN_MAX, panX));
  panY = Math.max(-0.1, Math.min(0.1, panY));
  // a zoomed frame must always cover its own edges: |pan| <= (1 - 1/zoom) / 2
  const need = Math.max(1 / (1 - 2 * Math.abs(panX) + 1e-6), 1 / (1 - 2 * Math.abs(panY) + 1e-6));
  zoom = Math.min(CAM_ZOOM_MAX, Math.max(1.02, zoom, need + 0.008));

  return {
    panX: round5(panX),
    panY: round5(panY),
    zoom: Math.round(zoom * 1000) / 1000,
    roll: round5(roll),
    shake: round5(shake),
    track,
    detect,
    punch: Math.round(punch * 1000) / 1000,
    sweep: Math.round(sweep * 1000) / 1000,
    patrol,
    lock,
    wind: Math.round(wind * 1000) / 1000,
  };
}

/**
 * S18b: the exact screen transform the CCTV painter applies for one frame.
 * Pure: same `camMotion` values + paint clock in → the numbers `drawCctv` feeds to
 * `translate/rotate/scale/translate`. `shx`/`shy` carry the deterministic shake offset.
 */
export function camViewParams(w, h, motion, t) {
  const m = motion && typeof motion === 'object' ? motion : {};
  const width = Number.isFinite(Number(w)) ? Number(w) : 1;
  const height = Number.isFinite(Number(h)) ? Number(h) : 1;
  const time = Number(t) || 0;
  const shake = Number(m.shake) || 0;
  const shx = shake ? Math.sin(time * 31.7) * shake : 0;
  const shy = shake ? Math.cos(time * 27.3) * shake * 0.7 : 0;
  return {
    w: width,
    h: height,
    zoom: Number(m.zoom) || 1,
    roll: Number(m.roll) || 0,
    panX: Number(m.panX) || 0,
    panY: Number(m.panY) || 0,
    shx,
    shy,
  };
}

/** Scene px → screen px through a `camViewParams` view (matches the Canvas transform order). */
export function camProject(point, view) {
  const v = view || {};
  const w = Number(v.w) || 1;
  const h = Number(v.h) || 1;
  const sx = Number(point && point.x) || 0;
  const sy = Number(point && point.y) || 0;
  const zoom = Number(v.zoom) || 1;
  const roll = Number(v.roll) || 0;
  const qx = sx - w / 2 + ((Number(v.panX) || 0) + (Number(v.shx) || 0)) * w;
  const qy = sy - h / 2 + ((Number(v.panY) || 0) + (Number(v.shy) || 0)) * h;
  const ux = qx * zoom;
  const uy = qy * zoom;
  const cos = Math.cos(roll);
  const sin = Math.sin(roll);
  return { x: cos * ux - sin * uy + w / 2, y: sin * ux + cos * uy + h / 2 };
}

/** Screen px → scene px (inverse of `camProject`). */
export function camUnproject(point, view) {
  const v = view || {};
  const w = Number(v.w) || 1;
  const h = Number(v.h) || 1;
  const px = Number(point && point.x) || 0;
  const py = Number(point && point.y) || 0;
  const zoom = Number(v.zoom) || 1;
  const roll = Number(v.roll) || 0;
  const dx = px - w / 2;
  const dy = py - h / 2;
  const cos = Math.cos(roll);
  const sin = Math.sin(roll);
  const ux = cos * dx + sin * dy;
  const uy = -sin * dx + cos * dy;
  const qx = ux / zoom;
  const qy = uy / zoom;
  return {
    x: qx + w / 2 - ((Number(v.panX) || 0) + (Number(v.shx) || 0)) * w,
    y: qy + h / 2 - ((Number(v.panY) || 0) + (Number(v.shy) || 0)) * h,
  };
}

/**
 * Latest finished camera event before `clockMin` (for the ▶ CLIP playback button):
 * the same deterministic record the camera ticker uses, newest first, looking back 2 days.
 */
export function camLastClip(worldSeed, clockMin) {
  const clock = Number(clockMin);
  if (!Number.isFinite(clock) || clock <= 0) return null;
  const rows = camTicker(worldSeed, clock, 1, 2);
  return rows.length ? rows[0] : null;
}
