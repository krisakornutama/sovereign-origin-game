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
// Reduce-motion rule: looping beds (hum, rain, wind, piano, auto-thunder, auto-gusts) stop;
// one-shot cues still play.

/** Master gain headroom at volume 1.0; the effective gain is BASE_GAIN × settings.volume before the bus compressor. */
// S15g: 0.9 -> 2.4. Measured post-master peaks for most cues were only -20..-24 dBFS (RMS -30 dB), i.e.
// inaudible on laptop speakers; the bus compressor is now a soft limiter (-6 dB, 12:1) so boosted cues stay clean.
const BASE_GAIN = 2.4;
const HISTORY_MAX = 64;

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

/** SFX names whose pitch/gain tilt with the mood (alerts + siren stay full strength). */
export const MOODED_SFX = ['click', 'relay', 'info', 'warn', 'jobDone', 'levelup', 'backup', 'backupArpeggio', 'fanfare'];

/** SFX pitch/gain multipliers for a mix profile. Non-mooded sounds return 1/1. */
export function moodSfx(name, profile) {
  if (!profile || !MOODED_SFX.includes(name)) return { freqScale: 1, gainScale: 1 };
  const s = profile.sfx || {};
  return { freqScale: s.freqScale ?? 1, gainScale: s.gainScale ?? 1 };
}

/**
 * Pure mix profile for the current moment. `key` changes whenever something audible changes.
 * `reduceMotion` turns every looping bed off (hum, rain, wind, piano, auto-thunder, auto-gusts);
 * one-shots stay.
 */
