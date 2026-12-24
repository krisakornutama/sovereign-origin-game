// tests/pianoBgm.test.mjs — looping soft-piano background music bed (piano-bgm sample).
import test from 'node:test';
import assert from 'node:assert/strict';
import { SAMPLE_URLS, isSampleKey } from '../src/audioSamples.js';
import { AudioEngine, mixProfile } from '../src/audio.js';

test('pianoBgm: manifest maps piano-bgm to a local Ogg file', () => {
  assert.equal(SAMPLE_URLS['piano-bgm'], './assets/audio/piano-bgm.ogg');
  assert.equal(isSampleKey('piano-bgm'), true);
});

test('pianoBgm: mixProfile sets a gentle loop gain by period/weather/stress and silences it under reduce motion', () => {
  const day = mixProfile({ clockMin: 12 * 60, weather: 'SUNNY', stress: 20 });
  const dawn = mixProfile({ clockMin: 5 * 60 + 10, weather: 'SUNNY', stress: 20 });
  const dusk = mixProfile({ clockMin: 18 * 60, weather: 'SUNNY', stress: 20 });
  const night = mixProfile({ clockMin: 23 * 60, weather: 'SUNNY', stress: 20 });
  const heavy = mixProfile({ clockMin: 12 * 60, weather: 'HEAVY_RAIN', stress: 20 });
  const storm = mixProfile({ clockMin: 12 * 60, weather: 'STORM', stress: 20 });
  const tense = mixProfile({ clockMin: 12 * 60, weather: 'SUNNY', stress: 85 });
  const rm = mixProfile({ clockMin: 12 * 60, weather: 'SUNNY', stress: 20, reduceMotion: true });
  assert.ok(day.pianoBgmGain >= 0.18 && day.pianoBgmGain <= 0.24, 'day gain ' + day.pianoBgmGain);
  assert.ok(night.pianoBgmGain < dusk.pianoBgmGain && dusk.pianoBgmGain < day.pianoBgmGain, 'night < dusk < day');
  assert.ok(dawn.pianoBgmGain < day.pianoBgmGain);
  assert.ok(storm.pianoBgmGain < heavy.pianoBgmGain && heavy.pianoBgmGain < day.pianoBgmGain, 'weather ducks the loop');
  assert.ok(tense.pianoBgmGain < day.pianoBgmGain, 'stress ducks the loop');
  assert.equal(day.pianoOn, true);
  assert.equal(rm.pianoBgmGain, 0);
  assert.equal(rm.pianoOn, false);
});

test('pianoBgm: _syncPianoBgm starts one seamless loop through its own gain and fades to the profile level', () => {
  const a = new AudioEngine();
  const log = [];
  let started = 0, stopped = 0;
  const gains = [];
  a.mixBus = { tag: 'bus' };
  a.ctx = {
    currentTime: 12,
    createBufferSource() {
      return {
        buffer: null,
        loop: false,
        connect(d) { log.push('src:connect:' + (d && d.tag ? d.tag : '?')); },
        start() { started++; },
        stop() { stopped++; },
        disconnect() {},
      };
    },
    createGain() {
      return {
        tag: 'bgm',
        gain: { value: 0, setTargetAtTime(t) { gains.push(t); } },
        connect(d) { log.push('gain:connect:' + (d && d.tag ? d.tag : '?')); },
        disconnect() {},
      };
    },
  };
  a.unlocked = true;
  a.samples['piano-bgm'] = { duration: 126.72 };
  a.profile = { pianoOn: true, pianoBgmGain: 0.14 };
  a._syncPianoBgm();
  assert.ok(a.pianoBgm, 'loop created');
  assert.equal(a.pianoBgm.src.loop, true);
  assert.equal(a.pianoBgm.src.buffer, a.samples['piano-bgm']);
  assert.equal(started, 1);
  assert.ok(log.includes('src:connect:bgm'));
  assert.ok(log.includes('gain:connect:bus'));
  assert.equal(gains[gains.length - 1], 0.14);
  // A second sync never stacks another loop.
  a._syncPianoBgm();
  assert.equal(started, 1);
  // Profile change fades the same loop to the new gain.
  a.profile = { ...a.profile, pianoBgmGain: 0.08 };
  a._syncPianoBgm();
  assert.equal(started, 1);
  assert.equal(gains[gains.length - 1], 0.08);
  // Mute stops and removes the loop; unmute starts it again.
  a.muted = true;
  a._syncPianoBgm();
  assert.equal(a.pianoBgm, null);
  assert.equal(stopped, 1);
  a.muted = false;
  a._syncPianoBgm();
  assert.ok(a.pianoBgm);
  assert.equal(started, 2);
  // reduce motion (pianoOn false) stops the loop.
  a.profile = { ...a.profile, pianoOn: false, pianoBgmGain: 0 };
  a._syncPianoBgm();
  assert.equal(a.pianoBgm, null);
  assert.equal(stopped, 2);
});

test('pianoBgm: missing sample requests a load and keeps procedural piano as fallback until it decodes', () => {
  const a = new AudioEngine();
  let loads = 0;
  a._loadSample = (k) => { loads++; assert.equal(k, 'piano-bgm'); return Promise.resolve(null); };
  a.mixBus = {};
  a.ctx = {
    currentTime: 0,
    createBufferSource() { return { buffer: null, loop: false, connect() {}, start() {}, stop() {}, disconnect() {} }; },
    createGain() { return { gain: { value: 0, setTargetAtTime() {} }, connect() {}, disconnect() {} }; },
  };
  a.unlocked = true;
  a.profile = { pianoOn: true, pianoBgmGain: 0.14 };
  a._syncPianoBgm();
  assert.equal(a.pianoBgm, null);
  assert.equal(loads, 1);
  a.samples['piano-bgm'] = { duration: 126.72 };
  a._onSampleLoaded('piano-bgm');
  assert.ok(a.pianoBgm && a.pianoBgm.src.loop === true);
  assert.equal(a.pianoBgm.src.buffer, a.samples['piano-bgm']);
});
