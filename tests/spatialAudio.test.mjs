// tests/spatialAudio.test.mjs — S72 spatial / material audio (audio-only, no game state):
// scene space reverb + room pan, per-cue CAM pan bias, blackout power-down decay, relay materials.
import test from 'node:test';
import assert from 'node:assert/strict';
import { AudioEngine, SCENE_SPACES, RELAY_MATERIALS, RELAY_MIX, mixProfile } from '../src/audio.js';
import { camEventPan, camEventPoint } from '../src/camera.js';

function harness() {
  const a = new AudioEngine();
  const panners = [];
  const gains = [];
  const links = [];
  a.ctx = {
    currentTime: 0,
    createStereoPanner() {
      const p = { pan: { value: 0 }, connect(d) { links.push('p->' + (d && d.tag ? d.tag : '?')); }, disconnect() {} };
      panners.push(p);
      return p;
    },
    createGain() {
      const g = { gain: { value: 0 }, connect(d) { links.push('g->' + (d && d.tag ? d.tag : 's')); }, disconnect() {} };
      gains.push(g);
      return g;
    },
  };
  a.sfxBus = { tag: 'sfx' };
  a.reverbIn = { tag: 'rev' };
  return { a, panners, gains, links };
}
const voice = () => ({ connect() {} });
const close = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) <= eps, `${a} ~ ${b}`);

test('S72 scene spaces: every life scene has a send multiplier and room pan; outdoor/flat is the identity', () => {
  for (const id of ['WAKE', 'SHOWER', 'KITCHEN', 'GARDEN', 'NIGHT']) {
    const r = SCENE_SPACES[id];
    assert.ok(r && Number.isFinite(r.send) && r.send > 0 && r.send <= 1.2, `${id} send`);
    assert.ok(Number.isFinite(r.pan) && Math.abs(r.pan) <= 0.1, `${id} pan`);
  }
  assert.ok(SCENE_SPACES.GARDEN.send < SCENE_SPACES.KITCHEN.send && SCENE_SPACES.KITCHEN.send < SCENE_SPACES.WAKE.send, 'open garden < kitchen < bedroom');
  assert.ok(SCENE_SPACES.WAKE.send < SCENE_SPACES.SHOWER.send, 'tiled shower is the wettest room');
  assert.equal(SCENE_SPACES.GARDEN.pan, 0);
  assert.equal(SCENE_SPACES.KITCHEN.pan, 0);
});

test('S72 _out: scene space scales the real reverb send node and adds the room pan offset (default = unchanged)', () => {
  const { a, panners, gains } = harness();
  a._out(voice(), 0.28, 0.2);
  close(a.lastOut.send, 0.28);
  close(a.lastOut.pan, 0.2);
  assert.equal(a.lastOut.space, null);
  close(gains[gains.length - 1].gain.value, 0.28);
  close(panners[panners.length - 1].pan.value, 0.2);

  a.setSceneSpace('KITCHEN');
  assert.equal(a.spaceId, 'KITCHEN');
  a._out(voice(), 0.28, 0.2);
  close(a.lastOut.send, 0.28 * 0.7);
  close(gains[gains.length - 1].gain.value, 0.28 * 0.7);
  close(a.lastOut.pan, 0.2);
  assert.equal(a.lastOut.space, 'KITCHEN');

  a.setSceneSpace('SHOWER');
  a._out(voice(), 0.28, 0.2);
  close(a.lastOut.send, 0.28 * 1.15);
  close(a.lastOut.pan, 0.25);
  close(panners[panners.length - 1].pan.value, 0.25);

  a.setSceneSpace('GARDEN');
  a._out(voice(), 0.28, 0.2);
  close(a.lastOut.send, 0.28 * 0.4);

  a.setSceneSpace('WAKE');
  a._out(voice(), 0.28, 0.2);
  close(a.lastOut.send, 0.28 * 0.85);
  close(a.lastOut.pan, 0.15);

  a.setSceneSpace('NIGHT');
  a._out(voice(), 0.28, 0.2);
  close(a.lastOut.send, 0.28 * 0.8);

  // Unknown / null scene returns to the identity space (pre-S72 numbers).
  a.setSceneSpace('BOGUS');
  assert.equal(a.spaceId, null);
  a._out(voice(), 0.28, 0.2);
  close(a.lastOut.send, 0.28);
  close(a.lastOut.pan, 0.2);

  // A dry voice (send 0) stays dry in every scene; the send gain is capped at 1.
  const before = gains.length;
  a.setSceneSpace('SHOWER');
  a._out(voice(), 0, 0);
  assert.equal(gains.length, before, 'no send node when send is 0');
  assert.equal(a.lastOut.sendNode, null);
  a._out(voice(), 2, 0);
  close(a.lastOut.send, 1, 1e-9);
});

