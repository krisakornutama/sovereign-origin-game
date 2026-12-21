// tests/s15j.test.mjs — S15j natural alerts & sirens: headless safety + no raw saw/square in alert voices.

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { AudioEngine } from '../src/audio.js';

test('s15j: modal alert + additive siren helpers are safe no-ops without an AudioContext', () => {
  const a = new AudioEngine();
  assert.equal(a._sirenBuffer({ seconds: 0.5 }), null, 'no siren buffer is rendered headless');
  assert.doesNotThrow(() => a._modalTone(523.25));
  assert.doesNotThrow(() => a._modalTone(880, { modes: [[1, 1, 1], [2.76, 0.4, 0.5]], beat: 3.2, mallet: 0.18 }));
  assert.doesNotThrow(() => a._playBuffer(null, 0, 0.2));
  for (const name of ['warn', 'critical', 'siren', 'intrusionSiren', 'freezerSiren']) {
    assert.doesNotThrow(() => a.play(name), `play(${name})`);
  }
  assert.equal(a.history.length, 5);
  assert.equal(a.ctx, null, 'no AudioContext is created headless');
  assert.doesNotThrow(() => { a._warn(); a._critical(); a._siren(); a._intrusionSiren(); a._freezerSiren(); });
  assert.equal(a.ctx, null);
});

test('s15j: warn/critical use modal resonators and sirens use additive buffers — no raw saw/square oscillators', () => {
  const src = readFileSync(new URL('../src/audio.js', import.meta.url), 'utf8');
  const body = (from, to) => {
    const i = src.indexOf(from);
    const j = src.indexOf(to, i + from.length);
    assert.ok(i >= 0 && j > i, `body ${from} exists`);
    return src.slice(i, j);
  };
  const warn = body('_warn() {', 'S15j critical:');
  const critical = body('_critical() {', 'S15j air-raid siren:');
  const siren = body('_siren() {', 'S15i cock-a-doodle-doo:');
  const intrusion = body('_intrusionSiren() {', 'S15j freezer alarm:');
  const freezer = body('_freezerSiren() {', 'S15f/S15h storm gust:');
  const sirenBuf = body('_sirenBuffer({ seconds = 2.58', 'S15h: build the shared hall impulse');

  for (const [name, b] of [['warn', warn], ['critical', critical], ['siren', siren], ['intrusionSiren', intrusion], ['freezerSiren', freezer]]) {
    assert.ok(!/sawtooth|square/.test(b), `${name} has no sawtooth/square oscillator`);
  }
  assert.ok(/_modalTone\(523\.25/.test(warn), 'warn uses a modal resonator on E5');
  assert.ok(/_modalTone\(f,/.test(critical) && /_modalTone\(f \* 0\.5/.test(critical), 'critical layers modal resonators at f and f/2');
  assert.ok(/_sirenBuffer\(/.test(siren) && /_sirenBuffer\(/.test(intrusion) && /_sirenBuffer\(/.test(freezer), 'all three sirens use _sirenBuffer');

  // Rendered siren material: additive harmonics, cosine contour, formant weighting, tanh drive, stereo twin.
  assert.ok(/Math\.cos\(Math\.PI \* uc \/ up\)/.test(sirenBuf), 'rise/fall contour is cosine-eased');
  assert.ok(/formant = \[1050, 650\]/.test(sirenBuf) && /Math\.pow\(\(hf - F0\) \/ BW, 2\)/.test(sirenBuf), 'horn formant weights shape harmonics');
  assert.ok(/Math\.tanh\(drive \* sl\)/.test(sirenBuf) && /stepR = step \* 1\.0009/.test(sirenBuf), 'soft tanh drive + detuned right channel');
  assert.ok(!/createOscillator/.test(sirenBuf), 'siren buffer uses no oscillator nodes (pure additive render)');

  // Original timing and pitch centres are kept.
  assert.ok(/523\.25/.test(warn) && /784/.test(warn), 'warn keeps E5 + G5');
  assert.ok(/659\.25 : 880/.test(critical), 'critical keeps alternating 880/659.25 Hz');
  assert.ok(/cycleDur: 0\.86, f1: 470, f2: 1040/.test(siren), 'air-raid siren keeps 470↔1040 Hz / 0.86 s cycles');
  assert.ok(/cycleDur: 0\.96, f1: 470, f2: 980/.test(intrusion), 'intrusion siren keeps 470↔980 Hz / 0.96 s cycles');
  assert.ok(/cycleDur: 0\.62, f1: 760, f2: 1120/.test(freezer), 'freezer siren keeps 760↔1120 Hz / 0.62 s cycles');
});
