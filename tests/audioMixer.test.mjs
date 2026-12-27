// tests/audioMixer.test.mjs — S52 four-channel audio mixer: master / SFX / music / ambience.
// Covers settings defaults + legacy bgmVolume migration + repair, engine category volumes
// (headless + mock buses), SFX vs MUSIC vs AMBIENCE routing (voices vs beds/piano/weather), and
// the UI wiring (SYSTEM SETTINGS sliders + top-bar mixer popover in shell.js + main.js actions).

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { AudioEngine } from '../src/audio.js';
import { loadSeed } from '../src/seed.js';
import { createInitialState, hydrateState, DEFAULT_SETTINGS } from '../src/state.js';
import { hasKey, setLang, t } from '../src/i18n.js';

const seed = await loadSeed();
const SRC = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

test('mixer: settings default SFX/music/ambience to full (1) and old saves are repaired + clamped', () => {
  assert.equal(DEFAULT_SETTINGS.sfxVolume, 1);
  assert.equal(DEFAULT_SETTINGS.musicVolume, 1);
  assert.equal(DEFAULT_SETTINGS.ambienceVolume, 1);
  const state = createInitialState(seed);
  assert.equal(state.settings.sfxVolume, 1);
  assert.equal(state.settings.musicVolume, 1);
  assert.equal(state.settings.ambienceVolume, 1);
  assert.equal(state.settings.volume, 0.7, 'master default stays 0.7');

  const old = JSON.parse(JSON.stringify(state));
  delete old.settings.sfxVolume;
  delete old.settings.musicVolume;
  delete old.settings.ambienceVolume;
  const fixed = hydrateState(old, seed);
  assert.equal(fixed.settings.sfxVolume, 1);
  assert.equal(fixed.settings.musicVolume, 1);
  assert.equal(fixed.settings.ambienceVolume, 1);

  const bad = JSON.parse(JSON.stringify(state));
  bad.settings.sfxVolume = 9;
  bad.settings.musicVolume = -3;
  bad.settings.ambienceVolume = 0.4;
  const clamped = hydrateState(bad, seed);
  assert.equal(clamped.settings.sfxVolume, 1);
  assert.equal(clamped.settings.musicVolume, 0);
  assert.equal(clamped.settings.ambienceVolume, 0.4);

  const junk = JSON.parse(JSON.stringify(state));
  junk.settings.sfxVolume = 'loud';
  junk.settings.musicVolume = null;
  junk.settings.ambienceVolume = undefined;
  const repaired = hydrateState(junk, seed);
  assert.equal(repaired.settings.sfxVolume, 1);
  assert.equal(repaired.settings.musicVolume, 1);
  assert.equal(repaired.settings.ambienceVolume, 1);
});

test('mixer: S27 saves with bgmVolume seed BOTH music and ambience faders (loudness preserved, no SAVE_VERSION bump)', () => {
  const state = createInitialState(seed);
  const legacy = JSON.parse(JSON.stringify(state));
  legacy.settings = { ...legacy.settings };
  delete legacy.settings.musicVolume;
  delete legacy.settings.ambienceVolume;
  legacy.settings.bgmVolume = 0.3;
  const migrated = hydrateState(legacy, seed);
  assert.equal(migrated.settings.musicVolume, 0.3, 'music fader inherits the old combined level');
  assert.equal(migrated.settings.ambienceVolume, 0.3, 'ambience fader inherits the old combined level');
  assert.equal(migrated.meta.saveVersion, 1, 'SAVE_VERSION stays 1');

  const half = JSON.parse(JSON.stringify(state));
  half.settings.bgmVolume = 0.55;
  half.settings.musicVolume = 0.9; // new field already present: wins over the legacy mirror
  delete half.settings.ambienceVolume; // missing new field: falls back to the legacy level
  const mixed = hydrateState(half, seed);
  assert.equal(mixed.settings.musicVolume, 0.9);
  assert.equal(mixed.settings.ambienceVolume, 0.55);
  assert.equal('bgmVolume' in mixed.settings, false, 'the legacy field is retired from hydrated saves');
});

