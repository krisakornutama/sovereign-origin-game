// tests/audioSamples.test.mjs — real recorded sound samples (CC0 / public domain):
// manifest integrity, Ogg files on disk, credits, fail-soft decoder, and the AudioEngine sample
// layer (including synth fallback while a sample is still loading or missing).

import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SAMPLE_KEYS, SAMPLE_URLS, decodeSample, isSampleKey } from '../src/audioSamples.js';
import { AudioEngine } from '../src/audio.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const AUDIO_DIR = join(ROOT, 'assets', 'audio');

const EXPECTED = {
  'thunder-near': [2.0, 4.0],
  'thunder-roll': [12, 18],
  'thunder-distant': [8, 11],
  'rain-bed': [24, 31],
  'rain-light': [4, 6.5],
  'rain-heavy': [5, 7],
  'rain-storm': [6, 9],
  'wind-bed': [5, 8],
  'wind-gust': [4, 7],
  siren: [2, 3.5],
  'intrusion-siren': [2, 4],
  'freezer-siren': [1, 2],
  'piano-bgm': [120, 135],
};

test('audioSamples: manifest lists the 13 recorded samples (12 cues + looping piano BGM) and every path is a local Ogg file under assets/audio/', () => {
  assert.deepEqual([...SAMPLE_KEYS].sort(), Object.keys(EXPECTED).sort());
  for (const key of SAMPLE_KEYS) {
    assert.equal(SAMPLE_URLS[key], `./assets/audio/${key}.ogg`);
    assert.equal(isSampleKey(key), true);
  }
  assert.equal(isSampleKey('wind-bed'), true);
  assert.equal(isSampleKey('nope'), false);
  assert.equal(isSampleKey('__proto__'), false);
  assert.equal(isSampleKey(null), false);
});

test('audioSamples: each Ogg file exists, is a real non-trivial Ogg stream and matches its expected role size', () => {
  for (const key of SAMPLE_KEYS) {
    const file = join(AUDIO_DIR, `${key}.ogg`);
    assert.equal(existsSync(file), true, `${key}.ogg missing`);
    const size = statSync(file).size;
    const maxSize = key === 'piano-bgm' ? 1200000 : 400000;
    assert.ok(size > 8000 && size < maxSize, `${key}.ogg size ${size} out of range`);
    const head = readFileSync(file).subarray(0, 4).toString('latin1');
    assert.equal(head, 'OggS', `${key}.ogg is not an Ogg stream`);
    const buf = readFileSync(file);
    assert.ok(buf.includes(Buffer.from('vorbis')), `${key}.ogg is not Vorbis audio`);
    assert.ok(buf.length > 8000, `${key}.ogg truncated`);
  }
  const durations = Object.keys(EXPECTED).map((k) => EXPECTED[k]);
  assert.equal(durations.length, 13);
});

test('audioSamples: CREDITS.md lists every file, author/source and a permissive licence (CC0 or public domain)', () => {
  const credits = readFileSync(join(AUDIO_DIR, 'CREDITS.md'), 'utf8');
  assert.match(credits, /CC0/);
  assert.match(credits, /Public domain/i);
  for (const key of SAMPLE_KEYS) {
    assert.ok(credits.includes(`\`${key}.ogg\``), `CREDITS.md missing ${key}.ogg`);
  }
  for (const src of ['Storm_thunderbolts.ogg', 'Rain \\(loopable\\)', 'opengameart.org/content/wind', 'wind-whoosh-loop', 'File:Whelen.ogg']) {
    assert.match(credits, new RegExp(src));
  }
  assert.ok(credits.includes('Ylmir') && credits.includes('IgnasD') && credits.includes('SketchMan3') && credits.includes('Heggyhomolit'));
  assert.ok(credits.includes('Yoiyami') && credits.includes('first-light-particles'), 'CREDITS.md lists the piano BGM source (Yoiyami, First Light Particles)');
});

