// src/weatherAudio.js — S18c pure deterministic PCM renderers for storm weather.
//
// The old storm voices were short filtered-noise bursts layered from a handful of _noise() calls.
// This module renders complete stereo weather beds / one-shots in plain JavaScript instead, so the
// engine gets layered envelopes, moving filters, dense drop grains and real stereo width:
//   - renderThunder(kind): near = sharp crack cluster + boom + rolling peals + falling sub;
//     roll = 5 staggered peals crossing the stereo field; distant = long dark rumble, no crack.
//   - renderRainBed(): seamlessly loopable stereo bed (circular crossfade): high rain sheet,
//     mid wash, roof/ground body, dense drop grains and low roof thumps.
//   - renderRainOneShot(kind): light / heavy / storm rain swells with the same material layers
//     (storm adds a moving squall band).
//   - renderWindBed(): seamlessly loopable storm wind — gusting low body, broadband whoosh,
//     two wandering howl resonators and gust-driven air; stereo channels are decorrelated.
//   - renderWindGust(): one-shot swell that sweeps left → right with two overlapping gusts.
//
// Everything here is pure: node-safe, seeded, no AudioContext / DOM / Math.random / Date.now.
// All buffers are 16–24 kHz stereo (rain/thunder 24 kHz; the wind bed 16 kHz is plenty for its
// sub-4 kHz band; the browser resamples through Web Audio) and normalised below full scale, so
// stacking thunder + rain + sirens stays controlled by the existing bus limiter.

export const WEATHER_SR = 24000;
const TAU = Math.PI * 2;

