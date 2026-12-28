// tests/audioContinuity.test.mjs — audio continuity: weather beds keep playing for the whole
// active weather/visual rain, and incident alarms repeat for as long as the incident is active.

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { AudioEngine, INCIDENT_ALARM, incidentAlarm, mixProfile } from '../src/audio.js';

const audioSrc = readFileSync(new URL('../src/audio.js', import.meta.url), 'utf8');
const mainSrc = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');

const state = (over = {}) => ({
  settings: { reduceMotion: false },
  crisis: { active: null },
  freezer: { tempC: -18, criticalC: -12 },
  ...over,
});

test('continuity: rainfall audio matches the CAM-01 rain condition (weather + active crisis)', () => {
  // A dry sky with no incident stays silent.
  const dry = mixProfile({ clockMin: 12 * 60, weather: 'SUNNY' });
  assert.equal(dry.rainGain, 0);
  assert.equal(dry.windGain, 0);
  assert.equal(dry.sky, 'clear');

  // storm_outage draws a storm on CAM-01 -> audio storm ambience, rain + wind beds.
  const outage = mixProfile({ clockMin: 12 * 60, weather: 'SUNNY', crisis: true, crisisId: 'storm_outage' });
  assert.equal(outage.rainGain, 0.24);
  assert.equal(outage.windGain, 0.17);
  assert.equal(outage.sky, 'storm');
  assert.equal(outage.ambience, 'storm');
  assert.equal(outage.piano, 'storm');

  // thermal_spike draws rain on CAM-01 -> heavy rain bed even under a sunny sky.
  const thermal = mixProfile({ clockMin: 12 * 60, weather: 'SUNNY', crisis: true, crisisId: 'thermal_spike' });
  assert.equal(thermal.rainGain, 0.14);
  assert.ok(thermal.windGain > 0, 'thermal rain has the matching breeze');
  assert.equal(thermal.sky, 'heavy');
  assert.notEqual(thermal.key, dry.key, 'crisis rain changes the audible mix key');

  // A storm still wins over a thermal crisis (storm bed, not heavy-rain bed).
  const stormyThermal = mixProfile({ clockMin: 12 * 60, weather: 'STORM', crisis: true, crisisId: 'thermal_spike' });
  assert.equal(stormyThermal.rainGain, 0.24);
  assert.equal(stormyThermal.sky, 'storm');

  // Legacy crisis:true without an id keeps the old dry behaviour (no phantom rain).
  const legacy = mixProfile({ clockMin: 12 * 60, weather: 'SUNNY', crisis: true });
  assert.equal(legacy.rainGain, 0);
  assert.equal(legacy.tense, true);

  // Reduce-motion still silences all looping beds, including crisis-driven rain.
  const rm = mixProfile({ clockMin: 12 * 60, weather: 'SUNNY', crisisId: 'storm_outage', reduceMotion: true });
  assert.equal(rm.rainGain, 0);
  assert.equal(rm.windGain, 0);
});

