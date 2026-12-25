// tests/ambience.test.mjs — S36 nature ambience: breeze/leaves, rain-on-roof, crickets and
// bird/owl call renderers + pure mix profile gains.

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  renderBreezeBed,
  renderRoofRainBed,
  renderCricketsBed,
  renderBirdCall,
  weatherStats,
} from '../src/weatherAudio.js';
import { mixProfile, natureGains, AudioEngine } from '../src/audio.js';

const rmsOf = (spec) => {
  const st = weatherStats(spec);
  return Math.sqrt((st.rmsL * st.rmsL + st.rmsR * st.rmsR) / 2);
};
const decorrelated = (spec) => {
  const [L, R] = spec.channels;
  let dot = 0, sl = 0, sr = 0;
  for (let i = 0; i < Math.min(L.length, R.length); i++) {
    dot += L[i] * R[i];
    sl += L[i] * L[i];
    sr += R[i] * R[i];
  }
  return dot / Math.sqrt(Math.max(1e-12, sl * sr));
};
const zcr = (spec) => {
  const [L, R] = spec.channels;
  let x = 0, n = 0;
  for (const ch of [L, R]) {
    for (let i = 1; i < ch.length; i++) {
      if ((ch[i - 1] < 0) !== (ch[i] < 0)) x++;
      n++;
    }
  }
  return x / Math.max(1, n);
};

test('S36 breeze bed: seamless decorrelated stereo loop, deterministic, audible but not harsh', () => {
  const a = renderBreezeBed();
  const b = renderBreezeBed();
  const st = weatherStats(a);
  assert.equal(a.kind, 'breeze');
  assert.equal(a.sampleRate, 16000);
  assert.equal(a.seconds, 9);
  assert.equal(a.channels.length, 2);
  assert.ok(st.peak > 0.25 && st.peak <= 0.95, `peak ${st.peak}`);
  const rms = rmsOf(a);
  assert.ok(rms > 0.15 && rms < 0.45, `breeze rms ${rms}`);
  assert.ok(decorrelated(a) < 0.75, 'stereo sides are decorrelated');
  for (let i = 0; i < a.channels[0].length; i++) assert.ok(Number.isFinite(a.channels[0][i] + a.channels[1][i]));
  assert.deepEqual(Array.from(a.channels[0].slice(2000, 2200)), Array.from(b.channels[0].slice(2000, 2200)), 'same seed -> same PCM');
  assert.notDeepEqual(Array.from(renderBreezeBed({ seed: 7 }).channels[0].slice(2000, 2200)), Array.from(a.channels[0].slice(2000, 2200)));
});

test('S36 roof rain bed: balanced wash + patter/drip transients with a spiky crest, deterministic', () => {
  const a = renderRoofRainBed();
  const b = renderRoofRainBed();
  const st = weatherStats(a);
  const rms = rmsOf(a);
  assert.equal(a.kind, 'roof');
  assert.equal(a.sampleRate, 16000);
  assert.equal(a.seconds, 9);
  assert.equal(a.channels.length, 2);
  assert.ok(st.peak > 0.4 && st.peak <= 0.95, `peak ${st.peak}`);
  assert.ok(rms > 0.1 && rms < 0.35, `roof rms ${rms}`);
  assert.ok(st.peak / rms > 2.5, `drip/patter crest ${(st.peak / rms).toFixed(2)}`);
  assert.ok(decorrelated(a) < 0.85, 'roof sides are decorrelated');
  assert.deepEqual(Array.from(a.channels[1].slice(4000, 4150)), Array.from(b.channels[1].slice(4000, 4150)), 'same seed -> same PCM');
});

test('S36 crickets bed: night insect chirps concentrated in high pulsed tones, deterministic loop', () => {
  const a = renderCricketsBed();
  const b = renderCricketsBed();
  const st = weatherStats(a);
  const rms = rmsOf(a);
  assert.equal(a.kind, 'crickets');
  assert.equal(a.sampleRate, 16000);
  assert.equal(a.seconds, 8);
  assert.equal(a.channels.length, 2);
  assert.ok(st.peak > 0.2 && st.peak <= 0.9, `peak ${st.peak}`);
  assert.ok(rms > 0.03 && rms < 0.16, `crickets rms ${rms}`);
  assert.ok(zcr(a) > 0.2, `carrier is high-pitched (zcr ${zcr(a).toFixed(2)})`);
  assert.ok(decorrelated(a) < 0.8, 'crickets are spread across the field (panned voices, not mono-identical)');
  assert.deepEqual(Array.from(a.channels[0].slice(1000, 1100)), Array.from(b.channels[0].slice(1000, 1100)), 'same seed -> same PCM');
});

test('S36 bird/owl calls: four distinct deterministic phrases, owl is the lowest and slowest', () => {
  const kinds = ['chirp', 'whistle', 'trill', 'owl'];
  const specs = {};
  for (const k of kinds) {
    const s = renderBirdCall(k, { seed: 11, pan: 0.2 });
    const same = renderBirdCall(k, { seed: 11, pan: 0.2 });
    specs[k] = s;
    assert.equal(s.kind, k);
    assert.equal(s.sampleRate, 16000);
    assert.equal(s.channels.length, 2);
    const st = weatherStats(s);
    assert.ok(st.peak > 0.15 && st.peak <= 0.9, `${k} peak ${st.peak}`);
    assert.ok(rmsOf(s) > 0.03, `${k} rms ${rmsOf(s)}`);
    assert.deepEqual(Array.from(s.channels[0].slice(50, 350)), Array.from(same.channels[0].slice(50, 350)), `${k} deterministic per seed`);
  }
  assert.ok(specs.owl.seconds > specs.chirp.seconds && specs.owl.seconds > specs.whistle.seconds, 'owl phrase is longer');
  assert.ok(zcr(specs.owl) < zcr(specs.chirp), `owl pitch (${zcr(specs.owl).toFixed(3)}) below chirp (${zcr(specs.chirp).toFixed(3)})`);
  assert.notDeepEqual(
    Array.from(renderBirdCall('chirp', { seed: 12 }).channels[0].slice(50, 350)),
    Array.from(specs.chirp.channels[0].slice(50, 350)),
    'different seed -> different phrase',
  );
});

