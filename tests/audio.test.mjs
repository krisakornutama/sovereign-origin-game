// tests/audio.test.mjs — audio groups stay safe without a Web Audio context (Node / muted)

import test from 'node:test';
import assert from 'node:assert/strict';
import { AudioEngine } from '../src/audio.js';

test('audio: all 6 sound groups are callable headless and ambience follows day/night/storm', () => {
  const a = new AudioEngine();
  const names = [
    'click', 'relay', 'info', 'warn', 'critical', 'siren', // UI + alert + crisis
    'rain', 'thunder', 'storm', // weather
    'rainLight', 'rainHeavy', 'rainStorm', 'thunderDistant', 'thunderNear', 'thunderRoll', // S15b weather variants
    'backup', 'backupArpeggio', 'levelup', 'jobDone', 'fanfare', // system / progress
    'countdown', 'freezerSiren', // crisis warnings
    'rooster', 'roosterFar', 'chickens', 'intrusionSiren', 'rest', 'meditate', 'study', // S15b cues + wellbeing SFX
    'ambienceDay', 'ambienceNight', 'ambienceStorm', // ambience bed
  ];
  for (const n of names) assert.doesNotThrow(() => a.play(n), `play(${n}) must not throw`);
  assert.equal(a.ctx, null, 'no AudioContext is created in Node');
  a.setAmbience('storm');
  assert.equal(a.ambienceKind, 'storm');
  a.setAmbience('night');
  assert.equal(a.ambienceKind, 'night');
  a.setAmbience('unknown');
  assert.equal(a.ambienceKind, 'day');
  a.setMuted(true);
  a.unlock();
  assert.doesNotThrow(() => a.play('jobDone'));
});