test('mixer: setSfxVolume / setMusicVolume / setAmbienceVolume clamp 0..1 and are safe without an AudioContext (Node)', () => {
  const a = new AudioEngine();
  assert.equal(a.sfxVolume, 1);
  assert.equal(a.musicVolume, 1);
  assert.equal(a.ambienceVolume, 1);
  assert.doesNotThrow(() => a.setSfxVolume(0.4));
  assert.equal(a.sfxVolume, 0.4);
  a.setSfxVolume(9);
  assert.equal(a.sfxVolume, 1);
  a.setSfxVolume(-2);
  assert.equal(a.sfxVolume, 0);
  a.setSfxVolume('loud');
  assert.equal(a.sfxVolume, 1);
  assert.doesNotThrow(() => a.setMusicVolume(0.25));
  assert.equal(a.musicVolume, 0.25);
  a.setMusicVolume(9);
  assert.equal(a.musicVolume, 1);
  a.setMusicVolume(-1);
  assert.equal(a.musicVolume, 0);
  a.setMusicVolume(undefined);
  assert.equal(a.musicVolume, 1);
  assert.doesNotThrow(() => a.setAmbienceVolume(0));
  assert.equal(a.ambienceVolume, 0);
  a.setAmbienceVolume(7);
  assert.equal(a.ambienceVolume, 1);
  a.setAmbienceVolume('x');
  assert.equal(a.ambienceVolume, 1);
});

test('mixer: category gains are pushed onto the sfx/music/ambience buses and all three hall sends', () => {
  const a = new AudioEngine();
  const calls = [];
  const param = (name) => ({ setTargetAtTime(v, time, tc) { calls.push({ name, v, time, tc }); } });
  a.ctx = { currentTime: 3.5 };
  a.sfxBus = { gain: param('sfx') };
  a.musicBus = { gain: param('music') };
  a.ambienceBus = { gain: param('amb') };
  a.revSfxSend = { gain: param('revSfx') };
  a.revMusicSend = { gain: param('revMusic') };
  a.revAmbSend = { gain: param('revAmb') };
  const last = (name) => calls.filter((c) => c.name === name).pop();
  a.setSfxVolume(0.4);
  assert.deepEqual(last('sfx'), { name: 'sfx', v: 0.4, time: 3.5, tc: 0.03 });
  assert.deepEqual(last('revSfx'), { name: 'revSfx', v: 0.4, time: 3.5, tc: 0.03 });
  assert.equal(last('music').v, 1, 'music bus untouched by the SFX slider');
  assert.equal(last('amb').v, 1, 'ambience bus untouched by the SFX slider');
  a.setMusicVolume(0.25);
  assert.deepEqual(last('music'), { name: 'music', v: 0.25, time: 3.5, tc: 0.03 });
  assert.deepEqual(last('revMusic'), { name: 'revMusic', v: 0.25, time: 3.5, tc: 0.03 });
  assert.equal(last('sfx').v, 0.4, 'sfx bus untouched by the music slider');
  a.setAmbienceVolume(0);
  assert.deepEqual(last('amb'), { name: 'amb', v: 0, time: 3.5, tc: 0.03 });
  assert.deepEqual(last('revAmb'), { name: 'revAmb', v: 0, time: 3.5, tc: 0.03 });
  assert.equal(last('revMusic').v, 0.25, 'music send untouched by the ambience slider');
});

