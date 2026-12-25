// tests/audioMixer.test.mjs — S27 audio mixer: master / SFX / background sliders in SYSTEM
// SETTINGS. Covers settings defaults + save repair, engine category volumes (headless + mock
// buses), SFX vs BGM routing (voices vs beds/piano/reverb sends), and the UI wiring guards.

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { AudioEngine } from '../src/audio.js';
import { loadSeed } from '../src/seed.js';
import { createInitialState, hydrateState, DEFAULT_SETTINGS } from '../src/state.js';
import { hasKey, setLang, t } from '../src/i18n.js';

const seed = await loadSeed();
const SRC = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

test('mixer: settings default SFX/background to full (1) and old saves are repaired + clamped', () => {
  assert.equal(DEFAULT_SETTINGS.sfxVolume, 1);
  assert.equal(DEFAULT_SETTINGS.bgmVolume, 1);
  const state = createInitialState(seed);
  assert.equal(state.settings.sfxVolume, 1);
  assert.equal(state.settings.bgmVolume, 1);
  assert.equal(state.settings.volume, 0.7, 'master default stays 0.7');

  const old = JSON.parse(JSON.stringify(state));
  delete old.settings.sfxVolume;
  delete old.settings.bgmVolume;
  const fixed = hydrateState(old, seed);
  assert.equal(fixed.settings.sfxVolume, 1);
  assert.equal(fixed.settings.bgmVolume, 1);

  const bad = JSON.parse(JSON.stringify(state));
  bad.settings.sfxVolume = 9;
  bad.settings.bgmVolume = -3;
  const clamped = hydrateState(bad, seed);
  assert.equal(clamped.settings.sfxVolume, 1);
  assert.equal(clamped.settings.bgmVolume, 0);

  const junk = JSON.parse(JSON.stringify(state));
  junk.settings.sfxVolume = 'loud';
  junk.settings.bgmVolume = null;
  const repaired = hydrateState(junk, seed);
  assert.equal(repaired.settings.sfxVolume, 1);
  assert.equal(repaired.settings.bgmVolume, 1);
});

test('mixer: setSfxVolume / setBgmVolume clamp 0..1 and are safe without an AudioContext (Node)', () => {
  const a = new AudioEngine();
  assert.equal(a.sfxVolume, 1);
  assert.equal(a.bgmVolume, 1);
  assert.doesNotThrow(() => a.setSfxVolume(0.4));
  assert.equal(a.sfxVolume, 0.4);
  a.setSfxVolume(9);
  assert.equal(a.sfxVolume, 1);
  a.setSfxVolume(-2);
  assert.equal(a.sfxVolume, 0);
  a.setSfxVolume('loud');
  assert.equal(a.sfxVolume, 1);
  assert.doesNotThrow(() => a.setBgmVolume(0.25));
  assert.equal(a.bgmVolume, 0.25);
  a.setBgmVolume(9);
  assert.equal(a.bgmVolume, 1);
  a.setBgmVolume(-1);
  assert.equal(a.bgmVolume, 0);
  a.setBgmVolume(undefined);
  assert.equal(a.bgmVolume, 1);
  assert.equal(a.ctx, null, 'no context is created in Node');
});

test('mixer: category gains are pushed onto the SFX/BGM buses and both hall sends', () => {
  const a = new AudioEngine();
  const calls = [];
  const param = (name) => ({ setTargetAtTime(v, time, tc) { calls.push({ name, v, time, tc }); } });
  a.ctx = { currentTime: 3.5 };
  a.sfxBus = { gain: param('sfx') };
  a.bgmBus = { gain: param('bgm') };
  a.revSfxSend = { gain: param('revSfx') };
  a.revBgmSend = { gain: param('revBgm') };
  const last = (name) => calls.filter((c) => c.name === name).pop();
  a.setSfxVolume(0.4);
  assert.deepEqual(last('sfx'), { name: 'sfx', v: 0.4, time: 3.5, tc: 0.03 });
  assert.deepEqual(last('revSfx'), { name: 'revSfx', v: 0.4, time: 3.5, tc: 0.03 });
  assert.equal(last('bgm').v, 1, 'BGM bus untouched by the SFX slider');
  a.setBgmVolume(0.25);
  assert.deepEqual(last('bgm'), { name: 'bgm', v: 0.25, time: 3.5, tc: 0.03 });
  assert.deepEqual(last('revBgm'), { name: 'revBgm', v: 0.25, time: 3.5, tc: 0.03 });
  assert.equal(last('sfx').v, 0.4, 'SFX bus untouched by the background slider');
});