/** Small deterministic PRNG (mulberry32) so every renderer is repeatable from a seed. */
function makeRng(seed) {
  let a = (Number(seed) >>> 0) || 0x9e3779b9;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function seedOf(opts, fallback) {
  const s = opts && Number(opts.seed);
  return Number.isFinite(s) ? s >>> 0 : fallback >>> 0;
}

function sampleRateOf(opts, fallback = WEATHER_SR) {
  const sr = opts && Number(opts.sampleRate);
  return Number.isFinite(sr) && sr >= 8000 && sr <= 96000 ? Math.round(sr) : fallback;
}

function panGains(pan) {
  const p = Math.max(-1, Math.min(1, Number(pan) || 0));
  const a = ((p + 1) * Math.PI) / 4;
  return [Math.cos(a), Math.sin(a)];
}

function smoothstep(x) {
  const u = Math.max(0, Math.min(1, x));
  return u * u * (3 - 2 * u);
}

// Chamberlin state-variable filter: cheap, stable at 32 kHz, and its centre frequency can move
// continuously (whooshes / howls / thunder peals) without recreating nodes.
function svfReset() {
  return { low: 0, band: 0, high: 0 };
}

function svf(s, x, fc, q, sr) {
  const cutoff = Math.max(20, Math.min(sr * 0.18, fc));
  const f = 2 * Math.sin((Math.PI * cutoff) / sr);
  const damp = 1 / Math.max(0.35, q);
  s.low += f * s.band;
  s.high = x - s.low - damp * s.band;
  s.band += f * s.high;
  if (!Number.isFinite(s.low + s.band + s.high)) {
    s.low = 0;
    s.band = 0;
    s.high = 0;
  }
  return s;
}

/**
 * Remove DC, optional soft saturation, optional edge fades, balance the channels, then normalise
 * the joint stereo peak. Mutates L/R in place and returns measured stats.
 */
function finalizeStereo(L, R, sr, { peak = 0.9, drive = 1, fadeIn = 0, fadeOut = 0, balance = true } = {}) {
  const n = Math.min(L.length, R.length);
  if (!n) return { peak: 0, rmsL: 0, rmsR: 0, seconds: 0 };
  let mL = 0;
  let mR = 0;
  for (let i = 0; i < n; i++) {
    mL += L[i];
    mR += R[i];
  }
  mL /= n;
  mR /= n;
  const d = Math.max(0.01, drive);
  for (let i = 0; i < n; i++) {
    let x = L[i] - mL;
    let y = R[i] - mR;
    if (drive !== 1) {
      x = Math.tanh(x * d) / d;
      y = Math.tanh(y * d) / d;
    }
    L[i] = x;
    R[i] = y;
  }
  if (fadeIn > 0) {
    const fi = Math.min(n, Math.round(fadeIn * sr));
    for (let i = 0; i < fi; i++) {
      const g = smoothstep(i / fi);
      L[i] *= g;
      R[i] *= g;
    }
  }
  if (fadeOut > 0) {
    const fo = Math.min(n, Math.round(fadeOut * sr));
    for (let i = 0; i < fo; i++) {
      const g = smoothstep(i / fo);
      L[n - 1 - i] *= g;
      R[n - 1 - i] *= g;
    }
  }
  let sumL = 0;
  let sumR = 0;
  let maxAbs = 0;
  for (let i = 0; i < n; i++) {
    sumL += L[i] * L[i];
    sumR += R[i] * R[i];
    const a = Math.abs(L[i]);
    const b = Math.abs(R[i]);
    if (a > maxAbs) maxAbs = a;
    if (b > maxAbs) maxAbs = b;
  }
  let rmsL = Math.sqrt(sumL / n);
  let rmsR = Math.sqrt(sumR / n);
  if (balance) {
    const target = Math.sqrt((rmsL * rmsL + rmsR * rmsR) / 2);
    if (rmsL > 1e-7 && rmsR > 1e-7) {
      const gL = target / rmsL;
      const gR = target / rmsR;
      if (Math.abs(gL - 1) + Math.abs(gR - 1) > 0.002) {
        for (let i = 0; i < n; i++) {
          L[i] *= gL;
          R[i] *= gR;
        }
        rmsL = target;
        rmsR = target;
        maxAbs = 0;
        for (let i = 0; i < n; i++) {
          const a = Math.abs(L[i]);
          const b = Math.abs(R[i]);
          if (a > maxAbs) maxAbs = a;
          if (b > maxAbs) maxAbs = b;
        }
      }
    }
  }
  const scale = maxAbs > 1e-7 ? peak / maxAbs : 1;
  for (let i = 0; i < n; i++) {
    L[i] *= scale;
    R[i] *= scale;
  }
  return { peak: maxAbs * scale, rmsL: rmsL * scale, rmsR: rmsR * scale, seconds: n / sr };
}

/**
 * Add a filtered-noise layer into L/R. `wide` is the independent-noise share (0 = mono, 1 = fully
 * decorrelated channels). `f0 → f1` sweeps with an exponential approach over the layer.
 */
function addNoiseLayer(L, R, sr, rng, cfg) {
  const at = Math.max(0, Number(cfg.at) || 0);
  const dur = Math.max(0.01, Number(cfg.dur) || 0.1);
  const gain = Math.max(0, Number(cfg.gain) || 0);
  const a = Math.max(0, Math.floor(at * sr));
  const n = Math.min(L.length - a, Math.floor(dur * sr));
  if (n <= 0 || gain <= 0) return;
  const mode = cfg.mode === 'bp' || cfg.mode === 'hp' ? cfg.mode : 'lp';
  const f0 = Math.max(20, Number(cfg.f0) || 300);
  const f1 = Math.max(20, Number(cfg.f1) || f0);
  const q = Math.max(0.35, Number(cfg.q) || 0.75);
  const attack = Math.max(0.001, Number(cfg.attack) || 0.02);
  const tau = Math.max(0.01, Number(cfg.tau) || 0.5);
  const sweepRate = Math.max(0.1, Number(cfg.sweepRate) || 2.2);
  const wide = Math.max(0, Math.min(1, cfg.wide == null ? 0.75 : cfg.wide));
  const sharedK = Math.sqrt(1 - wide);
  const ownK = Math.sqrt(wide);
  const [gl, gr] = panGains(cfg.pan);
  const tail = Math.max(0.01, Number(cfg.tail) || Math.min(0.25, dur * 0.25));
  const fadeOutFrom = dur - tail;
  const envAt = (t) => {
    const eIn = smoothstep(t / attack);
    const eTail = t > fadeOutFrom ? smoothstep((dur - t) / tail) : 1;
    return eIn * Math.exp(-t / tau) * eTail * gain;
  };
  const stL = svfReset();
  const stR = svfReset();
  const BLOCK = 8;
  for (let b = 0; b < n; b += BLOCK) {
    const i1 = Math.min(n, b + BLOCK);
    const tA = b / sr;
    const tB = i1 / sr;
    const fcA = f0 + (f1 - f0) * (1 - Math.exp(-(b / n) * sweepRate));
    const fcB = f0 + (f1 - f0) * (1 - Math.exp(-(i1 / n) * sweepRate));
    const eA = envAt(tA);
    const eB = envAt(tB);
    const inv = 1 / Math.max(1, i1 - b);
    for (let i = b; i < i1; i++) {
      const w = (i - b) * inv;
      const fc = fcA + (fcB - fcA) * w;
      const env = eA + (eB - eA) * w;
      const shared = rng() * 2 - 1;
      const xL = sharedK * shared + ownK * (rng() * 2 - 1);
      const xR = sharedK * shared + ownK * (rng() * 2 - 1);
      svf(stL, xL, fc, q, sr);
      svf(stR, xR, fc, q, sr);
      const yL = mode === 'bp' ? stL.band : mode === 'hp' ? stL.high : stL.low;
      const yR = mode === 'bp' ? stR.band : mode === 'hp' ? stR.high : stR.low;
      L[a + i] += yL * env * gl;
      R[a + i] += yR * env * gr;
    }
  }
}

/** Short broadband crackle bursts riding on top of a thunder crack (dense random micro-impulses). */
function addCrackle(L, R, sr, rng, { at = 0, span = 0.3, count = 14, gain = 0.5, pan = 0 } = {}) {
  const [gl, gr] = panGains(pan);
  for (let k = 0; k < count; k++) {
    const start = at + Math.pow(rng(), 1.8) * span;
    const len = Math.floor(sr * (0.003 + rng() * 0.012));
    const a = Math.floor(start * sr);
    if (a < 0 || a + len >= L.length) continue;
    const amp = gain * (0.25 + rng() * 0.75) * Math.pow(1 - Math.min(1, (start - at) / Math.max(0.01, span)), 1.3);
    const stL = svfReset();
    const stR = svfReset();
    const hp = 800 + rng() * 1600;
    const lp = 3800 + rng() * 2600;
    let lpL = 0;
    let lpR = 0;
    const kLp = 1 - Math.exp(-TAU * Math.min(lp, sr * 0.4) / sr);
    for (let i = 0; i < len; i++) {
      const t = i / sr;
      const env = Math.exp(-t / (0.002 + rng() * 0.002)) * (1 - Math.exp(-t / 0.00025));
      const wl = rng() * 2 - 1;
      const wr = rng() * 2 - 1;
      svf(stL, wl, hp, 0.9, sr);
      svf(stR, wr, hp + 180, 0.9, sr);
      lpL += (stL.high - lpL) * kLp;
      lpR += (stR.high - lpR) * kLp;
      L[a + i] += lpL * env * amp * gl;
      R[a + i] += lpR * env * amp * gr;
    }
  }
}

/** Falling sub-bass thump (sine with exponential pitch drop and smooth attack/decay). */
function addSub(L, R, sr, { at = 0, dur = 2, gain = 0.4, f0 = 60, f1 = 30, attack = 0.02, tau = 1, pan = 0 } = {}) {
  const a = Math.max(0, Math.floor(at * sr));
  const n = Math.min(L.length - a, Math.floor(dur * sr));
  if (n <= 0) return;
  const [gl, gr] = panGains(pan);
  let phase = 0;
  const tail = Math.min(0.3, dur * 0.3);
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    const u = i / n;
    const f = f0 * Math.pow(f1 / f0, u);
    phase += (TAU * f) / sr;
    const eIn = smoothstep(t / Math.max(0.002, attack));
    const eOut = t > dur - tail ? smoothstep((dur - t) / tail) : 1;
    const env = eIn * Math.exp(-t / Math.max(0.02, tau)) * eOut * gain;
    const x = Math.sin(phase) * env;
    L[a + i] += x * gl;
    R[a + i] += x * gr;
  }
}