test('S36 mixProfile: nature beds + bird/owl schedule follow sky, time of day and reduce-motion', () => {
  const day = mixProfile({ clockMin: 12 * 60, weather: 'SUNNY', rainLevel: 0 });
  const cloudy = mixProfile({ clockMin: 12 * 60, weather: 'CLOUDY', rainLevel: 0 });
  const heavy = mixProfile({ clockMin: 12 * 60, weather: 'HEAVY_RAIN', rainLevel: 0.5 });
  const storm = mixProfile({ clockMin: 12 * 60, weather: 'STORM', rainLevel: 1 });
  const night = mixProfile({ clockMin: 23 * 60, weather: 'SUNNY', rainLevel: 0 });
  const cloudyNight = mixProfile({ clockMin: 23 * 60, weather: 'CLOUDY', rainLevel: 0 });
  const dusk = mixProfile({ clockMin: 18 * 60 + 30, weather: 'SUNNY', rainLevel: 0 });
  const rm = mixProfile({ clockMin: 12 * 60, weather: 'SUNNY', reduceMotion: true });

  assert.ok(day.breezeGain > 0.05 && day.breezeGain < cloudy.breezeGain, 'cloudy breeze stronger than clear day');
  assert.ok(cloudy.breezeGain > 0.15, `cloudy breeze ${cloudy.breezeGain}`);
  assert.equal(day.roofGain, 0);
  assert.equal(day.cricketGain, 0);
  assert.ok(Array.isArray(day.nature.birds) && day.nature.birds.length > 0 && day.nature.owl === false, 'clear day has birds');
  assert.ok(day.nature.gapMs[0] >= 1500 && day.nature.gapMs[1] <= 8000, 'day birds phrase with breathing room');
  assert.ok(cloudy.nature.birds.length > 0, 'cloudy day still has occasional birds');

  assert.ok(heavy.roofGain > 0.1 && heavy.roofGain < storm.roofGain, `roof swells with sky/arc (${heavy.roofGain} < ${storm.roofGain})`);
  assert.ok(Math.abs(heavy.roofGain - 0.34 * 0.5) < 0.002, 'roof detail follows the rain arc level');
  assert.ok(heavy.breezeGain > 0 && heavy.breezeGain < cloudy.breezeGain, 'heavy-rain breeze stays audible but calmer than cloudy');
  assert.deepEqual(heavy.nature.birds, [], 'no bird calls in heavy rain');
  assert.equal(storm.nature.birds.length + (storm.nature.owl ? 1 : 0), 0, 'no bird/owl calls in a storm');
  assert.equal(storm.cricketGain, 0);

  assert.ok(night.cricketGain >= 0.25, `night crickets ${night.cricketGain}`);
  assert.equal(night.nature.owl, true, 'night has the owl caller');
  assert.deepEqual(night.nature.birds, []);
  assert.ok(cloudyNight.cricketGain >= 0.25 && cloudyNight.breezeGain > night.breezeGain, 'cloudy night keeps crickets + stronger breeze');
  assert.ok(dusk.cricketGain > 0.08 && dusk.cricketGain < night.cricketGain, 'dusk fades crickets in');
  assert.ok(dusk.nature.birds.length > 0, 'dusk still has birds');

  assert.equal(rm.breezeGain + rm.roofGain + rm.cricketGain, 0, 'reduce-motion silences every nature bed');
  assert.equal(rm.nature.birds.length, 0);
  assert.equal(rm.nature.owl, false);
  assert.deepEqual(natureGains({ ...day, nature: false }, 1), { breezeGain: 0, roofGain: 0, cricketGain: 0 });
  assert.deepEqual(natureGains(null, 1), { breezeGain: 0, roofGain: 0, cricketGain: 0 });
});

test('S36 AudioEngine: new nature cues are callable/recorded headless and beds stay inert without a context', () => {
  const a = new AudioEngine();
  for (const n of ['birdChirp', 'birdWhistle', 'birdTrill', 'owl']) {
    assert.doesNotThrow(() => a.play(n));
    assert.equal(a.history[a.history.length - 1].name, n);
  }
  assert.equal(a.ctx, null);
  assert.equal(a.natureTimer, 0);
  assert.equal(a.breezeBed, null);
  assert.doesNotThrow(() => a.setMix(mixProfile({ clockMin: 23 * 60, weather: 'SUNNY' })));
  assert.doesNotThrow(() => a.setMuted(true));
  assert.doesNotThrow(() => a.unlock());
  assert.equal(a.natureTimer, 0, 'no nature timer without an AudioContext');
  assert.doesNotThrow(() => a.setBedLevels(0.1, 0.05, 0.5));
  assert.doesNotThrow(() => a._applyNatureBeds(a.profile, 1));
});