test('S72 _out: per-cue CAM pan bias adds to the voice pan, creates a panner when the voice is centred, and is zero by default', () => {
  const { a, panners } = harness();
  a._playPan = -0.3;
  a._out(voice(), 0, 0.2);
  close(a.lastOut.pan, -0.1);
  close(panners[panners.length - 1].pan.value, -0.1);

  // centred voice + bias still gets a panner
  a._playPan = 0.4;
  a._out(voice(), 0, 0);
  close(a.lastOut.pan, 0.4);
  close(panners[panners.length - 1].pan.value, 0.4);

  // bias clamps at the edges
  a._playPan = 0.9;
  a._out(voice(), 0, 0.5);
  close(a.lastOut.pan, 1);
  a._playPan = 0;
  a._out(voice(), 0, 0);
  assert.equal(a.lastOut.pan, 0);
  assert.equal(a.lastOut.panNode, null, 'no panner for a centred voice with no bias');
  close(a.lastOut.pan, 0);
});

test('S72 relay materials: three rotating materials, steel is the exact S15h voice (first press), brass/damp differ', () => {
  assert.deepEqual([...RELAY_MATERIALS], ['steel', 'brass', 'damp']);
  assert.deepEqual(RELAY_MIX.steel, { fMul: 1, tauMul: 1, gain: 0.24, pan: -0.07 });
  assert.ok(RELAY_MIX.brass.fMul > 1 && RELAY_MIX.brass.pan > 0, 'brass is brighter and sits right');
  assert.ok(RELAY_MIX.damp.fMul < 1 && RELAY_MIX.damp.tauMul < 1 && RELAY_MIX.damp.gain < RELAY_MIX.steel.gain, 'damp is darker, shorter and softer');
  assert.notEqual(RELAY_MIX.brass.pan, RELAY_MIX.damp.pan);
  assert.notEqual(RELAY_MIX.brass.pan, RELAY_MIX.steel.pan);
  const a = new AudioEngine();
  assert.equal(a.relaySeq, 0);
  assert.equal(a.relayMaterial, null);
});

test('S72 powerDown: hum decays to 0 with a ~0.3 s time constant, fan/computer cue plays at once and the relay clunk follows ~620 ms later', async () => {
  const a = new AudioEngine();
  const calls = [];
  a.ctx = { currentTime: 5 };
  a.ambience = {
    g: { gain: { setTargetAtTime(v, t, tc) { calls.push({ v, t, tc }); } } },
    lfoGain: { gain: { setTargetAtTime(v, t, tc) { calls.push({ v, t, tc, lfo: true }); } } },
  };
  a.powerDown();
  assert.deepEqual(a.history.map((h) => h.name), ['powerDown'], 'spin-down cue recorded at once (headless records history)');
  assert.equal(calls.length, 2);
  assert.deepEqual(calls[0], { v: 0, t: 5, tc: 0.1 }, 'hum target 0, tc 0.1 s -> ~0.3 s to inaudible');
  assert.equal(calls[1].lfo, true);
  assert.equal(calls[1].v, 0, 'tremolo depth dies with the hum');
  assert.ok(a.powerDownAt > 0);
  await new Promise((r) => setTimeout(r, 700));
  assert.deepEqual(a.history.map((h) => h.name), ['powerDown', 'relayClunk'], 'relay clunk lands after the spin-down');
  const dt = a.history[1].at - a.history[0].at;
  assert.ok(dt >= 500 && dt <= 900, 'clunk gap ' + dt);
});

