// tests/rainArc.test.mjs — S24: rain sound follows one continuous arc across a rainy spell
// (soft start -> heavy middle -> gentle fade) instead of a loud one-shot and then silence.
// Pure logic tests + source guards for the engine wiring; no DOM, no AudioContext.

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { rainArcLevel, rainSpellAt, rainLevelAt, RAIN_ARC_FLOOR } from '../src/weather.js';
import { AudioEngine, mixProfile } from '../src/audio.js';

const audioSrc = readFileSync(new URL('../src/audio.js', import.meta.url), 'utf8');
const mainSrc = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');

function makeSave(days, clockMin, current) {
  return {
    clockMin,
    weather: { weatherSeed: 1, current: current || 'SUNNY', days, lastBlockKey: 'qa:0' },
    settings: { reduceMotion: false },
    crisis: { active: null },
    freezer: { tempC: -18, criticalC: -12 },
  };
}
const day = (n, blocks) => ({ day: n, season: 'monsoon', main: blocks[2], blocks, baseTempC: 27 });
const single = (w) => day(1, ['SUNNY', 'SUNNY', w, 'SUNNY']);

test('rainArc: intensity envelope is deterministic, audible light at both ends (never silent) and heaviest in the middle', () => {
  assert.equal(RAIN_ARC_FLOOR, 0.75);
  assert.equal(rainArcLevel(0), RAIN_ARC_FLOOR, 'first drop of the spell is already light rain, not silence');
  assert.equal(rainArcLevel(1), RAIN_ARC_FLOOR, 'last drop eases to light rain, not silence');
  assert.equal(rainArcLevel(0.5), 1);
  const pts = [0.05, 0.15, 0.3, 0.5, 0.7, 0.9, 0.97].map(rainArcLevel);
  for (let i = 1; i < 4; i++) assert.ok(pts[i] > pts[i - 1], 'rising into the middle');
  for (let i = 5; i < pts.length; i++) assert.ok(pts[i] < pts[i - 1], 'easing back down');
  assert.ok(pts[0] >= RAIN_ARC_FLOOR && pts[0] < 0.85, `starts strong: ${pts.slice(0, 2)}`);
  assert.ok(pts[5] < 0.9 && pts[6] >= RAIN_ARC_FLOOR && pts[6] < 0.85, `ends strong: ${pts.slice(5)}`);
  assert.equal(rainArcLevel(0.25), rainArcLevel(0.75), 'symmetric build and fade');
  assert.equal(rainArcLevel(2), rainArcLevel(1), 'clamped');
  assert.equal(rainArcLevel(-1), rainArcLevel(0), 'clamped');
  // A storm paused at the very first minute still has a clearly audible bed (mix scales the floor).
  const startStorm = makeSave([single('STORM')], 12 * 60, 'STORM');
  const startLevel = rainLevelAt(startStorm, 12 * 60);
  assert.equal(startLevel, RAIN_ARC_FLOOR);
  const startMix = mixProfile({ weather: 'STORM', rainLevel: startLevel });
  assert.ok(startMix.rainGain >= 0.08 && startMix.windGain >= 0.06, `audible onset mix ${JSON.stringify({ r: startMix.rainGain, w: startMix.windGain })}`);
  assert.ok(startMix.rainGain < mixProfile({ weather: 'STORM', rainLevel: 1 }).rainGain, 'still lighter than the storm peak');
});

