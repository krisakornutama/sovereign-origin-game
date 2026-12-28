// src/audio.js — zero-dependency Web Audio synth (no audio files, everything synthesised).
// Sounds: UI click, relay clack, info / warn / critical alerts, siren, rain + thunder variants,
// backup / level-up arpeggio, fanfare, plus a procedural "felt piano" bed whose voicing and
// tempo follow the in-game time of day, weather and operator stress (S15b). The AudioContext
// is created lazily on the first user gesture so autoplay policies are respected.
//
// S15b layers (all audio-only — never touch game state, balance or the save schema):
//   - mixProfile(): pure mix description (ambience bed, piano voicing, rain bed, wind bed,
//     gust cadence, SFX tilt, auto-thunder cadence) derived from clock / weather / stress /
//     crisis / reduce-motion.
//   - dawnCue(): one-shot 05:00–06:30 cues (rooster, far rooster, chickens).
//   - play(): new one-shots — rooster/roosterFar/chickens, intrusionSiren, rest/meditate/study,
//     thunderDistant/thunderNear/thunderRoll, rainLight/rainHeavy/rainStorm, windGust.
// S15f audio audibility (audio-only):
//   - looping howling-wind bed (windGain): gusts on CLOUDY days, stronger on HEAVY_RAIN,
//     full howl on STORM; auto gust one-shots (gust cadence) while the wind is up.
//   - louder, fuller master: BASE_GAIN 0.9 into a soft-knee compressor; stronger thunder,
//     siren, intrusion wail and rain bed so the storm and alarms are clearly audible.
// S15g hotfix: BASE_GAIN 2.4 into a -6 dB soft limiter; every [data-action] gets a click cue.
// S15h "studio" audio engine (audio-only — same cues, same API, same mixProfile numbers):
//   - chain: mixBus → master (volume/mute) → HPF 28 Hz → low shelf → presence peak → air shelf
//     → glue compressor (-12 dB, 3:1) → bus limiter (-6 dB, 12:1) → speakers.
//   - procedural convolution reverb: a stereo impulse response (damped, decaying noise + early
//     reflections, normalised to unit energy) is generated at runtime into a ConvolverNode; each
//     voice decides how much of itself it sends there, so bells/piano/thunder bloom and clicks stay dry.
//   - stereo field: StereoPanner per voice, decorrelated L/R noise beds (rain + wind), panning page
//     flips and rolling thunder; clicks alternate micro-pans and micro-pitch so no two are identical.
//   - richer synthesis: FM bells (inharmonic partials), filtered saw/supersaw alarms with formants and
//     vibrato, multi-band foley (book cover/paper flutter/pen), layered storm and rain sheets.
// S15i "organic" pass (audio-only — same cues, same API, same mixProfile numbers): the remaining
// synth tells are replaced with rendered physical-ish material at runtime (no audio files):
//   - felt piano: rendered per note into a buffer (stiff-string inharmonic partials, unison string
//     beating, two-stage decay, soft hammer noise + body thunk, velocity-dependent brightness) and
//     played as phrased phrases (rolled bass, grace notes, rests, micro-timing, accents).
//   - clicks / relay: modal-foley buffers (inharmonic housing modes + contact noise + release tick
//     + armature bounce) instead of pure tone pips.
//   - bells: struck-bar modal buffers with mallet transient and per-partial beating/stereo spread.
//   - rooster / chickens: formant voice calls (glottal saw through three vocal-tract band-passes
//     with a curved pitch contour, flutter and breath) instead of raw saw slides.
//   - rain/wind beds: longer decorrelated noise loops (6 s) so the loop point is hard to hear.
// S15j alert & siren pass (audio-only — same cues/API/mixProfile numbers, same loudness band):
//   - warn/critical: tuned modal-resonator buffers (_modalTone — inharmonic modes, detuned mode
//     twins, mallet tick + soft attack) instead of raw filtered saw/square pips.
//   - siren/intrusionSiren/freezerSiren: rendered electromechanical siren buffers (_sirenBuffer —
//     additive harmonics on a cosine rise/fall contour, horn formant weighting, rotor flutter,
//     soft tanh drive, air noise, slightly detuned stereo twin) instead of saw/square nodes.
// Reduce-motion rule: looping beds (hum, rain, wind, piano, auto-thunder, auto-gusts) stop;
// one-shot cues still play (they are the only way to preview the mix).
// S18c weather audio rebuild (audio-only — same cue names, API, mixProfile numbers and master chain):
//   - thunder / rain one-shots / wind gusts are rendered as complete stereo PCM buffers in
//     src/weatherAudio.js (layered cracks, rolling peals, falling sub, drop-grain banks, squall
//     sweeps, moving wind resonators) instead of short stacks of filtered-noise nodes.
//   - the rain and wind beds are looped 24 kHz stereo PCM beds (~10 s with a circular crossfade),
//     so there is no seam and each side is decorrelated. Engine handles (g/src/srcR/bp1) stay the
//     same for QA: `bp1` is a transparent peaking filter with Q 7 kept in the wind path.
// S26 background + weather audibility (audio-only — same cue names, API, profile shape):
//   - background music (piano-bgm loop) is trimmed up (PIANO_BGM_TRIM 1.7) and routed through a
//     mid-forward EQ (HPF 140 Hz, +6 dB peaking 900 Hz, +5 dB shelf 2.8 kHz), with harder storm /
//     heavy-rain ducking. Live measurement (2026-12-24) showed the old loop at ~-30 dBFS RMS with
//     almost no energy above 1 kHz, so it vanished on phone / laptop speakers while SFX stayed clear.
//   - cloudy wind bed raised from 0.028 to 0.06 so a cloudy day carries an audible breeze, not
//     only a storm howl that needs a big speaker.
// S27 audio mixer (audio-only — same cues, API, profile shape, master chain):
//   - three SYSTEM SETTINGS sliders: SFX (clicks, alerts, sirens, weather one-shots), background
//     (piano BGM loop + procedural piano, hum, rain/wind beds, hall return) and master volume.
//   - two category sub-buses (sfxBus / bgmBus) sit between the voices/beds and mixBus; each
//     reverb send has a matching category gain (revSfxSend / revBgmSend), so a category slider
//     scales its dry sound and its wet tail together. Master volume/mute stay after mixBus.
// S52 four-channel mixer (audio-only — same cues, API, profile shape, master chain):
//   - the old combined bgmBus splits into musicBus (piano BGM loop + procedural piano) and
//     ambienceBus (hum, rain/wind/nature beds, thunder/rain/gust one-shots, dawn wildlife and
//     bird/owl calls), so SYSTEM SETTINGS / the top-bar mixer popover get four independent
//     sliders: master, SFX, music and ambience (owner request: separate music / ambience /
//     effect volume faders).
//   - each category keeps its own hall-send gain (revSfxSend / revMusicSend / revAmbSend) so a
//     slider scales that category's dry sound and its reverb tail together. settings.bgmVolume
//     from S27 saves seeds both new faders (state.js hydrate), so perceived loudness is unchanged.
import { renderThunder, renderRainBed, renderRainOneShot, renderWindBed, renderWindGust } from './weatherAudio.js';
import { renderBreezeBed, renderRoofRainBed, renderCricketsBed, renderBirdCall } from './weatherAudio.js';
import { SAMPLE_URLS, decodeSample } from './audioSamples.js';

/** Master gain headroom at volume 1.0; the effective gain is BASE_GAIN × settings.volume before the studio chain. */
// S15g: 0.9 -> 2.4 (the old level measured -20..-24 dBFS and was inaudible on laptop speakers).
const BASE_GAIN = 2.4;
// S24: the rain bed is the weather's main voice; trim it up under the master chain so the
// slowly rising arc reads clearly against the piano/hum while the start accent stays soft.
// S36: raised so the storm/rain wash stays clearly present on laptop speakers, not just measurable.
const RAIN_BED_TRIM = 2.5;
// S36: wind bed trim so the breeze/how-up is audible in cloudy/rainy weather on small speakers.
const WIND_BED_TRIM = 1.7;
// S26: BGM audibility on phone / laptop speakers — applied by the engine on top of the profile
// value so mixProfile() numbers keep their tested shape.
export const PIANO_BGM_TRIM = 1.7;
const HISTORY_MAX = 64;
// S15h reverb: one shared stereo hall generated from noise (no audio files). Decay 1.8 → RT60 ≈ 3.8 s;
// each channel's impulse is normalised to wetScale² energy, so the wet gain is predictable.
const REVERB = { seconds: 3.2, decay: 1.8, bright: 0.5, pre: 0.014, return: 1.25, wetScale: 1.5 };

// S15i: rendered voices (piano/bell/click/relay) are built at 24 kHz and resampled by Web Audio —
// halves render time and memory while keeping every partial (all are clamped below 10 kHz).
const RENDER_SR = 24000;
// S15i: shared 4096-point sine table so buffer-rendered voices (piano/bell/click) stay cheap.
let SINE_TABLE = null;
function sineTable() {
  if (!SINE_TABLE) {
    SINE_TABLE = new Float32Array(4096);
    for (let i = 0; i < 4096; i++) SINE_TABLE[i] = Math.sin((i / 4096) * Math.PI * 2);
  }
  return SINE_TABLE;
}

// ── S15b pure helpers (Node-safe — unit tests import these) ───────────────────

/** Dawn cue windows in minutes-of-day: rooster at first light, an answer, then hens awake. */
export const DAWN_SLOTS = [
  { from: 300, to: 330, cue: 'rooster' }, // 05:00–05:30
  { from: 345, to: 375, cue: 'roosterFar' }, // 05:45–06:15
  { from: 375, to: 390, cue: 'chickens' }, // 06:15–06:30
];

/**
 * Which dawn cue (if any) is due at `clockMin` (minutes since Day 1 00:00).
 * Returns `{ name, key }` where `key` is unique per cue per calendar day, or null.
 */
export function dawnCue(clockMin) {
  const t = Number(clockMin);
  if (!Number.isFinite(t) || t < 0) return null;
  const m = Math.floor(t) % 1440;
  for (const slot of DAWN_SLOTS) {
    if (m >= slot.from && m < slot.to) return { name: slot.cue, key: `${slot.cue}:${Math.floor(t / 1440)}` };
  }
  return null;
}

/** Time-of-day bucket used for piano voicing + SFX tilt. */
export function periodOf(clockMin) {
  const t = ((Number(clockMin) || 0) % 1440 + 1440) % 1440;
  const h = t / 60;
  if (h >= 5 && h < 7) return 'dawn';
  if (h >= 7 && h < 17) return 'day';
  if (h >= 17 && h < 19.5) return 'dusk';
  return 'night';
}

/** Piano voicings per mood: scale (Hz, low→high), gap between notes (ms), gain, decay (s). */
export const PIANO_VOICINGS = {
  dawn: { notes: [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99], gap: [950, 1550], gain: 0.052, dur: 2.4, fifth: 0.22 },
  day: { notes: [220.0, 261.63, 293.66, 329.63, 392.0, 440.0, 523.25], gap: [1700, 2900], gain: 0.044, dur: 2.8, fifth: 0.18 },
  dusk: { notes: [196.0, 220.0, 246.94, 293.66, 329.63, 392.0, 440.0], gap: [1550, 2700], gain: 0.046, dur: 2.8, fifth: 0.2 },
  night: { notes: [130.81, 164.81, 196.0, 220.0, 261.63, 293.66, 329.63], gap: [2800, 4800], gain: 0.04, dur: 3.4, fifth: 0.24 },
  storm: { notes: [110.0, 130.81, 146.83, 164.81, 196.0, 220.0, 261.63], gap: [2300, 4000], gain: 0.036, dur: 3.2, fifth: 0.2 },
  tense: { notes: [138.59, 155.56, 164.81, 207.65, 233.08, 277.18, 311.13], gap: [1300, 2400], gain: 0.04, dur: 2.6, fifth: 0.15 },
};

/** S15h: pure deterministic micro-variation for the n-th UI click. Pitch ±4 %, micro-pan that
 *  alternates sides and gain 1.0–1.16, so rapid clicking sounds hand-made instead of robotic. */
export function clickHumanize(seq = 0) {
  const n = Math.max(0, Math.floor(Number(seq) || 0));
  const j = (((n * 37) % 9) - 4) / 4; // -1..1 in 0.25 steps
  return { pitch: 1 + j * 0.04, pan: (n % 2 ? 1 : -1) * (0.055 + Math.abs(j) * 0.03), gain: 1 + Math.abs(j) * 0.16 };
}

/**
 * S15i: build a smooth pitch contour (Hz) from [position 0..1, Hz] breakpoints, with per-point
 * jitter (fraction of frequency). Used by the rooster/chicken voice calls so pitch bends in curves
 * (glottal rise/fall) instead of a straight oscillator slide; endpoints stay steady.
 */
export function vocalContour(points, steps = 32, jitter = 0, rand = Math.random) {
  const n = Math.max(2, Math.floor(Number(steps) || 32));
  const pts = (Array.isArray(points) ? points : [])
    .filter((p) => Array.isArray(p) && p.length >= 2 && Number.isFinite(Number(p[0])) && Number.isFinite(Number(p[1])))
    .map((p) => [Math.max(0, Math.min(1, Number(p[0]))), Math.max(20, Number(p[1]))])
    .sort((a, b) => a[0] - b[0]);
  if (!pts.length) return new Float32Array(n).fill(440);
  if (pts.length === 1) return new Float32Array(n).fill(pts[0][1]);
  const out = new Float32Array(n);
  const j = Math.max(0, Math.min(0.2, Number(jitter) || 0));
  for (let i = 0; i < n; i++) {
    const u = i / (n - 1);
    let k = 0;
    while (k < pts.length - 2 && u > pts[k + 1][0]) k++;
    const [u0, f0] = pts[k];
    const [u1, f1] = pts[Math.min(pts.length - 1, k + 1)];
    const w = u1 > u0 ? Math.max(0, Math.min(1, (u - u0) / (u1 - u0))) : 1;
    const s = w * w * (3 - 2 * w);
    const base = f0 + (f1 - f0) * s;
    const r = typeof rand === 'function' ? (Number(rand()) || 0) : 0;
    out[i] = Math.max(20, base * (1 + (r * 2 - 1) * j));
  }
  out[0] = pts[0][1];
  out[n - 1] = pts[pts.length - 1][1];
  return out;
}

/** SFX names whose pitch/gain tilt with the mood (alerts + siren stay full strength). */
export const MOODED_SFX = ['click', 'relay', 'info', 'warn', 'jobDone', 'levelup', 'backup', 'backupArpeggio', 'fanfare'];

/** SFX pitch/gain multipliers for a mix profile. Non-mooded sounds return 1/1. */
export function moodSfx(name, profile) {
  if (!profile || !MOODED_SFX.includes(name)) return { freqScale: 1, gainScale: 1 };
  const s = profile.sfx || {};
  return { freqScale: s.freqScale ?? 1, gainScale: s.gainScale ?? 1 };
}

/** Incident alarm cues + repeat cadence (real ms) while the incident stays active. */
export const INCIDENT_ALARM = {
  perimeter_breach: { cue: 'intrusionSiren', repeatMs: 3000 },
  critical: { cue: 'siren', repeatMs: 3200 },
  warn: { cue: 'warn', repeatMs: 2600 },
  freezer: { cue: 'freezerSiren', repeatMs: 1800 },
  intruder: { cue: 'intrusionSiren', repeatMs: 3000 },
};

/**
 * The alarm that should keep sounding for the current real incident state, or null.
 * Priority: active crisis (breach / critical / warn) > freezer above critical > intruder on CAM.
 * Pure and Node-safe: main.js drives the repeat timer from this so the sound lasts exactly as long
 * as the incident does and stops as soon as the state clears. Reduce-motion disables repeating
 * alarms (same rule as the looping weather beds).
 */
export function incidentAlarm(state, opts = {}) {
  if (!state) return null;
  const reduceMotion = opts.reduceMotion !== undefined
    ? !!opts.reduceMotion
    : !!(state.settings && state.settings.reduceMotion);
  if (reduceMotion) return null;
  const active = state.crisis && state.crisis.active;
  if (active) {
    const key = `crisis:${active.id}:${active.startedClock ?? 0}`;
    if (active.id === 'perimeter_breach') return { key, ...INCIDENT_ALARM.perimeter_breach };
    if (active.severity === 'critical') return { key, ...INCIDENT_ALARM.critical };
    return { key, ...INCIDENT_ALARM.warn };
  }
  const f = state.freezer;
  if (f && Number.isFinite(f.tempC) && Number.isFinite(f.criticalC) && f.tempC > f.criticalC) {
    return { key: 'freezer:critical', ...INCIDENT_ALARM.freezer };
  }
  const camKey = opts.camIntruderKey;
  if (camKey) return { key: `cam:intruder:${camKey}`, ...INCIDENT_ALARM.intruder };
  return null;
}

/**
 * S68: season multipliers for the quiet beds (piano loop, electrical hum, breeze, crickets).
 * Weather beds (rain/wind/roof) are untouched — they already follow the live sky and rain arc.
 * Unknown / missing season falls back to `early_dry`, whose multipliers are all 1 (old numbers).
 */
export const SEASON_MIX = {
  early_dry: { piano: 1.0, hum: 1.0, breeze: 1.0, cricket: 1.0 },
  dry_heat: { piano: 0.94, hum: 1.05, breeze: 0.8, cricket: 0.7 },
  monsoon: { piano: 0.96, hum: 0.95, breeze: 1.12, cricket: 1.1 },
  storm_season: { piano: 0.92, hum: 0.95, breeze: 1.15, cricket: 0.9 },
  heat_wave: { piano: 0.9, hum: 1.06, breeze: 0.72, cricket: 0.55 },
  late_monsoon: { piano: 0.96, hum: 0.95, breeze: 1.1, cricket: 1.08 },
};

/** S68: a blackout cuts the inverter hum and ducks the piano hard (the outpost runs on battery). */
export const BLACKOUT_MIX = { hum: 0.25, pianoBgm: 0.5, piano: 0.72 };

/** True when `season` is one of the six known season ids (no prototype lookups). */
export function isSeasonId(season) {
  return typeof season === 'string' && Object.prototype.hasOwnProperty.call(SEASON_MIX, season);
}

/** Resolve a season id to its multiplier row (pure; unknown ids get the neutral early_dry row). */
export function seasonMix(season) {
  return isSeasonId(season) ? SEASON_MIX[season] : SEASON_MIX.early_dry;
}

/**
 * Pure mix profile for the current moment. `key` changes whenever something audible changes.
 * `reduceMotion` turns every looping bed off (hum, rain, wind, piano, auto-thunder, auto-gusts);
 * one-shots stay. S68: `season` (weather season id) and `blackout` (inverter blackout) gently
 * reshape the piano loop, procedural piano, hum and nature beds; rain/wind/roof stay unchanged.
 */