// ── Thunder ──────────────────────────────────────────────────────────────────────────────────

/**
 * Render one thunder event: `near` (crack + boom), `roll` (staggered peals crossing L→R) or
 * `distant` (long dark rumble). Returns { sampleRate, seconds, channels: [L, R] }.
 */
export function renderThunder(kind = 'near', opts = {}) {
  const k = kind === 'distant' || kind === 'roll' ? kind : 'near';
  const sr = sampleRateOf(opts);
  const seconds = k === 'near' ? 4.8 : k === 'roll' ? 6.0 : 6.8;
  const seed = seedOf(opts, k === 'near' ? 0x71a1 : k === 'roll' ? 0x71b2 : 0x71c3);
  const len = Math.round(seconds * sr);
  const L = new Float32Array(len);
  const R = new Float32Array(len);
  const rng = makeRng(seed);

  if (k === 'near') {
    // Shock front: sharp broadband crack, then a shorter tearing mid burst and micro-crackles.
    addNoiseLayer(L, R, sr, rng, { at: 0, dur: 0.34, gain: 1.5, mode: 'hp', f0: 5200, f1: 1700, q: 0.8, attack: 0.001, tau: 0.028, sweepRate: 2.4, wide: 0.8, tail: 0.14 });
    addNoiseLayer(L, R, sr, rng, { at: 0.008, dur: 0.42, gain: 1.05, mode: 'bp', f0: 1900, f1: 780, q: 0.75, attack: 0.0015, tau: 0.075, sweepRate: 2.0, wide: 0.85, tail: 0.18 });
    addNoiseLayer(L, R, sr, rng, { at: 0.04, dur: 0.65, gain: 0.5, mode: 'hp', f0: 2600, f1: 900, q: 0.7, attack: 0.01, tau: 0.16, wide: 0.9, tail: 0.22, pan: 0.15 });
    addCrackle(L, R, sr, rng, { at: 0.004, span: 0.28, count: 18, gain: 1.15, pan: 0.05 });
    // Boom: bright low-mid onset sinking into a deep, long rumble, with staggered peals.
    addNoiseLayer(L, R, sr, rng, { at: 0.025, dur: 4.0, gain: 1.75, mode: 'lp', f0: 900, f1: 62, q: 0.72, attack: 0.012, tau: 0.86, sweepRate: 2.8, wide: 0.55, tail: 0.8, pan: -0.14 });
    addNoiseLayer(L, R, sr, rng, { at: 0.16, dur: 3.3, gain: 1.2, mode: 'lp', f0: 430, f1: 50, q: 0.68, attack: 0.06, tau: 1.05, sweepRate: 2.2, wide: 0.65, tail: 0.7, pan: 0.26 });
    addNoiseLayer(L, R, sr, rng, { at: 0.62, dur: 2.4, gain: 0.62, mode: 'lp', f0: 300, f1: 46, q: 0.7, attack: 0.09, tau: 0.78, sweepRate: 1.8, wide: 0.65, tail: 0.5, pan: -0.34 });
    addNoiseLayer(L, R, sr, rng, { at: 1.12, dur: 2.0, gain: 0.38, mode: 'lp', f0: 260, f1: 42, q: 0.7, attack: 0.13, tau: 0.65, sweepRate: 1.5, wide: 0.65, tail: 0.45, pan: 0.36 });
    addSub(L, R, sr, { at: 0.03, dur: 2.5, gain: 0.95, f0: 64, f1: 31, attack: 0.02, tau: 0.82 });
    addSub(L, R, sr, { at: 0.36, dur: 2.0, gain: 0.44, f0: 49, f1: 27, attack: 0.06, tau: 0.75, pan: -0.1 });
  } else if (k === 'distant') {
    // No crack: a faint airy pressure front that rolls into overlapping dark swells.
    addNoiseLayer(L, R, sr, rng, { at: 0, dur: 1.1, gain: 0.16, mode: 'bp', f0: 520, f1: 170, q: 0.7, attack: 0.28, tau: 0.45, sweepRate: 1.4, wide: 0.8, tail: 0.35, pan: -0.1 });
    addNoiseLayer(L, R, sr, rng, { at: 0, dur: 6.6, gain: 1.25, mode: 'lp', f0: 280, f1: 44, q: 0.68, attack: 0.38, tau: 2.2, sweepRate: 1.6, wide: 0.8, tail: 1.4, pan: -0.1 });
    addNoiseLayer(L, R, sr, rng, { at: 0.9, dur: 5.4, gain: 0.86, mode: 'lp', f0: 210, f1: 40, q: 0.68, attack: 0.5, tau: 2.0, sweepRate: 1.2, wide: 0.82, tail: 1.2, pan: 0.28 });
    addNoiseLayer(L, R, sr, rng, { at: 2.1, dur: 4.5, gain: 0.58, mode: 'lp', f0: 170, f1: 38, q: 0.7, attack: 0.65, tau: 1.8, sweepRate: 1.0, wide: 0.82, tail: 1.0, pan: -0.3 });
    addNoiseLayer(L, R, sr, rng, { at: 3.3, dur: 3.3, gain: 0.36, mode: 'lp', f0: 150, f1: 37, q: 0.7, attack: 0.6, tau: 1.4, sweepRate: 0.9, wide: 0.82, tail: 0.8, pan: 0.22 });
    addSub(L, R, sr, { at: 0.22, dur: 5.4, gain: 0.42, f0: 43, f1: 29, attack: 0.42, tau: 2.3 });
  } else {
    // Roll: softer opening crack, then five peals travelling left → right across the sky.
    addNoiseLayer(L, R, sr, rng, { at: 0, dur: 0.24, gain: 0.48, mode: 'hp', f0: 2600, f1: 900, q: 0.8, attack: 0.0018, tau: 0.034, sweepRate: 2.0, wide: 0.85, tail: 0.12 });
    addNoiseLayer(L, R, sr, rng, { at: 0.01, dur: 0.38, gain: 0.55, mode: 'bp', f0: 1500, f1: 650, q: 0.75, attack: 0.004, tau: 0.1, sweepRate: 1.8, wide: 0.85, tail: 0.18, pan: -0.2 });
    addCrackle(L, R, sr, rng, { at: 0.01, span: 0.18, count: 8, gain: 0.62, pan: -0.25 });
    addNoiseLayer(L, R, sr, rng, { at: 0.02, dur: 2.35, gain: 1.0, mode: 'lp', f0: 650, f1: 64, q: 0.72, attack: 0.02, tau: 0.72, sweepRate: 2.6, wide: 0.55, tail: 0.55, pan: -0.5 });
    addNoiseLayer(L, R, sr, rng, { at: 0.48, dur: 2.8, gain: 1.08, mode: 'lp', f0: 540, f1: 54, q: 0.72, attack: 0.04, tau: 0.9, sweepRate: 2.2, wide: 0.6, tail: 0.65, pan: -0.22 });
    addNoiseLayer(L, R, sr, rng, { at: 0.98, dur: 3.0, gain: 0.94, mode: 'lp', f0: 430, f1: 48, q: 0.72, attack: 0.065, tau: 1.0, sweepRate: 1.9, wide: 0.62, tail: 0.7, pan: 0.06 });
    addNoiseLayer(L, R, sr, rng, { at: 1.58, dur: 3.2, gain: 0.8, mode: 'lp', f0: 360, f1: 44, q: 0.7, attack: 0.1, tau: 1.1, sweepRate: 1.6, wide: 0.65, tail: 0.75, pan: 0.34 });
    addNoiseLayer(L, R, sr, rng, { at: 2.28, dur: 3.35, gain: 0.62, mode: 'lp', f0: 300, f1: 40, q: 0.7, attack: 0.16, tau: 1.15, sweepRate: 1.3, wide: 0.65, tail: 0.85, pan: 0.56 });
    addSub(L, R, sr, { at: 0.05, dur: 1.6, gain: 0.6, f0: 55, f1: 33, attack: 0.025, tau: 0.7, pan: -0.25 });
    addSub(L, R, sr, { at: 1.02, dur: 1.9, gain: 0.42, f0: 47, f1: 29, attack: 0.06, tau: 0.9, pan: 0.15 });
    addSub(L, R, sr, { at: 2.2, dur: 1.8, gain: 0.27, f0: 41, f1: 27, attack: 0.12, tau: 0.9, pan: 0.3 });
  }

  finalizeStereo(L, R, sr, { peak: 0.92, drive: k === 'near' ? 1.22 : k === 'roll' ? 1.15 : 1.05, fadeIn: 0.002, fadeOut: 0.22, balance: true });
  return { sampleRate: sr, seconds: len / sr, channels: [L, R], kind: k };
}

