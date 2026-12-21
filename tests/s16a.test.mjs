// tests/s16a.test.mjs — S16a camera alive: rig motion, detection envelope, PATROL sweep, mode anchoring, clip lookup, i18n.

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  camEventPoint,
  camDetect,
  camMotion,
  camLastClip,
  camSchedule,
  camEventAt,
  camTicker,
  CAM_PAN_MAX,
  CAM_ZOOM_MAX,
} from '../src/camera.js';
import { hasKey, setLang, t } from '../src/i18n.js';

const SEED = 0x50c0a1;
const evAt = (kind, progress) => ({ kind, progress });

test('s16a: camEventPoint anchors stay in scene coordinates and move the right way', () => {
  const a = camEventPoint('passerby', 0);
  const b = camEventPoint('passerby', 1);
  assert.ok(a.x < 0 && b.x > 1 && a.y >= 0.3 && a.y < 0.5, 'passer-by walks left → right on the road');
  const iv0 = camEventPoint('intruder', 0);
  const iv1 = camEventPoint('intruder', 1);
  assert.ok(iv0.x > 0.9 && iv1.x < 0.25 && iv0.x > iv1.x && iv0.y === 0.62, 'intruder runs right → left on the foreground beds');
  assert.deepEqual(camEventPoint('observer', 0.2), camEventPoint('observer', 0.9), 'observer stands still at the fence');
  const v = camEventPoint('visitor', 0.5);
  assert.ok(v.x > 0.5 && v.x < 0.6 && v.y === 0.36);
  for (const k of ['passerby', 'visitor', 'observer', 'intruder', 'unknown']) {
    for (let p = 0; p <= 1; p += 0.1) {
      const pt = camEventPoint(k, p);
      assert.ok(Number.isFinite(pt.x) && Number.isFinite(pt.y) && pt.y >= 0 && pt.y <= 1);
    }
  }
  assert.deepEqual(camEventPoint('visitor', -3), camEventPoint('visitor', 0), 'progress clamps from below');
  assert.deepEqual(camEventPoint('visitor', 7), camEventPoint('visitor', 1), 'progress clamps from above');
});

test('s16a: camDetect ramps in after the event enters, holds, and releases at the end', () => {
  assert.equal(camDetect(null), 0);
  assert.equal(camDetect({ kind: 'intruder', progress: 0 }), 0);
  assert.equal(camDetect({ kind: 'intruder', progress: 0.05 }), 0);
  const r1 = camDetect({ kind: 'intruder', progress: 0.1 });
  const r2 = camDetect({ kind: 'intruder', progress: 0.15 });
  assert.ok(r1 > 0.2 && r1 < r2 && r2 < 1, 'ramp is monotonic');
  for (const p of [0.2, 0.4, 0.7, 0.94]) assert.equal(camDetect({ kind: 'visitor', progress: p }), 1);
  const end = camDetect({ kind: 'visitor', progress: 0.97 });
  assert.ok(end > 0 && end < 0.7, 'releases near the end');
  assert.equal(camDetect({ kind: 'visitor', progress: 1.2 }), 0, 'clamped progress 1 → 0');
});

test('s16a: camMotion is deterministic hand-held motion, frozen under reduce motion', () => {
  const a = camMotion({ t: 12.34, mode: 'DAY', daylight: true, seed: SEED });
  const b = camMotion({ t: 12.34, mode: 'DAY', daylight: true, seed: SEED });
  assert.deepEqual(a, b, 'same inputs → same motion');
  const c = camMotion({ t: 13.1, mode: 'DAY', daylight: true, seed: SEED });
  assert.notEqual(a.panX, c.panX, 'camera drifts over time');
  assert.notEqual(a.zoom, c.zoom, 'zoom breathes / autofocus hunts');
  assert.equal(a.track, 'idle');
  assert.equal(a.patrol, false);
  assert.equal(a.detect, 0);
  assert.equal(a.sweep, 0);
  const r1 = camMotion({ t: 12.34, mode: 'DAY', reduced: true, seed: SEED });
  const r2 = camMotion({ t: 99.9, mode: 'PATROL', reduced: true, seed: SEED, event: evAt('intruder', 0.5) });
  assert.equal(r1.panX, 0);
  assert.equal(r1.panY, 0);
  assert.equal(r1.roll, 0);
  assert.equal(r1.shake, 0);
  assert.ok(r1.zoom >= 1.02 && r1.zoom <= 1.1, 'reduce motion keeps a fixed slightly zoomed frame');
  assert.equal(r2.panX, 0, 'PATROL does not sweep under reduce motion');
  assert.equal(r2.sweep, 0);
  assert.equal(r2.zoom, r1.zoom);
  assert.equal(r2.track, 'locked', 'track state is still reported');
  // NV / THERMAL have calmer sway than DAY
  const day = camMotion({ t: 40, mode: 'DAY', seed: SEED });
  const nv = camMotion({ t: 40, mode: 'NV', seed: SEED });
  assert.ok(Math.abs(nv.panX) < Math.abs(day.panX) + 0.002);
  assert.ok(nv.zoom < day.zoom + 0.02);
});

