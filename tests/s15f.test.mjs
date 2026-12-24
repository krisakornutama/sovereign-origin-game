// tests/s15f.test.mjs — S15f audio audibility: howling wind bed, gust swells, louder storm/siren, sound-test i18n.

import test from 'node:test';
import assert from 'node:assert/strict';
import { AudioEngine, mixProfile, moodSfx } from '../src/audio.js';
import { hasKey, setLang, t } from '../src/i18n.js';

test('s15f: wind bed follows the sky — sunny silent, cloudy breeze, heavy rain stronger, storm howls', () => {
  const sunny = mixProfile({ clockMin: 12 * 60, weather: 'SUNNY' });
  const cloudy = mixProfile({ clockMin: 12 * 60, weather: 'CLOUDY' });
  const heavy = mixProfile({ clockMin: 12 * 60, weather: 'HEAVY_RAIN' });
  const storm = mixProfile({ clockMin: 12 * 60, weather: 'STORM' });

  assert.equal(sunny.windGain, 0);
  assert.ok(cloudy.windGain > 0 && cloudy.windGain < heavy.windGain, `cloudy ${cloudy.windGain} < heavy ${heavy.windGain}`);
  assert.ok(cloudy.windGain >= 0.05, `cloudy breeze is audible on small speakers (${cloudy.windGain})`);
  assert.ok(heavy.windGain < storm.windGain, `heavy ${heavy.windGain} < storm ${storm.windGain}`);
  assert.ok(storm.windGain >= 0.15, `storm wind is a full howl (${storm.windGain})`);
  assert.equal(storm.sky, 'storm');
  assert.equal(cloudy.sky, 'cloudy');

  // The profile key must change when only the sky changes (sunny ↔ cloudy share period/ambience/piano).
  assert.notEqual(sunny.key, cloudy.key, 'wind bed change is audible in the mix key');
  assert.notEqual(cloudy.key, heavy.key);
  assert.notEqual(heavy.key, storm.key);
});

test('s15f: rain bed and wind rise together; storm rain is louder than heavy rain', () => {
  const heavy = mixProfile({ weather: 'HEAVY_RAIN' });
  const storm = mixProfile({ weather: 'STORM' });
  assert.ok(storm.rainGain > 0.12, `storm rain ${storm.rainGain}`);
  assert.ok(heavy.rainGain > 0.05 && heavy.rainGain < storm.rainGain, `heavy rain ${heavy.rainGain}`);
  // Existing mood invariants still hold.
  assert.equal(storm.humGain, 0.05);
  assert.equal(storm.thunder.auto, true);
  assert.equal(mixProfile({ weather: 'SUNNY' }).rainGain, 0);
});

test('s15f: gust swells are automatic when the wind is up and ordered by weather severity', () => {
  const sunny = mixProfile({ weather: 'SUNNY' });
  const cloudy = mixProfile({ weather: 'CLOUDY' });
  const heavy = mixProfile({ weather: 'HEAVY_RAIN' });
  const storm = mixProfile({ weather: 'STORM' });

  assert.equal(sunny.gust.auto, false);
  for (const p of [cloudy, heavy, storm]) {
    assert.equal(p.gust.auto, true);
    assert.ok(p.gust.firstMs[1] > p.gust.firstMs[0] && p.gust.firstMs[0] > 0);
    assert.ok(p.gust.gapMs[1] > p.gust.gapMs[0]);
  }
  assert.ok(storm.gust.firstMs[0] < heavy.gust.firstMs[0], 'storm gusts arrive first');
  assert.ok(storm.gust.gapMs[0] < cloudy.gust.gapMs[0], 'storm gusts are more frequent');
  assert.ok(storm.gust.firstMs[1] <= 5000, 'the first storm gust is within seconds');
});

test('s15f: reduce-motion stops the wind bed and auto-gusts for every weather', () => {
  for (const weather of ['SUNNY', 'CLOUDY', 'HEAVY_RAIN', 'STORM']) {
    const full = mixProfile({ clockMin: 12 * 60, weather });
    const rm = mixProfile({ clockMin: 12 * 60, weather, reduceMotion: true });
    assert.equal(rm.windGain, 0, `${weather} wind off`);
    assert.equal(rm.gust.auto, false, `${weather} gust off`);
    assert.equal(rm.rainGain, 0, `${weather} rain off`);
    assert.equal(rm.pianoOn, false);
    assert.notEqual(rm.key, full.key);
    assert.deepEqual(rm.sfx, full.sfx, 'one-shot SFX keep the same mood tilt');
  }
});

test('s15f: windGust is a full-strength one-shot (not tilted) and AudioEngine records it headless', () => {
  const night = mixProfile({ clockMin: 23 * 60, weather: 'STORM' });
  assert.deepEqual(moodSfx('windGust', night), { freqScale: 1, gainScale: 1 });

  const a = new AudioEngine();
  assert.doesNotThrow(() => a.play('windGust'));
  assert.equal(a.history[a.history.length - 1].name, 'windGust');
  assert.equal(a.windBed, null, 'no wind nodes in Node');
  assert.equal(a.ctx, null);

  // Setting the storm mix keeps the wind gain on the engine profile; reduce-motion zeroes it.
  a.setMix(mixProfile({ weather: 'STORM' }));
  assert.equal(a.profile.windGain, 0.17);
  assert.equal(a.ambienceKind, 'storm');
  a.setMix(mixProfile({ weather: 'STORM', reduceMotion: true }));
  assert.equal(a.profile.windGain, 0);
  // Muted engine still records what was requested and stays safe.
  a.setMuted(true);
  a.unlock();
  a.play('siren');
  assert.equal(a.history[a.history.length - 1].name, 'siren');
  assert.equal(a.ctx, null);
});

test('s15f: i18n has TH/EN copy for the sound-test controls and the audio hint toasts', () => {
  const keys = [
    'life.settings.soundTest',
    'life.soundtest.siren', 'life.soundtest.intruder', 'life.soundtest.thunder',
    'life.soundtest.storm', 'life.soundtest.wind', 'life.soundtest.rain',
    'toast.audio_on', 'toast.audio_muted',
  ];
  for (const k of keys) {
    assert.ok(hasKey(k), `missing key ${k}`);
    setLang('th');
    const th = t(k);
    setLang('en');
    const en = t(k);
    assert.ok(th.length > 0 && en.length > 0 && th !== k && en !== k, `${k} translated`);
    assert.notEqual(th, en, `${k} differs TH vs EN`);
    assert.ok(th !== en || k.startsWith('life.settings.'), `${k} distinct copy`);
  }
  setLang('th');
});