// ── Rain ─────────────────────────────────────────────────────────────────────────────────────

const RAIN_CFG = {
  light: { seconds: 2.4, hiss: 0.52, hp: 1700, lp: 7600, mid: 0.13, low: 0.1, grains: 55, grainAmp: 0.16, thuds: 3, thudAmp: 0.07, attack: 0.12, release: 0.4 },
  heavy: { seconds: 3.0, hiss: 0.86, hp: 900, lp: 7000, mid: 0.34, low: 0.36, grains: 250, grainAmp: 0.25, thuds: 14, thudAmp: 0.13, attack: 0.035, release: 0.35 },
  storm: { seconds: 3.9, hiss: 1.0, hp: 820, lp: 6700, mid: 0.46, low: 0.64, grains: 390, grainAmp: 0.31, thuds: 24, thudAmp: 0.21, attack: 0.02, release: 0.35, squall: 0.5 },
  bed: { seconds: 10.6, hiss: 0.95, hp: 800, lp: 6800, mid: 0.4, low: 0.55, grains: 320, grainAmp: 0.28, thuds: 18, thudAmp: 0.17 },
};

function rainCore(cfg, sr, rng) {
  const len = Math.max(1, Math.round(cfg.seconds * sr));
  const L = new Float32Array(len);
  const R = new Float32Array(len);
  const hpK = 1 - Math.exp((-TAU * Math.min(cfg.hp, sr * 0.38)) / sr);
  const lpK = 1 - Math.exp((-TAU * Math.min(cfg.lp, sr * 0.42)) / sr);
  const ph = [rng() * TAU, rng() * TAU, rng() * TAU, rng() * TAU];
  let hpL = 0;
  let hpR = 0;
  let lpL = 0;
  let lpR = 0;
  const midL = svfReset();
  const midR = svfReset();
  const lowL = svfReset();
  const lowR = svfReset();
  const squallL = svfReset();
  const squallR = svfReset();
  // Slow modulators + filter targets are refreshed every 32 samples (0.75 ms at 24 kHz) and
  // linearly interpolated inside the block — far cheaper than calling Math.sin per sample.
  let sheetL = 0.8;
  let sheetR = 0.8;
  let washL = 0.76;
  let washR = 0.76;
  let lowMod = 0.82;
  let mfL = 880;
  let mfR = 960;
  let lfL = 155;
  let lfR = 150;
  let sw = 0;
  let sqF = 360;
  let sqL = 0;
  let sqR = 0;
  let sqGL = 0.7;
  let sqGR = 0.7;
  for (let i = 0; i < len; i++) {
    if ((i & 31) === 0) {
      const t = i / sr;
      sheetL = 0.8 + 0.13 * Math.sin(TAU * 0.45 * t + ph[0]) + 0.07 * Math.sin(TAU * 1.17 * t + ph[1]);
      sheetR = 0.8 + 0.13 * Math.sin(TAU * 0.43 * t + ph[1] + 0.7) + 0.07 * Math.sin(TAU * 1.21 * t + ph[2]);
      washL = 0.76 + 0.24 * Math.sin(TAU * 0.28 * t + ph[1]);
      washR = 0.76 + 0.24 * Math.sin(TAU * 0.26 * t + ph[3] + 0.8);
      lowMod = 0.82 + 0.18 * Math.sin(TAU * 0.23 * t + ph[1]);
      mfL = 880 + 420 * Math.sin(TAU * 0.16 * t + ph[2]);
      mfR = 960 + 420 * Math.sin(TAU * 0.14 * t + ph[3] + 0.6);
      lfL = 155 + 30 * Math.sin(TAU * 0.11 * t + ph[0]);
      lfR = 150 + 30 * Math.sin(TAU * 0.1 * t + ph[2] + 0.5);
      if (cfg.squall) {
        const u = i / len;
        sw = Math.sin(Math.PI * Math.min(1, u * 1.05));
        sw *= sw;
        sqF = 360 + 820 * sw;
        const pg = panGains(-0.5 + 0.9 * u);
        sqGL = pg[0];
        sqGR = pg[1];
      }
    }
    // 1. high rain sheet: cascaded one-pole high-passes then a soft low-pass (decorrelated L/R).
    let wL = rng() * 2 - 1;
    let wR = rng() * 2 - 1;
    hpL += hpK * (wL - hpL);
    hpR += hpK * (wR - hpR);
    wL -= hpL;
    wR -= hpR;
    hpL += 0.55 * (wL - hpL);
    hpR += 0.55 * (wR - hpR);
    wL -= hpL;
    wR -= hpR;
    lpL += lpK * (wL - lpL);
    lpR += lpK * (wR - lpR);
    L[i] += lpL * sheetL * cfg.hiss;
    R[i] += lpR * sheetR * cfg.hiss;

    // 2. mid wash: moving band-pass around 1 kHz (the body of heavy rain on leaves / gravel).
    const wMid = rng() * 2 - 1;
    svf(midL, wMid, mfL, 0.85, sr);
    svf(midR, rng() * 2 - 1, mfR, 0.85, sr);
    L[i] += midL.band * washL * cfg.mid;
    R[i] += midR.band * washR * cfg.mid;

    // 3. low body: low-passed noise around 150 Hz with its own slow swell (roof / window thrum).
    svf(lowL, rng() * 2 - 1, lfL, 0.7, sr);
    svf(lowR, rng() * 2 - 1, lfR, 0.7, sr);
    L[i] += lowL.low * lowMod * cfg.low;
    R[i] += lowR.low * lowMod * cfg.low;

    // 4. storm squall: wide band that sweeps up then down across the stereo field.
    if (cfg.squall) {
      const s = rng() * 2 - 1;
      const sn = rng() * 2 - 1;
      svf(squallL, s + sn * 0.35, sqF, 0.95, sr);
      svf(squallR, s - sn * 0.35, sqF * 1.06, 0.95, sr);
      L[i] += squallL.band * sw * cfg.squall * sqGL;
      R[i] += squallR.band * sw * cfg.squall * sqGR;
    }
    if (!Number.isFinite(L[i] + R[i])) {
      L[i] = 0;
      R[i] = 0;
    }
  }

  // 5. dense drop grains: a small bank of rendered drop resonances scattered over the segment.
  //    Caching the grain shapes keeps rendering fast (no per-sample sin/rng inside thousands of drops).
  const bank = [];
  for (let v = 0; v < 24; v++) {
    const f = 1500 + Math.pow((v + 0.5) / 24, 1.4) * 4700;
    const tau = 0.004 + ((v * 7) % 24) / 24 * 0.014;
    const glen = Math.max(24, Math.floor(sr * (tau * 4.2 + 0.006)));
    const g = new Float32Array(glen);
    const phase = v * 1.73;
    const f2 = f * (1 + (((v * 5) % 11) - 5) * 0.011);
    let peak = 0;
    for (let i = 0; i < glen; i++) {
      const t = i / sr;
      const env = (1 - Math.exp(-t / 0.0007)) * Math.exp(-t / tau);
      const x = Math.sin(TAU * f * t + phase) * 0.62 + Math.sin(TAU * f2 * t + phase * 0.5) * 0.22 + Math.sin(phase * 7 + i * 1.91) * 0.26;
      g[i] = x * env;
      if (Math.abs(g[i]) > peak) peak = Math.abs(g[i]);
    }
    if (peak > 0) for (let i = 0; i < glen; i++) g[i] /= peak;
    bank.push(g);
  }
  const grainCount = Math.round(cfg.grains * cfg.seconds);
  for (let k = 0; k < grainCount; k++) {
    const start = rng() * Math.max(0.001, cfg.seconds - 0.02);
    const amp = cfg.grainAmp * (0.2 + Math.pow(rng(), 1.6) * 0.8);
    const a = Math.floor(start * sr);
    const g = bank[Math.floor(rng() * bank.length) % bank.length];
    const n = Math.min(len - a, g.length);
    if (a < 0 || n <= 0) continue;
    const [gl, gr] = panGains((rng() * 2 - 1) * 0.85);
    const aL = amp * gl;
    const aR = amp * gr;
    for (let i = 0; i < n; i++) {
      L[a + i] += g[i] * aL;
      R[a + i] += g[i] * aR;
    }
  }
  // 6. low roof thumps: heavier slow drops on the shed roof / tank lid.
  const thudCount = Math.round((cfg.thuds || 0) * cfg.seconds);
  for (let k = 0; k < thudCount; k++) {
    const start = rng() * Math.max(0.001, cfg.seconds - 0.1);
    const f = 140 + rng() * 260;
    const tau = 0.022 + rng() * 0.045;
    const amp = (cfg.thudAmp || 0.1) * (0.3 + rng() * 0.7);
    const a = Math.floor(start * sr);
    const n = Math.min(len - a, Math.floor(sr * (tau * 4 + 0.01)));
    if (a < 0 || n <= 0) continue;
    const [gl, gr] = panGains((rng() * 2 - 1) * 0.6);
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      const env = (1 - Math.exp(-t / 0.0012)) * Math.exp(-t / tau);
      const x = Math.sin(TAU * f * t) * env * amp;
      L[a + i] += x * gl;
      R[a + i] += x * gr;
    }
  }
  return { L, R };
}

