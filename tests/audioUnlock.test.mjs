// tests/audioUnlock.test.mjs — audio must unlock on every device/browser gesture and retry resume.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { AudioEngine } from '../src/audio.js';

function fakeCtx() {
  return {
    state: 'suspended',
    resumeCalls: 0,
    allow: false,
    resume() {
      this.resumeCalls += 1;
      if (!this.allow) return Promise.reject(new Error('blocked'));
      this.state = 'running';
      return Promise.resolve();
    },
  };
}

test('audio unlock: suspended context retries resume on every gesture and handles interrupted state', async () => {
  const a = new AudioEngine();
  const ctx = fakeCtx();
  a.ctx = ctx;
  a.unlocked = true;
  a.muted = false;
  a._resumeContext(); // first gesture blocked
  assert.equal(ctx.resumeCalls, 1);
  assert.equal(ctx.state, 'suspended');
  ctx.allow = true;
  a._resumeContext(); // next gesture (touchend/click) resumes
  await Promise.resolve();
  assert.equal(ctx.resumeCalls, 2);
  assert.equal(ctx.state, 'running');
  a._resumeContext(); // running -> no extra resume
  assert.equal(ctx.resumeCalls, 2);
  ctx.state = 'interrupted'; // iOS interruption
  a._resumeContext();
  assert.equal(ctx.resumeCalls, 3);
  assert.equal(ctx.state, 'running');
});

test('audio unlock: play() retries resume when the context is still suspended', () => {
  const a = new AudioEngine();
  const ctx = fakeCtx();
  a.ctx = ctx;
  a.unlocked = true;
  a.muted = false;
  let clicked = 0;
  a._click = () => { clicked += 1; };
  a.play('click');
  assert.equal(ctx.resumeCalls, 1);
  assert.equal(clicked, 1);
});

test('audio unlock: unmuting and raising volume resume a suspended context; muting does not', () => {
  const a = new AudioEngine();
  const ctx = fakeCtx();
  a.ctx = ctx;
  a.master = { gain: { setTargetAtTime() {} } };
  a._syncPiano = () => {};
  a._syncPianoBgm = () => {};
  a.unlocked = true;
  a.setMuted(true);
  assert.equal(ctx.resumeCalls, 0, 'muting must not wake the context');
  a.setMuted(false);
  assert.equal(ctx.resumeCalls, 1, 'unmuting resumes the suspended context');
  a.setVolume(0.5);
  assert.equal(ctx.resumeCalls, 2, 'volume change resumes the suspended context');
  a.setVolume(0);
  assert.equal(ctx.resumeCalls, 2, 'volume 0 does not try to resume');
});

test('audio unlock: unlock() stays safe headless and never throws when resume is refused', () => {
  const a = new AudioEngine();
  const ctx = fakeCtx();
  a._ctx = () => ctx;
  a.setMix = () => {};
  a._preloadSamples = () => {};
  a._resumeContext = AudioEngine.prototype._resumeContext;
  assert.doesNotThrow(() => a.unlock());
  assert.equal(a.unlocked, true);
  assert.equal(ctx.resumeCalls, 1);
});

test('audio unlock: main.js listens to desktop and mobile gesture events', () => {
  const src = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
  for (const ev of ['pointerdown', 'mousedown', 'touchstart', 'touchend', 'click', 'keydown']) {
    assert.ok(new RegExp(`['"]${ev}['"]`).test(src), `main.js must listen for ${ev} to unlock audio`);
  }
  assert.match(src, /function unlockAudio\(\)\s*\{\s*if \(audio\) audio\.unlock\(\);/);
  assert.match(src, /toast\.audio_blocked/);
});