test('audioSamples: decodeSample fails soft with no ctx, no fetch, bad response or decode error', async () => {
  assert.equal(await decodeSample(null, './assets/audio/siren.ogg', async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(8) })), null);
  assert.equal(await decodeSample({ decodeAudioData() {} }, ''), null);
  assert.equal(await decodeSample({ decodeAudioData() {} }, './x.ogg', async () => ({ ok: false })), null);
  assert.equal(await decodeSample({ decodeAudioData() {} }, './x.ogg', async () => { throw new Error('offline'); }), null);
  assert.equal(await decodeSample({ decodeAudioData() { throw new Error('bad codec'); } }, './x.ogg', async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(4) })), null);
});

test('audioSamples: decodeSample resolves with callback-style and promise-style decodeAudioData', async () => {
  const data = new ArrayBuffer(16);
  const fetchOk = async () => ({ ok: true, arrayBuffer: async () => data });
  const fakeBuf = { duration: 1.5, numberOfChannels: 2 };
  const cbCtx = { decodeAudioData(arr, ok) { assert.equal(arr, data); ok(fakeBuf); } };
  assert.equal(await decodeSample(cbCtx, './a.ogg', fetchOk), fakeBuf);
  const prCtx = { decodeAudioData() { return Promise.resolve(fakeBuf); } };
  assert.equal(await decodeSample(prCtx, './a.ogg', fetchOk), fakeBuf);
  const prBad = { decodeAudioData() { return Promise.reject(new Error('nope')); } };
  assert.equal(await decodeSample(prBad, './a.ogg', fetchOk), null);
});

test('audioSamples: AudioEngine preloads samples and falls back to synth when no AudioContext (Node)', () => {
  const a = new AudioEngine();
  assert.deepEqual(a.samples, {});
  assert.equal(a.samplePreloadStarted, false);
  assert.equal(a._playSample('siren', 0.2), false);
  assert.equal(a._playSample('unknown', 0.2), false);
  assert.equal(a.lastSample, null);
  a._preloadSamples();
  assert.equal(a.samplePreloadStarted, false, 'no ctx means no preload attempt');
});

test('audioSamples: _playSample uses a decoded buffer and marks lastSample; missing buffers return false so synth fallback runs', () => {
  const a = new AudioEngine();
  let played = null;
  a._ctx = () => ({ currentTime: 0 });
  a._playBuffer = (buf, when, gain, opts) => { played = { buf, when, gain, opts }; };
  a.samples.siren = { duration: 2.65 };
  assert.equal(a._playSample('siren', 0.35, { send: 0.2 }), true);
  assert.equal(a.lastSample, 'siren');
  assert.equal(played.buf, a.samples.siren);
  assert.equal(played.gain, 0.35);
  assert.deepEqual(played.opts, { pan: 0, send: 0.2, rate: 1, bus: 'sfx' });
  let loadCalled = 0;
  a._loadSample = () => { loadCalled++; return Promise.resolve(null); };
  assert.equal(a._playSample('thunder-near', 0.66), false);
  assert.equal(loadCalled, 1, 'missing sample triggers a load attempt');
});