/** Crossfade the tail of a rendered segment onto its head so it loops without a seam. */
function loopify(L, R, n, fadeN) {
  const outL = new Float32Array(n);
  const outR = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    if (i < fadeN) {
      const t = i / fadeN;
      outL[i] = L[n + i] * (1 - t) + L[i] * t;
      outR[i] = R[n + i] * (1 - t) + R[i] * t;
    } else {
      outL[i] = L[i];
      outR[i] = R[i];
    }
  }
  return { L: outL, R: outR };
}

/** Render the seamless stereo rain bed used by the looping ambience (~10 s + circular crossfade). */
export function renderRainBed(opts = {}) {
  const sr = sampleRateOf(opts);
  const seconds = Math.max(4, Math.min(20, Number(opts.seconds) || 10));
  const fadeSec = Math.min(0.8, seconds * 0.12);
  const seed = seedOf(opts, 0x5a17);
  const rng = makeRng(seed);
  const cfg = { ...RAIN_CFG.bed, seconds: seconds + fadeSec };
  const raw = rainCore(cfg, sr, rng);
  const n = Math.round(seconds * sr);
  const fadeN = Math.round(fadeSec * sr);
  const loop = loopify(raw.L, raw.R, n, fadeN);
  finalizeStereo(loop.L, loop.R, sr, { peak: 0.9, drive: 1, fadeIn: 0, fadeOut: 0, balance: true });
  return { sampleRate: sr, seconds: n / sr, channels: [loop.L, loop.R], kind: 'bed' };
}