test('rainArc: a single heavy-rain block ramps from light to heavy and back, and is silent outside', () => {
  const start = 12 * 60; // block 2 (12:00-18:00)
  const sunny = makeSave([single('SUNNY')], start, 'SUNNY');
  assert.equal(rainSpellAt(sunny, start).rainy, false);
  assert.equal(rainLevelAt(sunny, start), 0);

  const atStart = rainSpellAt(makeSave([single('HEAVY_RAIN')], start, 'HEAVY_RAIN'), start);
  assert.equal(atStart.rainy, true);
  assert.equal(atStart.storm, false);
  assert.equal(atStart.blocks, 1);
  assert.equal(atStart.startClock, start);
  assert.equal(atStart.endClock, start + 360);
  assert.equal(atStart.progress, 0);
  assert.equal(atStart.level, RAIN_ARC_FLOOR);

  const heavy = makeSave([single('HEAVY_RAIN')], start + 180, 'HEAVY_RAIN');
  const mid = rainSpellAt(heavy, start + 180);
  assert.equal(mid.progress, 0.5);
  assert.equal(mid.level, 1);

  const late = rainSpellAt(makeSave([single('HEAVY_RAIN')], start + 300, 'HEAVY_RAIN'), start + 300);
  assert.ok(late.level > RAIN_ARC_FLOOR && late.level < 0.92, `late block eases: ${late.level}`);

  const early = rainSpellAt(makeSave([single('HEAVY_RAIN')], start + 60, 'HEAVY_RAIN'), start + 60);
  assert.ok(early.level > RAIN_ARC_FLOOR && early.level < mid.level, `starts light: ${early.level}`);

  // The pure function never mutates the save.
  const s = makeSave([single('HEAVY_RAIN')], start + 100, 'HEAVY_RAIN');
  const before = JSON.stringify(s);
  rainSpellAt(s, start + 100);
  rainLevelAt(s, start + 100);
  assert.equal(JSON.stringify(s), before);
});

test('rainArc: contiguous rainy blocks merge into one spell so monsoon/storm does not reset at 6h boundaries', () => {
  // 18:00 heavy -> 00:00 storm -> 06:00 heavy, then 12:00 clear. 3 blocks = 18 h = 1080 min.
  const start = 18 * 60;
  const days = [
    day(1, ['SUNNY', 'SUNNY', 'SUNNY', 'HEAVY_RAIN']),
    day(2, ['STORM', 'HEAVY_RAIN', 'SUNNY', 'SUNNY']),
  ];
  const at = (clock, current) => rainSpellAt(makeSave(days, clock, current), clock);
  const first = at(start + 180, 'HEAVY_RAIN');
  assert.equal(first.rainy, true);
  assert.equal(first.blocks, 3);
  assert.equal(first.startClock, start);
  assert.equal(first.endClock, start + 1080);
  assert.ok(Math.abs(first.level - rainArcLevel(1 / 6)) < 1e-9, `first block early level ${first.level}`);

  // Boundary between block 1 and block 2 stays high (no dip to silence and restart).
  const beforeBoundary = at(start + 360 - 1, 'HEAVY_RAIN');
  assert.ok(beforeBoundary.level > 0.8, `no reset before boundary: ${beforeBoundary.level}`);
  const afterBoundary = at(start + 360 + 2, 'STORM');
  assert.ok(afterBoundary.level > 0.8, `still high after boundary: ${afterBoundary.level}`);

  // Peak lands at the middle of the whole 18h spell (next day 03:00), then fades to the end.
  const peak = at(start + 540, 'STORM');
  assert.equal(peak.progress, 0.5);
  assert.equal(peak.level, 1);
  const storm = at(start + 400, 'STORM');
  assert.equal(storm.storm, true);
  assert.equal(storm.rainy, true);
  const tail = at(start + 1080 - 10, 'HEAVY_RAIN');
  assert.ok(tail.level >= RAIN_ARC_FLOOR && tail.level < 0.85, `stays strong at the end of the spell: ${tail.level}`);

  // Clear sky after the spell is dry.
  const dry = rainSpellAt(makeSave(days, start + 1080, 'SUNNY'), start + 1080);
  assert.equal(dry.rainy, false);
  assert.equal(dry.level, 0);
});

test('rainArc: a hand-edited/forced rainy current sky (schedule mismatch) plays at full level', () => {
  const forced = makeSave([single('SUNNY')], 12 * 60, 'STORM');
  const sp = rainSpellAt(forced, 12 * 60);
  assert.equal(sp.rainy, true);
  assert.equal(sp.storm, true);
  assert.equal(sp.forced, true);
  assert.equal(sp.level, 1);
  assert.equal(rainLevelAt(forced, 12 * 60), 1);
  // The normal save (current synced to the schedule) at the very start of rain sits on the
  // audible light-rain floor (the old zero start made a paused storm onset completely silent).
  const synced = makeSave([single('HEAVY_RAIN')], 12 * 60, 'HEAVY_RAIN');
  assert.equal(rainLevelAt(synced, 12 * 60), RAIN_ARC_FLOOR);
  assert.ok(rainLevelAt(synced, 12 * 60) > 0);
});

