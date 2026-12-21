// tests/s15i.test.mjs — S15i organic audio: vocal contour helper + headless safety of rendered voices.

import test from 'node:test';
import assert from 'node:assert/strict';
import { AudioEngine, vocalContour } from '../src/audio.js';

test('s15i: vocalContour() interpolates [u, Hz] points smoothly, holds endpoints and bounds jitter', () => {
  const pts = [[0, 600], [0.3, 900], [1, 480]];
  const c = vocalContour(pts, 41, 0, () => 0.5);
  assert.equal(c.length, 41);
  assert.equal(c[0], 600);
  assert.equal(c[40], 480);
  assert.ok(c[12] > 800 && c[12] < 960, `near peak ${c[12]}`);
  assert.ok(c[20] < c[12], 'falls after the peak');
  for (let i = 1; i < c.length; i++) assert.ok(Math.abs(c[i] - c[i - 1]) < 220, `smooth step ${i}`);

  // Jitter stays inside ±3 % and is deterministic with the same random source.
  const seeded = () => { let s = 12345; return () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648); };
  const j1 = vocalContour(pts, 32, 0.03, seeded());
  const j2 = vocalContour(pts, 32, 0.03, seeded());
  assert.deepEqual([...j1], [...j2], 'deterministic with the same random source');
  const base = vocalContour(pts, 32, 0, () => 0.5);
  for (let i = 1; i < 31; i++) {
    assert.ok(j1[i] >= base[i] * 0.969 - 1e-3 && j1[i] <= base[i] * 1.031 + 1e-3, `jitter band at ${i}`);
  }
  assert.equal(j1[0], 600, 'start endpoint steady');
  assert.equal(j1[31], 480, 'end endpoint steady');

  // Robust on empty / malformed input, always returns a Float32Array.
  assert.equal(vocalContour([], 8, 0)[0], 440);
  assert.equal(vocalContour(null, 8, 0).length, 8);
  assert.equal(vocalContour([[0, 300]], 4, 0)[3], 300);
  assert.ok(vocalContour([[0, 300], [1, 600]], 2, 5, () => 0.5) instanceof Float32Array);
});

test('s15i: rendered voices are safe no-ops without an AudioContext (piano buffer, modal click/relay/bell, voice call)', () => {
  const a = new AudioEngine();
  assert.equal(a._makeBuffer(0.1, () => {}), null, 'no buffer is rendered headless');
  assert.equal(a._pianoBuffer(440, 1.4, 1), null, 'no piano buffer is rendered headless');
  assert.doesNotThrow(() => a._playBuffer(null, 0, 0.2));
  assert.doesNotThrow(() => a._voiceCall([[0, 600], [1, 900]], { gain: 0.1, flutter: { rate: 20, depth: 0.08 }, breath: 0.02 }));
  assert.doesNotThrow(() => a._pianoNote(440, 0, 0.05, 1));
  for (const name of ['click', 'relay', 'info', 'warn', 'critical', 'jobDone', 'levelup', 'fanfare', 'rooster', 'roosterFar', 'chickens']) {
    assert.doesNotThrow(() => a.play(name), `play(${name})`);
  }
  assert.equal(a.ctx, null, 'no AudioContext is created headless');
  assert.equal(a.clickSeq, 0, 'locked/muted play() never advances the click sequence');

  // Direct calls still stay safe headless and record nothing unexpected for rendered voices.
  assert.doesNotThrow(() => a._click());
  assert.equal(a.clickSeq, 1);
  assert.doesNotThrow(() => a._relay());
  assert.doesNotThrow(() => a._bell(440, { dur: 1 }));
  assert.equal(a.ctx, null);
});
