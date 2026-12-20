// src/audio.js — zero-dependency Web Audio synth (Phase 1 stub, expanded in Phase 3).
// Sounds: UI click, relay clack, info / warn / critical alerts, siren, rain + thunder,
// backup / level-up arpeggio, plus a very quiet ambience hum. Everything is synthesised
// with oscillators + filtered noise (no audio files). The AudioContext is created lazily
// on the first user gesture so autoplay policies are respected.

/** Master gain headroom at volume 1.0; the effective gain is BASE_GAIN × settings.volume. */
const BASE_GAIN = 0.55;

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.ambience = null;
    this.ambienceKind = 'day';
    this.muted = false;
    this.volume = 0.7;
    this.unlocked = false;
  }

  /** Create/resume the AudioContext. Safe to call from any user gesture. */
  unlock() {
    this.unlocked = true;
    const ctx = this._ctx();
    if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
    this.setAmbience(this.ambienceKind);
  }

  /** Ambience group: adjust the background bed for day / night / storm. */
  setAmbience(kind) {
    this.ambienceKind = kind === 'night' || kind === 'storm' ? kind : 'day';
    if (!this.ambience || !this.ctx || this.muted) return;
    try {
      const { g, o1, o2 } = this.ambience;
      const now = this.ctx.currentTime;
      const gain = this.ambienceKind === 'storm' ? 0.05 : this.ambienceKind === 'night' ? 0.015 : 0.022;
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

  _ctx() {
    if (this.ctx) return this.ctx;
    try {
      const AC = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
      if (!AC) return null;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : BASE_GAIN * this.volume;
      this.master.connect(this.ctx.destination);
      this._startAmbience();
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

  _tone({ freq = 440, dur = 0.09, type = 'sine', gain = 0.16, when = 0, slideTo = null, attack = 0.005 }) {
    const ctx = this._ctx();
    if (!ctx) return;
    const t0 = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.03);
  }

  _noise({ dur = 0.35, gain = 0.1, freq = 1400, q = 0.8, type = 'bandpass', when = 0, sweepTo = null }) {
    const ctx = this._ctx();
    if (!ctx) return;
    const t0 = ctx.currentTime + when;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.setValueAtTime(freq, t0);
    if (sweepTo) filter.frequency.exponentialRampToValueAtTime(Math.max(40, sweepTo), t0 + dur);
    filter.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + Math.min(0.05, dur * 0.25));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.master);
    src.start(t0);
    src.stop(t0 + dur + 0.03);
  }

  /** Play a named sound. No-op while muted (never creates the AudioContext when muted). */
  play(name) {
    if (this.muted || !this.unlocked) return;
    const ctx = this._ctx();
    if (!ctx) return;
    try {
      switch (name) {
        case 'click':
          this._tone({ freq: 880, dur: 0.035, type: 'square', gain: 0.05 });
          break;
        case 'relay':
          this._tone({ freq: 190, dur: 0.05, type: 'square', gain: 0.12, slideTo: 90 });
          this._noise({ dur: 0.045, gain: 0.1, freq: 3200, q: 1.4 });
          break;
        case 'info':
          this._tone({ freq: 740, dur: 0.09, type: 'sine', gain: 0.07 });
          this._tone({ freq: 988, dur: 0.12, type: 'sine', gain: 0.06, when: 0.08 });
          break;
        case 'warn':
          this._tone({ freq: 520, dur: 0.14, type: 'sawtooth', gain: 0.075 });
          this._tone({ freq: 520, dur: 0.14, type: 'sawtooth', gain: 0.075, when: 0.19 });
          break;
        case 'critical':
          for (let i = 0; i < 4; i++) {
            this._tone({ freq: i % 2 ? 660 : 880, dur: 0.13, type: 'square', gain: 0.08, when: i * 0.15 });
          }
          break;
        case 'siren':
          this._tone({ freq: 520, dur: 0.55, type: 'sawtooth', gain: 0.08, slideTo: 1040 });
          this._tone({ freq: 1040, dur: 0.55, type: 'sawtooth', gain: 0.08, when: 0.55, slideTo: 520 });
          break;
        case 'rain':
          this._noise({ dur: 1.6, gain: 0.07, freq: 2600, q: 0.5, type: 'highpass' });
          break;
        case 'thunder':
          this._noise({ dur: 1.2, gain: 0.22, freq: 220, q: 0.6, sweepTo: 45 });
          break;
        case 'backup':
        case 'backupArpeggio':
          [523.25, 659.25, 783.99, 1046.5].forEach((f, i) =>
            this._tone({ freq: f, dur: 0.16, type: 'triangle', gain: 0.08, when: i * 0.075 })
          );
          break;
        case 'levelup':
          [440, 554.37, 659.25, 880, 1108.73].forEach((f, i) =>
            this._tone({ freq: f, dur: 0.2, type: 'triangle', gain: 0.09, when: i * 0.07 })
          );
          break;
        case 'jobDone':
          this._tone({ freq: 659.25, dur: 0.1, type: 'triangle', gain: 0.07 });
          this._tone({ freq: 880, dur: 0.14, type: 'triangle', gain: 0.07, when: 0.09 });
          break;
        case 'fanfare':
          // S15a: short achievement fanfare — rising triad + octave sparkle (synth only).
          [523.25, 659.25, 783.99, 1046.5, 1318.51].forEach((f, i) =>
            this._tone({
              freq: f,
              dur: i === 4 ? 0.5 : 0.22,
              type: 'triangle',
              gain: i === 4 ? 0.085 : 0.075,
              when: i * 0.105,
            })
          );
          this._tone({ freq: 261.63, dur: 0.72, type: 'sine', gain: 0.05, when: 0.1, attack: 0.03 });
          this._noise({ dur: 0.45, gain: 0.018, freq: 5200, q: 1.2, type: 'bandpass', when: 0.42 });
          break;
        case 'countdown':
          this._tone({ freq: 920, dur: 0.06, type: 'square', gain: 0.06 });
          this._tone({ freq: 920, dur: 0.06, type: 'square', gain: 0.06, when: 0.12 });
          break;
        case 'boot':
          // S13: short synthesized boot chime (plays only once the AudioContext is unlocked).
          this._tone({ freq: 220, dur: 0.42, type: 'sine', gain: 0.05, slideTo: 440, attack: 0.06 });
          this._tone({ freq: 659.25, dur: 0.22, type: 'triangle', gain: 0.06, when: 0.3 });
          this._tone({ freq: 987.77, dur: 0.3, type: 'triangle', gain: 0.05, when: 0.44 });
          break;
        case 'freezerSiren':
          for (let i = 0; i < 2; i++) {
            this._tone({ freq: 760, dur: 0.28, type: 'sawtooth', gain: 0.07, when: i * 0.62, slideTo: 1120 });
            this._tone({ freq: 1120, dur: 0.28, type: 'sawtooth', gain: 0.07, when: i * 0.62 + 0.31, slideTo: 760 });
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
    }
  }
}
