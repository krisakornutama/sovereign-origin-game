// tests/s15b.test.mjs — S15b audio & mood: pure mix profile, dawn cues, SFX tilt, headless safety.

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AudioEngine,
  DAWN_SLOTS,
  PIANO_VOICINGS,
  mixProfile,
  periodOf,
  dawnCue,
  moodSfx,
  pickThunder,
} from '../src/audio.js';
import { hasKey, setLang, t } from '../src/i18n.js';

test('s15b: periodOf buckets the day into dawn / day / dusk / night (wraps over days)', () => {
  const cases = [
    [0, 'night'],
    [299, 'night'], // 04:59
    [300, 'dawn'], // 05:00
    [419, 'dawn'], // 06:59
    [420, 'day'], // 07:00
    [1019, 'day'], // 16:59
    [1020, 'dusk'], // 17:00
    [1169, 'dusk'], // 19:29
    [1170, 'night'], // 19:30
    [1439, 'night'],
    [1440 + 360, 'dawn'], // Day 2 06:00
    [1440 * 5 + 12 * 60, 'day'],
  ];
  for (const [clock, want] of cases) assert.equal(periodOf(clock), want, `periodOf(${clock})`);
});

test('s15b: dawnCue fires rooster → far rooster → chickens only inside the 05:00–06:30 windows', () => {
  assert.equal(dawnCue(299), null); // 04:59
  assert.deepEqual(dawnCue(300), { name: 'rooster', key: 'rooster:0' });
  assert.deepEqual(dawnCue(329), { name: 'rooster', key: 'rooster:0' });
  assert.equal(dawnCue(330), null); // quiet gap 05:30–05:45
  assert.equal(dawnCue(344), null);
  assert.deepEqual(dawnCue(345), { name: 'roosterFar', key: 'roosterFar:0' });
  assert.deepEqual(dawnCue(374), { name: 'roosterFar', key: 'roosterFar:0' });
  assert.deepEqual(dawnCue(375), { name: 'chickens', key: 'chickens:0' });
  assert.deepEqual(dawnCue(389), { name: 'chickens', key: 'chickens:0' });
  assert.equal(dawnCue(390), null); // 06:30 done
  assert.equal(dawnCue(720), null);
  // Same clock on the next day is a fresh cue key (so the rooster crows again).
  assert.deepEqual(dawnCue(1440 + 305), { name: 'rooster', key: 'rooster:1' });
  assert.notEqual(dawnCue(305).key, dawnCue(1440 + 305).key);
  // Every slot maps to a real sound name and has a positive window.
  for (const s of DAWN_SLOTS) {
    assert.ok(['rooster', 'roosterFar', 'chickens'].includes(s.cue));
    assert.ok(s.to > s.from);
  }
  assert.equal(dawnCue(-1), null);
  assert.equal(dawnCue(undefined), null);
});

test('s15b: piano voicings are gentle (quiet gain, long decay, ascending scale)', () => {
  const names = ['dawn', 'day', 'dusk', 'night', 'storm', 'tense'];
  for (const n of names) {
    const v = PIANO_VOICINGS[n];
    assert.ok(v, `voicing ${n}`);
    assert.ok(v.notes.length >= 6, `${n} has a scale`);
    for (let i = 1; i < v.notes.length; i++) assert.ok(v.notes[i] > v.notes[i - 1], `${n} scale ascends`);
    assert.ok(v.gain > 0 && v.gain <= 0.07, `${n} gain is quiet (${v.gain})`);
    assert.ok(v.dur >= 2, `${n} notes ring (${v.dur}s)`);
    assert.ok(v.gap[0] > 0 && v.gap[1] > v.gap[0], `${n} gap range`);
  }
  // Night is slower and lower than day; dawn is brighter (higher register) than night.
  assert.ok(PIANO_VOICINGS.night.gap[0] > PIANO_VOICINGS.day.gap[0]);
  assert.ok(PIANO_VOICINGS.night.notes[0] < PIANO_VOICINGS.day.notes[0]);
  assert.ok(PIANO_VOICINGS.dawn.notes[PIANO_VOICINGS.dawn.notes.length - 1] > PIANO_VOICINGS.night.notes[PIANO_VOICINGS.night.notes.length - 1]);
});