/** Render a rain one-shot: `light` / `heavy` / `storm`. */
export function renderRainOneShot(kind = 'heavy', opts = {}) {
  const k = kind === 'light' || kind === 'storm' ? kind : 'heavy';
  const sr = sampleRateOf(opts);
  const cfg = RAIN_CFG[k];
  const seed = seedOf(opts, k === 'light' ? 0x5a21 : k === 'storm' ? 0x5a23 : 0x5a22);
  const raw = rainCore(cfg, sr, makeRng(seed));
  const peak = k === 'light' ? 0.72 : k === 'heavy' ? 0.86 : 0.9;
  finalizeStereo(raw.L, raw.R, sr, { peak, drive: 1, fadeIn: cfg.attack, fadeOut: cfg.release, balance: true });
  return { sampleRate: sr, seconds: raw.L.length / sr, channels: [raw.L, raw.R], kind: k };
}

// ── Wind ─────────────────────────────────────────────────────────────────────────────────────

/** Periodic gust envelope (0.15..1.0) from three integer-cycle slow sines; periodic over `seconds`. */
function gustEnv(cyc, phases, power = 1.45) {
  const a = 0.5 + 0.5 * Math.sin(TAU * (2 * cyc + phases[0]));
  const b = 0.5 + 0.5 * Math.sin(TAU * (5 * cyc + phases[1]));
  const c = 0.5 + 0.5 * Math.sin(TAU * (9 * cyc + phases[2]));
  const g = 0.2 + 0.42 * a + 0.25 * b + 0.13 * c;
  return Math.pow(Math.max(0.08, Math.min(1, g)), power);
}