test('rainArc: rainLevel scales the weather bed gain (and wind) but never crisis-only rain or reduce-motion', () => {
  const heavyLight = mixProfile({ weather: 'HEAVY_RAIN', rainLevel: 0.2 });
  const heavyFull = mixProfile({ weather: 'HEAVY_RAIN', rainLevel: 1 });
  assert.ok(heavyLight.rainGain > 0 && heavyLight.rainGain < heavyFull.rainGain);
  assert.ok(Math.abs(heavyLight.rainGain - heavyFull.rainGain * 0.2) < 1e-9);
  assert.ok(Math.abs(heavyLight.windGain - heavyFull.windGain * 0.2) < 1e-9);
  assert.equal(heavyLight.rainLevel, 0.2);
  assert.equal(heavyLight.key, heavyFull.key, 'the key stays stable so the arc does not re-trigger setMix');

  const stormHalf = mixProfile({ weather: 'STORM', rainLevel: 0.5 });
  const stormFull = mixProfile({ weather: 'STORM', rainLevel: 1 });
  assert.ok(Math.abs(stormHalf.rainGain - stormFull.rainGain * 0.5) < 1e-9);
  assert.ok(Math.abs(stormHalf.windGain - stormFull.windGain * 0.5) < 1e-9);

  // Default (no rainLevel) keeps the old peak numbers pure helpers/tests rely on.
  assert.equal(heavyFull.rainGain, 0.14);
  assert.equal(stormFull.rainGain, 0.24);

  // Crisis-only rain (thermal spike under a clear sky) is not tied to the weather spell arc:
  // the rain bed stays full strength and full tone while the sky is clear.
  const thermal = mixProfile({ weather: 'SUNNY', crisisId: 'thermal_spike', rainLevel: 0 });
  assert.equal(thermal.rainGain, 0.14);
  assert.equal(thermal.rainLevel, 0);
  assert.equal(thermal.rainTone, 1);
  // A clear/cloudy sky reports rainLevel 0 even though the stale level argument is 1.
  assert.equal(mixProfile({ weather: 'CLOUDY' }).rainLevel, 0);
  assert.equal(mixProfile({ weather: 'SUNNY' }).rainLevel, 0);
  assert.equal(mixProfile({ weather: 'HEAVY_RAIN', rainLevel: 0.4 }).rainTone, 0.4);
  // Reduce motion still silences every looping bed at any level.
  assert.equal(mixProfile({ weather: 'STORM', rainLevel: 1, reduceMotion: true }).rainGain, 0);
  assert.equal(mixProfile({ weather: 'STORM', rainLevel: 1, reduceMotion: true }).windGain, 0);
});

test('rainArc: main.js drives the live arc every frame and starts rain with the soft light cue', () => {
  assert.ok(/import \{ rainLevelAt, rainSpellAt \} from '\.\/weather\.js'/.test(mainSrc));
  const mixFn = mainSrc.slice(mainSrc.indexOf('function currentMix()'), mainSrc.indexOf('/**', mainSrc.indexOf('function currentMix()')));
  assert.ok(/rainLevel: state \? rainLevelAt\(state, state\.clockMin\) : 1/.test(mixFn));
  assert.ok(/if \(typeof audio\.setBedLevels === 'function'\) audio\.setBedLevels\(mix\.rainGain, mix\.windGain, mix\.rainTone \?\? 1\);/.test(mainSrc));
  const helper = mainSrc.slice(mainSrc.indexOf('function isNewRainSpell(key)'), mainSrc.indexOf('function processEvents(events)'));
  assert.ok(/const suffix = String\(key \|\| ''\)\.split\(':'\)\.slice\(1\)\.join\(':'\)/.test(helper));
  assert.ok(/if \(suffix !== blockKey\) return true/.test(helper), 'synthetic QA alerts always count as a new spell');
  assert.ok(/const sp = rainSpellAt\(state, clock\)/.test(helper) && /return !\(sp\.rainy && sp\.startClock < blockStart\)/.test(helper), 'real continuation blocks suppress the onset cue');
  const rainBranch = mainSrc.slice(mainSrc.indexOf("key.startsWith('RAIN_START')"), mainSrc.indexOf("key.startsWith('BACKUP_OK')"));
  assert.ok(/if \(isNewRainSpell\(key\)\) audio\.play\('rainLight'\)/.test(rainBranch), 'rain starts with the soft cue (new spell only)');
  assert.ok(!/rainHeavy/.test(rainBranch), 'no heavy burst at rain start');
  const stormBranch = mainSrc.slice(mainSrc.indexOf("key.startsWith('STORM_START')"), mainSrc.indexOf("key.startsWith('RAIN_START')"));
  assert.ok(/if \(isNewRainSpell\(key\)\) audio\.play\('rainLight'\)/.test(stormBranch) && /audio\.play\('thunderNear'\)/.test(stormBranch) && !/rainStorm/.test(stormBranch));
});