test('s15b: mixProfile follows time of day — day / dusk / night / dawn ambience, piano and SFX tilt', () => {
  const day = mixProfile({ clockMin: 12 * 60, weather: 'SUNNY' });
  assert.equal(day.period, 'day');
  assert.equal(day.ambience, 'day');
  assert.equal(day.piano, 'day');
  assert.equal(day.pianoOn, true);
  assert.equal(day.humGain, 0.022);
  assert.equal(day.rainGain, 0);
  assert.equal(day.thunder.auto, false);
  assert.equal(day.sfx.freqScale, 1);

  const night = mixProfile({ clockMin: 23 * 60, weather: 'SUNNY' });
  assert.equal(night.period, 'night');
  assert.equal(night.ambience, 'night');
  assert.equal(night.piano, 'night');
  assert.equal(night.humGain, 0.015);
  assert.ok(night.pianoGapMs[0] > day.pianoGapMs[0], 'night piano is slower');
  assert.ok(night.sfx.freqScale < 1 && night.sfx.gainScale < day.sfx.gainScale, 'night SFX are lower and softer');

  const dawn = mixProfile({ clockMin: 5 * 60 + 10, weather: 'CLOUDY' });
  assert.equal(dawn.period, 'dawn');
  assert.equal(dawn.ambience, 'day');
  assert.equal(dawn.piano, 'dawn');
  assert.ok(dawn.sfx.freqScale > 1, 'dawn SFX are brighter');

  const dusk = mixProfile({ clockMin: 18 * 60, weather: 'SUNNY' });
  assert.equal(dusk.period, 'dusk');
  assert.equal(dusk.piano, 'dusk');
  assert.ok(dusk.sfx.freqScale < 1 && dusk.sfx.freqScale > night.sfx.freqScale);
});

test('s15b: storm + heavy rain add rain bed and auto-thunder; cloudy stays dry', () => {
  const storm = mixProfile({ clockMin: 12 * 60, weather: 'STORM' });
  assert.equal(storm.ambience, 'storm');
  assert.equal(storm.piano, 'storm');
  assert.equal(storm.humGain, 0.05);
  assert.ok(storm.rainGain >= 0.07);
  assert.equal(storm.thunder.auto, true);
  assert.ok(storm.thunder.firstMs[0] >= 3000 && storm.thunder.firstMs[0] <= 6000, 'first storm thunder arrives within seconds');
  assert.ok(storm.thunder.gapMs[1] > storm.thunder.gapMs[0]);
  assert.ok(storm.thunder.nearChance > 0 && storm.thunder.rollChance > 0);

  const heavy = mixProfile({ clockMin: 12 * 60, weather: 'HEAVY_RAIN' });
  assert.equal(heavy.ambience, 'day');
  assert.ok(heavy.rainGain > 0 && heavy.rainGain < storm.rainGain);
  assert.equal(heavy.thunder.auto, true);
  assert.ok(heavy.thunder.firstMs[0] >= 18000, 'heavy-rain thunder is occasional');
  assert.ok(heavy.thunder.nearChance < storm.thunder.nearChance, 'storm has more close strikes');

  const cloudy = mixProfile({ clockMin: 12 * 60, weather: 'CLOUDY' });
  assert.equal(cloudy.rainGain, 0);
  assert.equal(cloudy.thunder.auto, false);

  // Night storm keeps the storm ambience and storm voicing.
  const nightStorm = mixProfile({ clockMin: 2 * 60, weather: 'STORM' });
  assert.equal(nightStorm.period, 'night');
  assert.equal(nightStorm.ambience, 'storm');
  assert.equal(nightStorm.piano, 'storm');
});