/** Render the seamless stereo storm-wind bed (~10.5 s + circular crossfade). */
export function renderWindBed(opts = {}) {
  const sr = sampleRateOf(opts, 16000);
  const seconds = Math.max(4, Math.min(20, Number(opts.seconds) || 10.5));
  const fadeSec = Math.min(0.9, seconds * 0.1);
  const total = Math.round((seconds + fadeSec) * sr);
  const n = Math.round(seconds * sr);
  const fadeN = Math.round(fadeSec * sr);
  const seed = seedOf(opts, 0x7713);
  const rng = makeRng(seed);
  const L = new Float32Array(total);
  const R = new Float32Array(total);
  const phL = [0.12, 1.4, 2.2, 0.5, 1.1];
  const phR = [0.68, 2.15, 0.35, 1.6, 0.2];
  const st = {
    L: { low: svfReset(), whoosh: svfReset(), howl1: svfReset(), howl2: svfReset(), air: svfReset() },
    R: { low: svfReset(), whoosh: svfReset(), howl1: svfReset(), howl2: svfReset(), air: svfReset() },
  };
  const cfg = { low: 0.95, whoosh: 0.9, howl1: 0.34, howl2: 0.22, air: 0.2 };
  let fLow = 0;
  let fWhooshL = 0;
  let fWhooshR = 0;
  let fHowl1L = 0;
  let fHowl1R = 0;
  let fHowl2L = 0;
  let fHowl2R = 0;
  let fAirL = 0;
  let fAirR = 0;
  let gL = 0.5;
  let gR = 0.5;
  let wL = 0.5;
  let wR = 0.5;
  let howlModL = 0.55;
  let howlModR = 0.55;
  for (let i = 0; i < total; i++) {
    // Filter targets + slow envelopes refresh every 32 samples (1.33 ms at 24 kHz).
    if ((i & 31) === 0) {
      const t = i / sr;
      const cyc = (t % seconds) / seconds;
      gL = gustEnv(cyc, phL);
      // Same gust envelope on both sides so the bed stays level-balanced in short windows; the
      // stereo width comes from decorrelated noise, different filter phases and the drifting howls.
      gR = gL;
      const gAvg = 0.5 * (gL + gR);
      fLow = 104 + 52 * gAvg;
      fWhooshL = 290 + 300 * gL + 55 * Math.sin(TAU * (3 * cyc + phL[3]));
      fWhooshR = 290 + 300 * gR + 55 * Math.sin(TAU * (3 * cyc + phR[3]));
      fHowl1L = 235 + 190 * gL + 42 * Math.sin(TAU * (4 * cyc + phL[1]));
      fHowl1R = 235 + 190 * gR + 42 * Math.sin(TAU * (4 * cyc + phR[1]));
      fHowl2L = 375 + 250 * gL + 50 * Math.sin(TAU * (6 * cyc + phL[2]));
      fHowl2R = 375 + 250 * gR + 50 * Math.sin(TAU * (6 * cyc + phR[2]));
      fAirL = 1350 + 1500 * gL;
      fAirR = 1350 + 1500 * gR;
      wL = 0.3 + 0.7 * gL;
      wR = 0.3 + 0.7 * gR;
      howlModL = 0.55 + 0.45 * Math.sin(TAU * (6 * cyc + phL[4]));
      howlModR = 0.55 + 0.45 * Math.sin(TAU * (6 * cyc + phR[4]) + 0.9);
    }
    const shared = rng() * 2 - 1;
    const ownL = rng() * 2 - 1;
    const ownR = rng() * 2 - 1;
    // Low body uses 55% shared noise so the storm feels anchored; the mids/highs stay decorrelated.
    const lowInL = shared * 0.74 + ownL * 0.67;
    const lowInR = shared * 0.74 + ownR * 0.67;
    const inL = shared * 0.35 + ownL * 0.94;
    const inR = shared * 0.35 + ownR * 0.94;

    svf(st.L.low, lowInL, fLow, 0.72, sr);
    svf(st.R.low, lowInR, fLow * 1.03, 0.72, sr);
    svf(st.L.whoosh, inL, fWhooshL, 0.95, sr);
    svf(st.R.whoosh, inR, fWhooshR, 0.95, sr);
    svf(st.L.howl1, inL, fHowl1L, 4.6, sr);
    svf(st.R.howl1, inR, fHowl1R, 4.6, sr);
    svf(st.L.howl2, inL, fHowl2L, 5.2, sr);
    svf(st.R.howl2, inR, fHowl2R, 5.2, sr);
    svf(st.L.air, ownL, fAirL, 0.8, sr);
    svf(st.R.air, ownR, fAirR, 0.8, sr);

    L[i] =
      st.L.low.low * cfg.low * wL +
      st.L.whoosh.band * cfg.whoosh * wL +
      st.L.howl1.band * cfg.howl1 * gL * (0.35 + 0.65 * howlModL) +
      st.L.howl2.band * cfg.howl2 * gL * (0.3 + 0.7 * (1 - howlModL)) +
      st.L.air.band * cfg.air * gL * gL;
    R[i] =
      st.R.low.low * cfg.low * wR +
      st.R.whoosh.band * cfg.whoosh * wR +
      st.R.howl1.band * cfg.howl1 * gR * (0.35 + 0.65 * howlModR) +
      st.R.howl2.band * cfg.howl2 * gR * (0.3 + 0.7 * (1 - howlModR)) +
      st.R.air.band * cfg.air * gR * gR;
    if (!Number.isFinite(L[i] + R[i])) {
      L[i] = 0;
      R[i] = 0;
    }
  }
  const loop = loopify(L, R, n, fadeN);
  finalizeStereo(loop.L, loop.R, sr, { peak: 0.82, drive: 1.25, fadeIn: 0, fadeOut: 0, balance: true });
  return { sampleRate: sr, seconds: n / sr, channels: [loop.L, loop.R], kind: 'bed' };
}