test('s16a: the zoomed frame always covers its own edges for every mode, event and time', () => {
  for (const mode of ['DAY', 'NV', 'THERMAL', 'PATROL']) {
    for (const event of [null, evAt('intruder', 0.05), evAt('intruder', 0.25), evAt('intruder', 0.6), evAt('passerby', 0.5), evAt('visitor', 0.85), evAt('observer', 0.5)]) {
      for (let t = 0; t < 90; t += 1.7) {
        const m = camMotion({ t, mode, daylight: t % 2 === 0, storm: t % 3 === 0, event, seed: SEED + t });
        assert.ok(Math.abs(m.panX) <= CAM_PAN_MAX && Math.abs(m.panY) <= 0.1, 'pan stays clamped');
        assert.ok(m.zoom >= 1.02 && m.zoom <= CAM_ZOOM_MAX, `zoom in range (${m.zoom})`);
        assert.ok(m.zoom + 1e-6 >= 1 / (1 - 2 * Math.abs(m.panX)), `zoom ${m.zoom} covers pan ${m.panX} in ${mode}`);
        assert.ok(m.zoom + 1e-6 >= 1 / (1 - 2 * Math.abs(m.panY)), 'covers vertical pan');
        assert.ok(Number.isFinite(m.roll) && Number.isFinite(m.shake) && m.shake >= 0);
      }
    }
  }
});

test('s16a: PATROL sweeps both ways; a live event locks the camera with zoom-in, punch and shake', () => {
  const samples = [];
  for (let t = 0; t < 20; t += 0.5) samples.push(camMotion({ t, mode: 'PATROL', seed: SEED }));
  const pans = samples.map((m) => m.panX);
  assert.ok(Math.max(...pans) - Math.min(...pans) > 0.2, `PATROL sweeps across a wide arc (${(Math.max(...pans) - Math.min(...pans)).toFixed(3)})`);
  assert.ok(Math.max(...pans) > 0.05 && Math.min(...pans) < -0.05, 'sweeps left and right');
  assert.ok(samples.every((m) => m.patrol === true && Math.abs(m.sweep) <= 1));
  assert.equal(camMotion({ t: 3.3, mode: 'DAY', seed: SEED }).sweep, 0, 'only PATROL sweeps');

  const idle = camMotion({ t: 3.3, mode: 'DAY', seed: SEED });
  const locked = camMotion({ t: 3.3, mode: 'DAY', seed: SEED, event: evAt('intruder', 0.5) });
  assert.equal(locked.track, 'locked');
  assert.equal(locked.detect, 1);
  assert.ok(locked.zoom > idle.zoom + 0.12, `locks with real zoom-in (${idle.zoom} → ${locked.zoom})`);
  assert.ok(locked.panX < idle.panX, 'swings toward the figure on the right');
  assert.ok(locked.lock && locked.lock.x > 0.5);
  const early = camMotion({ t: 3.3, mode: 'DAY', seed: SEED, event: evAt('intruder', 0.04) });
  assert.equal(early.track, 'moving');
  assert.equal(early.detect, 0);
  assert.equal(early.punch, 0);

  // detection punch: peaks mid-ramp (detect 0.5), then settles at full lock
  const mid = camMotion({ t: 3.3, mode: 'DAY', seed: SEED, event: evAt('passerby', 0.13) });
  assert.equal(mid.detect, 0.5);
  assert.ok(mid.punch > 0.9 && locked.punch === 0, `punch peaks mid-ramp and settles at full lock (${mid.punch} / ${locked.punch})`);
  assert.ok(mid.shake > locked.shake, 'the camera shakes during the snap');
  assert.ok(mid.zoom > locked.zoom - 0.05);

  const sunny = camMotion({ t: 10, mode: 'NV', seed: SEED });
  const storm = camMotion({ t: 10, mode: 'NV', seed: SEED, storm: true });
  assert.ok(storm.shake > sunny.shake + 0.0005, 'storm wind shakes the housing');
});

test('s16a: camLastClip returns the latest finished event only (same record as the ticker)', () => {
  const sched = camSchedule(SEED, 3);
  const pass = sched.find((e) => e.kind === 'passerby');
  const clock = 2 * 1440 + pass.endMin + 5; // just after it finished
  const clip = camLastClip(SEED, clock);
  assert.ok(clip, 'clip exists');
  assert.equal(clip.id, pass.id);
  assert.equal(clip.kind, 'passerby');
  assert.ok(clip.endAbs <= clock && clip.startAbs < clip.endAbs);
  assert.deepEqual(clip, camTicker(SEED, clock, 1, 2)[0], 'same deterministic record as the ticker');
  assert.equal(camLastClip(SEED, 0), null, 'nothing before the run starts');
  assert.equal(camLastClip(SEED, -50), null);
  assert.equal(camLastClip(SEED, 'nope'), null);
  // while an event is live, the clip is an earlier finished event (never the live one)
  const liveClock = 2 * 1440 + pass.startMin + 3;
  assert.equal(camEventAt(SEED, liveClock).kind, 'passerby');
  const earlier = camLastClip(SEED, liveClock);
  assert.ok(!earlier || earlier.id !== pass.id, 'live event is not returned as a clip');
});

test('s16a: i18n keys for PATROL, clip playback and camera HUD exist in TH and EN', () => {
  const keys = [
    'war.cctv.camMode.patrol',
    'war.cctv.subPatrol',
    'war.cctv.modePatrol',
    'war.cctv.subPlayback',
    'war.cctv.modePlayback',
    'war.cam.playback.btn',
    'war.cam.playback.stop',
    'war.cam.playback.title',
    'war.cam.playback.empty',
  ];
  for (const k of keys) {
    assert.ok(hasKey(k), `missing ${k}`);
    setLang('th');
    const th = t(k, { when: 'D3 07:12', kind: 'x' });
    setLang('en');
    const en = t(k, { when: 'D3 07:12', kind: 'x' });
    assert.ok(th && en && th !== k && en !== k, `${k} translated`);
    // technical HUD labels are shared; every player-facing playback label must differ TH vs EN
    if (!/^war\.cctv\.(subPatrol|subPlayback|modePatrol|camMode\.patrol)$/.test(k)) assert.notEqual(th, en, `${k} differs TH vs EN`);
  }
  setLang('th');
});