test('mixer: SFX voices route to sfxBus, background (piano/beds/hall sends) to bgmBus, with mixBus fallback for old mocks', () => {
  const a = new AudioEngine();
  a.ctx = { currentTime: 0 };
  const links = [];
  const node = (tag) => ({ connect(d) { links.push(`${tag}->${d && d.tag ? d.tag : '?'}`); } });
  a.sfxBus = { tag: 'sfx' };
  a.bgmBus = { tag: 'bgm' };
  a.mixBus = { tag: 'mix' };
  a.master = { tag: 'master' };
  a._out(node('voice'));
  assert.ok(links.includes('voice->sfx'), 'default SFX route: ' + links.join(','));
  a._out(node('piano'), 0, 0, 'bgm');
  assert.ok(links.includes('piano->bgm'), 'background route: ' + links.join(','));
  a.sfxBus = null;
  a.bgmBus = null;
  a._out(node('legacy'), 0, 0, 'bgm');
  assert.ok(links.includes('legacy->mix'), 'falls back to mixBus when no category buses exist');

  const audioSrc = SRC('../src/audio.js');
  assert.match(audioSrc, /_out\(node, send = 0, pan = 0, bus = 'sfx'\)/);
  assert.match(audioSrc, /const target = \(bus === 'bgm' \? this\.bgmBus : this\.sfxBus\) \|\| this\.mixBus \|\| this\.master;/);
  assert.match(audioSrc, /const sendTo = \(bus === 'bgm' \? this\.revBgmSend : this\.revSfxSend\) \|\| this\.reverbIn;/);
  assert.match(audioSrc, /bus: 'bgm' \}\);\s*\n\s*\}\s*\n\s*\/\*\*[\s\S]{0,80}oscillator voice/);
  // Background beds + piano + ambience feed bgmBus; reverb return rejoins mixBus (not master).
  assert.match(audioSrc, /_startAmbience\(\)[\s\S]{0,400}g\.connect\(this\.bgmBus \|\| this\.mixBus \|\| this\.master\);/);
  assert.match(audioSrc, /lp\.connect\(g\);\s*\n\s*g\.connect\(this\.bgmBus \|\| this\.mixBus \|\| this\.master\);/);
  assert.match(audioSrc, /bp1\.connect\(g\);\s*\n\s*g\.connect\(this\.bgmBus \|\| this\.mixBus \|\| this\.master\);/);
  assert.match(audioSrc, /_connectPianoBgm\(ctx, g\) \{\s*\n\s*const bus = this\.bgmBus \|\| this\.mixBus \|\| this\.master;/);
  assert.match(audioSrc, /ret\.connect\(this\.mixBus \|\| this\.master\);/);
});

test('mixer: SYSTEM SETTINGS exposes three sliders (master / SFX / background) and main.js applies + persists them', () => {
  const life = SRC('../src/ui/lifeOps.js');
  for (const name of ['volume', 'sfxVolume', 'bgmVolume']) {
    assert.ok(life.includes(`data-input="${name}"`), `slider ${name} exists`);
  }
  assert.ok(life.includes('data-b="setSfxVal"') && life.includes('data-b="setBgmVal"'));
  assert.ok(life.includes("setSfxVal.textContent") && life.includes("setBgmVal.textContent"));

  const main = SRC('../src/main.js');
  assert.ok(main.includes('setSfxVolume(pct)') && main.includes('setBgmVolume(pct)'));
  assert.ok(main.includes("el.dataset.input === 'sfxVolume'") && main.includes("el.dataset.input === 'bgmVolume'"));
  assert.ok(main.includes('audio.setSfxVolume(state.settings.sfxVolume)') && main.includes('audio.setBgmVolume(state.settings.bgmVolume)'));
  assert.ok(main.includes('audio.setSfxVolume(keep.sfxVolume)') && main.includes('audio.setBgmVolume(keep.bgmVolume)'));

  for (const k of ['life.settings.volume', 'life.settings.sfxVolume', 'life.settings.bgmVolume']) {
    assert.ok(hasKey(k), `missing key ${k}`);
    setLang('th');
    const th = t(k);
    setLang('en');
    const en = t(k);
    assert.ok(th.length > 0 && en.length > 0 && th !== k && en !== k, `${k} translated`);
    assert.notEqual(th, en, `${k} differs TH vs EN`);
  }
  setLang('th');
  assert.equal(t('life.settings.sfxVolume'), 'เสียงเอ็ฟเฟ็กต์');
  assert.equal(t('life.settings.bgmVolume'), 'เสียงพื้นหลัง');
});