test('mixer: voices route sfx (default) / music (piano) / amb (beds + weather), with mixBus fallback for old mocks', () => {
  const a = new AudioEngine();
  a.ctx = { currentTime: 0 };
  const links = [];
  const node = (tag) => ({ connect(d) { links.push(`${tag}->${d && d.tag ? d.tag : '?'}`); } });
  a.sfxBus = { tag: 'sfx' };
  a.musicBus = { tag: 'music' };
  a.ambienceBus = { tag: 'amb' };
  a.mixBus = { tag: 'mix' };
  a.master = { tag: 'master' };
  a._out(node('voice'));
  assert.ok(links.includes('voice->sfx'), 'default SFX route: ' + links.join(','));
  a._out(node('piano'), 0, 0, 'music');
  assert.ok(links.includes('piano->music'), 'music route: ' + links.join(','));
  a._out(node('thunder'), 0, 0, 'amb');
  assert.ok(links.includes('thunder->amb'), 'ambience route: ' + links.join(','));
  a.sfxBus = null;
  a.musicBus = null;
  a.ambienceBus = null;
  a._out(node('legacy'), 0, 0, 'music');
  assert.ok(links.includes('legacy->mix'), 'falls back to mixBus when no category buses exist');

  const audioSrc = SRC('../src/audio.js');
  assert.match(audioSrc, /_out\(node, send = 0, pan = 0, bus = 'sfx'\)/);
  assert.match(
    audioSrc,
    /const target = \(bus === 'music' \? this\.musicBus : bus === 'amb' \? this\.ambienceBus : this\.sfxBus\) \|\| this\.mixBus \|\| this\.master;/
  );
  assert.match(
    audioSrc,
    /const sendTo = \(bus === 'music' \? this\.revMusicSend : bus === 'amb' \? this\.revAmbSend : this\.revSfxSend\) \|\| this\.reverbIn;/
  );
  // Procedural piano → music; recorded piano-bgm EQ → music.
  assert.match(audioSrc, /_pianoNote\(freq, t0, gain, dur\) \{[\s\S]{0,900}bus: 'music' \}\);/);
  assert.match(audioSrc, /_connectPianoBgm\(ctx, g\) \{\s*\n\s*const bus = this\.musicBus \|\| this\.mixBus \|\| this\.master;/);
  // Beds (hum + rain + wind + nature) → ambienceBus.
  assert.match(audioSrc, /_startAmbience\(\)[\s\S]{0,400}g\.connect\(this\.ambienceBus \|\| this\.mixBus \|\| this\.master\);/);
  assert.match(audioSrc, /lp\.connect\(g\);\s*\n\s*g\.connect\(this\.ambienceBus \|\| this\.mixBus \|\| this\.master\);/);
  assert.match(audioSrc, /bp1\.connect\(g\);\s*\n\s*g\.connect\(this\.ambienceBus \|\| this\.mixBus \|\| this\.master\);/);
  assert.match(audioSrc, /g\.connect\(this\.ambienceBus \|\| this\.mixBus \|\| this\.master\);\s*\n\s*L\.src\.start\(\);\s*\n\s*R\.src\.start\(\);\s*\n\s*return \{ g, src: L\.src, srcR: R\.src, spec \};/);
  // Weather one-shots + dawn wildlife + birds → amb (samples and rendered fallbacks).
  assert.match(audioSrc, /_playSample\(`thunder-\$\{k\}`, cfg\.gain, \{ send: cfg\.send, bus: 'amb' \}\)/);
  assert.match(audioSrc, /_playSample\(`rain-\$\{k\}`, cfg\.gain, \{ send: cfg\.send, bus: 'amb' \}\)/);
  assert.match(audioSrc, /_playSample\('wind-gust', gustGain, \{ send: 0\.22, bus: 'amb' \}\)/);
  assert.match(audioSrc, /_playWeather\(spec, gain = 0\.5, \{ send = 0\.2, bus = 'amb' \} = \{\}\)/);
  assert.match(audioSrc, /flutter: \{ rate: 24, depth: 0\.08 \}, pan, send: 0\.38, bus: 'amb' \}\)/);
  // SFX alerts still default to the sfx bus (no bus option at the siren call sites).
  assert.match(audioSrc, /_playSample\('siren', 0\.35, \{ send: 0\.2 \}\)/);
  assert.match(audioSrc, /_playSample\('intrusion-siren', 0\.18, \{ send: 0\.25 \}\)/);
  // Reverb return rejoins mixBus (not master) with three category sends.
  assert.match(audioSrc, /ret\.connect\(this\.mixBus \|\| this\.master\);/);
  assert.match(audioSrc, /this\.revMusicSend\.connect\(this\.reverbIn\);/);
  assert.match(audioSrc, /this\.revAmbSend\.connect\(this\.reverbIn\);/);
});

test('mixer: _playSample forwards the bus option into _playBuffer (mock)', () => {
  const a = new AudioEngine();
  let played = null;
  a._ctx = () => ({ currentTime: 0 });
  a._playBuffer = (buf, when, gain, opts) => { played = { buf, when, gain, opts }; };
  a.samples.siren = { duration: 2.65 };
  a.samples['thunder-near'] = { duration: 3.1 };
  assert.equal(a._playSample('siren', 0.35, { send: 0.2 }), true);
  assert.deepEqual(played.opts, { pan: 0, send: 0.2, rate: 1, bus: 'sfx' }, 'default sample bus stays sfx');
  assert.equal(a._playSample('thunder-near', 0.5, { send: 0.36, bus: 'amb' }), true);
  assert.deepEqual(played.opts, { pan: 0, send: 0.36, rate: 1, bus: 'amb' }, 'bus option is forwarded');
});