test('s15b: high stress / active crisis switch the piano to the tense voicing and sharpen SFX', () => {
  const calm = mixProfile({ clockMin: 12 * 60, stress: 20 });
  const mid = mixProfile({ clockMin: 12 * 60, stress: 50 });
  const high = mixProfile({ clockMin: 12 * 60, stress: 85 });
  const crisis = mixProfile({ clockMin: 12 * 60, stress: 10, crisis: true });
  assert.equal(calm.piano, 'day');
  assert.equal(calm.stressBand, 'low');
  assert.equal(calm.tense, false);
  assert.equal(mid.stressBand, 'mid');
  assert.equal(mid.piano, 'day');
  assert.ok(mid.sfx.freqScale > calm.sfx.freqScale);
  assert.equal(high.piano, 'tense');
  assert.equal(high.tense, true);
  assert.equal(high.stressBand, 'high');
  assert.ok(high.sfx.freqScale > calm.sfx.freqScale && high.sfx.gainScale > calm.sfx.gainScale);
  assert.equal(crisis.piano, 'tense');
  assert.equal(crisis.tense, true);
  assert.notEqual(calm.key, high.key);
  assert.notEqual(calm.key, crisis.key);
  // Stress is clamped: out-of-range values behave like 0 / 100.
  assert.equal(mixProfile({ stress: -50 }).stressBand, 'low');
  assert.equal(mixProfile({ stress: 500 }).stressBand, 'high');
  // A storm stays a storm even under high stress (weather wins the voicing).
  assert.equal(mixProfile({ weather: 'STORM', stress: 95 }).piano, 'storm');
  assert.equal(mixProfile({ weather: 'STORM', stress: 95 }).ambience, 'storm');
});

test('s15b: reduce-motion stops every looping bed but keeps the SFX tilt', () => {
  for (const weather of ['SUNNY', 'HEAVY_RAIN', 'STORM']) {
    const full = mixProfile({ clockMin: 12 * 60, weather });
    const rm = mixProfile({ clockMin: 12 * 60, weather, reduceMotion: true });
    assert.equal(rm.reduceMotion, true);
    assert.equal(rm.pianoOn, false);
    assert.equal(rm.humGain, 0);
    assert.equal(rm.rainGain, 0);
    assert.equal(rm.thunder.auto, false);
    assert.deepEqual(rm.sfx, full.sfx, 'one-shot SFX keep the same mood tilt');
    assert.notEqual(rm.key, full.key);
    // Same inputs → same key (main.js uses it to avoid redundant setMix calls).
    assert.equal(mixProfile({ clockMin: 12 * 60, weather, reduceMotion: true }).key, rm.key);
  }
});

test('s15b: pickThunder only answers during auto-thunder windows and spreads near / roll / distant', () => {
  const storm = mixProfile({ weather: 'STORM' });
  assert.equal(pickThunder(storm, () => 0), 'thunderNear');
  assert.equal(pickThunder(storm, () => 0.5), 'thunderRoll');
  assert.equal(pickThunder(storm, () => 0.99), 'thunderDistant');
  const dry = mixProfile({ weather: 'SUNNY' });
  assert.equal(pickThunder(dry, () => 0.1), null);
  const rm = mixProfile({ weather: 'STORM', reduceMotion: true });
  assert.equal(pickThunder(rm, () => 0.1), null);
  assert.equal(pickThunder(null), null);
  // Default randomness always returns a valid thunder name in a storm.
  for (let i = 0; i < 20; i++) assert.ok(['thunderNear', 'thunderRoll', 'thunderDistant'].includes(pickThunder(storm)));
});

test('s15b: moodSfx tilts only the soft / UI sounds — alerts, sirens and new one-shots stay full strength', () => {
  const night = mixProfile({ clockMin: 23 * 60 });
  for (const name of ['click', 'relay', 'info', 'warn', 'jobDone', 'levelup', 'backup', 'backupArpeggio', 'fanfare']) {
    const s = moodSfx(name, night);
    assert.equal(s.freqScale, night.sfx.freqScale, `${name} pitch tilt`);
    assert.equal(s.gainScale, night.sfx.gainScale, `${name} gain tilt`);
  }
  for (const name of ['critical', 'siren', 'intrusionSiren', 'freezerSiren', 'countdown', 'rest', 'meditate', 'study', 'rooster', 'thunderNear', 'rainStorm']) {
    assert.deepEqual(moodSfx(name, night), { freqScale: 1, gainScale: 1 }, `${name} is not tilted`);
  }
  assert.deepEqual(moodSfx('info', null), { freqScale: 1, gainScale: 1 });
});