test('S72 engine: setMix on a blackout drives the live hum to 0 (decay), the powered mix restores it, and setMix alone fires no cue', () => {
  const a = new AudioEngine();
  const calls = [];
  a.ctx = { currentTime: 7 };
  a.ambience = {
    g: { gain: { setTargetAtTime(v, t, tc) { calls.push({ v, t, tc }); } } },
    o1: { frequency: { setTargetAtTime() {} } },
    o2: { frequency: { setTargetAtTime() {} } },
    lfoGain: { gain: { setTargetAtTime(v, t, tc) { calls.push({ v, t, tc, lfo: true }); } } },
  };
  const prof = (bo) => ({ ambience: 'day', blackout: bo, humGain: bo ? 0.0055 : 0.022, humBase: 54, pianoOn: false, pianoBgmGain: 0, piano: 'day', pianoGapMs: 2000, rainGain: 0, windGain: 0, rainTone: 1, nature: false, reduceMotion: false, sky: 'clear', period: 'day', key: bo ? 'k-bo' : 'k-p' });
  a.setMix(prof(false));
  assert.equal(calls[0].v, 0.022);
  assert.equal(calls[0].tc, 1.2);
  calls.length = 0;
  a.setMix(prof(true));
  assert.equal(calls[0].v, 0, 'blackout hum target is 0 (S68 pure profile still says 0.25x)');
  assert.equal(calls[0].tc, 0.1);
  assert.ok(calls.some((c) => c.lfo && c.v === 0));
  assert.deepEqual(a.history, [], 'setMix never fires the power-down cue itself');
  calls.length = 0;
  a.setMix(prof(false));
  assert.equal(calls[0].v, 0.022);
  assert.equal(calls[0].tc, 1.2);
  // The pure profile still reports the S68 quiet 0.25x hum on blackout (numbers unchanged).
  const on = mixProfile({ clockMin: 720, weather: 'SUNNY', season: 'early_dry', blackout: false });
  const bo = mixProfile({ clockMin: 720, weather: 'SUNNY', season: 'early_dry', blackout: true });
  close(bo.humGain, on.humGain * 0.25, 1e-12);
  close(bo.pianoBgmGain, on.pianoBgmGain * 0.5, 1e-12);
});

test('S72 camEventPan: intruder enters on the right and crosses to the left; centred events stay 0; output stays within ±0.6', () => {
  const startX = camEventPoint('intruder', 0).x;
  assert.ok(startX > 0.9, 'intruder starts at the right edge');
  assert.ok(Math.abs(camEventPan('intruder', 0) - 0.528) < 0.002, 'intruder p0 pan ' + camEventPan('intruder', 0));
  assert.ok(Math.abs(camEventPan('intruder', 1) - -0.336) < 0.002, 'intruder p1 pan ' + camEventPan('intruder', 1));
  assert.equal(camEventPan('passerby', 0.5), 0, 'passerby at centre = 0');
  assert.ok(Math.abs(camEventPan('visitor', 0.6) - (camEventPoint('visitor', 0.6).x - 0.5) * 1.2) <= 0.001, 'visitor pan mirrors the CAM-01 point');
  assert.ok(Math.abs(camEventPan('observer', 0.5) - 0.162) < 0.002);
  assert.equal(camEventPan('unknown-kind', 0.4), 0);
  for (const kind of ['passerby', 'visitor', 'observer', 'intruder']) {
    for (let i = 0; i <= 10; i++) {
      const pan = camEventPan(kind, i / 10);
      assert.ok(Number.isFinite(pan) && Math.abs(pan) <= 0.6, `${kind} pan ${pan}`);
    }
  }
  assert.ok(Number.isFinite(camEventPan('intruder', NaN)));
  assert.ok(Number.isFinite(camEventPan('intruder', -3)));
  assert.ok(Number.isFinite(camEventPan('intruder', 9)));
});
