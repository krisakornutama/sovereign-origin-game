// src/storyState.js — Phase P0: hybrid event/story layer state primitives (pure, Node-safe).
//
// The hybrid layer has three parts. This module owns only the SHARED STATE they read and write:
//   state.story = {
//     flags: { [key]: boolean | number | string },   // story flags set by beats (P1) / pool (P2)
//     evidenceLog: [ { id, kind, source, key, clock, day, params? } ], // what the operator has found
//     gateStyle: { counts: { open, guarded, closed }, tone },          // how the gate has been handled
//   }
//
// P0 is primitives only: no UI, no simulation hooks, no balance effect, no popup. The field is
// optional in saves: `hydrateStory()` fills defaults for saves created before P0 and repairs
// corrupt input, and every helper lazily creates `state.story` when it is missing.
// SAVE_VERSION stays 1 (optional field, defensive hydrate).

import { dayOf } from './util.js';

export const MAX_FLAGS = 96;
export const MAX_EVIDENCE = 40;
export const FLAG_KEY_MAX = 64;
export const FLAG_STR_MAX = 48;
export const EVIDENCE_ID_MAX = 64;
export const EVIDENCE_STR_MAX = 80;
export const EVIDENCE_PARAM_MAX = 8;

/** Gate postures a decision can be recorded under. */
export const GATE_POSTURES = Object.freeze(['open', 'guarded', 'closed']);
/** Derived gate tones: neutral (no decisions yet), open, guarded, closed, balanced. */
export const GATE_TONES = Object.freeze(['neutral', 'open', 'guarded', 'closed', 'balanced']);
/** Evidence entry kinds. Anything else hydrates as 'log'. */
export const EVIDENCE_KINDS = Object.freeze(['clue', 'testimony', 'artifact', 'photo', 'log']);

const FLAG_KEY_RE = /^[a-z][a-z0-9_]{0,63}$/;
const EVIDENCE_ID_RE = /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,63}$/;
const PARAM_KEY_RE = /^[a-z][a-z0-9_]{0,23}$/;

const round3 = (n) => Math.round(n * 1000) / 1000;
const nonNegInt = (v, max = 9999) => {
  const n = Math.floor(Number(v));
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.min(max, n);
};

/** Fresh gateStyle profile (no decisions yet). */
export function defaultGateStyle() {
  return { counts: { open: 0, guarded: 0, closed: 0 }, tone: 'neutral' };
}

/** Fresh `state.story` (also used by hydrateState for saves created before P0). */
export function defaultStoryState() {
  return { flags: {}, evidenceLog: [], gateStyle: defaultGateStyle() };
}

// ── flags ────────────────────────────────────────────────────────────────────

/** Normalised flag key, or null when invalid. */
export function normalizeFlagKey(key) {
  if (typeof key !== 'string') return null;
  const k = key.trim();
  return FLAG_KEY_RE.test(k) ? k : null;
}

/** Sanitised flag value: boolean | finite number | short non-empty string; undefined = invalid. */
export function sanitizeFlagValue(value) {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return Number.isFinite(value) ? value : undefined;
  if (typeof value === 'string') {
    const s = value.trim().slice(0, FLAG_STR_MAX);
    return s ? s : undefined;
  }
  return undefined;
}

function storyRef(state) {
  return state && typeof state === 'object' && state.story && typeof state.story === 'object' ? state.story : null;
}

function ensureStory(state) {
  if (!state || typeof state !== 'object') return null;
  if (!state.story || typeof state.story !== 'object' || Array.isArray(state.story)) state.story = defaultStoryState();
  const S = state.story;
  if (!S.flags || typeof S.flags !== 'object' || Array.isArray(S.flags)) S.flags = {};
  if (!Array.isArray(S.evidenceLog)) S.evidenceLog = [];
  if (!S.gateStyle || typeof S.gateStyle !== 'object' || Array.isArray(S.gateStyle)) S.gateStyle = defaultGateStyle();
  return S;
}

/** Read a flag (undefined / fallback when unset or invalid key). */
export function getFlag(state, key, fallback = undefined) {
  const k = normalizeFlagKey(key);
  const S = storyRef(state);
  if (!k || !S || !S.flags || typeof S.flags !== 'object') return fallback;
  return Object.prototype.hasOwnProperty.call(S.flags, k) ? S.flags[k] : fallback;
}