export function mixProfile(opts = {}) {
  const { clockMin = 360, weather = 'SUNNY', stress = 0, crisis = false, crisisId = null, reduceMotion = false } = opts;
  const blackout = !!opts.blackout;
  const sx = seasonMix(opts.season);
  const seasonId = isSeasonId(opts.season) ? opts.season : 'early_dry';
  const bo = blackout ? BLACKOUT_MIX : { hum: 1, pianoBgm: 1, piano: 1 };
  // S24: the rain bed follows a slow intensity arc over the whole rainy spell (light -> heavy ->
  // light). Callers pass the game-clock derived level; crisis-only rain stays at full level.
  const rawLevel = Number(opts.rainLevel);
  const rainLevel = Number.isFinite(rawLevel) ? Math.max(0, Math.min(1, rawLevel)) : 1;
  const period = periodOf(clockMin);
  const crisisOn = !!crisis || !!crisisId;
  // Match the CAM-01 visuals: storm_outage is a storm on screen, thermal_spike draws rain.
  const storm = weather === 'STORM' || crisisId === 'storm_outage';
  const heavyRain = !storm && (weather === 'HEAVY_RAIN' || crisisId === 'thermal_spike');
  const cloudy = weather === 'CLOUDY';
  const sky = storm ? 'storm' : heavyRain ? 'heavy' : cloudy ? 'cloudy' : 'clear';
  const s = Math.max(0, Math.min(100, Number(stress) || 0));
  const stressBand = s >= 70 ? 'high' : s >= 40 ? 'mid' : 'low';
  const tense = !storm && (s >= 70 || crisisOn);
  const ambience = storm ? 'storm' : period === 'night' ? 'night' : 'day';
  const piano = storm ? 'storm' : tense ? 'tense' : period;
  const v = PIANO_VOICINGS[piano] || PIANO_VOICINGS.day;

  let freqScale = 1;
  let gainScale = 0.92;
  if (period === 'dawn') { freqScale = 1.04; gainScale = 0.95; }
  else if (period === 'dusk') { freqScale = 0.92; gainScale = 0.88; }
  else if (period === 'night') { freqScale = 0.84; gainScale = 0.78; }
  if (s >= 70) { freqScale *= 1.07; gainScale *= 1.08; }
  else if (s >= 40) { freqScale *= 1.03; }
  if (storm) { freqScale *= 0.9; gainScale *= 0.85; }

  const humGain = reduceMotion ? 0 : (ambience === 'storm' ? 0.05 : ambience === 'night' ? 0.015 : 0.022) * sx.hum * bo.hum;
  const humBase = ambience === 'storm' ? 44 : ambience === 'night' ? 48 : 54;
  const rainCloud = weather === 'HEAVY_RAIN' || weather === 'STORM';
  const weatherLevel = rainCloud ? rainLevel : 1;
  // Audio continuity: the looping beds are the main weather voice, so they sit clearly above the
  // old near-silent wash and carry the rain for the whole rainy spell (not just the start burst).
  const rainGain = reduceMotion ? 0 : (storm ? 0.24 : heavyRain ? 0.14 : 0) * weatherLevel;
  // S15f: the wind bed — a howl in storms, a steady breeze when it rains or clouds over.
  // Measured on the real page (2026-12-24): the storm wind bed ran 1.3 dB louder than the rain bed,
  // so the storm howl is trimmed slightly and the rain stays the lead voice.
  // S26: cloudy breeze 0.028 -> 0.06; measured on a phone-band analyser, 0.028 sat at ~-36 dBFS
  // and was inaudible on small speakers. Ordering (sunny 0 < cloudy < heavy < storm) is unchanged.
  const windGain = reduceMotion ? 0 : (storm ? 0.17 : heavyRain ? 0.075 : cloudy ? 0.06 : 0) * weatherLevel;
  const thunder = reduceMotion
    ? { auto: false, firstMs: [0, 0], gapMs: [0, 0], nearChance: 0, rollChance: 0, gain: 0 }
    : storm
      ? { auto: true, firstMs: [3500, 6000], gapMs: [8000, 18000], nearChance: 0.45, rollChance: 0.35, gain: 1 }
      : heavyRain
        ? { auto: true, firstMs: [18000, 28000], gapMs: [26000, 48000], nearChance: 0.1, rollChance: 0.2, gain: 0.55 }
        : { auto: false, firstMs: [0, 0], gapMs: [0, 0], nearChance: 0, rollChance: 0, gain: 0 };
  // S15f: auto gust one-shots layered over the wind bed (howl swells).
  const gust = reduceMotion
    ? { auto: false, firstMs: [0, 0], gapMs: [0, 0] }
    : storm
      ? { auto: true, firstMs: [1600, 3600], gapMs: [8000, 18000] }
      : heavyRain
        ? { auto: true, firstMs: [8000, 14000], gapMs: [18000, 36000] }
        : cloudy
          ? { auto: true, firstMs: [16000, 26000], gapMs: [34000, 62000] }
          : { auto: false, firstMs: [0, 0], gapMs: [0, 0] };

  // Piano BGM loop: gentle background music; softer at night, ducked in storms / tense moments.
  // Real-page measurement (2026-12-24): the loop sat ~12 dB under the sunny mix, ~10 dB under
  // heavy rain and 16-17 dB under a storm (buried). Base raised ~+3.5 dB with lighter ducking.
  // S26: AudioEngine applies PIANO_BGM_TRIM + the piano EQ because the loop still measured
  // ~-30 dBFS RMS at default volume and was inaudible on phones; storms/heavy rain/tense duck
  // harder (0.6 / 0.75 / 0.85) so the boosted loop never fights the rain bed for the lead.
  const pianoBgmGain = reduceMotion
    ? 0
    : (period === 'night' ? 0.15 : period === 'dusk' ? 0.17 : period === 'dawn' ? 0.19 : 0.21) *
      (storm ? 0.6 : heavyRain ? 0.75 : 1) * (tense ? 0.85 : 1) * sx.piano * bo.pianoBgm;

  // S36: nature ambience — bird/owl call phrases at dawn/day/dusk/night, a breeze through the
  // grass and leaves in every sky, roof rain-on-roof detail in rain, and crickets after dark.
  // Heavy rain and storms keep birds/owls quiet (no futile bird calls under a downpour).
  let nature;
  if (reduceMotion || storm || heavyRain) {
    nature = { birds: [], owl: false, firstMs: [0, 0], gapMs: [0, 0] };
  } else if (period === 'night') {
    nature = { birds: [], owl: true, firstMs: [2000, 4800], gapMs: [15000, 34000] };
  } else if (period === 'dawn') {
    nature = { birds: ['birdWhistle', 'birdChirp', 'birdTrill', 'birdChirp'], owl: false, firstMs: [450, 1400], gapMs: [1600, 4200] };
  } else if (period === 'dusk') {
    nature = { birds: ['birdChirp', 'birdWhistle', 'birdTrill'], owl: false, firstMs: [900, 2500], gapMs: [3200, 8200] };
  } else if (cloudy) {
    nature = { birds: ['birdChirp', 'birdTrill', 'birdWhistle'], owl: false, firstMs: [1200, 3200], gapMs: [4200, 11000] };
  } else {
    nature = { birds: ['birdChirp', 'birdWhistle', 'birdTrill', 'birdChirp'], owl: false, firstMs: [650, 1900], gapMs: [2600, 7200] };
  }

  const base = {
    key: `${period}|${ambience}|${sky}|${piano}|${stressBand}|${reduceMotion ? 'rm' : 'full'}|${crisisOn ? 'c' : '-'}|${seasonId}|${blackout ? 'bo' : 'p'}`,
    season: seasonId,
    blackout,
    power: blackout ? 'out' : 'on',
    period,
    stressBand,
    tense,
    ambience,
    piano,
    pianoOn: !reduceMotion,
    pianoBgmGain: Math.round(pianoBgmGain * 1000) / 1000,
    pianoGapMs: v.gap,
    pianoGain: v.gain * (storm ? 0.86 : 1) * sx.piano * bo.piano,
    pianoDur: v.dur,
    pianoFifth: v.fifth,
    reduceMotion: !!reduceMotion,
    humGain,
    humBase,
    rainGain,
    windGain,
    rainLevel: rainCloud ? rainLevel : 0,
    rainTone: weatherLevel,
    sky,
    gust,
    nature,
    sfx: { freqScale: Math.round(freqScale * 1000) / 1000, gainScale: Math.round(gainScale * 1000) / 1000 },
    thunder,
  };
  return { ...base, ...natureGains(base, weatherLevel) };
}

/**
 * S36: pure nature-bed gains for a profile at a rain-arc level. Beds follow the sky (breeze
 * always, roof detail in rain, crickets at night/dusk) and fade with the arc while it builds.
 * `profile.nature === false` (QA isolation) or reduce-motion silences all looping nature beds.
 */
export function natureGains(profile, rainLevel) {
  const p = profile;
  if (!p || p.nature === false || p.reduceMotion) return { breezeGain: 0, roofGain: 0, cricketGain: 0 };
  const sky = p.sky || 'clear';
  const period = p.period || 'day';
  const raining = sky === 'heavy' || sky === 'storm';
  const raw = Number(rainLevel);
  const fallback = Number(p.rainLevel);
  const lv = raining
    ? Number.isFinite(raw) ? Math.min(1, Math.max(0, raw)) : Number.isFinite(fallback) ? Math.min(1, Math.max(0, fallback)) : 1
    : 1;
  const sx = seasonMix(p.season);
  let breeze = sky === 'storm' ? 0.11 : sky === 'heavy' ? 0.13 : sky === 'cloudy' ? 0.22 : 0.1;
  if (period === 'night') breeze *= 0.72;
  else if (period === 'dawn') breeze *= 0.85;
  else if (period === 'dusk') breeze *= 0.9;
  if (raining) breeze *= lv;
  let roof = sky === 'storm' ? 0.42 : sky === 'heavy' ? 0.34 : 0;
  if (roof) roof *= lv;
  let cricket = 0;
  if (period === 'night' && sky !== 'storm') cricket = sky === 'heavy' ? 0.3 * Math.max(0, 1 - lv) : 0.3;
  else if (period === 'dusk' && sky !== 'storm') cricket = sky === 'heavy' ? 0.13 * Math.max(0, 1 - lv) : 0.13;
  // S68: season shapes the outdoor beds only (breeze + crickets); roof detail follows the rain arc.
  breeze *= sx.breeze;
  cricket *= sx.cricket;
  const r4 = (x) => Math.round(x * 10000) / 10000;
  return { breezeGain: r4(breeze), roofGain: r4(roof), cricketGain: r4(cricket) };
}

/** Pick the next auto-thunder variant from a profile (random by design — ambience only). */
export function pickThunder(profile, rand = Math.random) {
  const t = profile && profile.thunder;
  if (!t || !t.auto) return null;
  const r = rand();
  if (r < t.nearChance) return 'thunderNear';
  if (r < t.nearChance + t.rollChance) return 'thunderRoll';
  return 'thunderDistant';
}

/**
 * S72: musical space per OUTPOST LIFE scene — a send multiplier (how much hall) and a small
 * room offset (pan) applied by `_out`. Missing / unknown scene = identity (1 / 0): every voice
 * outside a life scene keeps its exact pre-S72 send and pan.
 */
export const SCENE_SPACES = {
  WAKE: { send: 0.85, pan: -0.05 },
  SHOWER: { send: 1.15, pan: 0.05 },
  KITCHEN: { send: 0.7, pan: 0 },
  GARDEN: { send: 0.4, pan: 0 },
  NIGHT: { send: 0.8, pan: 0 },
};