/** Render a one-shot storm gust swell (~4.2 s): rises from the left, crosses to the right, dies out. */
export function renderWindGust(opts = {}) {
  const sr = sampleRateOf(opts);
  const seconds = 4.2;
  const len = Math.round(seconds * sr);
  const L = new Float32Array(len);
  const R = new Float32Array(len);
  const rng = makeRng(seedOf(opts, 0x6a55));
  const swell = (t, t0, rise, fall) => {
    if (t <= t0) return 0;
    const u = t - t0;
    const a = 1 - Math.exp(-u / rise);
    return a * a * Math.exp(-u / fall);
  };
  const st = {
    L: { low: svfReset(), whoosh: svfReset(), howl: svfReset(), air: svfReset() },
    R: { low: svfReset(), whoosh: svfReset(), howl: svfReset(), air: svfReset() },
  };
  let fWhoosh = 0;
  let fHowl = 0;
  let fAir = 0;
  for (let i = 0; i < len; i++) {
    const t = i / sr;
    const u = i / len;
    const env = swell(t, 0.02, 0.45, 1.25) + 0.62 * swell(t, 1.3, 0.26, 0.9) + 0.24 * swell(t, 2.35, 0.34, 0.72);
    const envClamped = Math.min(1.25, env);
    if ((i & 15) === 0) {
      const sweep = smoothstep((t - 0.05) / 2.3);
      fWhoosh = 260 + 560 * envClamped + 120 * Math.sin(TAU * 0.55 * t);
      fHowl = 330 + 310 * envClamped + 55 * Math.sin(TAU * 0.4 * t + 0.8);
      fAir = 1500 + 1300 * envClamped;
    }
    const pan = -0.5 + 0.95 * smoothstep((t - 0.08) / 2.2) - 0.2 * smoothstep((t - 2.8) / 1.2);
    const [gl, gr] = panGains(pan);
    const shared = rng() * 2 - 1;
    const xL = shared * 0.7 + (rng() * 2 - 1) * 0.6;
    const xR = shared * 0.7 + (rng() * 2 - 1) * 0.6;
    svf(st.L.low, shared, 110 + 40 * envClamped, 0.72, sr);
    svf(st.R.low, shared * 0.9 + (rng() * 2 - 1) * 0.3, 116 + 40 * envClamped, 0.72, sr);
    svf(st.L.whoosh, xL, fWhoosh, 1.05, sr);
    svf(st.R.whoosh, xR, fWhoosh * 1.05, 1.05, sr);
    svf(st.L.howl, xL + (rng() * 2 - 1) * 0.25, fHowl, 4.1, sr);
    svf(st.R.howl, xR + (rng() * 2 - 1) * 0.25, fHowl * 1.04, 4.1, sr);
    svf(st.L.air, xL, fAir, 0.85, sr);
    svf(st.R.air, xR, fAir * 1.07, 0.85, sr);
    const eL = envClamped * gl;
    const eR = envClamped * gr;
    L[i] = (st.L.low.low * 0.8 + st.L.whoosh.band * 0.95 + st.L.howl.band * 0.38 + st.L.air.band * 0.18 * envClamped) * eL;
    R[i] = (st.R.low.low * 0.8 + st.R.whoosh.band * 0.95 + st.R.howl.band * 0.38 + st.R.air.band * 0.18 * envClamped) * eR;
  }
  finalizeStereo(L, R, sr, { peak: 0.9, drive: 1.05, fadeIn: 0.02, fadeOut: 0.35, balance: true });
  return { sampleRate: sr, seconds: len / sr, channels: [L, R] };
}

/** Summary for tests/QA: sample count, peak and RMS of a rendered spec (does not mutate). */
export function weatherStats(spec) {
  if (!spec || !Array.isArray(spec.channels)) return null;
  const [L, R] = spec.channels;
  const n = Math.min(L.length, R.length);
  let peak = 0;
  let sL = 0;
  let sR = 0;
  for (let i = 0; i < n; i++) {
    const a = Math.abs(L[i]);
    const b = Math.abs(R[i]);
    if (a > peak) peak = a;
    if (b > peak) peak = b;
    sL += L[i] * L[i];
    sR += R[i] * R[i];
  }
  return { seconds: n / (spec.sampleRate || WEATHER_SR), peak, rmsL: Math.sqrt(sL / Math.max(1, n)), rmsR: Math.sqrt(sR / Math.max(1, n)) };
}
