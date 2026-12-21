// tests/s15h.test.mjs — S15h studio audio engine: click humanisation + headless safety of the new voices.

import test from 'node:test';
import assert from 'node:assert/strict';
import { AudioEngine, clickHumanize } from '../src/audio.js';

test('s15h: clickHumanize() is deterministic, micro (pitch ±4 %), alternates pan and varies gain', () => {
  const seq = Array.from({ length: 9 }, (_, i) => clickHumanize(i));
  for (const c of seq) {
    assert.ok(c.pitch >= 0.96 && c.pitch <= 1.04, `pitch ${c.pitch}`);
    assert.ok(Math.abs(c.pan) >= 0.055 && Math.abs(c.pan) <= 0.085, `pan ${c.pan}`);
    assert.ok(c.gain >= 1 && c.gain <= 1.16 + 1e-9, `gain ${c.gain}`);
  }
  assert.deepEqual(clickHumanize(3), clickHumanize(3), 'deterministic per sequence number');
  for (let i = 0; i < 8; i++) assert.ok(Math.sign(seq[i].pan) === -Math.sign(seq[i + 1].pan), `pan alternates at ${i}`);
  assert.ok(new Set(seq.map((c) => c.pitch)).size >= 5, 'pitch varies');
  assert.equal(new Set(seq.map((c) => c.gain)).size, 5, 'gain takes 5 values');
  assert.ok(seq.some((c) => c.pan < 0) && seq.some((c) => c.pan > 0), 'both sides are panned');
  assert.deepEqual(clickHumanize(-4), clickHumanize(0), 'negative seq clamps to 0');
  assert.deepEqual(clickHumanize('x'), clickHumanize(0), 'invalid seq clamps to 0');
});

test('s15h: the studio engine starts empty and every new voice is a safe no-op without an AudioContext', () => {
  const a = new AudioEngine();
  assert.equal(a.ctx, null);
  assert.equal(a.mixBus, null);
  assert.equal(a.glue, null);
  assert.equal(a.eq, null);
  assert.equal(a.reverbIn, null);
  assert.equal(a.reverbConv, null);
  assert.equal(a.reverbReturn, null);
  assert.equal(a.clickSeq, 0);
  assert.equal(a._impulseResponse(), null, 'no impulse buffer is built in Node');

  const calls = [
    () => a._click(), () => a._relay(), () => a._info(), () => a._warn(), () => a._critical(), () => a._siren(),
    () => a._freezerSiren(), () => a._jobDone(), () => a._backupArpeggio(), () => a._levelup(), () => a._fanfare(),
    () => a._countdown(), () => a._boot(), () => a._rest(), () => a._meditate(), () => a._study(),
    () => a._thunder('near'), () => a._thunder('distant'), () => a._thunder('roll'), () => a._rain('storm'),
    () => a._rain('heavy'), () => a._rain('light'), () => a._droplets(3, 0, 0.2), () => a._windGust(),
    () => a._rooster(), () => a._chickens(), () => a._bell(440), () => a._fm(880), () => a._pluck(330),
    () => a._pianoNote(440, 0, 0.05, 1), () => a._tone({ freq: 440, vibrato: { rate: 5, depth: 3 }, filter: { type: 'lowpass', freq: 900 }, send: 0.3, pan: 0.2 }),
    () => a._noise({ attack: 0.2, hold: 0.4, send: 0.3, pan: -0.2 }), () => a._out(null), () => a._startReverb(),
  ];
  for (const fn of calls) assert.doesNotThrow(fn);
  assert.equal(a.ctx, null, 'no AudioContext is created headless');

  // play() still records cues headless; the click sequence counter still advances (so the first
  // real click after unlock is not always the same sample).
  a.play('click');
  a.play('study');
  assert.deepEqual(a.history.map((h) => h.name), ['click', 'study']);
  assert.equal(a.clickSeq, 1);
});