test('rainArc: engine glides the bed through a tone filter and routes the recorded loop through it too', () => {
  assert.ok(/setBedLevels\(rainGain, windGain, rainLevel = 1\)/.test(audioSrc));
  assert.ok(/this\.rainBed\.g\.gain\.setTargetAtTime\(g, now, 0\.35\)/.test(audioSrc));
  assert.ok(/this\.rainBed\.filter\.frequency\.setTargetAtTime\(700 \+ 11500 \* Math\.pow\(lv, 1\.4\), now, 0\.4\)/.test(audioSrc));
  assert.ok(/const lp = ctx\.createBiquadFilter\(\);[\s\S]{0,120}lp\.type = 'lowpass'/.test(audioSrc));
  assert.ok(/this\.rainBed = \{ g, src: L\.src, srcR: R\.src, filter: lp \}/.test(audioSrc));
  // The recorded rain sample must reach the filter (not bypass it straight into the gain node).
  const enable = audioSrc.slice(audioSrc.indexOf('_enableSampleBed(key, bed) {'), audioSrc.indexOf('/**', audioSrc.indexOf('_enableSampleBed(key, bed) {')));
  assert.ok(/const dest = bed\.filter \|\| bed\.g;/.test(enable) && /src\.connect\(dest\)/.test(enable) && /tg\.connect\(dest\)/.test(enable));
  // Headless engine stays a safe no-op for the new per-frame hook.
  const a = new AudioEngine();
  assert.doesNotThrow(() => a.setBedLevels(0.1, 0.05, 0.5));
  assert.doesNotThrow(() => a.setMix(mixProfile({ weather: 'STORM', rainLevel: 0.3 })));
  assert.ok(Math.abs(a.profile.rainGain - 0.072) < 1e-9);
});

test('rainArc: storm sound stays clearly audible at the end of the spell (11:57 tail) and unlock applies the profile hum, not legacy ambience', () => {
  assert.ok(RAIN_ARC_FLOOR >= 0.7, 'rain bed keeps most of its strength through the whole spell');
  const tailSave = makeSave([single('STORM')], 17 * 60 + 57, 'STORM');
  const tailSpell = rainSpellAt(tailSave, 17 * 60 + 57);
  assert.ok(tailSpell.rainy && tailSpell.storm);
  assert.ok(tailSpell.level >= 0.7 && tailSpell.level < 0.85, 'tail level ' + tailSpell.level);
  const tailMix = mixProfile({ weather: 'STORM', rainLevel: tailSpell.level });
  const peakMix = mixProfile({ weather: 'STORM', rainLevel: 1 });
  assert.ok(tailMix.rainGain >= 0.16, 'tail rainGain ' + tailMix.rainGain);
  assert.ok(tailMix.windGain >= 0.13, 'tail windGain ' + tailMix.windGain);
  assert.ok(tailMix.rainGain >= peakMix.rainGain * 0.7, 'tail keeps at least 70% of peak rain gain');
  const heavyTail = rainSpellAt(makeSave([single('HEAVY_RAIN')], 17 * 60 + 50, 'HEAVY_RAIN'), 17 * 60 + 50);
  const heavyMix = mixProfile({ weather: 'HEAVY_RAIN', rainLevel: heavyTail.level });
  assert.ok(heavyMix.rainGain >= 0.09, 'heavy tail rainGain ' + heavyMix.rainGain);
  const unlockStart = audioSrc.indexOf('unlock() {');
  const unlockFn = audioSrc.slice(unlockStart, audioSrc.indexOf('/** Apply a mixProfile() result', unlockStart));
  assert.ok(/this[.]setMix[(]this[.]profile[)]/.test(unlockFn), 'unlock applies the profile mix');
  assert.ok(!/this[.]setAmbience[(]/.test(unlockFn), 'unlock no longer overrides the hum with legacy setAmbience levels');
});