test('audioSamples: _enableSampleBed swaps a live bed from synth sources to a looping sample through the bed gain', () => {
  const a = new AudioEngine();
  const log = [];
  const makeNode = (tag) => ({ tag, connect(dest) { log.push(`${tag}:connect:${dest && dest.tag ? dest.tag : '?'}`); }, start() { log.push(`${tag}:start`); }, stop() { log.push(`${tag}:stop`); } });
  a.ctx = {
    createBufferSource() { const n = makeNode('src'); n.buffer = null; n.loop = false; return n; },
    createGain() { const n = makeNode('trim'); n.gain = { value: 1 }; return n; },
  };
  let stopA = 0, stopB = 0;
  const bed = { g: makeNode('bed'), src: { stop() { stopA++; } }, srcR: { stop() { stopB++; } } };
  a.samples['wind-bed'] = { duration: 6.6 };
  assert.equal(a._enableSampleBed('wind-bed', bed), true);
  assert.ok(bed.sampleSrc);
  assert.equal(bed.sampleSrc.buffer, a.samples['wind-bed']);
  assert.equal(bed.sampleSrc.loop, true);
  assert.equal(stopA, 1);
  assert.equal(stopB, 1);
  assert.ok(log.includes('src:connect:trim'));
  assert.ok(log.includes('trim:connect:bed'));
  assert.ok(log.includes('src:start'));
  assert.equal(a._enableSampleBed('wind-bed', bed), false, 'idempotent: does not stack a second loop');
  assert.equal(stopA, 1);
  a.samples['rain-bed'] = { duration: 27 };
  const rainBed = { g: makeNode('rainbed'), src: { stop() {} }, srcR: { stop() {} } };
  assert.equal(a._enableSampleBed('rain-bed', rainBed), true);
  assert.ok(log.includes('src:connect:trim') && log.includes('trim:connect:rainbed'), 'rain bed routes through its trim into the bed gain');
  assert.equal(a._enableSampleBed('rain-bed', { g: null }), false);
  assert.equal(a._enableSampleBed('missing', rainBed), false);
});

test('audioSamples: audio.js keeps the synthesised fallbacks behind every recorded cue', () => {
  const src = readFileSync(join(ROOT, 'src', 'audio.js'), 'utf8');
  for (const needle of [
    "_playSample('siren'",
    "_playSample('intrusion-siren'",
    "_playSample('freezer-siren'",
    "_playSample('wind-gust'",
    "_playSample(`thunder-${k}`",
    "_playSample(`rain-${k}`",
    '_enableSampleBed(\'rain-bed\', this.rainBed)',
    '_enableSampleBed(\'wind-bed\', this.windBed)',
    '_preloadSamples();',
  ]) {
    assert.ok(src.includes(needle), `audio.js missing ${needle}`);
  }
  assert.match(src, /if \(this\._playSample\(`thunder-\$\{k\}`, cfg\.gain, \{ send: cfg\.send, bus: 'amb' \}\)\) return;[\s\S]{0,160}renderThunder\(k, \{ seed:/);
  assert.match(src, /if \(this\._playSample\(`rain-\$\{k\}`, cfg\.gain, \{ send: cfg\.send, bus: 'amb' \}\)\) return;[\s\S]{0,160}renderRainOneShot\(k, \{ seed:/);
  assert.match(src, /if \(this\._playSample\('wind-gust', gustGain, \{ send: 0\.22, bus: 'amb' \}\)\) return;[\s\S]{0,200}renderWindGust\(\{ seed:/);
  assert.match(src, /if \(this\._playSample\('siren', 0\.35, \{ send: 0\.2 \}\)\) return;[\s\S]{0,600}_playBuffer\(buf, 0, 0\.19, \{ send: 0\.2 \}\);/);
  assert.match(src, /if \(this\._playSample\('intrusion-siren', 0\.18, \{ send: 0\.25 \}\)\) return;[\s\S]{0,600}_playBuffer\(buf, 0, 0\.1, \{ send: 0\.25 \}\);/);
  assert.match(src, /if \(this\._playSample\('freezer-siren', 0\.12, \{ send: 0\.24 \}\)\) return;[\s\S]{0,600}_playBuffer\(buf, 0, 0\.078, \{ send: 0\.24 \}\);/);
});

test('audioSamples: sw.js PRECACHE includes the sample module and all 13 recorded Ogg files', () => {
  const sw = readFileSync(join(ROOT, 'sw.js'), 'utf8');
  assert.ok(sw.includes("'./src/audioSamples.js'"));
  for (const key of SAMPLE_KEYS) assert.ok(sw.includes(`'./assets/audio/${key}.ogg'`), `sw.js missing ${key}.ogg`);
  assert.ok(sw.includes("'./assets/audio/thunder-near.ogg'"));
});