/**
 * Write a flag. `undefined` / `null` removes it (same as unsetFlag).
 * Returns the stored value, or undefined when the key/value is invalid or the flag cap is reached.
 */
export function setFlag(state, key, value) {
  const k = normalizeFlagKey(key);
  if (!k) return undefined;
  if (value === undefined || value === null) {
    unsetFlag(state, key);
    return undefined;
  }
  const v = sanitizeFlagValue(value);
  if (v === undefined) return undefined;
  const S = ensureStory(state);
  if (!S) return undefined;
  const exists = Object.prototype.hasOwnProperty.call(S.flags, k);
  if (!exists && Object.keys(S.flags).length >= MAX_FLAGS) return undefined;
  S.flags[k] = v;
  return v;
}

/** Remove a flag. Returns true when a flag was actually removed. */
export function unsetFlag(state, key) {
  const k = normalizeFlagKey(key);
  const S = storyRef(state);
  if (!k || !S || !S.flags || !Object.prototype.hasOwnProperty.call(S.flags, k)) return false;
  delete S.flags[k];
  return true;
}

/** Strict boolean check: true only when the flag is set to boolean true. */
export function hasFlag(state, key) {
  return getFlag(state, key) === true;
}

/** Numeric view of a flag (0 when unset or not a number). */
export function flagCount(state, key) {
  const v = getFlag(state, key);
  return typeof v === 'number' && Number.isFinite(v) ? v : 0;
}

/** Increment a numeric counter flag (missing = 0). Returns the new value, or undefined on failure. */
export function bumpFlag(state, key, delta = 1) {
  const k = normalizeFlagKey(key);
  const d = Number(delta);
  if (!k || !Number.isFinite(d)) return undefined;
  const next = round3(flagCount(state, key) + d);
  return setFlag(state, k, next);
}

// ── evidenceLog ──────────────────────────────────────────────────────────────

function sanitizeParams(params) {
  if (!params || typeof params !== 'object' || Array.isArray(params)) return undefined;
  const out = {};
  let n = 0;
  for (const k of Object.keys(params)) {
    if (n >= EVIDENCE_PARAM_MAX) break;
    if (!PARAM_KEY_RE.test(k)) continue;
    const v = params[k];
    if (typeof v === 'number' && Number.isFinite(v)) out[k] = v;
    else if (typeof v === 'boolean') out[k] = v;
    else if (typeof v === 'string' && v.trim()) out[k] = v.trim().slice(0, FLAG_STR_MAX);
    else continue;
    n++;
  }
  return n ? out : undefined;
}

function sanitizeEvidence(entry, fallbackClock = 0) {
  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return null;
  const id = typeof entry.id === 'string' ? entry.id.trim() : '';
  if (!EVIDENCE_ID_RE.test(id)) return null;
  const kind = EVIDENCE_KINDS.includes(entry.kind) ? entry.kind : 'log';
  const source = typeof entry.source === 'string' && entry.source.trim() ? entry.source.trim().slice(0, 32) : 'story';
  const key = typeof entry.key === 'string' ? entry.key.trim().slice(0, EVIDENCE_STR_MAX) : '';
  const rawClock = Number(entry.clock);
  const clock =
    Number.isFinite(rawClock) && rawClock >= 0 ? Math.floor(rawClock) : Math.max(0, Math.floor(Number(fallbackClock) || 0));
  const out = { id, kind, source, key, clock, day: dayOf(clock) };
  const params = sanitizeParams(entry.params);
  if (params) out.params = params;
  return out;
}

/**
 * Append one evidence entry. Required: `id`; optional: kind, source, key, clock (defaults to
 * state.clockMin), params. Duplicate ids and invalid entries are ignored (returns null).
 * Oldest entries roll off past MAX_EVIDENCE. Returns the stored entry.
 */
export function addEvidence(state, entry) {
  const S = ensureStory(state);
  if (!S) return null;
  const e = sanitizeEvidence(entry, state && state.clockMin);
  if (!e) return null;
  if (S.evidenceLog.some((x) => x && x.id === e.id)) return null;
  S.evidenceLog.push(e);
  if (S.evidenceLog.length > MAX_EVIDENCE) S.evidenceLog.splice(0, S.evidenceLog.length - MAX_EVIDENCE);
  return e;
}