/** S72: relay contact materials in rotation. `steel` is the unchanged S15h voice (first press). */
export const RELAY_MATERIALS = ['steel', 'brass', 'damp'];
export const RELAY_MIX = {
  steel: { fMul: 1, tauMul: 1, gain: 0.24, pan: -0.07 },
  brass: { fMul: 1.14, tauMul: 1.18, gain: 0.25, pan: 0.12 },
  damp: { fMul: 0.87, tauMul: 0.7, gain: 0.21, pan: -0.18 },
};

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.mixBus = null;
    this.sfxBus = null;
    this.musicBus = null;
    this.ambienceBus = null;
    this.revSfxSend = null;
    this.revMusicSend = null;
    this.revAmbSend = null;
    this.bus = null;
    this.glue = null;
    this.eq = null;
    this.reverbIn = null;
    this.reverbConv = null;
    this.reverbReturn = null;
    this.ambience = null;
    this.rainBed = null;
    this.windBed = null;
    // S36: outdoor nature beds (breeze/leaves, rain-on-roof detail, night crickets).
    this.breezeBed = null;
    this.roofBed = null;
    this.cricketBed = null;
    this.natureTimer = 0;
    this.ambienceKind = 'day';
    this.profile = mixProfile();
    this.muted = false;
    this.volume = 0.7;
    // S27/S52: category volumes 0..1 (SFX / music / ambience sliders); default full so the existing
    // balance is unchanged until the player moves a slider in SYSTEM SETTINGS or the top-bar mixer.
    this.sfxVolume = 1;
    this.musicVolume = 1;
    this.ambienceVolume = 1;
    this.unlocked = false;
    this.pianoBgm = null;
    this.pianoTimer = 0;
    this.pianoStep = 0;
    this.pianoIdx = -1;
    this.clickSeq = 0;
    this.history = [];
    this._sfx = { freqScale: 1, gainScale: 1 };
    // Real recorded samples (thunder, rain, wind, sirens). The synthesised voices below remain
    // the fallback while a file loads, when it is missing, or when the browser is offline.
    this.samples = {};
    this.sampleLoading = {};
    this.sampleErrors = {};
    this.samplePreloadStarted = false;
    this.lastSample = null;
    // S72: spatial scene (reverb size + room offset), per-cue CAM pan bias, blackout power-down,
    // relay material rotation and the last routing decision for QA.
    this.space = null;
    this.spaceId = null;
    this._playPan = 0;
    this.lastOut = null;
    this.relaySeq = 0;
    this.relayMaterial = null;
    this.lastRelay = null;
    this.powerDownAt = 0;
    this.powerDownTimer = 0;
  }

  /** Resume a suspended or interrupted AudioContext (Safari/iOS needs a fresh gesture). */
  _resumeContext(ctx = this.ctx) {
    if (!ctx || (ctx.state !== 'suspended' && ctx.state !== 'interrupted')) return;
    try {
      const p = ctx.resume();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } catch {
      /* resume can be refused before the first user gesture */
    }
  }

  /** Create/resume the AudioContext. Safe to call from any user gesture. */
  unlock() {
    this.unlocked = true;
    const ctx = this._ctx();
    this._resumeContext(ctx);
    // Apply the full profile mix (hum / weather beds / piano) instead of the legacy fixed
    // setAmbience levels: loading a save mid-storm never bumps the 44 Hz hum to 0.16 (3x the
    // profile value), which used to bury the rain bed until the next mix key change.
    this.setMix(this.profile);
    this._preloadSamples();
  }

  /** Apply a mixProfile() result (called by main.js whenever the audible mood changes). */
  setMix(profile) {
    if (!profile || typeof profile !== 'object') return;
    this.profile = profile;
    this.ambienceKind = profile.ambience === 'night' || profile.ambience === 'storm' ? profile.ambience : 'day';
    if (this.ctx) {
      if (this.ambience) {
        try {
          const { g, o1, o2, lfoGain } = this.ambience;
          const now = this.ctx.currentTime;
          // S72: on inverter blackout the mains / inverter hum is dead — the live gain drops to 0
          // with a ~0.3 s decay (3 time constants) instead of holding the S68 quiet 0.25x level.
          // The pure profile still reports humGain 0.25x; the engine decides whether the hum lives.
          const bo = !!profile.blackout;
          const hum = bo ? 0 : (profile.humGain ?? 0);
          g.gain.setTargetAtTime(hum, now, bo ? 0.1 : 1.2);
          o1.frequency.setTargetAtTime(profile.humBase ?? 54, now, 1.2);
          o2.frequency.setTargetAtTime((profile.humBase ?? 54) * 2.008, now, 1.2);
          // S68/S72: tremolo depth follows the live hum; during a blackout the depth dies with it.
          if (lfoGain) lfoGain.gain.setTargetAtTime(bo ? 0 : hum > 0 ? Math.min(0.006, hum * 0.4) : 0, now, bo ? 0.08 : 0.35);
        } catch {
          /* ambience is optional */
        }
      }
      // Weather beds follow the profile even if the optional hum ambience failed to start.
      this._beds = null;
      this._applyRainBed(profile.rainGain ?? 0, profile.rainTone ?? 1);
      this._applyWindBed(profile.windGain ?? 0);
      this._applyNatureBeds(profile, profile.rainTone ?? 1);
    }
    this._syncPiano();
    this._syncPianoBgm();
    this._syncNature(true);
  }

  /**
   * S72: OUTPOST LIFE scene space (reverb send multiplier + room pan offset). Pass null / an
   * unknown id to return to the flat outdoor space (identity: send x1, pan +0).
   */
  setSceneSpace(sceneId) {
    const row = sceneId && SCENE_SPACES[sceneId] ? SCENE_SPACES[sceneId] : null;
    this.space = row;
    this.spaceId = row ? sceneId : null;
  }

  /**
   * S72: mains power is gone. The hum decays to silence (0.3 s), the fan / computer spin-down cue
   * plays at once and a heavy relay clunk lands 620 ms later — the outpost dies together.
   */
  powerDown() {
    this.powerDownAt = Math.round(this._now());
    if (this.ctx && this.ambience) {
      try {
        const { g, lfoGain } = this.ambience;
        const now = this.ctx.currentTime;
        g.gain.setTargetAtTime(0, now, 0.1);
        if (lfoGain) lfoGain.gain.setTargetAtTime(0, now, 0.05);
      } catch {
        /* ambience is optional */
      }
    }
    this.play('powerDown');
    if (this.powerDownTimer) clearTimeout(this.powerDownTimer);
    const token = this.powerDownAt;
    this.powerDownTimer = setTimeout(() => {
      this.powerDownTimer = 0;
      if (this.powerDownAt === token) this.play('relayClunk');
    }, 620);
    if (this.powerDownTimer && typeof this.powerDownTimer.unref === 'function') this.powerDownTimer.unref();
  }

  /**
   * S24: per-frame weather bed levels (cheap no-op unless the gain/level really moved).
   * The rain arc changes every frame while a rainy spell builds and eases, so the bed has to
   * follow the live mix without waiting for a mix-key change.
   */
  setBedLevels(rainGain, windGain, rainLevel = 1) {
    if (!this.ctx) return;
    const r = Math.max(0, Number(rainGain) || 0);
    const w = Math.max(0, Number(windGain) || 0);
    const lv = Math.max(0, Math.min(1, Number.isFinite(Number(rainLevel)) ? Number(rainLevel) : 1));
    const last = this._beds || (this._beds = { r: -1, w: -1, lv: -1 });
    if (Math.abs(r - last.r) > 0.0006 || Math.abs(lv - last.lv) > 0.003) {
      last.r = r;
      last.lv = lv;
      this._applyRainBed(r, lv);
      // S36: roof detail, breeze and crickets follow the same spell arc (they swell as rain builds).
      this._applyNatureBeds(this.profile, lv);
    }
    if (Math.abs(w - last.w) > 0.0006) {
      last.w = w;
      this._applyWindBed(w);
    }
  }

  /** Legacy ambience setter: day / night / storm (kept for play('ambienceX') + tests). */
  setAmbience(kind) {
    this.ambienceKind = kind === 'night' || kind === 'storm' ? kind : 'day';
    if (!this.ambience || !this.ctx || this.muted) return;
    try {
      const { g, o1, o2, lfoGain } = this.ambience;
      const now = this.ctx.currentTime;
      const gain = this.ambienceKind === 'storm' ? 0.16 : this.ambienceKind === 'night' ? 0.015 : 0.022;
      const base = this.ambienceKind === 'storm' ? 44 : this.ambienceKind === 'night' ? 48 : 54;
      g.gain.setTargetAtTime(gain, now, 1.2);
      if (lfoGain) lfoGain.gain.setTargetAtTime(0.006, now, 0.35);
      o1.frequency.setTargetAtTime(base, now, 1.2);
      o2.frequency.setTargetAtTime(base * 2.008, now, 1.2);
    } catch {
      /* ambience is optional */
    }
  }

  setMuted(muted) {
    this.muted = !!muted;
    this._applyGain();
    if (!this.muted) this._resumeContext();
    this._syncPiano();
    this._syncPianoBgm();
    this._syncNature(false);
  }

  /** Master volume 0..1 (0.7 default in settings). Mute always wins over volume. */
  setVolume(volume) {
    const v = Number(volume);
    this.volume = Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0.7;
    this._applyGain();
    if (this.volume > 0) this._resumeContext();
  }

  _applyGain() {
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : BASE_GAIN * this.volume, this.ctx.currentTime, 0.03);
    }
  }

  /** S27: effect sounds (clicks, alerts, sirens, weather one-shots) 0..1. */
  setSfxVolume(volume) {
    const v = Number(volume);
    this.sfxVolume = Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 1;
    this._applyCategoryGains();
    if (this.sfxVolume > 0) this._resumeContext();
  }

  /** S52: background music (piano BGM loop + procedural piano) 0..1. */
  setMusicVolume(volume) {
    const v = Number(volume);
    this.musicVolume = Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 1;
    this._applyCategoryGains();
    if (this.musicVolume > 0) this._resumeContext();
  }

  /** S52: outdoor ambience (hum, rain/wind/nature beds, thunder, dawn wildlife) 0..1. */
  setAmbienceVolume(volume) {
    const v = Number(volume);
    this.ambienceVolume = Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 1;
    this._applyCategoryGains();
    if (this.ambienceVolume > 0) this._resumeContext();
  }

  /** S27/S52: push the category volumes onto their buses and hall sends. */
  _applyCategoryGains() {
    if (!this.ctx) return;
    try {
      const now = this.ctx.currentTime;
      if (this.sfxBus) this.sfxBus.gain.setTargetAtTime(this.sfxVolume, now, 0.03);
      if (this.musicBus) this.musicBus.gain.setTargetAtTime(this.musicVolume, now, 0.03);
      if (this.ambienceBus) this.ambienceBus.gain.setTargetAtTime(this.ambienceVolume, now, 0.03);
      if (this.revSfxSend) this.revSfxSend.gain.setTargetAtTime(this.sfxVolume, now, 0.03);
      if (this.revMusicSend) this.revMusicSend.gain.setTargetAtTime(this.musicVolume, now, 0.03);
      if (this.revAmbSend) this.revAmbSend.gain.setTargetAtTime(this.ambienceVolume, now, 0.03);
    } catch {
      /* optional */
    }
  }

  _now() {
    return typeof performance !== 'undefined' && typeof performance.now === 'function' ? performance.now() : Date.now();
  }

  _ctx() {
    if (this.ctx) return this.ctx;
    try {
      const AC = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
      if (!AC) return null;
      const ctx = new AC();
      this.ctx = ctx;
      // Every voice and bed feeds mixBus; the reverb return rejoins at master so volume/mute still
      // control the whole signal, wet tail included.
      this.mixBus = ctx.createGain();
      this.mixBus.gain.value = 1;
      // S27/S52: category sub-buses between voices/beds and mixBus (sfx / music / ambience); the
      // master gain/mute stays after mixBus so the top-bar mute button always wins.
      this.sfxBus = ctx.createGain();
      this.sfxBus.gain.value = this.sfxVolume;
      this.musicBus = ctx.createGain();
      this.musicBus.gain.value = this.musicVolume;
      this.ambienceBus = ctx.createGain();
      this.ambienceBus.gain.value = this.ambienceVolume;
      this.sfxBus.connect(this.mixBus);
      this.musicBus.connect(this.mixBus);
      this.ambienceBus.connect(this.mixBus);
      this.master = ctx.createGain();
      this.master.gain.value = this.muted ? 0 : BASE_GAIN * this.volume;
      this.mixBus.connect(this.master);
      try {
        // S15h studio chain: sub-sonic cleanup, low warmth, presence, air, gentle glue, then the
        // S15g bus limiter (kept as the final safety stage so nothing ever clips).
        const hp = ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.value = 28;
        hp.Q.value = 0.7;
        const low = ctx.createBiquadFilter();
        low.type = 'lowshelf';
        low.frequency.value = 110;
        low.gain.value = 2.5;
        const peak = ctx.createBiquadFilter();
        peak.type = 'peaking';
        peak.frequency.value = 2600;
        peak.Q.value = 0.8;
        peak.gain.value = 2.2;
        const air = ctx.createBiquadFilter();
        air.type = 'highshelf';
        air.frequency.value = 7500;
        air.gain.value = 1.8;
        const glue = ctx.createDynamicsCompressor();
        glue.threshold.value = -12;
        glue.knee.value = 18;
        glue.ratio.value = 3;
        glue.attack.value = 0.008;
        glue.release.value = 0.22;
        const comp = ctx.createDynamicsCompressor();
        // S15g: soft limiter — passes quiet cues intact below -6 dBFS, squashes stacked peaks.
        comp.threshold.value = -6;
        comp.knee.value = 6;
        comp.ratio.value = 12;
        comp.attack.value = 0.003;
        comp.release.value = 0.2;
        this.master.connect(hp);
        hp.connect(low);
        low.connect(peak);
        peak.connect(air);
        air.connect(glue);
        glue.connect(comp);
        comp.connect(ctx.destination);
        this.eq = { hp, low, peak, air };
        this.glue = glue;
        this.bus = comp;
        this._startReverb();
        // S27/S52: the shared hall accepts one category send per mixer channel (gain follows the slider).
        this.revSfxSend = ctx.createGain();
        this.revSfxSend.gain.value = this.sfxVolume;
        this.revMusicSend = ctx.createGain();
        this.revMusicSend.gain.value = this.musicVolume;
        this.revAmbSend = ctx.createGain();
        this.revAmbSend.gain.value = this.ambienceVolume;
        if (this.reverbIn) {
          this.revSfxSend.connect(this.reverbIn);
          this.revMusicSend.connect(this.reverbIn);
          this.revAmbSend.connect(this.reverbIn);
        }
      } catch {
        this.master.connect(ctx.destination);
        this.bus = null;
      }
      this._startAmbience();
      this._startRainBed();
      this._startWindBed();
      this._startNatureBeds();
      this._preloadSamples();
    } catch {
      this.ctx = null;
    }
    return this.ctx;
  }

  /** S15h: per-voice output — dry into the category bus ('sfx' default / 'music' / 'amb'), plus an optional send into the shared convolution reverb. */
  _out(node, send = 0, pan = 0, bus = 'sfx') {
    const ctx = this.ctx;
    if (!ctx || !node) return;
    // S72: spatial scene (send multiplier + room pan) and the per-cue CAM pan bias. Both are
    // identity by default (x1 / +0), so every pre-S72 voice keeps its exact route and levels.
    const sp = this.space;
    const effSend = Math.max(0, Math.min(1, (Number(send) || 0) * (sp && sp.send != null ? sp.send : 1)));
    const effPan = Math.max(-1, Math.min(1, (Number(pan) || 0) + (Number(this._playPan) || 0) + (sp && sp.pan ? sp.pan : 0)));
    let tail = node;
    let panner = null;
    if (effPan && typeof ctx.createStereoPanner === 'function') {
      try {
        const p = ctx.createStereoPanner();
        p.pan.value = effPan;
        tail.connect(p);
        tail = p;
        panner = p;
      } catch {
        /* stereo is optional */
      }
    }
    const target = (bus === 'music' ? this.musicBus : bus === 'amb' ? this.ambienceBus : this.sfxBus) || this.mixBus || this.master;
    tail.connect(target);
    let sendNode = null;
    if (effSend > 0 && this.reverbIn) {
      try {
        const s = ctx.createGain();
        s.gain.value = effSend;
        tail.connect(s);
        const sendTo = (bus === 'music' ? this.revMusicSend : bus === 'amb' ? this.revAmbSend : this.revSfxSend) || this.reverbIn;
        s.connect(sendTo);
        sendNode = s;
      } catch {
        /* reverb is optional */
      }
    }
    // S72: last routing decision with the real node handles, for QA measurement.
    this.lastOut = { send: effSend, pan: effPan, bus, space: this.spaceId || null, panNode: panner, sendNode };
  }

  /** S15i: render a short buffer from a fill callback (stereo = true gives 2 channels). Null headless. */
  _makeBuffer(seconds, fill, stereo = false, sampleRate = 0) {
    const ctx = this.ctx;
    if (!ctx || typeof ctx.createBuffer !== 'function' || typeof fill !== 'function') return null;
    try {
      const sr = sampleRate || ctx.sampleRate || 48000;
      const len = Math.max(1, Math.floor(sr * Math.max(0.01, Number(seconds) || 0.1)));
      const buf = ctx.createBuffer(stereo ? 2 : 1, len, sr);
      const data = [];
      for (let ch = 0; ch < buf.numberOfChannels; ch++) data.push(buf.getChannelData(ch));
      fill(data, sr, len);
      return buf;
    } catch {
      return null;
    }
  }

  /** S15i: play a rendered buffer through optional pan + hall send (gainScale = mood tilt) on the SFX or BGM bus. */
  _playBuffer(buf, when = 0, gain = 0.1, { pan = 0, send = 0, rate = 1, bus = 'sfx' } = {}) {
    const ctx = this.ctx;
    if (!ctx || !buf) return;
    try {
      const src = ctx.createBufferSource();
      src.buffer = buf;
      if (rate && rate !== 1) src.playbackRate.value = Math.max(0.25, Math.min(4, rate));
      const g = ctx.createGain();
      g.gain.value = Math.max(0.0001, gain * (this._sfx.gainScale || 1));
      src.connect(g);
      this._out(g, send, pan, bus);
      src.start(ctx.currentTime + Math.max(0, Number(when) || 0));
    } catch {
      /* optional */
    }
  }

  /** Start loading every recorded sample once (fire-and-forget; failures stay silent). */
  _preloadSamples() {
    if (this.samplePreloadStarted || !this.ctx) return;
    this.samplePreloadStarted = true;
    for (const key of Object.keys(SAMPLE_URLS)) this._loadSample(key);
  }

  /** Fetch + decode one recorded sample into this.samples[key]; returns cached buffer when ready. */
  _loadSample(key) {
    if (this.samples[key]) return Promise.resolve(this.samples[key]);
    if (this.sampleLoading[key]) return this.sampleLoading[key];
    const ctx = this.ctx;
    const url = SAMPLE_URLS[key];
    if (!ctx || !url) return Promise.resolve(null);
    const p = decodeSample(ctx, url)
      .then((buf) => {
        if (buf) {
          this.samples[key] = buf;
          this._onSampleLoaded(key);
        } else {
          this.sampleErrors[key] = true;
        }
        return buf;
      })
      .catch(() => {
        this.sampleErrors[key] = true;
        return null;
      })
      .finally(() => {
        delete this.sampleLoading[key];
      });
    this.sampleLoading[key] = p;
    return p;
  }

  /** A sample finished decoding: let a live weather bed switch over to the recording. */
  _onSampleLoaded(key) {
    if (key === 'rain-bed' && this.rainBed) this._enableSampleBed('rain-bed', this.rainBed);
    if (key === 'wind-bed' && this.windBed) this._enableSampleBed('wind-bed', this.windBed);
    if (key === 'piano-bgm') this._syncPianoBgm();
  }

  /**
   * Play a recorded sample if it is already decoded. Returns false (and starts loading) when the
   * buffer is still loading / missing so the caller can fall back to the synthesised voice.
   */
  _playSample(key, gain = 0.5, { send = 0.2, pan = 0, rate = 1, when = 0, bus = 'sfx' } = {}) {
    const ctx = this._ctx();
    if (!ctx) return false;
    const buf = this.samples && this.samples[key];
    if (!buf) {
      this._loadSample(key);
      return false;
    }
    this.lastSample = key;
    this._playBuffer(buf, when, gain, { pan, send, rate, bus });
    return true;
  }

  /**
   * Switch a running weather bed from the synthesised loop to its recorded loop. The bed gain
   * node (g) is shared, so mute / volume / rainGain / windGain keep controlling the recording,
   * and the old synth sources are stopped so only one bed is heard.
   */
  _enableSampleBed(key, bed) {
    const ctx = this.ctx;
    const buf = this.samples && this.samples[key];
    if (!ctx || !bed || !bed.g || !buf || bed.sampleSrc) return false;
    try {
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      // The recorded wind/rain beds are quieter than the synthesised loops after the tone filter,
      // so trim each recording up to the same effective level (same bed gain values still apply).
      const trim = key === 'wind-bed' ? 1.2 : key === 'rain-bed' ? 1.35 : 1;
      const dest = bed.filter || bed.g;
      if (trim !== 1) {
        const tg = ctx.createGain();
        tg.gain.value = trim;
        src.connect(tg);
        tg.connect(dest);
      } else {
        src.connect(dest);
      }
      src.start();
      try { if (bed.src) bed.src.stop(); } catch { /* synth source may not have started */ }
      try { if (bed.srcR) bed.srcR.stop(); } catch { /* synth source may not have started */ }
      bed.sampleSrc = src;
      return true;
    } catch {
      return false;
    }
  }

  /**
   * S15i: formant voice call — glottal saw through three parallel band-pass "vocal tract" formants
   * plus a low body path, driven by a curved pitch contour (vocalContour) with optional flutter.
   * This turns rooster/chicken cues from raw saw slides into animal voices. S52: dawn wildlife is
   * ambience by default (bus option overrides).
   */
  _voiceCall(points, { dur = 0.2, gain = 0.1, when = 0, formants = [[720, 0.17, 5], [1250, 0.09, 6], [2600, 0.04, 5]], jitter = 0.014, flutter = null, breath = 0.0, pan = 0, send = 0.35, bus = 'amb' } = {}) {
    const ctx = this._ctx();
    if (!ctx) return;
    try {
      const t0 = ctx.currentTime + Math.max(0, when);
      const fScale = this._sfx.freqScale || 1;
      const gScale = this._sfx.gainScale || 1;
      const length = Math.max(0.04, dur);
      const raw = vocalContour(points, 40, jitter);
      const curve = new Float32Array(raw.length);
      for (let i = 0; i < raw.length; i++) curve[i] = Math.max(40, raw[i] * fScale);
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      try {
        osc.frequency.setValueCurveAtTime(curve, t0, length);
      } catch {
        osc.frequency.setValueAtTime(curve[0], t0);
        osc.frequency.exponentialRampToValueAtTime(Math.max(40, curve[curve.length - 1]), t0 + length);
      }
      const env = ctx.createGain();
      const peak = Math.max(0.0005, gain * gScale);
      const atk = Math.min(0.03, length * 0.28), rel = Math.min(0.085, length * 0.42);
      env.gain.setValueAtTime(0.0001, t0);
      env.gain.exponentialRampToValueAtTime(peak, t0 + atk);
      env.gain.setValueAtTime(peak * 0.88, t0 + Math.max(atk, length - rel));
      env.gain.exponentialRampToValueAtTime(0.0001, t0 + length);
      formants.forEach(([f, amp, q], idx) => {
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(Math.max(80, f * fScale), t0);
        bp.Q.value = q || 6;
        const fg = ctx.createGain();
        fg.gain.setValueAtTime(amp * 4.6 * (idx === 0 ? 0.82 : 1), t0);
        if (idx === 0) fg.gain.linearRampToValueAtTime(amp * 4.6, t0 + Math.min(0.05, length * 0.4));
        osc.connect(bp);
        bp.connect(fg);
        fg.connect(env);
      });
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 430 * fScale;
      lp.Q.value = 0.7;
      const lg = ctx.createGain();
      lg.gain.value = 0.22;
      osc.connect(lp);
      lp.connect(lg);
      lg.connect(env);
      let tail = env;
      if (flutter && flutter.rate > 0 && flutter.depth > 0) {
        const fl = ctx.createOscillator();
        fl.frequency.value = flutter.rate;
        const fg = ctx.createGain();
        fg.gain.value = flutter.depth * peak;
        const trem = ctx.createGain();
        trem.gain.value = 1 - flutter.depth;
        fl.connect(fg);
        fg.connect(trem.gain);
        env.connect(trem);
        tail = trem;
        fl.start(t0);
        fl.stop(t0 + length + 0.05);
      }
      this._out(tail, send, pan, bus);
      osc.start(t0);
      osc.stop(t0 + length + 0.05);
      if (breath > 0) {
        this._noise({
          dur: Math.min(0.3, length * 1.15), gain: breath, freq: 1700 * fScale, q: 0.9, type: 'bandpass',
          when: Math.max(0, when), attack: 0.02, hold: Math.min(0.12, length * 0.5), send, pan: pan * 0.6, bus,
        });
      }
    } catch {
      /* a voice call must never break playback */
    }
  }

  /**
   * S15j: tuned struck-resonator buffer (modal "bar/reed" tone) for alert cues — inharmonic partials,
   * detuned mode twins for slow beating, soft mallet/contact noise and a rounded attack. Replaces
   * raw saw/square pips with a physical, slightly imperfect struck tone. Mono buffer at 24 kHz.
   */
  _modalTone(freq, { when = 0, gain = 0.1, dur = 0.4, modes = null, attack = 0.003, mallet = 0.1, malletFreq = 2600, beat = 1.6, send = 0.25, pan = 0, rate = 1, bus = 'sfx' } = {}) {
    const ctx = this._ctx();
    if (!ctx) return;
    const f = Math.max(20, Number(freq) || 440);
    const d = Math.max(0.08, Number(dur) || 0.4);
    const M = modes || [[1, 1, 1], [2.01, 0.3, 0.55], [3.02, 0.14, 0.4], [4.1, 0.07, 0.28]];
    const buf = this._makeBuffer(d, (data, sr, len) => {
      const d0 = data[0];
      const tbl = sineTable();
      M.forEach(([ratio, amp, dscale], i) => {
        const det = 1 + (i === 0 ? 0.5 : 1) * beat / 1200;
        const tau = Math.max(0.015, (d * dscale) / 4.4);
        const m = Math.exp(-1 / (tau * sr));
        for (const [mult, level] of [[1, 0.7], [det, 0.34]]) {
          const hf = f * ratio * mult;
          if (hf > 10000) break;
          let p = Math.random() * 4096;
          const inc = ((hf / sr) * 4096) % 4096;
          let e = amp * level * (0.86 + Math.random() * 0.24);
          for (let k = 0; k < len; k++) {
            d0[k] += tbl[p | 0] * e;
            p += inc; if (p >= 4096) p -= 4096;
            e *= m;
          }
        }
      });
      // Mallet: soft contact noise + brief high tick (an organic strike, not an instant synth edge).
      let nz = 0;
      const mlen = Math.min(len, Math.floor(sr * 0.022));
      for (let k = 0; k < mlen; k++) {
        const t = k / sr;
        nz += ((Math.random() * 2 - 1) - nz) * 0.42;
        const tick = Math.sin(2 * Math.PI * Math.min(8000, malletFreq) * t) * Math.exp(-t / 0.0018) * mallet * 0.35;
        d0[k] += nz * Math.exp(-t / 0.0032) * mallet + tick;
      }
      const atkLen = Math.max(1, Math.floor(sr * Math.max(0.0005, attack)));
      const fade = Math.min(len, Math.floor(sr * 0.06));
      let peak = 0.0001;
      for (let k = 0; k < len; k++) {
        if (k < atkLen) { const w = k / atkLen; d0[k] *= w * w * (3 - 2 * w); }
        const a = Math.abs(d0[k]); if (a > peak) peak = a;
      }
      const sc = 0.9 / peak;
      for (let k = 0; k < len; k++) d0[k] *= sc;
      for (let k = 0; k < fade; k++) d0[len - 1 - k] *= k / fade;
    }, false, RENDER_SR);
    this._playBuffer(buf, when, gain, { pan, send, rate: rate * (this._sfx.freqScale || 1), bus });
  }

  /**
   * S15j: rendered electromechanical siren — additive harmonics on a cosine rise/fall pitch contour,
   * horn-formant weighting, rotor flutter, soft tanh drive, air noise and a slightly detuned right
   * channel, rendered to a stereo buffer at 24 kHz (no saw/square nodes).
   */
  _sirenBuffer({ seconds = 2.58, cycleDur = 0.86, f1 = 470, f2 = 1040, rise = 0.5, harmonics = 14, rolloff = 1.25, formant = [1050, 650], drive = 1.7, flutterRate = 5.6, flutterDepth = 0.045, attack = 0.04, release = 0.16, air = 0.05, wobble = 0.005 } = {}) {
    const ctx = this._ctx();
    if (!ctx) return null;
    const total = Math.max(0.1, Number(seconds) || cycleDur * 3);
    const cyc = Math.max(0.1, Number(cycleDur) || 0.86);
    const up = Math.max(0.05, Math.min(0.95, Number(rise) || 0.5));
    return this._makeBuffer(total, (data, sr, len) => {
      const tbl = sineTable();
      const L = data[0], R = data[1];
      const TAU = Math.PI * 2;
      const Hn = Math.max(3, Math.min(24, Math.floor(harmonics || 14)));
      const fmid = (f1 + f2) / 2;
      const [F0, BW] = formant;
      const weights = [];
      let wmax = 0;
      for (let h = 1; h <= Hn; h++) {
        const hf = fmid * h;
        const bump = 0.28 + Math.exp(-Math.pow((hf - F0) / BW, 2));
        const w = bump / Math.pow(h, rolloff);
        weights.push(w);
        if (w > wmax) wmax = w;
      }
      let wsum = 0;
      for (let h = 0; h < Hn; h++) { weights[h] /= wmax; wsum += weights[h]; }
      for (let h = 0; h < Hn; h++) weights[h] /= Math.max(1e-6, wsum);
      const phL = new Float64Array(Hn), phR = new Float64Array(Hn);
      for (let h = 0; h < Hn; h++) { phL[h] = ((h + 1) * 0.137) % 1; phR[h] = ((h + 1) * 0.237 + 0.05) % 1; }
      let nl = 0, nr = 0;
      const dt = 1 / sr;
      for (let i = 0; i < len; i++) {
        const t = i * dt;
        const uc = (t % cyc) / cyc;
        const s = uc < up ? 0.5 - 0.5 * Math.cos(Math.PI * uc / up) : 0.5 + 0.5 * Math.cos(Math.PI * (uc - up) / (1 - up));
        let f = f1 + (f2 - f1) * s;
        f *= 1 + wobble * Math.sin(TAU * 5.6 * t + 0.7);
        const step = f * dt;
        const stepR = step * 1.0009;
        let sl = 0, sr2 = 0;
        for (let h = 0; h < Hn; h++) {
          const hh = h + 1;
          phL[h] += step * hh; if (phL[h] >= 1) phL[h] -= 1;
          phR[h] += stepR * hh; if (phR[h] >= 1) phR[h] -= 1;
          const w = weights[h];
          sl += tbl[(phL[h] * 4096) | 0] * w;
          sr2 += tbl[(phR[h] * 4096) | 0] * w;
        }
        const am = 1 + flutterDepth * (0.7 * Math.sin(TAU * flutterRate * t) + 0.3 * Math.sin(TAU * flutterRate * 0.37 * t + 1.1));
        nl += ((Math.random() * 2 - 1) - nl) * 0.12;
        nr += ((Math.random() * 2 - 1) - nr) * 0.12;
        const env = Math.min(1, t / Math.max(0.005, attack)) * Math.min(1, (total - t) / Math.max(0.01, release));
        L[i] = Math.tanh(drive * sl) * am * env + nl * air * env;
        R[i] = Math.tanh(drive * sr2) * am * env + nr * air * env;
      }
      let peak = 0.0001;
      for (let i = 0; i < len; i++) { const a = Math.max(Math.abs(L[i]), Math.abs(R[i])); if (a > peak) peak = a; }
      const sc = 0.9 / peak;
      for (let i = 0; i < len; i++) { L[i] *= sc; R[i] *= sc; }
      const fade = Math.min(len, Math.floor(sr * 0.03));
      for (let i = 0; i < fade; i++) { const g = i / fade; L[len - 1 - i] *= g; R[len - 1 - i] *= g; }
    }, true, RENDER_SR);
  }

  /** S15h: build the shared hall impulse (each channel carries wetScale² energy, so the wet level is predictable). */
  _impulseResponse(seconds = REVERB.seconds, decay = REVERB.decay, bright = REVERB.bright, pre = REVERB.pre) {
    const ctx = this.ctx;
    if (!ctx || typeof ctx.createBuffer !== 'function') return null;
    const sr = ctx.sampleRate || 48000;
    const len = Math.max(1, Math.floor(sr * seconds));
    const buf = ctx.createBuffer(2, len, sr);
    const preN = Math.floor(sr * pre);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      let lp = 0;
      let energy = 0;
      for (let i = preN; i < len; i++) {
        const t = (i - preN) / sr;
        const env = Math.exp(-t * decay);
        const n = Math.random() * 2 - 1;
        // High frequencies fade faster than the low tail: a warmer, darker hall.
        const k = Math.max(0.035, bright * Math.exp(-t * 1.1));
        lp += (n - lp) * k;
        const v = lp * env;
        d[i] = v;
        energy += v * v;
      }
      [0.011, 0.023, 0.037, 0.053, 0.071].forEach((ms, j) => {
        const idx = preN + Math.floor(sr * (ms + ch * 0.0027));
        if (idx < len) d[idx] += (j % 2 ? -1 : 1) * (0.28 / (j + 1));
      });
      energy = energy > 0 ? Math.sqrt(energy) / REVERB.wetScale : 1; // sum of squares = wetScale² per channel
      for (let i = 0; i < len; i++) d[i] /= energy;
    }
    return buf;
  }

  /** S15h: shared reverb send → convolver (procedural hall) → return into master. */
  _startReverb() {
    try {
      const ctx = this.ctx;
      const conv = ctx.createConvolver();
      conv.normalize = false;
      conv.buffer = this._impulseResponse();
      const send = ctx.createGain();
      send.gain.value = 1;
      const ret = ctx.createGain();
      ret.gain.value = REVERB.return;
      send.connect(conv);
      conv.connect(ret);
      // S27/S52: the wet return rejoins at mixBus (which feeds master); its send level follows the
      // mixer sliders through revSfxSend / revMusicSend / revAmbSend, so a slider scales its tail too.
      ret.connect(this.mixBus || this.master);
      this.reverbIn = send;
      this.reverbConv = conv;
      this.reverbReturn = ret;
    } catch {
      this.reverbIn = null;
      this.reverbConv = null;
      this.reverbReturn = null;
    }
  }

  _startAmbience() {
    try {
      const ctx = this.ctx;
      const g = ctx.createGain();
      g.gain.value = 0.0;
      g.connect(this.ambienceBus || this.mixBus || this.master);
      const o1 = ctx.createOscillator();
      o1.type = 'sine';
      o1.frequency.value = 54;
      const o2 = ctx.createOscillator();
      o2.type = 'triangle';
      o2.frequency.value = 108.4;
      const g2 = ctx.createGain();
      g2.gain.value = 0.25;
      o1.connect(g);
      o2.connect(g2);
      g2.connect(g);
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.08;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 0.006;
      lfo.connect(lfoGain);
      lfoGain.connect(g.gain);
      g.gain.setTargetAtTime(0.02, ctx.currentTime, 1.5);
      o1.start();
      o2.start();
      lfo.start();
      // S15h: keep the tremolo depth handle so a zero hum profile is truly silent (the LFO adds
      // ±depth to g.gain, which otherwise leaks a 54 Hz murmur even when humGain is 0).
      this.ambience = { g, o1, o2, lfo, lfoGain };
    } catch {
      /* ambience is optional */
    }
  }

  /** S18c: build one looping mono source from a rendered channel (24 kHz PCM, browser resamples). */
  _weatherLoopSource(ctx, data, sampleRate, pan) {
    const buf = ctx.createBuffer(1, data.length, sampleRate || 24000);
    buf.getChannelData(0).set(data);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    let tail = src;
    if (typeof ctx.createStereoPanner === 'function') {
      const p = ctx.createStereoPanner();
      p.pan.value = pan;
      src.connect(p);
      tail = p;
    }
    return { src, tail };
  }

  /** S18c: copy one rendered stereo weather spec into an AudioBuffer and play it through the bus.
   *  S52: rendered weather voices (thunder / rain / gust / birds) are ambience by default. */
  _playWeather(spec, gain = 0.5, { send = 0.2, bus = 'amb' } = {}) {
    const ctx = this._ctx();
    if (!ctx || !spec || !Array.isArray(spec.channels)) return;
    try {
      const [L, R] = spec.channels;
      const buf = ctx.createBuffer(2, L.length, spec.sampleRate || 24000);
      buf.getChannelData(0).set(L);
      buf.getChannelData(1).set(R);
      this._playBuffer(buf, 0, gain, { send, bus });
    } catch {
      /* weather voice is optional */
    }
  }

  /** S18c: stereo rain bed — a seamless ~10 s PCM loop rendered by weatherAudio.renderRainBed().
   *  Each side has its own decorrelated source; dry/wet is handled by the bed gain node. */
  _startRainBed() {
    try {
      const ctx = this.ctx;
      const spec = renderRainBed();
      const L = this._weatherLoopSource(ctx, spec.channels[0], spec.sampleRate, -0.9);
      const R = this._weatherLoopSource(ctx, spec.channels[1], spec.sampleRate, 0.9);
      // S24: one shared tone filter per bed — closed/low for light rain, open/bright for heavy rain.
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 760;
      lp.Q.value = 0.4;
      const g = ctx.createGain();
      g.gain.value = 0;
      L.tail.connect(lp);
      R.tail.connect(lp);
      lp.connect(g);
      g.connect(this.ambienceBus || this.mixBus || this.master);
      L.src.start();
      R.src.start();
      this.rainBed = { g, src: L.src, srcR: R.src, filter: lp };
      this.rainBed.spec = spec;
      this._applyRainBed(this.muted ? 0 : this.profile.rainGain || 0, this.profile.rainTone ?? 1);
      this._enableSampleBed('rain-bed', this.rainBed);
    } catch {
      this.rainBed = null;
    }
  }

  /** S24: rain bed gain follows the arc; the tone filter opens as the rain builds and closes as it eases. */
  _applyRainBed(gain, level = 1) {
    if (!this.rainBed || !this.ctx) return;
    try {
      const now = this.ctx.currentTime;
      const g = Math.max(0, gain || 0) * RAIN_BED_TRIM;
      const lv = Math.max(0, Math.min(1, Number.isFinite(Number(level)) ? Number(level) : 1));
      // Smooth follow (game clock can also be fast-forwarded) so the arc never zippers or clicks.
      this.rainBed.g.gain.setTargetAtTime(g, now, 0.35);
      if (this.rainBed.filter) {
        this.rainBed.filter.frequency.setTargetAtTime(700 + 11500 * Math.pow(lv, 1.4), now, 0.4);
      }
    } catch {
      /* optional */
    }
  }

  /**
   * S18c: looping storm-wind bed — a seamless ~10.5 s stereo PCM loop rendered by
   * weatherAudio.renderWindBed() (gusting low body, broadband whoosh, two wandering howl
   * resonators, gust-driven air). Each side is a decorrelated source feeding the bed gain.
   * `bp1` is kept as a transparent Q-7 peaking node so existing QA/debug handles keep working.
   */
  _startWindBed() {
    try {
      const ctx = this.ctx;
      const spec = renderWindBed();
      const L = this._weatherLoopSource(ctx, spec.channels[0], spec.sampleRate, -0.95);
      const R = this._weatherLoopSource(ctx, spec.channels[1], spec.sampleRate, 0.95);
      const bp1 = ctx.createBiquadFilter();
      bp1.type = 'peaking';
      bp1.frequency.value = 320;
      bp1.Q.value = 7;
      bp1.gain.value = 0;
      const g = ctx.createGain();
      g.gain.value = 0;
      L.tail.connect(bp1);
      R.tail.connect(bp1);
      bp1.connect(g);
      g.connect(this.ambienceBus || this.mixBus || this.master);
      L.src.start();
      R.src.start();
      this.windBed = { g, src: L.src, srcR: R.src, amp: g, bp1 };
      this.windBed.spec = spec;
      this._applyWindBed(this.muted ? 0 : this.profile.windGain || 0);
      this._enableSampleBed('wind-bed', this.windBed);
    } catch {
      this.windBed = null;
    }
  }

  _applyWindBed(gain) {
    if (!this.windBed || !this.ctx) return;
    try {
      this.windBed.g.gain.setTargetAtTime(Math.max(0, gain || 0) * WIND_BED_TRIM, this.ctx.currentTime, 0.9);
    } catch {
      /* optional */
    }
  }

  /**
   * S36: build the looping outdoor nature beds (breeze + leaves, rain-on-roof detail, night
   * crickets) from pure rendered loops. Every bed is a pair of decorrelated sources feeding one
   * gain node, so mute / volume / reduce-motion control them exactly like the weather beds.
   */
  _startNatureBeds() {
    const ctx = this.ctx;
    if (!ctx) return;
    const start = (render, pan) => {
      try {
        const spec = render();
        const L = this._weatherLoopSource(ctx, spec.channels[0], spec.sampleRate, -pan);
        const R = this._weatherLoopSource(ctx, spec.channels[1], spec.sampleRate, pan);
        const g = ctx.createGain();
        g.gain.value = 0;
        L.tail.connect(g);
        R.tail.connect(g);
        g.connect(this.ambienceBus || this.mixBus || this.master);
        L.src.start();
        R.src.start();
        return { g, src: L.src, srcR: R.src, spec };
      } catch {
        return null;
      }
    };
    this.breezeBed = start(renderBreezeBed, 0.55);
    this.roofBed = start(renderRoofRainBed, 0.35);
    this.cricketBed = start(renderCricketsBed, 0.5);
    this._applyNatureBeds(this.profile, this.profile && this.profile.rainTone != null ? this.profile.rainTone : 1);
  }

  /** S36: apply pure natureGains() to the three nature bed gains (smooth glides, cheap in-place). */
  _applyNatureBeds(profile, rainLevel) {
    if (!this.ctx) return;
    const g = natureGains(profile, rainLevel);
    const now = this.ctx.currentTime;
    const set = (bed, level) => {
      if (!bed || !bed.g) return;
      try {
        bed.g.gain.setTargetAtTime(Math.max(0, Number(level) || 0), now, 0.6);
      } catch {
        /* optional */
      }
    };
    set(this.breezeBed, g.breezeGain);
    set(this.roofBed, g.roofGain);
    set(this.cricketBed, g.cricketGain);
  }

  /** S36: arm/disarm the bird + owl caller timer for the current profile. `reset` restarts cadence. */
  _syncNature(reset = false) {
    const n = this.profile && this.profile.nature;
    const active = !!(n && ((Array.isArray(n.birds) && n.birds.length) || n.owl));
    // Require a real AudioContext (headless unit tests use tiny fake contexts with no audio nodes).
    const real = !!(this.ctx && typeof this.ctx.createGain === 'function');
    const on = !!(real && this.unlocked && !this.muted && active);
    if (!on) {
      if (this.natureTimer) {
        clearTimeout(this.natureTimer);
        this.natureTimer = 0;
      }
      return;
    }
    if (this.natureTimer && !reset) return;
    if (this.natureTimer) {
      clearTimeout(this.natureTimer);
      this.natureTimer = 0;
    }
    if (typeof setTimeout !== 'function') return;
    const f = n.firstMs || [1200, 3000];
    this._scheduleNature(f[0] + Math.random() * Math.max(0, f[1] - f[0]));
  }

  _scheduleNature(delayMs) {
    if (typeof setTimeout !== 'function') return;
    this.natureTimer = setTimeout(() => {
      this.natureTimer = 0;
      if (!this.ctx || this.muted || !this.unlocked) return;
      const n = this.profile && this.profile.nature;
      if (!n || !((Array.isArray(n.birds) && n.birds.length) || n.owl)) return;
      try {
        this._natureTick();
      } catch {
        /* ambience must never break gameplay */
      }
      const g = n.gapMs || [3000, 8000];
      this._scheduleNature(g[0] + Math.random() * Math.max(0, g[1] - g[0]));
    }, Math.max(0, delayMs));
  }

  /** S36: play one random bird phrase (or the night owl) through the cue history + bus. */
  _natureTick() {
    const n = this.profile && this.profile.nature;
    if (!n) return;
    const birds = Array.isArray(n.birds) ? n.birds : [];
    if (birds.length && (!n.owl || Math.random() < 0.78)) {
      this.play(birds[Math.floor(Math.random() * birds.length)]);
    } else if (n.owl) {
      this.play('owl');
    }
  }

  /** S36: render a fresh phrase of the named bird kind and play it far-field into the hall. */
  _birdCall(kind = 'chirp') {
    const ctx = this._ctx();
    if (!ctx) return;
    const k = kind === 'whistle' || kind === 'trill' || kind === 'owl' ? kind : 'chirp';
    const gain = k === 'owl' ? 0.3 : k === 'whistle' ? 0.2 : k === 'trill' ? 0.14 : 0.18;
    const spec = renderBirdCall(k, { seed: (Math.random() * 0x7fffffff) | 0, pan: (Math.random() * 2 - 1) * 0.65 });
    this._playWeather(spec, gain, { send: k === 'owl' ? 0.45 : 0.32 });
  }

  /** Piano BGM: start/stop the recorded soft-piano loop according to context / mute / profile. No-op in Node. */
  _syncPianoBgm() {
    const ctx = this.ctx;
    const p = this.profile || {};
    const allowed = !!(ctx && this.unlocked && !this.muted && p.pianoOn);
    const buf = this.samples && this.samples['piano-bgm'];
    if (!allowed) {
      if (this.pianoBgm) {
        try { this.pianoBgm.src.stop(); } catch { /* already stopped */ }
        try { this.pianoBgm.src.disconnect(); } catch { /* optional */ }
        try { this.pianoBgm.g.disconnect(); } catch { /* optional */ }
        try { if (this.pianoBgm.out && this.pianoBgm.out !== this.pianoBgm.g) this.pianoBgm.out.disconnect(); } catch { /* optional */ }
        this.pianoBgm = null;
      }
      return;
    }
    if (!buf) {
      this._loadSample('piano-bgm');
      return;
    }
    if (!this.pianoBgm) {
      try {
        const src = ctx.createBufferSource();
        src.buffer = buf;
        src.loop = true;
        const g = ctx.createGain();
        g.gain.value = 0;
        src.connect(g);
        const out = this._connectPianoBgm(ctx, g);
        src.start();
        this.pianoBgm = { src, g, out };
      } catch {
        this.pianoBgm = null;
        return;
      }
    }
    this._applyPianoBgmGain();
  }

  /**
   * S26: route the recorded BGM loop through a mid-forward EQ before the mix bus — HPF 140 Hz
   * (frees sub headroom), +6 dB peaking at 900 Hz and +5 dB high shelf at 2.8 kHz, so the soft
   * piano reads on phone / laptop speakers. Returns the tail node (analyser tap / disconnect).
   * Falls back to a direct connection when the context has no biquad filters (unit-test mocks).
   */
  _connectPianoBgm(ctx, g) {
    const bus = this.musicBus || this.mixBus || this.master;
    try {
      if (typeof ctx.createBiquadFilter === 'function') {
        const hp = ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.value = 140;
        hp.Q.value = 0.7;
        const body = ctx.createBiquadFilter();
        body.type = 'peaking';
        body.frequency.value = 900;
        body.Q.value = 0.6;
        body.gain.value = 6;
        const air = ctx.createBiquadFilter();
        air.type = 'highshelf';
        air.frequency.value = 2800;
        air.gain.value = 5;
        g.connect(hp);
        hp.connect(body);
        body.connect(air);
        air.connect(bus);
        return air;
      }
    } catch {
      /* fall through to a direct connection */
    }
    g.connect(bus);
    return g;
  }

  /** Fade the piano BGM loop to the current profile level (0 when muted / piano off). */
  _applyPianoBgmGain() {
    if (!this.pianoBgm || !this.ctx) return;
    const p = this.profile || {};
    const target = this.muted || !p.pianoOn ? 0 : Math.max(0, Number(p.pianoBgmGain) || 0) * PIANO_BGM_TRIM;
    try {
      this.pianoBgm.g.gain.setTargetAtTime(target, this.ctx.currentTime, 1.6);
    } catch {
      /* optional */
    }
  }

  /** Start or stop the piano loop according to context / mute / profile. No-op in Node. */
  _syncPiano() {
    const on = !!(this.ctx && this.unlocked && !this.muted && this.profile && this.profile.pianoOn);
    if (!on) {
      if (this.pianoTimer) {
        clearTimeout(this.pianoTimer);
        this.pianoTimer = 0;
      }
      return;
    }
    if (this.pianoTimer) return;
    this._schedulePiano(380);
  }

  _schedulePiano(delayMs) {
    if (typeof setTimeout !== 'function') return;
    this.pianoTimer = setTimeout(() => {
      this.pianoTimer = 0;
      if (!this.ctx || this.muted || !this.unlocked || !this.profile || !this.profile.pianoOn) return;
      try {
        this._pianoTick();
      } catch {
        /* audio must never break gameplay */
      }
      const gap = (this.profile && this.profile.pianoGapMs) || [2000, 3200];
      const wait = gap[0] + Math.random() * Math.max(0, gap[1] - gap[0]);
      this._schedulePiano(wait);
    }, Math.max(0, delayMs));
  }

  /**
   * S15i: one phrase step of the procedural piano — scale walk with human micro-timing, accents,
   * a rolled left-hand root on phrase starts, a soft upper-neighbour grace note, a scale-aware
   * harmony note and an occasional rest (so the loop breathes instead of ticking on a grid).
   */
  _pianoTick() {
    const p = this.profile;
    const v = PIANO_VOICINGS[p.piano] || PIANO_VOICINGS.day;
    const step = this.pianoStep++;
    const seed = Math.sin(step * 12.9898 + 4.1414) * 43758.5453;
    const r = seed - Math.floor(seed);
    if (step > 0 && step % 11 === 9) return; // phrase breathing rest
    const walk = [-2, -1, -1, 0, 1, 1, 2][Math.floor(r * 7) % 7];
    const span = v.notes.length;
    if (this.pianoIdx < 0) this.pianoIdx = Math.floor(span * 0.4);
    this.pianoIdx = Math.max(0, Math.min(span - 1, this.pianoIdx + walk));
    const freq = v.notes[this.pianoIdx];
    const t = this.ctx.currentTime + 0.03 + r * 0.04;
    const accent = step % 4 === 0 ? 1.06 : 0.88 + r * 0.2;
    const gain = (p.pianoGain || v.gain) * (p.tense ? 1.02 : 1) * accent * (this.pianoBgm ? 0.35 : 1);
    const dur = p.pianoDur || v.dur;
    if (step % 8 === 0) {
      this._pianoNote(v.notes[0] / 2, t - 0.012, gain * 0.44, dur * 1.28);
      this._pianoNote(v.notes[2] / 2, t + 0.036, gain * 0.22, dur * 1.2);
    }
    if (step % 7 === 2 && span > 3) {
      const gIdx = Math.max(0, Math.min(span - 1, this.pianoIdx + (r > 0.5 ? 1 : -1)));
      this._pianoNote(v.notes[gIdx], t - 0.075, gain * 0.38, dur * 0.8);
    }
    this._pianoNote(freq, t, gain, dur);
    const fifth = p.pianoFifth ?? v.fifth;
    if ((step % 4 === 1 || step % 7 === 3) && fifth) {
      const hIdx = Math.min(span - 1, this.pianoIdx + 2);
      this._pianoNote(v.notes[hIdx], t + 0.03 + r * 0.035, gain * fifth, dur * 0.9);
    }
    if (step % 6 === 5) this._pianoNote(v.notes[0] / 2, t + 0.07, gain * 0.5, dur * 1.25);
  }

  /**
   * S15i felt-piano buffer: stiff-string inharmonic partials (n·f0·√(1+B·n²)), two slightly detuned
   * strings per partial (slow unison beating), two-stage decay (prompt + aftersound), velocity-
   * dependent felt brightness, a soft 5–9 ms attack, low-passed hammer noise and a wooden thunk.
   * Rendering to a buffer gives each note a natural evolving spectrum instead of a static sine bank.
   */
  _pianoBuffer(freq, dur, vel = 1) {
    const ctx = this.ctx;
    if (!ctx) return null;
    const sr = ctx.sampleRate || 48000;
    const f = Math.max(27.5, Math.min(4200, Number(freq) || 261.63));
    const d = Math.max(0.1, Number(dur) || 2.4);
    const v = Math.max(0.3, Math.min(1.4, Number(vel) || 1));
    return this._makeBuffer(d * 1.18, (data, sr, len) => {
      const d0 = data[0];
      const tbl = sineTable();
      const TAU = Math.PI * 2;
      const B = Math.min(0.0016, 0.00016 + (18 / f) * 0.001);
      const bright = 0.26 + 0.5 * Math.min(1.3, v);
      const maxN = Math.min(14, Math.max(5, Math.floor(9000 / f)));
      const partials = [];
      for (let n = 1; n <= maxN; n++) {
        const hf = n * f * Math.sqrt(1 + B * n * n);
        if (hf > 10000) break;
        const felt = Math.exp(-n / (1.4 + bright * 5.6));
        const amp = (1 / Math.pow(n, 1.32)) * felt * (n === 1 ? 1 : n % 2 ? 0.8 : 0.92);
        const baseT60 = Math.max(0.5, d * 0.62) / (1 + 0.2 * (n - 1) * Math.pow(f / 261.63, 0.22));
        const fast = 6.9 / Math.max(0.12, baseT60 * 0.38);
        const slow = 6.9 / Math.max(0.3, baseT60);
        const beat = (n === 1 ? 1.15 : 0.55) * (0.35 + 0.65 * (((n * 7) % 5) / 4));
        const det = Math.pow(2, beat / 1200) - 1;
        partials.push({
          inc1: ((hf / sr) * 4096) % 4096, inc2: ((hf * (1 + det) / sr) * 4096) % 4096,
          p1: ((n * 0.6180339) % 1) * 4096, p2: ((n * 0.7548777 + 0.21) % 1) * 4096,
          e1: amp * 0.76, e2: amp * 0.3, m1: Math.exp(-fast / sr), m2: Math.exp(-slow / sr), mix: 0.4,
        });
      }
      for (const p of partials) {
        let p1 = p.p1, p2 = p.p2, e1 = p.e1, e2 = p.e2;
        const { inc1, inc2, m1, m2, mix } = p;
        for (let i = 0; i < len; i++) {
          const s = (1 - mix) * tbl[p1 | 0] + mix * tbl[p2 | 0];
          d0[i] += s * (e1 + e2);
          p1 += inc1; if (p1 >= 4096) p1 -= 4096;
          p2 += inc2; if (p2 >= 4096) p2 -= 4096;
          e1 *= m1; e2 *= m2;
        }
      }
      let nz = 0;
      const thudW = (TAU * (68 + 46 * Math.min(1, 261.63 / f))) / sr;
      const noiseAmp = 0.05 * (0.55 + 0.45 * v);
      const attackLen = Math.floor(sr * (0.005 + 0.0035 / Math.max(0.5, v)));
      const hammerLen = Math.floor(sr * 0.06);
      for (let i = 0; i < len; i++) {
        const atk = i >= attackLen ? 1 : i / Math.max(1, attackLen);
        const soft = atk * atk * (3 - 2 * atk);
        let x = d0[i] * soft;
        if (i < hammerLen) {
          const t = i / sr;
          nz += ((Math.random() * 2 - 1) - nz) * 0.28;
          const env = Math.exp(-t / 0.017);
          x += (Math.sin(thudW * i) * 0.13 * Math.exp(-t / 0.013) + nz * noiseAmp) * Math.min(1, t / 0.0008) * env;
        }
        d0[i] = x;
      }
      let peak = 0.0001;
      for (let i = 0; i < len; i++) { const a = Math.abs(d0[i]); if (a > peak) peak = a; }
      const sc = 0.9 / peak;
      for (let i = 0; i < len; i++) d0[i] *= sc;
      const fade = Math.min(len, Math.floor(sr * 0.12));
      for (let i = 0; i < fade; i++) d0[len - 1 - i] *= i / fade;
    }, false, RENDER_SR);
  }

  /** S15i felt piano note: rendered piano buffer, pitch-mapped stereo seat, random velocity + micro-timing. */
  _pianoNote(freq, t0, gain, dur) {
    const ctx = this.ctx;
    if (!ctx) return;
    const pan = Math.max(-0.38, Math.min(0.38, Math.log2(Math.max(30, freq) / 261.63) * 0.24));
    const vel = 0.82 + Math.random() * 0.32;
    const buf = this._pianoBuffer(freq, dur, vel);
    if (!buf) return;
    const when = Math.max(0, Number(t0) - ctx.currentTime);
    this._playBuffer(buf, when, gain * 2.0 * vel, { pan, send: 0.42, rate: 1 + (Math.random() - 0.5) * 0.0018, bus: 'music' });
  }

  /**
   * S15h oscillator voice. Extra options: hold (sustain plateau in seconds), filter {type,freq,q,to},
   * detune (cents), vibrato {rate,depth} (depth in Hz), send (reverb 0..1), pan (-1..1),
   * bus ('sfx' default / 'music' / 'amb' — S52 mixer channel).
   */
  _tone({ freq = 440, dur = 0.09, type = 'sine', gain = 0.16, when = 0, slideTo = null, attack = 0.005, hold = 0, filter = null, detune = 0, vibrato = null, send = 0, pan = 0, bus = 'sfx' }) {
    const ctx = this._ctx();
    if (!ctx) return;
    const fScale = this._sfx.freqScale || 1;
    const gScale = this._sfx.gainScale || 1;
    const t0 = ctx.currentTime + when;
    const f = Math.max(20, freq * fScale);
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(f, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo * fScale), t0 + dur);
    if (detune) osc.detune.value = detune;
    const g = ctx.createGain();
    const peak = Math.max(0.0002, gain * gScale);
    const rise = Math.max(0.002, Math.min(attack, dur * 0.6));
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(peak, t0 + rise);
    if (hold > rise && hold < dur) g.gain.setValueAtTime(peak, t0 + hold);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    let tail = g;
    if (filter) {
      const bq = ctx.createBiquadFilter();
      bq.type = filter.type || 'lowpass';
      bq.Q.value = filter.q ?? 0.8;
      bq.frequency.setValueAtTime(Math.max(30, (filter.freq || 2000) * fScale), t0);
      if (filter.to) bq.frequency.exponentialRampToValueAtTime(Math.max(30, filter.to * fScale), t0 + (filter.dur || dur));
      osc.connect(bq);
      bq.connect(g);
    } else {
      osc.connect(g);
    }
    if (vibrato && vibrato.rate > 0 && vibrato.depth > 0) {
      try {
        const lfo = ctx.createOscillator();
        lfo.type = 'sine';
        lfo.frequency.value = vibrato.rate;
        const vg = ctx.createGain();
        vg.gain.value = vibrato.depth * fScale;
        lfo.connect(vg);
        vg.connect(osc.frequency);
        lfo.start(t0);
        lfo.stop(t0 + dur + 0.05);
      } catch {
        /* vibrato is optional */
      }
    }
    this._out(tail, send, pan, bus);
    osc.start(t0);
    osc.stop(t0 + dur + 0.04);
  }

  /**
   * S15h filtered-noise voice. Extra options: attack (rise seconds), hold (plateau seconds),
   * send (reverb 0..1), pan (-1..1), bus ('sfx' default / 'music' / 'amb' — S52 mixer channel).
   * Great for foley, weather and impacts.
   */
  _noise({ dur = 0.35, gain = 0.1, freq = 1400, q = 0.8, type = 'bandpass', when = 0, sweepTo = null, attack = null, hold = 0, send = 0, pan = 0, bus = 'sfx' }) {
    const ctx = this._ctx();
    if (!ctx) return;
    const gScale = this._sfx.gainScale || 1;
    const fScale = this._sfx.freqScale || 1;
    const t0 = ctx.currentTime + when;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.setValueAtTime(Math.max(30, freq * fScale), t0);
    if (sweepTo) filter.frequency.exponentialRampToValueAtTime(Math.max(30, sweepTo * fScale), t0 + dur);
    filter.Q.value = q;
    const g = ctx.createGain();
    const peak = Math.max(0.0002, gain * gScale);
    const rise = attack != null ? Math.max(0.003, Math.min(attack, dur * 0.9)) : Math.min(0.05, dur * 0.25);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(peak, t0 + rise);
    if (hold > rise && hold < dur) g.gain.setValueAtTime(peak, t0 + hold);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter);
    filter.connect(g);
    this._out(g, send, pan, bus);
    src.start(t0);
    src.stop(t0 + dur + 0.03);
  }

  /** S15h: 2-operator FM voice (modulator → carrier frequency) — metallic/glassy attacks. */
  _fm({ freq = 880, ratio = 3.5, index = 2.4, dur = 1.0, gain = 0.1, when = 0, attack = 0.004, send = 0.35, pan = 0, bus = 'sfx' }) {
    const ctx = this._ctx();
    if (!ctx) return;
    const fScale = this._sfx.freqScale || 1;
    const gScale = this._sfx.gainScale || 1;
    const t0 = ctx.currentTime + when;
    const f = Math.max(20, freq * fScale);
    const car = ctx.createOscillator();
    car.type = 'sine';
    car.frequency.setValueAtTime(f, t0);
    const mod = ctx.createOscillator();
    mod.type = 'sine';
    mod.frequency.setValueAtTime(f * ratio, t0);
    const modG = ctx.createGain();
    modG.gain.setValueAtTime(f * index, t0);
    modG.gain.exponentialRampToValueAtTime(Math.max(0.01, f * index * 0.04), t0 + dur * 0.55);
    mod.connect(modG);
    modG.connect(car.frequency);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain * gScale), t0 + Math.max(0.002, Math.min(attack, dur * 0.4)));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    car.connect(g);
    this._out(g, send, pan, bus);
    car.start(t0);
    mod.start(t0);
    car.stop(t0 + dur + 0.04);
    mod.stop(t0 + dur + 0.04);
  }

  /**
   * S15i: struck-bar modal bell rendered to a stereo buffer — inharmonic bronze/glass modes with
   * slow-beating pairs, individual decay rates, faint stereo fan on the upper modes and a short
   * felt-mallet click. Slight random detune/timing keeps repeated strikes from being clones.
   */
  _bell(freq, { when = 0, gain = 0.1, dur = 1.4, send = 0.45, pan = 0, bus = 'sfx' } = {}) {
    const ctx = this._ctx();
    if (!ctx) return;
    const f = Math.max(20, Number(freq) || 440);
    const d = Math.max(0.1, Number(dur) || 1.4);
    const modes = [
      [0.5, 0.2, 1.12], [1, 0.56, 1], [1.0032, 0.28, 1.01], [2.008, 0.25, 0.72],
      [2.756, 0.16, 0.54], [4.072, 0.095, 0.38], [5.404, 0.055, 0.28], [8.933, 0.028, 0.2],
    ];
    const buf = this._makeBuffer(d * 1.05 + 0.22, (data, sr, len) => {
      const tbl = sineTable();
      const L = data[0], R = data[1];
      modes.forEach(([mult, amp, dscale], i) => {
        const det = 1 + (Math.random() - 0.5) * 0.0018;
        const hf = f * mult * det;
        if (hf > 11000) return;
        const tau = Math.max(0.02, (d * dscale) / 4.2);
        const m = Math.exp(-1 / (tau * sr));
        const inc = ((hf / sr) * 4096) % 4096;
        let ph = Math.random() * 4096;
        let p2 = Math.random() * 4096;
        let e = amp * (0.86 + Math.random() * 0.26);
        const spread = i === 0 ? 0 : (i % 2 ? 0.12 : -0.12);
        const lG = Math.sqrt((1 - spread) / 2), rG = Math.sqrt((1 + spread) / 2);
        for (let k = 0; k < len; k++) {
          const s = tbl[ph | 0] * (1 + 0.08 * tbl[p2 | 0]);
          ph += inc; if (ph >= 4096) ph -= 4096;
          p2 += inc * 1.0006; if (p2 >= 4096) p2 -= 4096;
          L[k] += s * e * lG;
          R[k] += s * e * rG;
          e *= m;
        }
      });
      // Mallet transient: soft band-limited thump + a glassy tick at the very start.
      let nz = 0;
      const clickLen = Math.floor(sr * 0.022);
      for (let k = 0; k < clickLen; k++) {
        const t = k / sr;
        nz += ((Math.random() * 2 - 1) - nz) * 0.5;
        const x = nz * Math.exp(-t / 0.0028) * 0.16 + Math.sin(2 * Math.PI * Math.min(7000, f * 5.2) * t) * Math.exp(-t / 0.0016) * 0.05;
        L[k] += x;
        R[k] += x * 0.94;
      }
      let peak = 0.0001;
      for (let k = 0; k < len; k++) { const a = Math.max(Math.abs(L[k]), Math.abs(R[k])); if (a > peak) peak = a; }
      const sc = 0.9 / peak;
      const fade = Math.min(len, Math.floor(sr * 0.08));
      for (let k = 0; k < len; k++) { L[k] *= sc; R[k] *= sc; }
      for (let k = 0; k < fade; k++) { const g = k / fade; L[len - 1 - k] *= g; R[len - 1 - k] *= g; }
    }, true, RENDER_SR);
    if (!buf) return;
    this._playBuffer(buf, when + Math.random() * 0.006, gain * 1.0, {
      pan: Math.max(-1, Math.min(1, pan + (Math.random() - 0.5) * 0.04)),
      send,
      rate: (this._sfx.freqScale || 1) * (1 + (Math.random() - 0.5) * 0.002),
      bus,
    });
  }

  /** S15h: subtractive pluck — a filtered saw bloom plus an octave triangle for body. */
  _pluck(freq, { when = 0, gain = 0.08, dur = 0.35, cutoff = 3800, cutoffTo = 500, q = 1.4, send = 0.25, pan = 0, bus = 'sfx' } = {}) {
    this._tone({ freq, dur, type: 'sawtooth', gain, when, attack: 0.004, filter: { type: 'lowpass', freq: cutoff, q, to: cutoffTo }, send, pan, bus });
    this._tone({ freq: freq * 2, dur: dur * 0.6, type: 'triangle', gain: gain * 0.34, when, attack: 0.003, send, pan, bus });
    this._tone({ freq: freq * 0.5, dur: dur * 1.1, type: 'sine', gain: gain * 0.4, when, attack: 0.006, send: send * 0.6, pan, bus });
  }

  // ── S15b sound recipes ──────────────────────────────────────────────────────

  // ── S15h studio recipes ─────────────────────────────────────────────────────

  /**
   * S15i UI click: rendered key-switch foley — inharmonic housing modes (the low "thock" and plastic
   * overtones), a 3 ms rubber/plastic contact burst and a faint release tick 22 ms later. Pitch, pan
   * and gain change per click (clickHumanize), and the contact noise is fresh every time.
   */
  _click() {
    const { pitch, pan, gain } = clickHumanize(this.clickSeq++);
    const ctx = this.ctx;
    if (!ctx) return;
    const fScale = this._sfx.freqScale || 1;
    const buf = this._makeBuffer(0.12, (data, sr, len) => {
      const d = data[0];
      const tbl = sineTable();
      const modes = [
        [156, 0.78, 0.026, 0.3], [338, 0.5, 0.017, 1.1], [624, 0.34, 0.011, 2.2],
        [1188, 0.22, 0.0072, 0.7], [2130, 0.13, 0.0046, 1.9], [3650, 0.06, 0.003, 2.8],
      ];
      for (const [f, amp, tau, ph] of modes) {
        const inc = (((f * fScale) / sr) * 4096) % 4096;
        let p = (ph * 4096) % 4096;
        let e = amp;
        const m = Math.exp(-1 / (tau * sr));
        for (let i = 0; i < len; i++) {
          d[i] += tbl[p | 0] * e;
          p += inc; if (p >= 4096) p -= 4096;
          e *= m;
        }
      }
      let lp = 0, hp = 0;
      for (let i = 0; i < len; i++) {
        const t = i / sr;
        const n = Math.random() * 2 - 1;
        lp += (n - lp) * 0.32;
        hp += (lp - hp) * 0.055;
        const burst = (lp - hp) * Math.exp(-t / 0.0032) * 0.9;
        const rt = t - 0.022;
        const rel = rt > 0
          ? Math.sin(2 * Math.PI * 910 * fScale * rt) * Math.exp(-rt / 0.006) * 0.1 + (Math.random() * 2 - 1) * Math.exp(-rt / 0.0018) * 0.12
          : 0;
        d[i] = (d[i] * 0.58 + burst + rel) * Math.min(1, t / 0.0006);
      }
      let peak = 0.0001;
      for (let i = 0; i < len; i++) { const a = Math.abs(d[i]); if (a > peak) peak = a; }
      const sc = 0.9 / peak;
      for (let i = 0; i < len; i++) d[i] *= sc;
    }, false, RENDER_SR);
    this._playBuffer(buf, 0, 0.21 * gain, { pan, send: 0.06, rate: pitch });
  }

  /** S15i relay: rendered armature clack — resonant housing modes, two contact bounces, spring ring. */
  _relay() {
    const ctx = this.ctx;
    if (!ctx) return;
    // S72: three contact materials rotate (steel = unchanged S15h voice on the first press).
    const mat = RELAY_MATERIALS[this.relaySeq % RELAY_MATERIALS.length];
    const cfg = RELAY_MIX[mat] || RELAY_MIX.steel;
    this.relaySeq += 1;
    this.relayMaterial = mat;
    const fScale = (this._sfx.freqScale || 1) * cfg.fMul;
    const buf = this._makeBuffer(0.24, (data, sr, len) => {
      const d = data[0];
      const tbl = sineTable();
      const modes = [
        [112, 0.7, 0.05, 0.5], [246, 0.55, 0.03, 1.4], [538, 0.5, 0.019, 0.2],
        [1480, 0.26, 0.012, 2.0], [2870, 0.14, 0.007, 0.9], [4080, 0.07, 0.0045, 1.7],
      ];
      for (const [f, amp, tau, ph] of modes) {
        const inc = (((f * fScale) / sr) * 4096) % 4096;
        let p = (ph * 4096) % 4096;
        let e = amp;
        const m = Math.exp(-1 / (tau * cfg.tauMul * sr));
        for (let i = 0; i < len; i++) {
          d[i] += tbl[p | 0] * e;
          p += inc; if (p >= 4096) p -= 4096;
          e *= m;
        }
      }
      let lp = 0, hp = 0;
      for (let i = 0; i < len; i++) {
        const t = i / sr;
        const n = Math.random() * 2 - 1;
        lp += (n - lp) * 0.35;
        hp += (lp - hp) * 0.06;
        const env = Math.exp(-t / 0.0026) + (t > 0.031 ? 0.42 * Math.exp(-(t - 0.031) / 0.0022) : 0) + (t > 0.049 ? 0.2 * Math.exp(-(t - 0.049) / 0.002) : 0);
        d[i] = (d[i] * 0.55 + (lp - hp) * env * 0.95) * Math.min(1, t / 0.0007);
      }
      // Spring ring: a faint high sine that outlives the clack.
      let e = 0.05, p = 0;
      const inc = (((2460 * fScale) / sr) * 4096) % 4096;
      const m = Math.exp(-1 / (0.035 * sr));
      for (let i = 0; i < len; i++) {
        d[i] += tbl[p | 0] * e;
        p += inc; if (p >= 4096) p -= 4096;
        e *= m;
      }
      let peak = 0.0001;
      for (let i = 0; i < len; i++) { const a = Math.abs(d[i]); if (a > peak) peak = a; }
      const sc = 0.9 / peak;
      const fade = Math.min(len, Math.floor(sr * 0.02));
      for (let i = 0; i < len; i++) d[i] *= sc;
      for (let i = 0; i < fade; i++) d[len - 1 - i] *= i / fade;
    }, false, RENDER_SR);
    this._playBuffer(buf, 0, cfg.gain, { pan: cfg.pan, send: 0.1 });
    this.lastRelay = { material: mat, gain: cfg.gain, pan: cfg.pan };
  }

  /**
   * S72: the outpost loses power — the inverter fan whirr and the computer PSU tone spin down
   * together, a display / coil tick at the start, fading into the mains hum that dies in setMix.
   */
  _powerDownCue() {
    this._noise({ dur: 0.95, gain: 0.075, freq: 860, q: 1.1, type: 'bandpass', sweepTo: 130, attack: 0.02, hold: 0.1, send: 0.14, pan: -0.22 });
    this._noise({ dur: 0.7, gain: 0.03, freq: 1900, q: 1.6, type: 'bandpass', sweepTo: 320, attack: 0.02, hold: 0.05, send: 0.12, pan: 0.18 });
    this._tone({ freq: 196, dur: 0.85, type: 'triangle', gain: 0.05, slideTo: 52, attack: 0.012, send: 0.14 });
    this._tone({ freq: 98, dur: 0.75, type: 'sine', gain: 0.055, slideTo: 34, attack: 0.012, send: 0.08 });
    this._noise({ dur: 0.03, gain: 0.05, freq: 3200, q: 2.4, type: 'bandpass', attack: 0.001, send: 0.1, pan: 0.1 });
  }

  /** S72: heavy breaker clunk — the final relay contact dropping under load after the power cut. */
  _relayClunk() {
    const ctx = this.ctx;
    if (!ctx) return;
    const fScale = this._sfx.freqScale || 1;
    const buf = this._makeBuffer(0.34, (data, sr, len) => {
      const d = data[0];
      const tbl = sineTable();
      const modes = [
        [66, 0.9, 0.075, 0.4], [138, 0.7, 0.05, 1.3], [287, 0.45, 0.028, 0.6],
        [640, 0.22, 0.016, 2.1], [1420, 0.1, 0.008, 0.9],
      ];
      for (const [f, amp, tau, ph] of modes) {
        const inc = (((f * fScale) / sr) * 4096) % 4096;
        let p = (ph * 4096) % 4096;
        let e = amp;
        const m = Math.exp(-1 / (tau * sr));
        for (let i = 0; i < len; i++) {
          d[i] += tbl[p | 0] * e;
          p += inc; if (p >= 4096) p -= 4096;
          e *= m;
        }
      }
      let lp = 0, hp = 0;
      for (let i = 0; i < len; i++) {
        const t = i / sr;
        const n = Math.random() * 2 - 1;
        lp += (n - lp) * 0.22;
        hp += (lp - hp) * 0.05;
        const env = Math.exp(-t / 0.004) + (t > 0.058 ? 0.34 * Math.exp(-(t - 0.058) / 0.003) : 0);
        d[i] = (d[i] * 0.62 + (lp - hp) * env * 0.9) * Math.min(1, t / 0.001);
      }
      let peak = 0.0001;
      for (let i = 0; i < len; i++) { const a = Math.abs(d[i]); if (a > peak) peak = a; }
      const sc = 0.9 / peak;
      const fade = Math.min(len, Math.floor(sr * 0.03));
      for (let i = 0; i < len; i++) d[i] *= sc;
      for (let i = 0; i < fade; i++) d[len - 1 - i] *= i / fade;
    }, false, RENDER_SR);
    this._playBuffer(buf, 0, 0.3, { pan: 0.06, send: 0.12 });
  }

  /** Info: two-note glass bell (additive inharmonic + FM strike) floating in the hall. */
  _info() {
    // S15j: hall sends trimmed from 0.50/0.55 to 0.28/0.32 — the random noise IR can occasionally
    // couple hard at 740/988 Hz and push the 2.2 s tail over the S15h "-35 dB" bloom ratio; the
    // dry bell is unchanged and the bloom (~-38 dB behind the strike) is still clearly audible.
    this._bell(739.99, { gain: 0.095, dur: 1.3, send: 0.28, pan: -0.14 });
    this._bell(987.77, { when: 0.09, gain: 0.085, dur: 1.6, send: 0.32, pan: 0.16 });
    this._tone({ freq: 369.99, dur: 0.4, type: 'sine', gain: 0.045, attack: 0.012, send: 0.16 });
  }

  /**
   * S15j warn: two warm modal-resonator chimes (E5 + soft G5) with mallet ticks, gentle mode
   * beating and a rounded sub swell — urgent sonar "bonk-bonk" without any saw/square edge.
   */
  _warn() {
    for (let i = 0; i < 2; i++) {
      const w = i * 0.2;
      const pan = i ? 0.12 : -0.12;
      this._modalTone(523.25, {
        when: w, gain: 0.13, dur: 0.42, modes: [[1, 1, 1], [2.0, 0.34, 0.55], [3.01, 0.16, 0.4], [4.12, 0.075, 0.28], [5.42, 0.035, 0.2]],
        attack: 0.004, mallet: 0.1, malletFreq: 3200, beat: 1.6, send: 0.28, pan,
      });
      this._tone({ freq: 784, dur: 0.24, type: 'sine', gain: 0.032, when: w + 0.008, attack: 0.012, hold: 0.08, send: 0.25, pan: -pan });
    }
    this._tone({ freq: 130.81, dur: 0.46, type: 'sine', gain: 0.085, attack: 0.012, slideTo: 96, send: 0.08 });
    this._noise({ dur: 0.35, gain: 0.018, freq: 2200, q: 0.8, type: 'bandpass', attack: 0.04, hold: 0.12, send: 0.22 });
  }

  /**
   * S15j critical: four urgent struck-metal alarm bars (A5/E5 alternating, hard mallet, bright
   * inharmonic modes + half-pitch body and sub drop) plus a short air riser — louder/brighter than
   * warn but with zero square/saw oscillators.
   */
  _critical() {
    for (let i = 0; i < 4; i++) {
      const f = i % 2 ? 659.25 : 880;
      const w = i * 0.145;
      const pan = i % 2 ? 0.16 : -0.16;
      this._modalTone(f, {
        when: w, gain: 0.125, dur: 0.32, modes: [[1, 1, 1], [2.76, 0.38, 0.55], [5.4, 0.2, 0.35], [8.93, 0.09, 0.22]],
        attack: 0.0025, mallet: 0.18, malletFreq: 5200, beat: 3.2, send: 0.22, pan,
      });
      this._modalTone(f * 0.5, {
        when: w, gain: 0.05, dur: 0.3, modes: [[1, 1, 1], [2.02, 0.3, 0.5], [3.05, 0.12, 0.35]],
        attack: 0.004, mallet: 0.06, malletFreq: 1800, beat: 1.2, send: 0.1, pan: -pan,
      });
      this._tone({ freq: 110, dur: 0.13, type: 'sine', gain: 0.065, when: w, attack: 0.004, slideTo: 76 });
    }
    this._noise({ dur: 0.5, gain: 0.016, freq: 3600, q: 0.9, type: 'bandpass', attack: 0.1, hold: 0.2, send: 0.2 });
  }

  /**
   * S15j air-raid siren: rendered additive electromechanical wail (three rise/fall cycles 470↔1040 Hz,
   * 0.86 s each) through a horn formant with rotor flutter and soft drive, plus sub rumble and air.
   */
  _siren() {
    if (this._playSample('siren', 0.35, { send: 0.2 })) return;
    const buf = this._sirenBuffer({
      seconds: 2.58, cycleDur: 0.86, f1: 470, f2: 1040, rise: 0.5, harmonics: 14, rolloff: 1.25,
      formant: [1050, 650], drive: 1.45, flutterRate: 5.6, flutterDepth: 0.045, attack: 0.04, release: 0.16, air: 0.05, wobble: 0.005,
    });
    this._playBuffer(buf, 0, 0.19, { send: 0.2 });
    this._tone({ freq: 98, dur: 2.6, type: 'sine', gain: 0.085, attack: 0.08, send: 0.1 });
    this._noise({ dur: 2.5, gain: 0.028, freq: 900, q: 0.8, type: 'bandpass', attack: 0.25, hold: 1.2, send: 0.3 });
  }

  /**
   * S15i cock-a-doodle-doo: formant voice calls — curved pitch arcs per syllable, three vocal-tract
   * formants, fast flutter, a soft chest octave and breath/beak noise. The long final "doo" falls
   * from 1180 Hz to 480 Hz like a real rooster instead of a linear saw slide.
   */
  _rooster(vol = 1, delay = 0) {
    const g = 0.13 * vol;
    const F = [[760, 0.17, 5.5], [1380, 0.095, 6.5], [2650, 0.045, 5.5]];
    const call = (points, dur, when, gain = g, pan = 0) => {
      this._voiceCall(points, { dur, gain, when: delay + when, formants: F, jitter: 0.016, flutter: { rate: 24, depth: 0.08 }, pan, send: 0.38, bus: 'amb' });
      this._tone({ freq: points[0][1] / 2, dur: dur * 0.8, type: 'triangle', gain: gain * 0.18, when: delay + when, slideTo: points[points.length - 1][1] / 2, attack: 0.02, filter: { type: 'lowpass', freq: 900, q: 0.7 }, send: 0.3, pan: -pan, bus: 'amb' });
      this._noise({ dur: 0.035, gain: gain * 0.28, freq: 2100, q: 1.1, type: 'bandpass', when: delay + when, attack: 0.003, send: 0.2, pan, bus: 'amb' });
    };
    call([[0, 600], [0.45, 760], [1, 640]], 0.14, 0, g, -0.04);
    call([[0, 640], [0.5, 760], [1, 690]], 0.11, 0.17, g, 0.04);
    call([[0, 680], [0.55, 880], [1, 790]], 0.18, 0.33, g * 1.02, -0.03);
    call([[0, 760], [0.5, 1000], [1, 880]], 0.24, 0.55, g, 0.03);
    call([[0, 840], [0.55, 1060], [1, 960]], 0.28, 0.83, g * 1.04, 0);
    call([[0, 980], [0.32, 1180], [0.68, 960], [1, 480]], 0.74, 1.16, g * 1.15, 0);
    this._noise({ dur: 0.5, gain: 0.015 * vol, freq: 1800, q: 1.2, when: delay + 1.2, send: 0.3, bus: 'amb' });
  }

  /** S15i hens: formant clucks with high vocal-tract resonances, curved pitch drops and beak ticks. */
  _chickens() {
    const F = [[1150, 0.18, 6], [2450, 0.1, 7], [3600, 0.05, 6]];
    const clucks = [
      [[[0, 1180], [0.35, 1320], [1, 900]], 0.07, 0.0, -0.25],
      [[[0, 1280], [0.3, 1420], [1, 980]], 0.06, 0.13, 0.2],
      [[[0, 1080], [0.4, 1240], [1, 800]], 0.08, 0.27, -0.12],
      [[[0, 1340], [0.3, 1480], [1, 1020]], 0.055, 0.36, 0.3],
      [[[0, 1200], [0.4, 1340], [1, 920]], 0.07, 0.52, -0.2],
      [[[0, 1500], [0.35, 1640], [1, 1180]], 0.06, 0.63, 0.1],
    ];
    for (const [points, dur, when, pan] of clucks) {
      this._voiceCall(points, { dur, gain: 0.22, when, formants: F, jitter: 0.02, flutter: { rate: 32, depth: 0.1 }, pan, send: 0.32, bus: 'amb' });
      this._noise({ dur: 0.018, gain: 0.03, freq: 3400, q: 1.5, when, attack: 0.002, send: 0.15, pan, bus: 'amb' });
    }
  }

  /**
   * S15j intrusion wail: three urgent rendered yelp cycles (470↔980 Hz, 0.96 s each) with a brighter
   * formant, faster attack and harder drive than the air-raid siren, plus sub thump and air.
   */
  _intrusionSiren() {
    if (this._playSample('intrusion-siren', 0.18, { send: 0.25 })) return;
    const buf = this._sirenBuffer({
      seconds: 2.88, cycleDur: 0.96, f1: 470, f2: 980, rise: 0.5, harmonics: 14, rolloff: 1.15,
      formant: [1350, 700], drive: 1.65, flutterRate: 6.4, flutterDepth: 0.055, attack: 0.018, release: 0.12, air: 0.045, wobble: 0.006,
    });
    this._playBuffer(buf, 0, 0.1, { send: 0.25 });
    for (let i = 0; i < 3; i++) {
      const w = i * 0.96;
      this._tone({ freq: 86, dur: 0.24, type: 'sine', gain: 0.075, when: w, attack: 0.01, slideTo: 58 });
      this._noise({ dur: 0.9, gain: 0.02, freq: 1400, q: 0.9, when: w, attack: 0.15, send: 0.25 });
    }
  }

  /**
   * S15j freezer alarm: two fast rendered cycles (760↔1120 Hz, 0.62 s each) through a bright glassy
   * formant with light drive, soft sine shimmer and low body — urgent but no saw/square edge.
   */
  _freezerSiren() {
    if (this._playSample('freezer-siren', 0.12, { send: 0.24 })) return;
    const buf = this._sirenBuffer({
      seconds: 1.24, cycleDur: 0.62, f1: 760, f2: 1120, rise: 0.47, harmonics: 10, rolloff: 1.5,
      formant: [2300, 900], drive: 1.15, flutterRate: 7.2, flutterDepth: 0.035, attack: 0.012, release: 0.08, air: 0.035, wobble: 0.003,
    });
    this._playBuffer(buf, 0, 0.078, { send: 0.24 });
    for (let i = 0; i < 2; i++) {
      const w = i * 0.62;
      this._tone({ freq: 1520, dur: 0.3, type: 'sine', gain: 0.028, when: w, attack: 0.004, slideTo: 1900, send: 0.35, pan: 0.18 });
      this._tone({ freq: 380, dur: 0.26, type: 'sine', gain: 0.05, when: w, attack: 0.006, slideTo: 300 });
    }
  }

  /** S15f/S15h storm gust: S18c renders one stereo swell (4.2 s) that rises left, crosses
   *  right and dies out. */
  _windGust(vol = 1) {
    if (!this._ctx()) return;
    // Real-page measurement (2026-12-24): the gust ran at RMS -12 dBFS (peak -1.5 dBFS) in heavy
    // rain — louder than distant thunder and ~7 dB above the heavy-rain mix. Trim per sky: storm
    // keeps a strong swell, heavy rain drops well under the rain bed, other skies (sound test) moderate.
    const sky = this.profile && this.profile.sky;
    const gustBase = sky === 'storm' ? 0.46 : sky === 'heavy' ? 0.29 : 0.36;
    const gustGain = gustBase * Math.max(0, Number(vol) || 0);
    if (this._playSample('wind-gust', gustGain, { send: 0.22, bus: 'amb' })) return;
    const spec = renderWindGust({ seed: (Math.random() * 0xffffffff) >>> 0 });
    this._playWeather(spec, gustGain, { send: 0.22, bus: 'amb' });
  }

  /** Rest: a warm detuned pad descending to a low C, with a breath of air and a hall tail. */
  _rest() {
    const pad = (f, when, dur, gain, attack, pan) => {
      this._tone({ freq: f, dur, type: 'sine', gain, when, attack, send: 0.5, pan });
      this._tone({ freq: f, dur: dur * 0.95, type: 'sine', gain: gain * 0.45, when, attack, detune: 7, send: 0.5, pan: -pan });
      this._tone({ freq: f * 2, dur: dur * 0.7, type: 'triangle', gain: gain * 0.14, when, attack, send: 0.45, pan: pan * 0.5 });
    };
    pad(392, 0, 1.2, 0.075, 0.2, -0.15);
    pad(329.63, 0.22, 1.1, 0.062, 0.2, 0.15);
    pad(261.63, 0.46, 1.4, 0.068, 0.24, -0.05);
    pad(196, 0.5, 1.6, 0.05, 0.28, 0.08);
    this._noise({ dur: 1.3, gain: 0.022, freq: 900, q: 0.6, when: 0.05, attack: 0.4, send: 0.3 });
  }

  /** Meditate: singing bowl (432 Hz + beat partial, 2.7×, 4.02×, 5.4×) with a long bloom + a light answer. */
  _meditate() {
    const strike = (f, when, gain, pan) => {
      const layers = [[1, 1, 2.6, 'sine'], [1.004, 0.55, 2.6, 'sine'], [2.71, 0.22, 1.5, 'sine'], [4.02, 0.1, 0.8, 'triangle'], [5.42, 0.045, 0.55, 'sine']];
      layers.forEach(([mult, amp, dur, type], i) => {
        this._tone({ freq: f * mult, dur, type, gain: gain * amp, when, attack: i === 0 ? 0.02 : 0.012, send: 0.6, pan: pan + (i % 2 ? 0.18 : -0.18) });
      });
      this._noise({ dur: 0.4, gain: 0.018, freq: 3200, q: 1.4, when, attack: 0.01, send: 0.4, pan });
    };
    strike(432, 0, 0.075, -0.08);
    strike(648, 1.25, 0.04, 0.12);
  }

  /**
   * S15h Study foley, ~1.15 s: leather cover creak + low thump → first page flip (three staggered
   * paper-flutter sweeps panning left→right) → second lighter flip (right→left) → pen tap and settle.
   */
  _study() {
    // Cover opening.
    this._tone({ freq: 132, dur: 0.14, type: 'sine', gain: 0.118, slideTo: 74, attack: 0.004, send: 0.18 });
    this._noise({ dur: 0.24, gain: 0.055, freq: 340, q: 3.6, type: 'bandpass', when: 0.01, sweepTo: 760, attack: 0.07, send: 0.2, pan: -0.1 });
    // First page flip: paper flutter left → right.
    this._noise({ dur: 0.34, gain: 0.1, freq: 1200, q: 0.5, type: 'bandpass', when: 0.08, sweepTo: 4600, attack: 0.12, send: 0.25, pan: -0.25 });
    this._noise({ dur: 0.22, gain: 0.072, freq: 2400, q: 0.7, type: 'bandpass', when: 0.2, sweepTo: 5600, attack: 0.06, send: 0.25, pan: 0.05 });
    this._noise({ dur: 0.18, gain: 0.05, freq: 3800, q: 0.8, type: 'bandpass', when: 0.3, sweepTo: 1900, attack: 0.04, send: 0.2, pan: 0.3 });
    // Second, lighter flip: right → left.
    this._noise({ dur: 0.3, gain: 0.07, freq: 3200, q: 0.6, type: 'bandpass', when: 0.5, sweepTo: 1000, attack: 0.1, send: 0.22, pan: 0.22 });
    this._noise({ dur: 0.2, gain: 0.042, freq: 1800, q: 0.7, type: 'bandpass', when: 0.64, sweepTo: 700, attack: 0.05, send: 0.2, pan: -0.05 });
    // Pen tap + page settle.
    this._tone({ freq: 1760, dur: 0.04, type: 'triangle', gain: 0.05, when: 0.86, attack: 0.002, send: 0.25, pan: -0.1 });
    this._noise({ dur: 0.16, gain: 0.035, freq: 5200, q: 1.0, when: 0.88, attack: 0.02, send: 0.2, pan: 0.1 });
    this._tone({ freq: 180, dur: 0.07, type: 'sine', gain: 0.055, slideTo: 110, when: 0.87, attack: 0.003 });
  }

  /** S18c thunder: complete rendered stereo events — near (crack + boom), roll (peals crossing
   *  the sky), distant (long dark rumble). Each call renders a fresh seed for natural variation. */
  _thunder(kind) {
    if (!this._ctx()) return;
    const k = kind === 'near' || kind === 'distant' || kind === 'roll' ? kind : 'roll';
    // Headroom (measured 2026-12-24): storm thunder peaks touched -0.6 dBFS on the bus; trimmed ~2.5 dB.
    const cfg = k === 'near' ? { gain: 0.5, send: 0.36 } : k === 'distant' ? { gain: 0.32, send: 0.5 } : { gain: 0.42, send: 0.42 };
    if (this._playSample(`thunder-${k}`, cfg.gain, { send: cfg.send, bus: 'amb' })) return;
    const spec = renderThunder(k, { seed: (Math.random() * 0xffffffff) >>> 0 });
    this._playWeather(spec, cfg.gain, { send: cfg.send, bus: 'amb' });
  }

  /** Short band-passed droplets for rain texture. */
  _droplets(count, when, span, gain = 0.03) {
    for (let i = 0; i < count; i++) {
      const w = when + Math.random() * span;
      const f = 2200 + Math.random() * 3200;
      this._noise({ dur: 0.018 + Math.random() * 0.014, gain: gain * (0.6 + Math.random() * 0.8), freq: f, q: 2.2, when: w, attack: 0.002, send: 0.2, pan: (Math.random() - 0.5) * 0.8 });
    }
  }

  /** S18c rain one-shots: complete rendered stereo swells — light / heavy / storm (storm adds a
   *  sweeping squall band and more low roof body). */
  _rain(kind) {
    if (!this._ctx()) return;
    const k = kind === 'light' || kind === 'storm' ? kind : 'heavy';
    // S24: short onset accent only — the rain bed's slow ramp (light -> heavy) carries the rain,
    // so the start swell must not drown the first seconds and leave the bed feeling silent after.
    const cfg = k === 'light' ? { gain: 0.2, send: 0.14 } : k === 'storm' ? { gain: 0.28, send: 0.16 } : { gain: 0.24, send: 0.14 };
    if (this._playSample(`rain-${k}`, cfg.gain, { send: cfg.send, bus: 'amb' })) return;
    const spec = renderRainOneShot(k, { seed: (Math.random() * 0xffffffff) >>> 0 });
    this._playWeather(spec, cfg.gain, { send: cfg.send, bus: 'amb' });
  }

  /** Job done: warm two-note marimba/bell with a soft sub. */
  _jobDone() {
    this._bell(659.25, { gain: 0.075, dur: 0.95, send: 0.42, pan: -0.12 });
    this._bell(987.77, { when: 0.095, gain: 0.08, dur: 1.25, send: 0.45, pan: 0.14 });
    this._tone({ freq: 329.63, dur: 0.3, type: 'sine', gain: 0.045, attack: 0.008, send: 0.15 });
  }

  /** S17e: AI forecast report — airy four-note rise with a soft wind sweep. */
  _aiForecast() {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      this._bell(f, { when: i * 0.085, gain: i === 3 ? 0.07 : 0.055, dur: i === 3 ? 1.3 : 0.9, send: 0.5, pan: -0.24 + i * 0.16 });
    });
    this._noise({ dur: 0.9, gain: 0.022, freq: 2400, q: 0.7, type: 'bandpass', when: 0.02, attack: 0.18, send: 0.4 });
    this._tone({ freq: 261.63, dur: 0.8, type: 'sine', gain: 0.045, attack: 0.05, send: 0.25 });
  }

  /** S17e: AI diagnose report — scanning pulse and soft tick pair. */
  _aiDiagnose() {
    this._tone({ freq: 440, dur: 0.16, type: 'sine', gain: 0.055, attack: 0.006, send: 0.3, pan: -0.1 });
    this._tone({ freq: 554.37, dur: 0.18, type: 'triangle', gain: 0.05, when: 0.13, attack: 0.006, send: 0.3, pan: 0.12 });
    this._bell(880, { when: 0.27, gain: 0.06, dur: 1.0, send: 0.45, pan: 0.05 });
    this._noise({ dur: 0.5, gain: 0.016, freq: 3200, q: 1.4, type: 'bandpass', when: 0.05, attack: 0.08, send: 0.3 });
  }

  /** S17e: AI rule suggestion — relay click then an ascending plucked triad. */
  _aiRuleSuggest() {
    this._relay();
    [587.33, 739.99, 880].forEach((f, i) => {
      this._pluck(f, { gain: 0.05, dur: 0.3, cutoff: 3800, cutoffTo: 900, q: 1.1, send: 0.4, when: 0.05 + i * 0.1, pan: -0.18 + i * 0.18 });
    });
    this._bell(1174.66, { when: 0.36, gain: 0.055, dur: 1.1, send: 0.5, pan: 0.1 });
    this._tone({ freq: 146.83, dur: 0.45, type: 'sine', gain: 0.045, when: 0.05, attack: 0.02, send: 0.15 });
  }

  /** S17e: AI audit report — low thud, settling ticks and a soft closing bell. */
  _aiAudit() {
    this._tone({ freq: 98, dur: 0.32, type: 'sine', gain: 0.06, attack: 0.006, slideTo: 74, send: 0.15 });
    this._tone({ freq: 659.25, dur: 0.12, type: 'triangle', gain: 0.045, when: 0.08, attack: 0.004, send: 0.3, pan: -0.14 });
    this._tone({ freq: 554.37, dur: 0.12, type: 'triangle', gain: 0.045, when: 0.2, attack: 0.004, send: 0.3 });
    this._bell(440, { when: 0.32, gain: 0.06, dur: 1.1, send: 0.45, pan: 0.12 });
    this._noise({ dur: 0.35, gain: 0.014, freq: 1600, q: 0.9, type: 'lowpass', when: 0.02, attack: 0.03, send: 0.25 });
  }

  /** S17f: AI power plan — two warm chimes and a rising hum, like a breaker settling. */
  _aiPowerPlan() {
    this._tone({ freq: 146.83, dur: 0.5, type: 'sine', gain: 0.055, attack: 0.03, slideTo: 220, send: 0.2 });
    this._bell(587.33, { when: 0.06, gain: 0.055, dur: 1.0, send: 0.45, pan: -0.18 });
    this._bell(739.99, { when: 0.2, gain: 0.06, dur: 1.05, send: 0.45, pan: 0.18 });
    this._pluck(293.66, { gain: 0.045, dur: 0.3, cutoff: 2600, cutoffTo: 800, q: 1.0, send: 0.35, when: 0.04 });
  }

  /** S17f: AI food & runway — soft box thump, two low plucks and a clean closing bell. */
  _aiRation() {
    this._tone({ freq: 110, dur: 0.28, type: 'sine', gain: 0.06, attack: 0.006, slideTo: 82, send: 0.12 });
    this._pluck(392, { gain: 0.05, dur: 0.28, cutoff: 3000, cutoffTo: 900, q: 1.0, send: 0.35, when: 0.08, pan: -0.12 });
    this._pluck(493.88, { gain: 0.05, dur: 0.28, cutoff: 3200, cutoffTo: 900, q: 1.0, send: 0.35, when: 0.18, pan: 0.12 });
    this._bell(659.25, { when: 0.32, gain: 0.055, dur: 1.1, send: 0.45 });
  }

  /** S17f: AI crop sweep — quick scanning ticks, then a light confirming bell. */
  _aiPestScan() {
    [0, 0.09, 0.18, 0.27].forEach((w, i) => {
      this._tone({ freq: 740 + i * 60, dur: 0.07, type: 'triangle', gain: 0.04, when: w, attack: 0.003, send: 0.28, pan: -0.2 + i * 0.13 });
    });
    this._noise({ dur: 0.55, gain: 0.014, freq: 4200, q: 1.8, type: 'bandpass', when: 0.02, attack: 0.1, send: 0.3 });
    this._bell(987.77, { when: 0.38, gain: 0.058, dur: 1.05, send: 0.48, pan: 0.08 });
  }

  /** S17f: AI gate digest — gate latch, two calm notes and a low closing tone. */
  _aiGateDigest() {
    this._relay();
    this._tone({ freq: 329.63, dur: 0.24, type: 'triangle', gain: 0.05, when: 0.08, attack: 0.006, send: 0.3, pan: -0.14 });
    this._tone({ freq: 440, dur: 0.26, type: 'triangle', gain: 0.05, when: 0.2, attack: 0.006, send: 0.3, pan: 0.14 });
    this._bell(523.25, { when: 0.34, gain: 0.06, dur: 1.15, send: 0.48 });
    this._tone({ freq: 130.81, dur: 0.45, type: 'sine', gain: 0.045, when: 0.06, attack: 0.03, send: 0.15 });
  }

  /** Backup arpeggio: four ascending FM/additive bells spread across the stereo field + pad. */
  _backupArpeggio() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, i) => {
      const pan = -0.3 + i * 0.2;
      this._bell(f, { when: i * 0.075, gain: 0.045, dur: 1.05, send: 0.5, pan });
      this._fm({ freq: f * 2, ratio: 2.0, index: 0.9, dur: 0.32, gain: 0.026, when: i * 0.075, attack: 0.003, send: 0.4, pan: -pan });
    });
    this._tone({ freq: 261.63, dur: 1.2, type: 'sine', gain: 0.05, attack: 0.12, send: 0.3 });
    this._tone({ freq: 392, dur: 1.1, type: 'triangle', gain: 0.028, when: 0.05, attack: 0.14, send: 0.3 });
  }

  /** Level up: five rising bells with a sub swell and a shimmer sparkle. */
  _levelup() {
    const notes = [440, 554.37, 659.25, 880, 1108.73];
    notes.forEach((f, i) => {
      const last = i === notes.length - 1;
      this._bell(f, { when: i * 0.07, gain: last ? 0.058 : 0.043, dur: last ? 1.45 : 0.95, send: 0.52, pan: -0.28 + i * 0.14 });
    });
    this._tone({ freq: 110, dur: 0.6, type: 'sine', gain: 0.06, attack: 0.04, send: 0.1 });
    this._noise({ dur: 0.65, gain: 0.026, freq: 6200, q: 1.1, type: 'bandpass', when: 0.22, attack: 0.12, send: 0.5 });
  }

  /** Fanfare: plucked brass triad, a timpani-like sub hit, bells on top and a sparkle tail. */
  _fanfare() {
    const chord = [523.25, 659.25, 783.99, 1046.5];
    chord.forEach((f, i) => {
      const pan = -0.22 + i * 0.15;
      this._pluck(f, { gain: 0.06, dur: 0.36, cutoff: 4200, cutoffTo: 900, q: 1.2, send: 0.42, pan });
      this._tone({ freq: f, dur: 0.34, type: 'triangle', gain: 0.04, when: i * 0.105, attack: 0.012, hold: 0.16, send: 0.4, pan });
    });
    this._bell(1318.51, { when: 0.42, gain: 0.068, dur: 1.6, send: 0.6, pan: 0.18 });
    this._bell(1567.98, { when: 0.5, gain: 0.038, dur: 1.4, send: 0.6, pan: -0.2 });
    this._tone({ freq: 130.81, dur: 0.9, type: 'sine', gain: 0.06, when: 0.03, attack: 0.03, slideTo: 98, send: 0.12 });
    this._tone({ freq: 261.63, dur: 1.0, type: 'sine', gain: 0.05, when: 0.1, attack: 0.04, send: 0.3 });
    this._noise({ dur: 0.6, gain: 0.028, freq: 5600, q: 1.1, type: 'bandpass', when: 0.44, attack: 0.1, send: 0.55 });
  }

  /** Countdown: two soft sonar pips (sine + octave triangle) with a hall tail. */
  _countdown() {
    for (let i = 0; i < 2; i++) {
      const w = i * 0.13;
      const pan = i ? 0.1 : -0.1;
      this._tone({ freq: 920, dur: 0.085, type: 'sine', gain: 0.085, when: w, attack: 0.003, send: 0.4, pan });
      this._tone({ freq: 1840, dur: 0.06, type: 'triangle', gain: 0.035, when: w, attack: 0.003, send: 0.4, pan: -pan });
      this._tone({ freq: 460, dur: 0.11, type: 'sine', gain: 0.05, when: w, attack: 0.004, send: 0.15 });
    }
  }

  /** Boot: rising power-up sweep into two bells (E5 → B5) with a breath of air and a hall tail. */
  _boot() {
    this._tone({ freq: 180, dur: 0.46, type: 'sine', gain: 0.07, slideTo: 440, attack: 0.06, send: 0.35, pan: -0.08 });
    this._tone({ freq: 220, dur: 0.46, type: 'triangle', gain: 0.035, slideTo: 520, attack: 0.08, send: 0.35, pan: 0.1 });
    this._bell(659.25, { when: 0.28, gain: 0.07, dur: 1.4, send: 0.55, pan: -0.12 });
    this._bell(987.77, { when: 0.42, gain: 0.065, dur: 1.6, send: 0.58, pan: 0.14 });
    this._noise({ dur: 0.9, gain: 0.02, freq: 4200, q: 1.0, type: 'bandpass', when: 0.1, attack: 0.3, send: 0.5 });
  }

  /** S22 decision cue (thermal_spike): rising heat ping — two high glassy pings + shimmer noise. */
  _heatPing() {
    this._tone({ freq: 1320, dur: 0.22, type: 'sine', gain: 0.075, attack: 0.004, send: 0.3, pan: -0.1 });
    this._tone({ freq: 1760, dur: 0.3, type: 'sine', gain: 0.065, when: 0.11, attack: 0.004, send: 0.34, pan: 0.12 });
    this._tone({ freq: 660, dur: 0.34, type: 'triangle', gain: 0.03, slideTo: 990, attack: 0.05, send: 0.2 });
    this._noise({ dur: 0.42, gain: 0.018, freq: 5200, q: 1.4, type: 'bandpass', attack: 0.12, hold: 0.16, send: 0.24 });
  }

  /** S22 decision cue (sensor_drift): three dry calibration beeps from a field probe. */
  _sensorBeep() {
    for (let i = 0; i < 3; i++) {
      const w = i * 0.115;
      const pan = i % 2 ? 0.14 : -0.14;
      this._tone({ freq: i === 2 ? 1480 : 1240, dur: 0.06, type: 'triangle', gain: 0.07, when: w, attack: 0.002, hold: 0.02, send: 0.16, pan });
      this._tone({ freq: i === 2 ? 2960 : 2480, dur: 0.04, type: 'sine', gain: 0.02, when: w, attack: 0.002, send: 0.14, pan: -pan });
    }
    this._noise({ dur: 0.08, gain: 0.016, freq: 3400, q: 3.0, type: 'bandpass', when: 0.26, attack: 0.002, send: 0.12 });
  }

  /** S22 decision cue (service_crash): power-down slide + data burst cutting out. */
  _serverDown() {
    this._tone({ freq: 520, dur: 0.46, type: 'sawtooth', gain: 0.045, slideTo: 92, attack: 0.004, send: 0.18, pan: -0.08 });
    this._tone({ freq: 260, dur: 0.5, type: 'triangle', gain: 0.06, slideTo: 58, attack: 0.006, when: 0.02, send: 0.16, pan: 0.1 });
    this._noise({ dur: 0.16, gain: 0.05, freq: 1900, q: 1.2, type: 'bandpass', attack: 0.002, send: 0.14 });
    this._noise({ dur: 0.2, gain: 0.022, freq: 420, q: 0.8, type: 'lowpass', when: 0.34, attack: 0.01, send: 0.12 });
  }

  /** S22 decision cue (blight_outbreak): wobbly low alert chime with a dry spore hiss. */
  _blightAlert() {
    this._bell(392, { gain: 0.07, dur: 1.1, send: 0.24, pan: -0.12 });
    this._bell(369.99, { when: 0.16, gain: 0.06, dur: 1.3, send: 0.26, pan: 0.12 });
    this._tone({ freq: 196, dur: 0.42, type: 'triangle', gain: 0.05, attack: 0.02, send: 0.16, detune: 14, when: 0.03 });
    this._noise({ dur: 0.46, gain: 0.016, freq: 2600, q: 0.9, type: 'bandpass', attack: 0.1, hold: 0.14, send: 0.2 });
  }

  /** S22 decision cue (gate_dog): two short low barks from beyond the gate. */
  _dogBark() {
    for (let i = 0; i < 2; i++) {
      const w = i * 0.19 + (i ? 0.02 : 0);
      this._tone({ freq: 150, dur: 0.1, type: 'sawtooth', gain: 0.075, slideTo: 96, when: w, attack: 0.006, hold: 0.02, send: 0.2, pan: i ? 0.16 : -0.1 });
      this._tone({ freq: 300, dur: 0.08, type: 'triangle', gain: 0.04, slideTo: 180, when: w, attack: 0.004, send: 0.16 });
      this._noise({ dur: 0.07, gain: 0.045, freq: 760, q: 1.4, type: 'bandpass', when: w, attack: 0.003, send: 0.14 });
    }
    this._noise({ dur: 0.3, gain: 0.012, freq: 320, q: 0.7, type: 'lowpass', when: 0.34, attack: 0.05, send: 0.1 });
  }

  /** S22 decision cue (parcel_drop): a box set down on the ground — soft thud + tape rustle. */
  _parcelThud() {
    this._tone({ freq: 98, dur: 0.2, type: 'sine', gain: 0.12, slideTo: 48, attack: 0.004, send: 0.12 });
    this._tone({ freq: 180, dur: 0.12, type: 'triangle', gain: 0.045, slideTo: 90, when: 0.004, attack: 0.003, send: 0.1 });
    this._noise({ dur: 0.09, gain: 0.04, freq: 220, q: 0.8, type: 'lowpass', attack: 0.002, send: 0.1 });
    this._noise({ dur: 0.16, gain: 0.02, freq: 3000, q: 1.2, type: 'bandpass', when: 0.12, attack: 0.02, send: 0.12 });
  }

  /** S22 decision cue (inverter_fan): dry bearing rattle over a low fan hum. */
  _fanRattle() {
    for (let i = 0; i < 9; i++) {
      const w = 0.03 + i * 0.052 + (i % 3) * 0.006;
      this._noise({ dur: 0.022, gain: 0.04 + (i % 2) * 0.012, freq: 2100 + (i % 3) * 520, q: 2.8, type: 'bandpass', when: w, attack: 0.001, send: 0.1, pan: i % 2 ? 0.1 : -0.1 });
    }
    this._tone({ freq: 112, dur: 0.56, type: 'triangle', gain: 0.04, attack: 0.06, send: 0.1, detune: 10 });
    this._noise({ dur: 0.5, gain: 0.016, freq: 640, q: 0.7, type: 'bandpass', attack: 0.12, hold: 0.2, send: 0.1 });
  }

  /** S22 decision cue (radio_call): squelch burst, static sweep and a broken two-tone carrier. */
  _radioStatic() {
    this._noise({ dur: 0.1, gain: 0.06, freq: 2400, q: 1.2, type: 'bandpass', attack: 0.002, send: 0.14 });
    this._noise({ dur: 0.42, gain: 0.045, freq: 1400, q: 0.9, type: 'bandpass', sweepTo: 3400, when: 0.1, attack: 0.02, hold: 0.22, send: 0.16, pan: 0.08 });
    this._tone({ freq: 780, dur: 0.16, type: 'triangle', gain: 0.04, when: 0.16, attack: 0.004, send: 0.16, pan: -0.12 });
    this._tone({ freq: 620, dur: 0.14, type: 'triangle', gain: 0.035, when: 0.31, attack: 0.004, slideTo: 500, send: 0.16, pan: -0.12 });
    this._noise({ dur: 0.08, gain: 0.045, freq: 1900, q: 1.4, type: 'bandpass', when: 0.58, attack: 0.002, send: 0.12 });
  }

  /**
   * S16b: wooden knocks on the front door — four humanised raps on a hollow panel.
   * S71: `wet` = rain / storm at the door — the soaked panel swallows the bright partials, the
   * raps decay slower and the whole hit sits ~3 dB lower (a softer knock in the rain).
   */
  _knock(wet = false) {
    const ctx = this.ctx;
    if (!ctx) return;
    const fScale = this._sfx.freqScale || 1;
    const hits = 4;
    const base = [
      [92, 0.85, 0.075, 0.3], [176, 0.65, 0.048, 1.1], [312, 0.42, 0.03, 2.2],
      [548, 0.28, 0.018, 0.7], [980, 0.16, 0.011, 1.9], [1860, 0.08, 0.006, 2.8],
    ];
    const buf = this._makeBuffer(1.45, (data, sr, len) => {
      const d = data[0];
      const tbl = sineTable();
      for (let k = 0; k < hits; k++) {
        const t0 = 0.02 + k * 0.238 + (k === 2 ? 0.035 : 0) + (k % 2) * 0.012;
        const i0 = Math.floor(t0 * sr);
        if (i0 >= len) continue;
        const amp = k === hits - 1 ? 0.82 : 0.92 + (k % 2) * 0.1;
        const pitch = 1 + ((k % 3) - 1) * 0.04;
        const win = Math.min(len - i0, Math.floor(sr * 0.42));
        for (const [f, a, tau, ph] of base) {
          const inc = (((f * pitch * fScale) / sr) * 4096) % 4096;
          let p = (ph * 4096) % 4096;
          const dampA = a * (wet ? (f >= 500 ? 0.35 : 0.8) : 1);
          let e = dampA * amp;
          const m = Math.exp(-1 / (tau * (wet ? 1.25 : 1) * sr));
          for (let i = 0; i < win; i++) {
            d[i0 + i] += tbl[p | 0] * e;
            p += inc; if (p >= 4096) p -= 4096;
            e *= m;
          }
        }
        let lp = 0, hp = 0;
        for (let i = 0; i < win; i++) {
          const t = i / sr;
          const n = Math.random() * 2 - 1;
          lp += (n - lp) * 0.3;
          hp += (lp - hp) * 0.06;
          const burst = (lp - hp) * Math.exp(-t / 0.0045) * 1.15 * (wet ? 0.5 : 1);
          d[i0 + i] += burst * amp * Math.min(1, t / 0.0007);
        }
      }
      let peak = 0.0001;
      for (let i = 0; i < len; i++) { const a = Math.abs(d[i]); if (a > peak) peak = a; }
      const sc = 0.9 / peak;
      for (let i = 0; i < len; i++) d[i] *= sc;
    }, false, RENDER_SR);
    this._playBuffer(buf, 0, wet ? 0.25 : 0.34, { pan: -0.08, send: wet ? 0.1 : 0.16 });
  }

  /** S16b: one water drip from the leaking pipe — a rising plink, a smaller second bubble and a tiny splash. */
  _drip() {
    const ctx = this.ctx;
    if (!ctx) return;
    const buf = this._makeBuffer(0.42, (data, sr, len) => {
      const d = data[0];
      let p = 0;
      for (let i = 0; i < len; i++) {
        const t = i / sr;
        const f = 760 + 1450 * Math.min(1, t / 0.035);
        p += (f / sr) * 4096; if (p >= 4096) p -= 4096;
        const env = Math.exp(-t / 0.04) * Math.min(1, t / 0.0015);
        d[i] += Math.sin((p / 4096) * Math.PI * 2) * env;
        const t2 = t - 0.075;
        if (t2 > 0) d[i] += Math.sin(2 * Math.PI * (1250 + 600 * Math.min(1, t2 / 0.02)) * t2) * Math.exp(-t2 / 0.022) * 0.35;
        d[i] += (Math.random() * 2 - 1) * Math.exp(-t / 0.012) * 0.18;
      }
      let peak = 0.0001;
      for (let i = 0; i < len; i++) { const a = Math.abs(d[i]); if (a > peak) peak = a; }
      const sc = 0.9 / peak;
      for (let i = 0; i < len; i++) d[i] *= sc;
    }, false, RENDER_SR);
    this._playBuffer(buf, 0, 0.14, { pan: 0.2, send: 0.28, rate: 0.92 + Math.random() * 0.16 });
  }

  /** S16b: closing a stiff brass gate valve — squeak sweep, band-passed hiss and a pipe thunk. */
  _valve() {
    this._tone({ freq: 640, dur: 0.28, type: 'triangle', gain: 0.05, slideTo: 390, attack: 0.03, send: 0.18, detune: 12 });
    this._tone({ freq: 655, dur: 0.24, type: 'triangle', gain: 0.03, slideTo: 402, attack: 0.04, send: 0.16, when: 0.012, detune: -10 });
    this._noise({ dur: 0.26, gain: 0.028, freq: 2100, q: 5.5, type: 'bandpass', sweepTo: 1300, attack: 0.03, send: 0.16 });
    this._tone({ freq: 118, dur: 0.16, type: 'sine', gain: 0.075, slideTo: 76, when: 0.24, attack: 0.004, send: 0.12 });
    this._noise({ dur: 0.32, gain: 0.018, freq: 3200, q: 0.8, type: 'highpass', when: 0.26, attack: 0.05, send: 0.12 });
  }

  /** S16b: a ratchet turning five fast clicks, then the soft seat of a clamp. */
  _wrench() {
    for (let k = 0; k < 5; k++) {
      const w = k * 0.085;
      this._noise({ dur: 0.03, gain: 0.05, freq: 2600 + (k % 2) * 900, q: 2.4, type: 'bandpass', when: w, attack: 0.002, send: 0.12, pan: -0.1 });
      this._tone({ freq: 1850 + (k % 3) * 240, dur: 0.03, type: 'triangle', gain: 0.022, when: w, attack: 0.002, send: 0.1, pan: -0.1 });
    }
    this._tone({ freq: 150, dur: 0.16, type: 'sine', gain: 0.08, slideTo: 92, when: 0.5, attack: 0.004, send: 0.12 });
    this._noise({ dur: 0.08, gain: 0.042, freq: 700, q: 1.2, type: 'bandpass', when: 0.5, attack: 0.002, send: 0.12 });
  }

  /** S16b: leak fixed — a warm two-note confirm (F4 → C5) with a soft bed and hall tail. */
  _repairDone() {
    this._bell(392, { gain: 0.06, dur: 0.9, send: 0.4, pan: -0.1 });
    this._bell(523.25, { when: 0.11, gain: 0.06, dur: 1.2, send: 0.45, pan: 0.12 });
    this._tone({ freq: 261.63, dur: 0.5, type: 'sine', gain: 0.045, attack: 0.03, send: 0.2 });
    this._noise({ dur: 0.5, gain: 0.018, freq: 4200, q: 1.2, type: 'bandpass', when: 0.05, attack: 0.12, send: 0.4 });
  }

  /** S16c: somebody walks up to the farm gate — two soft pings, a gravel footstep and a radio blip. */
  _visitorArrive() {
    this._bell(392, { gain: 0.055, dur: 0.85, send: 0.42, pan: -0.14 });
    this._bell(587.33, { when: 0.14, gain: 0.05, dur: 1.0, send: 0.46, pan: 0.12 });
    this._tone({ freq: 150, dur: 0.12, type: 'sine', gain: 0.06, slideTo: 92, attack: 0.004, send: 0.1, pan: -0.05 });
    this._tone({ freq: 138, dur: 0.1, type: 'sine', gain: 0.045, slideTo: 86, when: 0.2, attack: 0.004, send: 0.1, pan: 0.06 });
    this._noise({ dur: 0.09, gain: 0.022, freq: 520, q: 1.1, type: 'bandpass', when: 0.02, attack: 0.004, send: 0.12 });
    this._tone({ freq: 1480, dur: 0.06, type: 'triangle', gain: 0.022, when: 0.3, attack: 0.003, send: 0.22, pan: 0.1 });
  }

  /** S16c: tape-start of the arrival clip — mechanical click, short static sweep and a low archive hum. */
  _visitorClip() {
    this._noise({ dur: 0.03, gain: 0.05, freq: 2800, q: 2.2, type: 'bandpass', attack: 0.001, send: 0.1 });
    this._tone({ freq: 220, dur: 0.24, type: 'sine', gain: 0.035, slideTo: 260, when: 0.03, attack: 0.02, send: 0.15 });
    this._noise({ dur: 0.24, gain: 0.03, freq: 1200, q: 0.9, type: 'bandpass', sweepTo: 3200, when: 0.04, attack: 0.02, send: 0.18 });
    this._tone({ freq: 110, dur: 0.3, type: 'triangle', gain: 0.02, when: 0.05, attack: 0.03, send: 0.1 });
  }

  /** S16c: a kind visitor's gift — warm rising three-note bell (C5 → E5 → G5) with a soft breath. */
  _visitorGift() {
    this._bell(523.25, { gain: 0.055, dur: 0.9, send: 0.42, pan: -0.12 });
    this._bell(659.25, { when: 0.11, gain: 0.055, dur: 1.0, send: 0.45, pan: 0.02 });
    this._bell(783.99, { when: 0.22, gain: 0.06, dur: 1.25, send: 0.5, pan: 0.14 });
    this._tone({ freq: 261.63, dur: 0.55, type: 'sine', gain: 0.035, attack: 0.04, send: 0.2 });
    this._noise({ dur: 0.5, gain: 0.014, freq: 4600, q: 1.1, type: 'bandpass', when: 0.08, attack: 0.14, send: 0.42 });
  }

  /** S16c: robbed by a hostile visitor — low thud, rattle burst and a falling dark slide. */
  _visitorRob() {
    this._tone({ freq: 118, dur: 0.34, type: 'sine', gain: 0.11, slideTo: 48, attack: 0.004, send: 0.2 });
    this._noise({ dur: 0.16, gain: 0.07, freq: 900, q: 1.0, type: 'bandpass', when: 0.02, attack: 0.003, send: 0.16 });
    this._noise({ dur: 0.22, gain: 0.04, freq: 2600, q: 3.0, type: 'bandpass', sweepTo: 900, when: 0.1, attack: 0.004, send: 0.14, pan: 0.15 });
    this._tone({ freq: 440, dur: 0.42, type: 'triangle', gain: 0.05, slideTo: 196, when: 0.14, attack: 0.01, send: 0.24, detune: 14 });
    this._tone({ freq: 327, dur: 0.5, type: 'triangle', gain: 0.035, slideTo: 146, when: 0.16, attack: 0.02, send: 0.24, detune: -12 });
  }

  /** S16c: the gate latch — a metal click-clack and a short wooden creak as the gate settles. */
  _gateLatch() {
    this._noise({ dur: 0.035, gain: 0.055, freq: 3100, q: 3.2, type: 'bandpass', attack: 0.001, send: 0.12 });
    this._tone({ freq: 920, dur: 0.05, type: 'triangle', gain: 0.03, slideTo: 640, attack: 0.002, send: 0.12 });
    this._noise({ dur: 0.04, gain: 0.045, freq: 2100, q: 3.0, type: 'bandpass', when: 0.085, attack: 0.001, send: 0.12 });
    this._tone({ freq: 230, dur: 0.26, type: 'triangle', gain: 0.03, slideTo: 186, when: 0.13, attack: 0.03, send: 0.14, detune: 9 });
    this._tone({ freq: 168, dur: 0.1, type: 'sine', gain: 0.055, slideTo: 104, when: 0.26, attack: 0.004, send: 0.1 });
  }

  /** S17b: watering a bed — a ~1 s water pour: filtered hiss stream, droplet grains and a bubbling tail. */
  _pour() {
    this._noise({ dur: 1.05, gain: 0.115, freq: 900, q: 0.9, type: 'bandpass', sweepTo: 520, attack: 0.06, hold: 0.62, send: 0.14, pan: -0.08 });
    this._noise({ dur: 0.95, gain: 0.06, freq: 2600, q: 0.7, type: 'bandpass', when: 0.04, attack: 0.08, hold: 0.55, send: 0.12, pan: 0.14 });
    this._droplets(10, 0.05, 0.78, 0.045);
    for (let i = 0; i < 4; i++) {
      const w = 0.55 + i * 0.12;
      const f = 320 + Math.random() * 160;
      this._noise({ dur: 0.09, gain: 0.03, freq: f, q: 4.5, type: 'bandpass', when: w, sweepTo: f * 1.9, attack: 0.012, send: 0.16, pan: (Math.random() - 0.5) * 0.5 });
    }
  }

  /** Play a named sound. No-op while muted (never creates the AudioContext when muted). */
  play(name, opts = {}) {
    // S15b: remember every requested cue (even when muted / not yet unlocked) for QA + debugging.
    this.history.push({ name, at: Math.round(this._now()) });
    if (this.history.length > HISTORY_MAX) this.history.shift();
    if (this.muted || !this.unlocked) return;
    const ctx = this._ctx();
    if (!ctx) return;
    if (ctx.state === 'suspended' || ctx.state === 'interrupted') this._resumeContext(ctx);
    this._sfx = moodSfx(name, this.profile);
    // S72: optional stereo pan bias for this cue only (e.g. a CAM-01 event's screen position).
    this._playPan = Math.max(-1, Math.min(1, Number(opts && opts.pan) || 0));
    try {
      switch (name) {
        case 'click':
          this._click();
          break;
        case 'relay':
          this._relay();
          break;
        case 'relayClunk':
          this._relayClunk();
          break;
        case 'powerDown':
          this._powerDownCue();
          break;
        case 'info':
          this._info();
          break;
        case 'warn':
          this._warn();
          break;
        case 'critical':
          this._critical();
          break;
        case 'siren':
          this._siren();
          break;
        case 'intrusionSiren':
          this._intrusionSiren();
          break;
        case 'freezerSiren':
          this._freezerSiren();
          break;
        case 'windGust':
          this._windGust();
          break;
        case 'rain':
        case 'rainHeavy':
          this._rain('heavy');
          break;
        case 'rainLight':
          this._rain('light');
          break;
        case 'rainStorm':
          this._rain('storm');
          break;
        case 'thunder':
          this._thunder(['distant', 'near', 'roll'][Math.floor(Math.random() * 3)]);
          break;
        case 'thunderDistant':
          this._thunder('distant');
          break;
        case 'thunderNear':
          this._thunder('near');
          break;
        case 'thunderRoll':
          this._thunder('roll');
          break;
        case 'rooster':
          this._rooster(1, 0);
          break;
        case 'roosterFar':
          this._rooster(0.55, 0.25);
          break;
        case 'chickens':
          this._chickens();
          break;
        case 'birdChirp':
          this._birdCall('chirp');
          break;
        case 'birdWhistle':
          this._birdCall('whistle');
          break;
        case 'birdTrill':
          this._birdCall('trill');
          break;
        case 'owl':
          this._birdCall('owl');
          break;
        case 'rest':
          this._rest();
          break;
        case 'meditate':
          this._meditate();
          break;
        case 'study':
          this._study();
          break;
        case 'backup':
        case 'backupArpeggio':
          this._backupArpeggio();
          break;
        case 'levelup':
          this._levelup();
          break;
        case 'jobDone':
          this._jobDone();
          break;
        case 'aiForecast':
          this._aiForecast();
          break;
        case 'aiDiagnose':
          this._aiDiagnose();
          break;
        case 'aiRuleSuggest':
          this._aiRuleSuggest();
          break;
        case 'aiAudit':
          this._aiAudit();
          break;
        case 'aiPowerPlan':
          this._aiPowerPlan();
          break;
        case 'aiRation':
          this._aiRation();
          break;
        case 'aiPestScan':
          this._aiPestScan();
          break;
        case 'aiGateDigest':
          this._aiGateDigest();
          break;
        case 'fanfare':
          this._fanfare();
          break;
        case 'countdown':
          this._countdown();
          break;
        case 'boot':
          this._boot();
          break;
        case 'knock':
          this._knock();
          break;
        case 'knockWet':
          this._knock(true);
          break;
        case 'drip':
          this._drip();
          break;
        case 'valve':
          this._valve();
          break;
        case 'wrench':
          this._wrench();
          break;
        case 'repairDone':
          this._repairDone();
          break;
        case 'pour':
          this._pour();
          break;
        case 'visitorArrive':
          this._visitorArrive();
          break;
        case 'visitorClip':
          this._visitorClip();
          break;
        case 'visitorGift':
          this._visitorGift();
          break;
        case 'visitorRob':
          this._visitorRob();
          break;
        case 'gateLatch':
          this._gateLatch();
          break;
        case 'heatPing':
          this._heatPing();
          break;
        case 'sensorBeep':
          this._sensorBeep();
          break;
        case 'serverDown':
          this._serverDown();
          break;
        case 'blightAlert':
          this._blightAlert();
          break;
        case 'dogBark':
          this._dogBark();
          break;
        case 'parcelThud':
          this._parcelThud();
          break;
        case 'fanRattle':
          this._fanRattle();
          break;
        case 'radioStatic':
          this._radioStatic();
          break;
        case 'ambienceDay':
          this.setAmbience('day');
          break;
        case 'ambienceNight':
          this.setAmbience('night');
          break;
        case 'ambienceStorm':
          this.setAmbience('storm');
          break;
        default:
          this._tone({ freq: 600, dur: 0.05, type: 'sine', gain: 0.05, send: 0.1 });
      }
    } catch {
      /* audio must never break gameplay */
    } finally {
      this._sfx = { freqScale: 1, gainScale: 1 };
      this._playPan = 0;
    }
  }
}
