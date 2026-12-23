// tests/s18c.test.mjs — S18c weather audio rebuild: pure PCM renderers for thunder, rain and wind.
// Covers stereo/levels/edges, thunder distance + motion + pan travel, layered rain and seamless beds,
// wind gusting, determinism, and guarantees that the old pure mix helpers / cue API stay unchanged.

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  WEATHER_SR,
  renderThunder,
  renderRainBed,
  renderRainOneShot,
  renderWindBed,
  renderWindGust,
  weatherStats,
} from '../src/weatherAudio.js';
import { AudioEngine, MOODED_SFX, mixProfile, moodSfx, pickThunder } from '../src/audio.js';

const corrOf = (spec) => {
  const [L, R] = spec.channels;
  let ll = 0;
  let rr = 0;
  let lr = 0;
  for (let i = 0; i < L.length; i++) {
    ll += L[i] * L[i];
    rr += R[i] * R[i];
    lr += L[i] * R[i];
  }
  return lr / Math.sqrt(ll * rr || 1);
};

const zcrOf = (spec, fromSec = 0, toSec = Infinity) => {
  const [L] = spec.channels;
  const sr = spec.sampleRate;
  const a = Math.max(1, Math.floor(fromSec * sr));
  const b = Math.min(L.length, Math.floor(toSec * sr));
  let z = 0;
  for (let i = a; i < b; i++) if ((L[i] >= 0) !== (L[i - 1] >= 0)) z++;
  return z / Math.max(0.001, (b - a) / sr);
};

const windowRms = (spec, winSec) => {
  const [L, R] = spec.channels;
  const sr = spec.sampleRate;
  const w = Math.max(1, Math.floor(sr * winSec));
  const out = [];
  for (let a = 0; a + w <= L.length; a += w) {
    let s = 0;
    for (let i = a; i < a + w; i++) s += L[i] * L[i] + R[i] * R[i];
    out.push(Math.sqrt(s / (2 * w)));
  }
  return out;
};

const lowRms = (spec, fc = 220) => {
  const [L, R] = spec.channels;
  const sr = spec.sampleRate;
  const k = 1 - Math.exp((-2 * Math.PI * fc) / sr);
  let l = 0;
  let r = 0;
  let sum = 0;
  for (let i = 0; i < L.length; i++) {
    l += k * (L[i] - l);
    r += k * (R[i] - r);
    sum += l * l + r * r;
  }
  return Math.sqrt(sum / (2 * L.length));
};

const assertStereo = (spec, label) => {
  assert.ok(Number.isFinite(spec.sampleRate) && spec.sampleRate >= 16000, `${label} sample rate`);
  assert.equal(spec.channels.length, 2, `${label} is stereo`);
  assert.equal(spec.channels[0].length, spec.channels[1].length, `${label} L/R length match`);
  for (const ch of spec.channels) {
    assert.ok(ch instanceof Float32Array, `${label} PCM channel`);
    for (let i = 0; i < ch.length; i += 97) assert.ok(Number.isFinite(ch[i]), `${label} finite sample ${i}`);
  }
};