/** The evidence log (live array, or an empty array when the state has none yet). */
export function evidenceOf(state) {
  const S = storyRef(state);
  return S && Array.isArray(S.evidenceLog) ? S.evidenceLog : [];
}

export function hasEvidence(state, id) {
  return evidenceOf(state).some((x) => x && x.id === id);
}

export function getEvidence(state, id) {
  return evidenceOf(state).find((x) => x && x.id === id) || null;
}

// ── gateStyle ────────────────────────────────────────────────────────────────

/**
 * Pure tone derivation from gate counts (accepts a gateStyle or a raw counts object).
 * - no decisions yet -> neutral
 * - guarded is at least tied for the top posture -> guarded (cautious wins ties)
 * - otherwise the more frequent of open / closed (balanced when they tie)
 */
export function gateTone(gate) {
  const c = gate && gate.counts && typeof gate.counts === 'object' ? gate.counts : gate || {};
  const open = nonNegInt(c.open);
  const guarded = nonNegInt(c.guarded);
  const closed = nonNegInt(c.closed);
  if (open + guarded + closed <= 0) return 'neutral';
  if (guarded > 0 && guarded >= open && guarded >= closed) return 'guarded';
  if (open > closed) return 'open';
  if (closed > open) return 'closed';
  return 'balanced';
}

/** Read the gateStyle profile without creating it (fresh neutral profile when missing). */
export function gateStyleOf(state) {
  const S = storyRef(state);
  const g = S && S.gateStyle && typeof S.gateStyle === 'object' ? S.gateStyle : null;
  if (!g) return defaultGateStyle();
  const c = g.counts && typeof g.counts === 'object' ? g.counts : {};
  return {
    counts: { open: nonNegInt(c.open), guarded: nonNegInt(c.guarded), closed: nonNegInt(c.closed) },
    tone: gateTone(c),
  };
}

/**
 * Record one (or `count`) decision(s) taken at the gate under a posture: 'open' | 'guarded' | 'closed'.
 * Updates counts, recomputes the tone and returns it. Invalid input leaves the state untouched (null).
 */
export function recordGateChoice(state, posture, count = 1) {
  if (!GATE_POSTURES.includes(posture)) return null;
  const S = ensureStory(state);
  if (!S) return null;
  const g = gateStyleOf(state);
  const n = Math.min(99, Math.max(1, Math.floor(Number(count) || 1)));
  g.counts[posture] = Math.min(9999, g.counts[posture] + n);
  g.tone = gateTone(g);
  S.gateStyle = g;
  return g.tone;
}

// ── hydrate ──────────────────────────────────────────────────────────────────

/**
 * Defensive fill / repair for `state.story`. Never throws; always returns a fresh, valid object.
 * Legacy saves (no story field) simply get the idle defaults.
 */
export function hydrateStory(raw) {
  const out = defaultStoryState();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;

  if (raw.flags && typeof raw.flags === 'object' && !Array.isArray(raw.flags)) {
    let n = 0;
    for (const k of Object.keys(raw.flags)) {
      if (n >= MAX_FLAGS) break;
      const key = normalizeFlagKey(k);
      if (!key || Object.prototype.hasOwnProperty.call(out.flags, key)) continue;
      const v = sanitizeFlagValue(raw.flags[k]);
      if (v === undefined) continue;
      out.flags[key] = v;
      n++;
    }
  }

  if (Array.isArray(raw.evidenceLog)) {
    const seen = new Set();
    for (const entry of raw.evidenceLog) {
      const e = sanitizeEvidence(entry, 0);
      if (!e || seen.has(e.id)) continue;
      seen.add(e.id);
      out.evidenceLog.push(e);
    }
    if (out.evidenceLog.length > MAX_EVIDENCE) out.evidenceLog = out.evidenceLog.slice(-MAX_EVIDENCE);
  }

  const g = raw.gateStyle;
  if (g && typeof g === 'object' && !Array.isArray(g)) {
    const c = g.counts && typeof g.counts === 'object' ? g.counts : g;
    const counts = { open: nonNegInt(c.open), guarded: nonNegInt(c.guarded), closed: nonNegInt(c.closed) };
    out.gateStyle = { counts, tone: gateTone({ counts }) };
  }
  return out;
}