test('mixer: SYSTEM SETTINGS exposes four sliders (master / SFX / music / ambience) and main.js applies + persists them', () => {
  const life = SRC('../src/ui/lifeOps.js');
  for (const name of ['volume', 'sfxVolume', 'musicVolume', 'ambienceVolume']) {
    assert.ok(life.includes(`data-input="${name}"`), `slider ${name} exists`);
  }
  assert.ok(life.includes('data-b="setSfxVal"') && life.includes('data-b="setMusicVal"') && life.includes('data-b="setAmbVal"'));
  assert.ok(life.includes('setMusicVal.textContent') && life.includes('setAmbVal.textContent'));

  const main = SRC('../src/main.js');
  assert.ok(main.includes('setSfxVolume(pct)') && main.includes('setMusicVolume(pct)') && main.includes('setAmbienceVolume(pct)'));
  assert.ok(main.includes("el.dataset.input === 'sfxVolume'") && main.includes("el.dataset.input === 'musicVolume'") && main.includes("el.dataset.input === 'ambienceVolume'"));
  assert.ok(main.includes('audio.setMusicVolume(state.settings.musicVolume)') && main.includes('audio.setAmbienceVolume(state.settings.ambienceVolume)'));
  assert.ok(main.includes('audio.setMusicVolume(keep.musicVolume)') && main.includes('audio.setAmbienceVolume(keep.ambienceVolume)'));
  assert.ok((main.match(/audio\.setMusicVolume\(/g) || []).length >= 5, 'keep + import + boot call sites wired');
  assert.ok((main.match(/audio\.setAmbienceVolume\(/g) || []).length >= 5, 'keep + import + boot call sites wired');
  assert.equal(main.includes('bgmVolume'), false, 'main.js no longer references the retired field');
  assert.equal(main.includes('toggle-mixer'), true, 'main.js dispatches the mixer popover actions');
  assert.equal(main.includes('close-mixer'), true, 'main.js dispatches the mixer close action');
});

test('mixer: shell.js adds a top-bar mixer button and a non-blocking popover with the four sliders', () => {
  const shell = SRC('../src/ui/shell.js');
  assert.match(shell, /data-action="toggle-mixer" data-b="mixerBtn"/);
  assert.match(shell, /aria-haspopup="dialog"/);
  assert.match(shell, /mixerPop\.id = 'mixer-pop';/);
  assert.match(shell, /mixerPop\.className = 'mixer-pop hidden';/);
  for (const name of ['volume', 'sfxVolume', 'musicVolume', 'ambienceVolume']) {
    assert.ok(shell.includes(`data-input="\${r.input}"`) || new RegExp(`'${name}'`).test(shell), `popover row ${name} defined`);
  }
  assert.match(shell, /MIXER_ROWS = \[[\s\S]{0,400}'musicVolume'[\s\S]{0,200}'ambienceVolume'[\s\S]{0,200}\];/);
  assert.match(shell, /function setMixerOpen\(open\)/);
  assert.match(shell, /document\.addEventListener\('pointerdown'[\s\S]{0,600}closest\('#mixer-pop'\)/, 'outside click closes the popover');
  assert.match(shell, /document\.addEventListener\('keydown'[\s\S]{0,300}closeMixer\(\);/, 'Esc closes the popover');
  assert.match(shell, /toggleMixer: \(\) => setMixerOpen\(!mixerOpen\)/);
  assert.match(shell, /closeMixer\(\); \/\/ S52: a modal layer opens above the popover/);
  assert.match(shell, /isMixerOpen: \(\) => mixerOpen/);
  // The popover must NOT pause the game: no modalKind writes and no pause call in shell.js.
  assert.equal(/modalKind/.test(shell), false, 'popover stays out of the modal layer (game keeps running)');
});

test('mixer: layout.css styles the popover and i18n carries TH/EN labels for every control', () => {
  const css = SRC('../styles/layout.css');
  assert.match(css, /\.mixer-pop \{/);
  assert.match(css, /\.mixer-rows/);
  assert.match(css, /\.mixer-foot/);

  const keys = ['top.mixer', 'mixer.title', 'mixer.hint', 'life.settings.volume', 'life.settings.sfxVolume', 'life.settings.musicVolume', 'life.settings.ambienceVolume'];
  for (const k of keys) {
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
  assert.equal(t('life.settings.musicVolume'), 'เสียงดนตรี');
  assert.equal(t('life.settings.ambienceVolume'), 'เสียงบรรยากาศ');
  assert.equal(hasKey('life.settings.bgmVolume'), false, 'the retired BGM key is gone from the dictionary');
  setLang('en');
  assert.equal(t('life.settings.musicVolume'), 'MUSIC VOLUME');
  assert.equal(t('life.settings.ambienceVolume'), 'AMBIENCE VOLUME');
  setLang('th');
});