test('s18c: thunder renders three distinct stereo events — near crack + boom, roll peals L→R, distant long rumble', () => {
  const near = renderThunder('near', { seed: 1234 });
  const roll = renderThunder('roll', { seed: 1234 });
  const distant = renderThunder('distant', { seed: 1234 });
  for (const [k, s, dur] of [['near', near, 4.8], ['roll', roll, 6.0], ['distant', distant, 6.8]]) {
    assertStereo(s, `thunder ${k}`);
    assert.equal(s.sampleRate, WEATHER_SR);
    assert.ok(Math.abs(s.seconds - dur) < 0.01, `${k} duration ${s.seconds}`);
    const st = weatherStats(s);
    assert.ok(st.peak >= 0.8 && st.peak <= 0.95, `${k} peak ${st.peak}`);
    assert.ok(st.rmsL >= 0.08 && st.rmsL <= 0.3, `${k} RMS ${st.rmsL}`);
    assert.ok(Math.abs(st.rmsL - st.rmsR) / st.rmsL < 0.02, `${k} channels balanced`);
    assert.ok(corrOf(s) < 0.95, `${k} stereo width (corr ${corrOf(s)})`);
    const edge = Math.max(Math.abs(s.channels[0][0]), Math.abs(s.channels[0][s.channels[0].length - 1]));
    assert.ok(edge < 0.01, `${k} silent edges (${edge})`);
  }
  // Near starts with a bright shock front that decays into low rumble; distant has no crack at all.
  const nearEarly = zcrOf(near, 0, 0.22);
  const nearLate = zcrOf(near, 2, 4.5);
  const distantEarly = zcrOf(distant, 0, 0.22);
  assert.ok(nearEarly > nearLate * 3, `near crack is much brighter than its tail (${nearEarly.toFixed(0)} vs ${nearLate.toFixed(0)})`);
  assert.ok(nearEarly > distantEarly * 2.5, `near crack brighter than distant onset (${nearEarly.toFixed(0)} vs ${distantEarly.toFixed(0)})`);
  assert.ok(zcrOf(distant) < zcrOf(near), 'distant thunder is darker overall');
  // Distant still has a long audible tail after 2 s, and all three stay under the full-scale ceiling.
  const distWin = windowRms(distant, 0.5);
  assert.ok(distWin[8] > 0.05 && distWin[10] > 0.02, `distant rumble sustains (${distWin.map((x) => x.toFixed(2)).join(',')})`);
  // Roll has several separate peals instead of one swell, and its energy travels left → right.
  const rollWin = windowRms(roll, 0.25);
  let peaks = rollWin[0] > rollWin[1] ? 1 : 0;
  for (let i = 1; i < rollWin.length - 1; i++) if (rollWin[i] > rollWin[i - 1] && rollWin[i] >= rollWin[i + 1]) peaks++;
  assert.ok(peaks >= 3, `roll has staggered peals (${peaks} local peaks in ${rollWin.map((x) => x.toFixed(2)).join(',')})`);
  const panRatio = (spec, a, b) => {
    const [L, R] = spec.channels;
    const sr = spec.sampleRate;
    let l = 0;
    let r = 0;
    for (let i = Math.floor(a * sr); i < Math.min(L.length, Math.floor(b * sr)); i++) {
      l += L[i] * L[i];
      r += R[i] * R[i];
    }
    return r / (l + 1e-9);
  };
  const earlyPan = panRatio(roll, 0.2, 1.0);
  const latePan = panRatio(roll, 2.5, 4.5);
  assert.ok(earlyPan < 0.95 && latePan > 1.5, `roll peals travel L→R (R/L ${earlyPan.toFixed(2)} → ${latePan.toFixed(2)})`);
});

test('s18c: thunder is deterministic per seed, varies by seed, and does not mutate shared helpers', () => {
  const a = renderThunder('near', { seed: 99 });
  const b = renderThunder('near', { seed: 99 });
  const c = renderThunder('near', { seed: 100 });
  assert.deepEqual(Array.from(a.channels[0].subarray(0, 256)), Array.from(b.channels[0].subarray(0, 256)), 'same seed → same PCM');
  assert.notDeepEqual(Array.from(a.channels[0].subarray(0, 256)), Array.from(c.channels[0].subarray(0, 256)), 'new seed → new take');
  assert.equal(renderThunder('weird').kind, 'near', 'unknown kind falls back safely');
});

test('s18c: rain bed is a balanced, decorrelated, seamless ~10 s stereo loop with real drop texture', () => {
  const bed = renderRainBed({ seed: 7 });
  assertStereo(bed, 'rain bed');
  assert.equal(bed.kind, 'bed');
  assert.ok(Math.abs(bed.seconds - 10) < 0.01, `duration ${bed.seconds}`);
  const st = weatherStats(bed);
  assert.ok(st.peak >= 0.82 && st.peak <= 0.95, `peak ${st.peak}`);
  assert.ok(st.rmsL >= 0.14 && st.rmsL <= 0.24, `RMS ${st.rmsL}`);
  assert.ok(Math.abs(st.rmsL - st.rmsR) / st.rmsL < 0.01, 'bed balanced');
  assert.ok(corrOf(bed) < 0.45, `rain bed wide (corr ${corrOf(bed)})`);
  assert.ok(zcrOf(bed) > 8000, `rain is bright/hissy (${zcrOf(bed).toFixed(0)} crossings/s)`);
  // Loop seam: boundary step must look like any other sample-to-sample noise step, not a click.
  const [L] = bed.channels;
  let sum = 0;
  for (let i = 1; i < 2000; i++) sum += Math.abs(L[i] - L[i - 1]);
  const avgStep = sum / 1999;
  const seamStep = Math.abs(L[0] - L[L.length - 1]);
  assert.ok(seamStep < avgStep * 2.5, `seam step ${seamStep.toFixed(4)} vs local ${avgStep.toFixed(4)}`);
  const again = renderRainBed({ seed: 7, seconds: 4 });
  const same = renderRainBed({ seed: 7, seconds: 4 });
  assert.deepEqual(Array.from(again.channels[0].subarray(0, 512)), Array.from(same.channels[0].subarray(0, 512)), 'deterministic loop');
});