test('continuity: rain beds are raised and the onset accent is soft so the arc carries the whole spell', () => {
  const storm = mixProfile({ weather: 'STORM' });
  const heavy = mixProfile({ weather: 'HEAVY_RAIN' });
  assert.ok(heavy.rainGain >= 0.12, `heavy rain bed ${heavy.rainGain}`);
  assert.ok(storm.rainGain >= 0.2, `storm rain bed ${storm.rainGain}`);
  assert.ok(storm.rainGain > heavy.rainGain);

  // S24: the bed gain glides (0.35 s) through a tone filter; the onset accent is now much
  // softer than the old burst so the slowly rising bed is the rain, not a start pop.
  assert.ok(/this\.rainBed\.g\.gain\.setTargetAtTime\(g, now, 0\.35\)/.test(audioSrc));
  assert.ok(/k === 'storm' \? \{ gain: 0\.28, send: 0\.16 \} : \{ gain: 0\.24, send: 0\.14 \}/.test(audioSrc));
  assert.ok(/k === 'light' \? \{ gain: 0\.2, send: 0\.14 \}/.test(audioSrc));
  assert.ok(!/k === 'storm' \? \{ gain: 0\.68/.test(audioSrc), 'old loud storm rain burst removed');
  // setMix applies the beds even when the optional hum ambience node failed to start.
  const setMixBody = audioSrc.slice(audioSrc.indexOf('setMix(profile) {'), audioSrc.indexOf('/** Legacy ambience setter'));
  assert.ok(/if \(this\.ctx\) \{/.test(setMixBody) && /this\._applyRainBed\(profile\.rainGain \?\? 0, profile\.rainTone \?\? 1\);/.test(setMixBody) && /this\._applyWindBed\(profile\.windGain \?\? 0\);/.test(setMixBody));
});

test('continuity: incidentAlarm maps each active incident to a looping cue and cadence', () => {
  assert.deepEqual(INCIDENT_ALARM.perimeter_breach, { cue: 'intrusionSiren', repeatMs: 3000 });
  assert.equal(INCIDENT_ALARM.critical.cue, 'siren');
  assert.ok(INCIDENT_ALARM.critical.repeatMs > 0);
  assert.ok(INCIDENT_ALARM.warn.repeatMs > 0);
  assert.equal(INCIDENT_ALARM.freezer.cue, 'freezerSiren');
  assert.equal(INCIDENT_ALARM.intruder.cue, 'intrusionSiren');

  const breach = incidentAlarm(state({ crisis: { active: { id: 'perimeter_breach', severity: 'warn', startedClock: 700 } } }));
  assert.equal(breach.cue, 'intrusionSiren');
  assert.equal(breach.repeatMs, 3000);
  assert.match(breach.key, /perimeter_breach:700/);

  const thermal = incidentAlarm(state({ crisis: { active: { id: 'thermal_spike', severity: 'critical', startedClock: 720 } } }));
  assert.equal(thermal.cue, 'siren');
  assert.equal(thermal.repeatMs, 3200);

  const drift = incidentAlarm(state({ crisis: { active: { id: 'sensor_drift', severity: 'warn', startedClock: 720 } } }));
  assert.equal(drift.cue, 'warn');
  assert.equal(drift.repeatMs, 2600);

  // Restarting the same crisis at a later clock produces a new key (fresh alarm cadence).
  const later = incidentAlarm(state({ crisis: { active: { id: 'thermal_spike', severity: 'critical', startedClock: 1500 } } }));
  assert.notEqual(later.key, thermal.key);

  // Freezer alarm runs while the freezer is above critical, and stops once it recovers.
  const hot = incidentAlarm(state({ freezer: { tempC: -8, criticalC: -12 } }));
  assert.equal(hot.cue, 'freezerSiren');
  assert.equal(hot.repeatMs, 1800);
  assert.equal(incidentAlarm(state({ freezer: { tempC: -14, criticalC: -12 } })), null);

  // CAM intruder alarm follows the intruder clip key.
  const cam = incidentAlarm(state(), { camIntruderKey: 'd2:1430' });
  assert.equal(cam.cue, 'intrusionSiren');
  assert.match(cam.key, /cam:intruder:d2:1430/);

  // Crisis takes priority over freezer + CAM, and no incident means no alarm.
  const priority = incidentAlarm(
    state({ crisis: { active: { id: 'perimeter_breach', severity: 'warn', startedClock: 10 } }, freezer: { tempC: 10, criticalC: -12 } }),
    { camIntruderKey: 'd2:1430' },
  );
  assert.match(priority.key, /^crisis:/);
  assert.equal(incidentAlarm(state()), null);
  assert.equal(incidentAlarm(null), null);
});

test('continuity: incident alarms respect reduce-motion (looping beds/timers off, one-shots stay)', () => {
  const crisis = { active: { id: 'perimeter_breach', severity: 'warn', startedClock: 1 } };
  assert.equal(incidentAlarm(state({ settings: { reduceMotion: true }, crisis })), null);
  assert.equal(incidentAlarm(state({ crisis }), { reduceMotion: true }), null);
  assert.ok(incidentAlarm(state({ crisis }), { reduceMotion: false }));
});

test('continuity: engine accepts crisis-aware mixes and main drives repeated alarms from live state', () => {
  const a = new AudioEngine();
  a.setMix(mixProfile({ weather: 'SUNNY', crisisId: 'storm_outage' }));
  assert.equal(a.profile.rainGain, 0.24);
  assert.equal(a.ambienceKind, 'storm');
  assert.deepEqual(a.history, []);

  // main.js wiring: currentMix passes crisisId, the loop repeats the alarm cue, and stops when null.
  assert.ok(/import \{ AudioEngine, mixProfile, dawnCue, pickThunder, incidentAlarm \} from '\.\/audio\.js';/.test(mainSrc));
  const mixFn = mainSrc.slice(mainSrc.indexOf('function currentMix()'), mainSrc.indexOf('/**', mainSrc.indexOf('function currentMix()')));
  assert.ok(/crisisId: active \? active\.id : null/.test(mixFn));
  const loopAlarm = mainSrc.slice(mainSrc.indexOf('const alarm = state.status'), mainSrc.indexOf('const act = state.crisis'));
  assert.ok(/incidentAlarm\(state, \{ camIntruderKey: alarmCamKey \}\)/.test(loopAlarm));
  assert.ok(/state\.settings\.speed > 0 && !state\.settings\.reduceMotion/.test(loopAlarm));
  assert.ok(/now >= nextAlarmAt/.test(loopAlarm) && /audio\.play\(alarm\.cue(?:,[^)]*)?\)/.test(loopAlarm), 'loop repeats the alarm cue (S72 may pass a CAM pan option)');
  assert.ok(/activeAlarmKey = '';/.test(loopAlarm) && /nextAlarmAt = 0;/.test(loopAlarm));
});