test('s15b: AudioEngine plays every new cue headless, records cue history and never schedules loops in Node', () => {
  const a = new AudioEngine();
  const names = [
    'rooster', 'roosterFar', 'chickens',
    'intrusionSiren',
    'rest', 'meditate', 'study',
    'thunderDistant', 'thunderNear', 'thunderRoll', 'thunder',
    'rainLight', 'rainHeavy', 'rainStorm', 'rain',
  ];
  for (const n of names) {
    assert.doesNotThrow(() => a.play(n), `play(${n}) must not throw`);
    assert.equal(a.history[a.history.length - 1].name, n, `history records ${n}`);
    assert.equal(typeof a.history[a.history.length - 1].at, 'number');
  }
  assert.equal(a.ctx, null, 'no AudioContext in Node');
  assert.ok(!a.pianoTimer, 'no piano timer is scheduled without an AudioContext');

  // History is capped so it can never grow without bound during a long session.
  for (let i = 0; i < 100; i++) a.play('click');
  assert.equal(a.history.length, 64);

  // Mix + mute + unlock are all safe headless; a muted engine still records what was requested.
  assert.doesNotThrow(() => a.setMix(mixProfile({ clockMin: 23 * 60, weather: 'STORM' })));
  assert.equal(a.ambienceKind, 'storm');
  assert.equal(a.profile.piano, 'storm');
  a.setMuted(true);
  a.unlock();
  assert.doesNotThrow(() => a.play('meditate'));
  assert.equal(a.history[a.history.length - 1].name, 'meditate');
  assert.equal(a.ctx, null);
  assert.ok(!a.pianoTimer);
  a.setMuted(false);
  assert.doesNotThrow(() => a.setMix(null));
  assert.doesNotThrow(() => a.setMix(mixProfile({ reduceMotion: true })));
  assert.equal(a.profile.pianoOn, false);
});

test('s15b: camLightning cycles through four deterministic strike styles with quiet gaps (paint-only)', async () => {
  const { camLightning, LIGHTNING_KINDS } = await import('../src/ui/charts.js');
  assert.deepEqual(LIGHTNING_KINDS, ['fork', 'sheet', 'double', 'distant']);
  assert.equal(camLightning(0.6), null, 'quiet gap between strikes (also the reduce-motion frame)');
  const seen = new Set();
  let active = 0;
  let quiet = 0;
  let maxAlpha = 0;
  for (let i = 0; i < 600; i++) {
    const t = i * 0.05; // 30 s → ~11 cycles, every style at least twice
    const a = camLightning(t);
    assert.deepEqual(camLightning(t), a, 'deterministic for a given t');
    if (a === null) { quiet++; continue; }
    active++;
    seen.add(a.kind);
    assert.ok(a.alpha > 0 && a.alpha <= 0.24, `alpha in range (${a.alpha})`);
    assert.ok(a.x >= 0.18 && a.x <= 0.82, `strike x in frame (${a.x})`);
    assert.equal(typeof a.bolt, 'boolean');
    if (a.bolt) assert.ok(a.kind === 'fork' || a.kind === 'double', 'only fork / double draw a bolt');
    const later = camLightning(t + 2.6 * 4);
    if (later) assert.equal(later.kind, a.kind, 'style repeats every 4 cycles');
    maxAlpha = Math.max(maxAlpha, a.alpha);
  }
  assert.equal(seen.size, 4, `all four styles appear (${[...seen].join(',')})`);
  assert.ok(active > 60 && quiet > 100, 'flashes are intermittent, not constant');
  assert.ok(maxAlpha >= 0.15, 'at least one style is a bright flash');
});

test('s15b: i18n keys for the wellbeing dim overlay exist in TH and EN with distinct copy', () => {
  const keys = ['rest', 'meditate', 'study'].flatMap((a) => [`mood.${a}.kicker`, `mood.${a}.title`, `mood.${a}.sub`]);
  for (const k of keys) {
    assert.ok(hasKey(k), `missing key ${k}`);
    setLang('th');
    const th = t(k);
    setLang('en');
    const en = t(k);
    assert.ok(th.length > 0 && en.length > 0 && th !== k && en !== k, `${k} translated`);
    if (!k.endsWith('.kicker')) assert.notEqual(th, en, `${k} differs TH vs EN`);
  }
  setLang('th');
});