test('s18c: rain one-shots grow from light to storm — longer, louder peak, more low roof body', () => {
  const light = renderRainOneShot('light', { seed: 1234 });
  const heavy = renderRainOneShot('heavy', { seed: 1234 });
  const storm = renderRainOneShot('storm', { seed: 1234 });
  let prev = null;
  for (const [k, s] of [['light', light], ['heavy', heavy], ['storm', storm]]) {
    assertStereo(s, `rain ${k}`);
    assert.equal(s.sampleRate, WEATHER_SR);
    const st = weatherStats(s);
    assert.ok(st.rmsL >= 0.1 && st.rmsL <= 0.3, `${k} RMS ${st.rmsL}`);
    assert.ok(corrOf(s) < 0.5, `${k} stereo width`);
    assert.ok(Number.isFinite(lowRms(s, 220)), `${k} low body finite`);
    if (prev) {
      assert.ok(s.seconds > prev.seconds, `${k} longer than previous`);
      assert.ok(weatherStats(s).peak > weatherStats(prev).peak, `${k} peaks higher`);
    }
    prev = s;
  }
  assert.ok(light.seconds >= 2.2 && heavy.seconds >= 2.8 && storm.seconds >= 3.6, 'durations light < heavy < storm');
  assert.ok(lowRms(heavy) > lowRms(light) * 1.15, `heavy has more low body than light (${lowRms(heavy).toFixed(3)} vs ${lowRms(light).toFixed(3)})`);
  assert.ok(lowRms(storm) > lowRms(heavy) * 1.15, `storm has more low body than heavy (${lowRms(storm).toFixed(3)} vs ${lowRms(heavy).toFixed(3)})`);
  assert.equal(renderRainOneShot('nope').kind, 'heavy', 'unknown kind falls back to heavy');
});

test('s18c: wind bed is a seamless decorrelated stereo loop that actually gusts', () => {
  const bed = renderWindBed({ seed: 7 });
  assertStereo(bed, 'wind bed');
  assert.equal(bed.kind, 'bed');
  assert.equal(bed.sampleRate, 16000);
  assert.ok(Math.abs(bed.seconds - 10.5) < 0.01, `duration ${bed.seconds}`);
  const st = weatherStats(bed);
  assert.ok(st.peak >= 0.75 && st.peak <= 0.9, `peak ${st.peak}`);
  assert.ok(st.rmsL >= 0.14 && st.rmsL <= 0.22, `RMS ${st.rmsL}`);
  assert.ok(Math.abs(st.rmsL - st.rmsR) / st.rmsL < 0.01, 'wind bed balanced');
  assert.ok(corrOf(bed) < 0.35, `wind bed wide (corr ${corrOf(bed)})`);
  const win = windowRms(bed, 0.75);
  const ratio = Math.max(...win) / Math.min(...win);
  assert.ok(ratio >= 1.25, `gust envelope swells (${ratio.toFixed(2)}× window RMS; ${win.map((x) => x.toFixed(2)).join(',')})`);
  const [L] = bed.channels;
  let sum = 0;
  for (let i = 1; i < 2000; i++) sum += Math.abs(L[i] - L[i - 1]);
  const avgStep = sum / 1999;
  const seamStep = Math.abs(L[0] - L[L.length - 1]);
  assert.ok(seamStep < avgStep * 2.5, `wind seam step ${seamStep.toFixed(4)} vs local ${avgStep.toFixed(4)}`);
  assert.equal(renderWindBed({ seed: 7, seconds: 4 }).seconds, 4, 'custom duration supported');
});