export function mixProfile(opts = {}) {
  const { clockMin = 360, weather = 'SUNNY', stress = 0, crisis = false, reduceMotion = false } = opts;
  const period = periodOf(clockMin);
  const storm = weather === 'STORM';
  const heavyRain = weather === 'HEAVY_RAIN';
  const cloudy = weather === 'CLOUDY';
  const sky = storm ? 'storm' : heavyRain ? 'heavy' : cloudy ? 'cloudy' : 'clear';
  const s = Math.max(0, Math.min(100, Number(stress) || 0));
  const stressBand = s >= 70 ? 'high' : s >= 40 ? 'mid' : 'low';
  const tense = !storm && (s >= 70 || !!crisis);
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

  const humGain = reduceMotion ? 0 : ambience === 'storm' ? 0.05 : ambience === 'night' ? 0.015 : 0.022;
  const humBase = ambience === 'storm' ? 44 : ambience === 'night' ? 48 : 54;
  const rainGain = reduceMotion ? 0 : storm ? 0.16 : heavyRain ? 0.085 : 0;
  // S15f: the wind bed — a howl in storms, a steady breeze when it rains or clouds over.
  const windGain = reduceMotion ? 0 : storm ? 0.2 : heavyRain ? 0.075 : cloudy ? 0.028 : 0;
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

  return {
    key: `${period}|${ambience}|${sky}|${piano}|${stressBand}|${reduceMotion ? 'rm' : 'full'}|${crisis ? 'c' : '-'}`,
    period,
    stressBand,
    tense,
    ambience,
    piano,
    pianoOn: !reduceMotion,
    pianoGapMs: v.gap,
    pianoGain: v.gain * (storm ? 0.86 : 1),
    pianoDur: v.dur,
    pianoFifth: v.fifth,
    reduceMotion: !!reduceMotion,
    humGain,
    humBase,
    rainGain,
    windGain,
    sky,
    gust,
    sfx: { freqScale: Math.round(freqScale * 1000) / 1000, gainScale: Math.round(gainScale * 1000) / 1000 },
    thunder,
  };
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

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.bus = null;
    this.ambience = null;
    this.rainBed = null;
    this.windBed = null;
    this.ambienceKind = 'day';
    this.profile = mixProfile();
    this.muted = false;
    this.volume = 0.7;
    this.unlocked = false;
    this.pianoTimer = 0;
    this.pianoStep = 0;
    this.pianoIdx = -1;
    this.history = [];
    this._sfx = { freqScale: 1, gainScale: 1 };
  }

  /** Create/resume the AudioContext. Safe to call from any user gesture. */
  unlock() {
    this.unlocked = true;
    const ctx = this._ctx();
    if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
    this.setAmbience(this.profile.ambience || this.ambienceKind);
    this._syncPiano();
  }

  /** Apply a mixProfile() result (called by main.js whenever the audible mood changes). */
  setMix(profile) {
    if (!profile || typeof profile !== 'object') return;
    this.profile = profile;
    this.ambienceKind = profile.ambience === 'night' || profile.ambience === 'storm' ? profile.ambience : 'day';
    if (this.ctx && this.ambience) {
      try {
        const { g, o1, o2 } = this.ambience;
        const now = this.ctx.currentTime;
        g.gain.setTargetAtTime(profile.humGain ?? 0, now, 1.2);
        o1.frequency.setTargetAtTime(profile.humBase ?? 54, now, 1.2);
        o2.frequency.setTargetAtTime((profile.humBase ?? 54) * 2.008, now, 1.2);
      } catch {
        /* ambience is optional */
      }
      this._applyRainBed(profile.rainGain ?? 0);
      this._applyWindBed(profile.windGain ?? 0);
    }
    this._syncPiano();
  }

  /** Legacy ambience setter: day / night / storm (kept for play('ambienceX') + tests). */
  setAmbience(kind) {
    this.ambienceKind = kind === 'night' || kind === 'storm' ? kind : 'day';
    if (!this.ambience || !this.ctx || this.muted) return;
    try {
      const { g, o1, o2 } = this.ambience;
      const now = this.ctx.currentTime;
      const gain = this.ambienceKind === 'storm' ? 0.16 : this.ambienceKind === 'night' ? 0.015 : 0.022;
      const base = this.ambienceKind === 'storm' ? 44 : this.ambienceKind === 'night' ? 48 : 54;
      g.gain.setTargetAtTime(gain, now, 1.2);
      o1.frequency.setTargetAtTime(base, now, 1.2);
      o2.frequency.setTargetAtTime(base * 2.008, now, 1.2);
    } catch {
      /* ambience is optional */
    }
  }

  setMuted(muted) {
    this.muted = !!muted;
    this._applyGain();
    this._syncPiano();
  }

  /** Master volume 0..1 (0.7 default in settings). Mute always wins over volume. */
  setVolume(volume) {
    const v = Number(volume);
    this.volume = Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0.7;
    this._applyGain();
  }

  _applyGain() {
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : BASE_GAIN * this.volume, this.ctx.currentTime, 0.03);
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
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : BASE_GAIN * this.volume;
      // S15f: soft-knee bus compressor after the master gain — lifts the quiet beds while keeping
      // thunder/siren peaks comfortable (no clipping, no audio-file dependency).
      try {
        const comp = this.ctx.createDynamicsCompressor();
        // S15g: soft limiter — lets the boosted quiet cues through untouched below -6 dBFS and
        // squashes stacked thunder/siren peaks so the output never clips.
        comp.threshold.value = -6;
        comp.knee.value = 6;
        comp.ratio.value = 12;
        comp.attack.value = 0.003;
        comp.release.value = 0.2;
        this.master.connect(comp);
        comp.connect(this.ctx.destination);
        this.bus = comp;
      } catch {
        this.master.connect(this.ctx.destination);
        this.bus = null;
      }
      this._startAmbience();
      this._startRainBed();
      this._startWindBed();
    } catch {
      this.ctx = null;
    }
    return this.ctx;
  }

  _startAmbience() {
    try {
      const ctx = this.ctx;
      const g = ctx.createGain();
      g.gain.value = 0.0;
      g.connect(this.master);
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
      this.ambience = { g, o1, o2, lfo };
    } catch {
      /* ambience is optional */
    }
  }

  /** S15b: looping filtered-noise rain bed (silent until the mix asks for rain). */
  _startRainBed() {
    try {
      const ctx = this.ctx;
      const len = Math.floor(ctx.sampleRate * 2.4);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      let last = 0;
      for (let i = 0; i < len; i++) {
        // Pink-ish noise: white noise through a one-pole low-pass so the bed is soft, not hissy.
        const white = Math.random() * 2 - 1;
        last = last * 0.72 + white * 0.28;
        data[i] = white * 0.55 + last * 0.9;
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 700;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 5200;
      lp.Q.value = 0.4;
      const g = ctx.createGain();
      g.gain.value = 0;
      src.connect(hp);
      hp.connect(lp);
      lp.connect(g);
      g.connect(this.master);
      src.start();
      this.rainBed = { g, src };
      this._applyRainBed(this.muted ? 0 : this.profile.rainGain || 0);
    } catch {
      this.rainBed = null;
    }
  }

  _applyRainBed(gain) {
    if (!this.rainBed || !this.ctx) return;
    try {
      this.rainBed.g.gain.setTargetAtTime(Math.max(0, gain || 0), this.ctx.currentTime, 1.4);
    } catch {
      /* optional */
    }
  }

  /**
   * S15f: looping wind bed — two resonant band-passes swept slowly by LFOs give the "whoo" howl,
   * a low-passed path adds body, and a third slow LFO makes the gusts swell. Silent until the mix
   * asks for wind (cloudy breeze / heavy rain / storm).
   */
  _startWindBed() {
    try {
      const ctx = this.ctx;
      const len = Math.floor(ctx.sampleRate * 3.2);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      let last = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        last = last * 0.9 + white * 0.1;
        data[i] = white * 0.5 + last * 1.6;
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      const bp1 = ctx.createBiquadFilter();
      bp1.type = 'bandpass';
      bp1.frequency.value = 360;
      bp1.Q.value = 7;
      const bp2 = ctx.createBiquadFilter();
      bp2.type = 'bandpass';
      bp2.frequency.value = 620;
      bp2.Q.value = 9;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 150;
      lp.Q.value = 0.6;
      const h1 = ctx.createGain();
      h1.gain.value = 1.7;
      const h2 = ctx.createGain();
      h2.gain.value = 1.25;
      const lo = ctx.createGain();
      lo.gain.value = 0.9;
      const amp = ctx.createGain();
      amp.gain.value = 0.72;
      src.connect(bp1);
      src.connect(bp2);
      src.connect(lp);
      bp1.connect(h1);
      bp2.connect(h2);
      lp.connect(lo);
      h1.connect(amp);
      h2.connect(amp);
      lo.connect(amp);
      const g = ctx.createGain();
      g.gain.value = 0;
      amp.connect(g);
      g.connect(this.master);
      const lfoA = ctx.createOscillator();
      lfoA.frequency.value = 0.11;
      const lfoAG = ctx.createGain();
      lfoAG.gain.value = 120;
      lfoA.connect(lfoAG);
      lfoAG.connect(bp1.frequency);
      const lfoB = ctx.createOscillator();
      lfoB.frequency.value = 0.17;
      const lfoBG = ctx.createGain();
      lfoBG.gain.value = 190;
      lfoB.connect(lfoBG);
      lfoBG.connect(bp2.frequency);
      const lfoC = ctx.createOscillator();
      lfoC.frequency.value = 0.075;
      const lfoCG = ctx.createGain();
      lfoCG.gain.value = 0.3;
      lfoC.connect(lfoCG);
      lfoCG.connect(amp.gain);
      src.start();
      lfoA.start();
      lfoB.start();
      lfoC.start();
      this.windBed = { g, src, amp, bp1, bp2 };
      this._applyWindBed(this.muted ? 0 : this.profile.windGain || 0);
    } catch {
      this.windBed = null;
    }
  }

  _applyWindBed(gain) {
    if (!this.windBed || !this.ctx) return;
    try {
      this.windBed.g.gain.setTargetAtTime(Math.max(0, gain || 0), this.ctx.currentTime, 1.6);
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

  /** One step of the procedural piano: walk the mood's scale, occasional soft fifth / bass. */
  _pianoTick() {
    const p = this.profile;
    const v = PIANO_VOICINGS[p.piano] || PIANO_VOICINGS.day;
    const step = this.pianoStep++;
    const seed = Math.sin(step * 12.9898 + 4.1414) * 43758.5453;
    const r = seed - Math.floor(seed);
    const walk = [-2, -1, -1, 0, 1, 1, 2][Math.floor(r * 7) % 7];
    const span = v.notes.length;
    if (this.pianoIdx < 0) this.pianoIdx = Math.floor(span * 0.4);
    this.pianoIdx = Math.max(0, Math.min(span - 1, this.pianoIdx + walk));
    const freq = v.notes[this.pianoIdx];
    const t = this.ctx.currentTime + 0.03;
    const gain = (p.pianoGain || v.gain) * (p.tense ? 1.02 : 1);
    const dur = p.pianoDur || v.dur;
    this._pianoNote(freq, t, gain, dur);
    const fifth = p.pianoFifth ?? v.fifth;
    if ((step % 4 === 1 || step % 7 === 3) && fifth) {
      this._pianoNote(freq * 1.4983, t + 0.26, gain * fifth, dur * 0.9);
    }
    if (step % 6 === 5) {
      this._pianoNote(v.notes[0] / 2, t + 0.07, gain * 0.5, dur * 1.25);
    }
  }

  /** Felt-piano-like pluck: a few decaying partials starting together. */
  _pianoNote(freq, t0, gain, dur) {
    const ctx = this.ctx;
    if (!ctx) return;
    const partials = [
      [1, 1, 'sine'],
      [2.003, 0.36, 'sine'],
      [3.008, 0.13, 'triangle'],
      [4.02, 0.05, 'sine'],
    ];
    for (const [mult, amp, type] of partials) {
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.setValueAtTime(freq * mult, t0);
      const g = ctx.createGain();
      const peak = Math.max(0.0003, gain * amp);
      const tail = dur * (mult === 1 ? 1 : 1 / Math.sqrt(mult));
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(peak, t0 + 0.014);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + tail);
      osc.connect(g);
      g.connect(this.master);
      osc.start(t0);
      osc.stop(t0 + tail + 0.06);
    }
  }

  _tone({ freq = 440, dur = 0.09, type = 'sine', gain = 0.16, when = 0, slideTo = null, attack = 0.005 }) {
    const ctx = this._ctx();
    if (!ctx) return;
    const fScale = this._sfx.freqScale || 1;
    const gScale = this._sfx.gainScale || 1;
    const t0 = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq * fScale, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo * fScale), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain * gScale), t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.03);
  }

  _noise({ dur = 0.35, gain = 0.1, freq = 1400, q = 0.8, type = 'bandpass', when = 0, sweepTo = null }) {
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
    filter.frequency.setValueAtTime(freq * fScale, t0);
    if (sweepTo) filter.frequency.exponentialRampToValueAtTime(Math.max(40, sweepTo), t0 + dur);
    filter.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain * gScale), t0 + Math.min(0.05, dur * 0.25));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.master);
    src.start(t0);
    src.stop(t0 + dur + 0.03);
  }

  // ── S15b sound recipes ──────────────────────────────────────────────────────

  /** Cock-a-doodle-doo: four rising calls then the long falling "doo". */
  _rooster(vol = 1, delay = 0) {
    const g = 0.095 * vol;
    const call = (f, slide, dur, when, gain = g) =>
      this._tone({ freq: f, dur, type: 'sawtooth', gain, when: delay + when, slideTo: slide, attack: 0.02 });
    call(640, 700, 0.12, 0);
    call(650, 690, 0.1, 0.17);
    call(690, 780, 0.16, 0.33);
    call(780, 900, 0.24, 0.55);
    call(900, 980, 0.3, 0.83);
    call(980, 600, 0.62, 1.18, g * 1.15);
    this._noise({ dur: 0.5, gain: 0.016 * vol, freq: 1800, q: 1.2, when: delay + 1.2 });
  }

  /** Hens waking: a scatter of short clucks and peeps. */
  _chickens() {
    const clucks = [
      [1150, 820, 0.06, 0.0],
      [1250, 900, 0.05, 0.13],
      [1080, 760, 0.07, 0.27],
      [1320, 980, 0.045, 0.36],
      [1180, 860, 0.06, 0.52],
      [1500, 1180, 0.05, 0.63],
    ];
    for (const [f, to, dur, when] of clucks) {
      this._tone({ freq: f, dur, type: 'triangle', gain: 0.05, when, slideTo: to });
    }
    this._noise({ dur: 0.12, gain: 0.022, freq: 2600, q: 1.4, when: 0.3 });
  }

  /** Intrusion wail: three urgent rising/falling saw sweeps + sub pulse (distinct from alert siren). */
  _intrusionSiren() {
    for (let i = 0; i < 3; i++) {
      const w = i * 0.96;
      this._tone({ freq: 470, dur: 0.48, type: 'sawtooth', gain: 0.165, when: w, slideTo: 980 });
      this._tone({ freq: 980, dur: 0.48, type: 'sawtooth', gain: 0.165, when: w + 0.48, slideTo: 470 });
      this._tone({ freq: 235, dur: 0.9, type: 'square', gain: 0.07, when: w, attack: 0.03 });
    }
  }

  /** S15f: storm gust — a rising resonant howl swell with a darker body underneath. */
  _windGust(vol = 1) {
    this._noise({ dur: 2.8, gain: 0.24 * vol, freq: 300, q: 4.2, type: 'bandpass', sweepTo: 820 });
    this._noise({ dur: 2.2, gain: 0.11 * vol, freq: 150, q: 1.1, type: 'lowpass', when: 0.2, sweepTo: 85 });
    this._noise({ dur: 1.7, gain: 0.09 * vol, freq: 640, q: 3.4, type: 'bandpass', when: 0.95, sweepTo: 300 });
  }

  /** Rest: a warm descending pad that settles into a low C. */
  _rest() {
    this._tone({ freq: 392, dur: 1.1, type: 'sine', gain: 0.085, attack: 0.22 });
    this._tone({ freq: 329.63, dur: 1.0, type: 'sine', gain: 0.07, when: 0.22, attack: 0.2 });
    this._tone({ freq: 261.63, dur: 1.3, type: 'sine', gain: 0.075, when: 0.46, attack: 0.24 });
    this._tone({ freq: 196, dur: 1.5, type: 'triangle', gain: 0.05, when: 0.5, attack: 0.3 });
    this._noise({ dur: 1.1, gain: 0.022, freq: 900, q: 0.6, when: 0.05 });
  }

  /** Meditate: soft singing-bowl strike (432 Hz partials with a slow beat) + a light answer. */
  _meditate() {
    const strike = (f, when, gain) => {
      this._tone({ freq: f, dur: 2.1, type: 'sine', gain, when, attack: 0.02 });
      this._tone({ freq: f * 1.004, dur: 2.1, type: 'sine', gain: gain * 0.55, when, attack: 0.02 });
      this._tone({ freq: f * 2.7, dur: 1.2, type: 'sine', gain: gain * 0.22, when, attack: 0.015 });
      this._tone({ freq: f * 4.02, dur: 0.7, type: 'triangle', gain: gain * 0.1, when, attack: 0.01 });
    };
    strike(432, 0, 0.08);
    strike(648, 1.25, 0.042);
    this._noise({ dur: 0.5, gain: 0.016, freq: 3200, q: 1.4, when: 0.0 });
  }

  /** Study: book cover opening, a paper page flip, then a soft pen tap. */
  _study() {
    // S15g: boosted + lengthened — the old recipe peaked around -22 dBFS and was inaudible.
    this._tone({ freq: 150, dur: 0.1, type: 'triangle', gain: 0.11, slideTo: 88 });
    this._noise({ dur: 0.42, gain: 0.085, freq: 1500, q: 0.65, type: 'bandpass', when: 0.03, sweepTo: 4400 });
    this._noise({ dur: 0.32, gain: 0.07, freq: 3000, q: 0.8, type: 'bandpass', when: 0.4, sweepTo: 1100 });
    this._tone({ freq: 1900, dur: 0.035, type: 'triangle', gain: 0.04, when: 0.78 });
    this._noise({ dur: 0.2, gain: 0.028, freq: 5200, q: 1.0, when: 0.85 });
  }

  /** Thunder variations: distant (far rumble), near (sharp crack + boom), roll (staggered waves). */
  _thunder(kind) {
    if (kind === 'near') {
      this._noise({ dur: 0.28, gain: 0.3, freq: 2600, q: 0.6, type: 'highpass', sweepTo: 800 });
      this._noise({ dur: 2.6, gain: 0.36, freq: 460, q: 0.5, type: 'lowpass', sweepTo: 48, when: 0.04 });
      this._noise({ dur: 2.1, gain: 0.19, freq: 210, q: 0.5, type: 'lowpass', sweepTo: 42, when: 0.38 });
      this._tone({ freq: 54, dur: 2.1, type: 'sine', gain: 0.11, when: 0.06, slideTo: 36, attack: 0.04 });
      return;
    }
    if (kind === 'distant') {
      this._noise({ dur: 2.9, gain: 0.36, freq: 160, q: 0.5, type: 'lowpass', sweepTo: 52 });
      this._noise({ dur: 2.1, gain: 0.2, freq: 190, q: 0.5, type: 'lowpass', sweepTo: 46, when: 0.55 });
      this._tone({ freq: 46, dur: 1.9, type: 'sine', gain: 0.13, when: 0.12, slideTo: 38, attack: 0.08 });
      return;
    }
    // roll — three staggered rumbles
    this._noise({ dur: 1.6, gain: 0.46, freq: 290, q: 0.5, type: 'lowpass', sweepTo: 56, when: 0.0 });
    this._noise({ dur: 1.8, gain: 0.34, freq: 200, q: 0.5, type: 'lowpass', sweepTo: 46, when: 0.4 });
    this._noise({ dur: 2.0, gain: 0.24, freq: 160, q: 0.5, type: 'lowpass', sweepTo: 40, when: 0.9 });
    this._tone({ freq: 50, dur: 2.1, type: 'sine', gain: 0.14, when: 0.05, slideTo: 36, attack: 0.06 });
  }

  /** Rain one-shots: light / heavy / storm — each layered from hiss, patter and a low wash. */
  _rain(kind) {
    if (kind === 'light') {
      this._noise({ dur: 1.8, gain: 0.04, freq: 3600, q: 0.5, type: 'highpass' });
      this._noise({ dur: 1.6, gain: 0.032, freq: 1500, q: 0.9, when: 0.12 });
      return;
    }
    if (kind === 'storm') {
      this._noise({ dur: 2.8, gain: 0.11, freq: 3800, q: 0.5, type: 'highpass' });
      this._noise({ dur: 2.6, gain: 0.095, freq: 950, q: 0.8, when: 0.08 });
      this._noise({ dur: 2.8, gain: 0.12, freq: 480, q: 0.5, type: 'lowpass', sweepTo: 240 });
      this._noise({ dur: 1.8, gain: 0.05, freq: 650, q: 0.6, when: 0.35, sweepTo: 1700 });
      this._noise({ dur: 2.6, gain: 0.13, freq: 300, q: 3.6, type: 'bandpass', when: 0.1, sweepTo: 760 });
      return;
    }
    // heavy (also the legacy 'rain' alias)
    this._noise({ dur: 2.2, gain: 0.095, freq: 3200, q: 0.5, type: 'highpass' });
    this._noise({ dur: 2.0, gain: 0.082, freq: 1050, q: 0.8, when: 0.08 });
    this._noise({ dur: 2.2, gain: 0.082, freq: 520, q: 0.5, type: 'lowpass', sweepTo: 300 });
  }

  /** Play a named sound. No-op while muted (never creates the AudioContext when muted). */
  play(name) {
    // S15b: remember every requested cue (even when muted / not yet unlocked) for QA + debugging.
    this.history.push({ name, at: Math.round(this._now()) });
    if (this.history.length > HISTORY_MAX) this.history.shift();
    if (this.muted || !this.unlocked) return;
    const ctx = this._ctx();
    if (!ctx) return;
    this._sfx = moodSfx(name, this.profile);
    try {
      switch (name) {
        case 'click':
          // S15g: a crisp two-layer tick (was a 35 ms 0.05 square — -23 dBFS, effectively silent).
          this._tone({ freq: 660, dur: 0.05, type: 'square', gain: 0.085 });
          this._tone({ freq: 1320, dur: 0.035, type: 'triangle', gain: 0.05 });
          this._noise({ dur: 0.022, gain: 0.035, freq: 2400, q: 1.6 });
          break;
        case 'relay':
          this._tone({ freq: 190, dur: 0.05, type: 'square', gain: 0.12, slideTo: 90 });
          this._noise({ dur: 0.045, gain: 0.1, freq: 3200, q: 1.4 });
          break;
        case 'info':
          this._tone({ freq: 740, dur: 0.09, type: 'sine', gain: 0.1 });
          this._tone({ freq: 988, dur: 0.12, type: 'sine', gain: 0.09, when: 0.08 });
          break;
        case 'warn':
          this._tone({ freq: 520, dur: 0.14, type: 'sawtooth', gain: 0.1 });
          this._tone({ freq: 520, dur: 0.14, type: 'sawtooth', gain: 0.1, when: 0.19 });
          break;
        case 'critical':
          for (let i = 0; i < 4; i++) {
            this._tone({ freq: i % 2 ? 660 : 880, dur: 0.13, type: 'square', gain: 0.1, when: i * 0.15 });
          }
          break;
        case 'siren':
          // S15f: longer air-raid wail — three rising/falling cycles so it reads as a real siren.
          for (let i = 0; i < 3; i++) {
            const w = i * 0.84;
            this._tone({ freq: 520, dur: 0.42, type: 'sawtooth', gain: 0.16, when: w, slideTo: 1040 });
            this._tone({ freq: 1040, dur: 0.42, type: 'sawtooth', gain: 0.16, when: w + 0.42, slideTo: 520 });
          }
          this._tone({ freq: 260, dur: 2.4, type: 'triangle', gain: 0.07, attack: 0.06 });
          break;
        case 'intrusionSiren':
          this._intrusionSiren();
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
          [523.25, 659.25, 783.99, 1046.5].forEach((f, i) =>
            this._tone({ freq: f, dur: 0.16, type: 'triangle', gain: 0.1, when: i * 0.075 })
          );
          break;
        case 'levelup':
          [440, 554.37, 659.25, 880, 1108.73].forEach((f, i) =>
            this._tone({ freq: f, dur: 0.2, type: 'triangle', gain: 0.11, when: i * 0.07 })
          );
          break;
        case 'jobDone':
          this._tone({ freq: 659.25, dur: 0.1, type: 'triangle', gain: 0.09 });
          this._tone({ freq: 880, dur: 0.14, type: 'triangle', gain: 0.09, when: 0.09 });
          break;
        case 'fanfare':
          // S15a: short achievement fanfare — rising triad + octave sparkle (synth only).
          [523.25, 659.25, 783.99, 1046.5, 1318.51].forEach((f, i) =>
            this._tone({
              freq: f,
              dur: i === 4 ? 0.5 : 0.22,
              type: 'triangle',
              gain: i === 4 ? 0.12 : 0.1,
              when: i * 0.105,
            })
          );
          this._tone({ freq: 261.63, dur: 0.72, type: 'sine', gain: 0.07, when: 0.1, attack: 0.03 });
          this._noise({ dur: 0.45, gain: 0.03, freq: 5200, q: 1.2, type: 'bandpass', when: 0.42 });
          break;
        case 'countdown':
          this._tone({ freq: 920, dur: 0.06, type: 'square', gain: 0.09 });
          this._tone({ freq: 920, dur: 0.06, type: 'square', gain: 0.09, when: 0.12 });
          break;
        case 'boot':
          // S13: short synthesized boot chime (plays only once the AudioContext is unlocked).
          this._tone({ freq: 220, dur: 0.42, type: 'sine', gain: 0.075, slideTo: 440, attack: 0.06 });
          this._tone({ freq: 659.25, dur: 0.22, type: 'triangle', gain: 0.085, when: 0.3 });
          this._tone({ freq: 987.77, dur: 0.3, type: 'triangle', gain: 0.07, when: 0.44 });
          break;
        case 'freezerSiren':
          for (let i = 0; i < 2; i++) {
            this._tone({ freq: 760, dur: 0.28, type: 'sawtooth', gain: 0.13, when: i * 0.62, slideTo: 1120 });
            this._tone({ freq: 1120, dur: 0.28, type: 'sawtooth', gain: 0.13, when: i * 0.62 + 0.31, slideTo: 760 });
          }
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
          this._tone({ freq: 600, dur: 0.05, type: 'sine', gain: 0.05 });
      }
    } catch {
      /* audio must never break gameplay */
    } finally {
      this._sfx = { freqScale: 1, gainScale: 1 };
    }
  }
}