test('s18c: wind gust one-shot swells, crosses from left to right and fades out cleanly', () => {
  const g = renderWindGust({ seed: 7 });
  assertStereo(g, 'wind gust');
  assert.equal(g.sampleRate, WEATHER_SR);
  assert.ok(Math.abs(g.seconds - 4.2) < 0.01, `duration ${g.seconds}`);
  const st = weatherStats(g);
  assert.ok(st.peak >= 0.82 && st.peak <= 0.95, `peak ${st.peak}`);
  assert.ok(st.rmsL >= 0.1 && st.rmsL <= 0.2, `RMS ${st.rmsL}`);
  const win = windowRms(g, 0.4);
  const peakIdx = win.indexOf(Math.max(...win));
  assert.ok(peakIdx >= 3 && peakIdx <= 6, `gust peaks mid-swell (index ${peakIdx})`);
  assert.ok(win[0] < win[peakIdx] * 0.6 && win[win.length - 1] < win[peakIdx] * 0.6, 'quiet start and end');
  const ratioAt = (a, b) => {
    const [L, R] = g.channels;
    const sr = g.sampleRate;
    let l = 0;
    let r = 0;
    for (let i = Math.floor(a * sr); i < Math.min(L.length, Math.floor(b * sr)); i++) {
      l += L[i] * L[i];
      r += R[i] * R[i];
    }
    return r / (l + 1e-9);
  };
  assert.ok(ratioAt(0.1, 0.7) < 0.6, 'gust starts on the left');
  assert.ok(ratioAt(1.5, 2.5) > 1.1, 'gust crosses to the right');
});

test('s18c: pure renderers stay isolated — no random clock, no node globals, mixProfile / MOODED_SFX untouched', () => {
  const src = readFileSync(new URL('../src/weatherAudio.js', import.meta.url), 'utf8');
  const code = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
  assert.ok(/export function renderThunder\(/.test(code) && /export function renderRainBed\(/.test(code) && /export function renderRainOneShot\(/.test(code));
  assert.ok(/export function renderWindBed\(/.test(code) && /export function renderWindGust\(/.test(code) && /export function weatherStats\(/.test(code));
  assert.ok(!/Math\.random|Date\.now|performance\.now|window\.|document\.|AudioContext/.test(code), 'weatherAudio.js is pure deterministic PCM');
  const audio = readFileSync(new URL('../src/audio.js', import.meta.url), 'utf8');
  assert.ok(/import \{ renderThunder, renderRainBed, renderRainOneShot, renderWindBed, renderWindGust \} from '\.\/weatherAudio\.js'/.test(audio));
  assert.ok(/_playWeather\(spec, cfg\.gain/.test(audio) && /renderThunder\(k, \{ seed:/.test(audio));

  // Locked pure helpers still behave exactly as before (the storm fix lives only in synthesis).
  const storm = mixProfile({ clockMin: 12 * 60, weather: 'STORM' });
  const heavy = mixProfile({ clockMin: 12 * 60, weather: 'HEAVY_RAIN' });
  assert.equal(storm.rainGain, 0.16);
  assert.equal(storm.windGain, 0.2);
  assert.equal(heavy.rainGain, 0.085);
  assert.equal(heavy.windGain, 0.075);
  assert.deepEqual(storm.thunder, { auto: true, firstMs: [3500, 6000], gapMs: [8000, 18000], nearChance: 0.45, rollChance: 0.35, gain: 1 });
  assert.deepEqual(MOODED_SFX, ['click', 'relay', 'info', 'warn', 'jobDone', 'levelup', 'backup', 'backupArpeggio', 'fanfare']);
  assert.deepEqual(moodSfx('thunderNear', storm), { freqScale: 1, gainScale: 1 });
  assert.deepEqual(moodSfx('rainStorm', storm), { freqScale: 1, gainScale: 1 });
  assert.equal(pickThunder(storm, () => 0), 'thunderNear');
  assert.equal(pickThunder(storm, () => 0.99), 'thunderDistant');

  // Headless engine remains a safe no-op for the new voices.
  const a = new AudioEngine();
  for (const name of ['thunderNear', 'thunderRoll', 'thunderDistant', 'rainStorm', 'rainHeavy', 'rainLight', 'windGust']) {
    assert.doesNotThrow(() => a.play(name));
    assert.equal(a.history[a.history.length - 1].name, name);
  }
  assert.equal(a.ctx, null);
  assert.equal(a.rainBed, null);
});
