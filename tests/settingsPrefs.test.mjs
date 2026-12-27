// tests/settingsPrefs.test.mjs — S54: Settings Phase 1 (global device prefs + SETTINGS modal wiring).
// Covers: PREFS_KEY / DEFAULT_PREFS, clamp + merge hardening (corrupt JSON, wrong types, out-of-range),
// injectable storage read/write/clear, seeding from save.settings, mirror into state.settings without
// touching run settings, SAVE_VERSION stays 1, and the UI wiring (topbar gear, title panel button,
// i18n keys TH/EN, SW PRECACHE, package.json script, pure/Node-safe module).

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  PREFS_KEY,
  PREFS_VERSION,
  DEFAULT_PREFS,
  DEVICE_SETTING_KEYS,
  clampPrefs,
  mergePrefs,
  readPrefs,
  loadPrefs,
  savePrefs,
  clearPrefs,
  prefsFromSettings,
  applyPrefsToState,
} from '../src/settingsPrefs.js';
import { loadSeed } from '../src/seed.js';
import { SAVE_KEY, SAVE_VERSION, DEFAULT_SETTINGS, createInitialState, hydrateState } from '../src/state.js';
import { hasKey, setLang, tIn } from '../src/i18n.js';

const seed = await loadSeed();
const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

function memStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
    dump: () => Object.fromEntries(map),
  };
}
const throwingStorage = {
  getItem() {
    throw new Error('denied');
  },
  setItem() {
    throw new Error('quota');
  },
  removeItem() {
    throw new Error('denied');
  },
};

test('prefs: key + defaults (device fields only, SAVE_VERSION and save key unchanged)', () => {
  assert.equal(PREFS_KEY, 'sovereign-origin-os.prefs.v1');
  assert.equal(SAVE_KEY, 'sovereign-origin-os.save.v1');
  assert.equal(SAVE_VERSION, 1);
  assert.equal(PREFS_VERSION, 1);
  assert.deepEqual(
    { ...DEFAULT_PREFS },
    { version: 1, lang: 'th', muted: false, volume: 0.7, sfxVolume: 1, musicVolume: 1, ambienceVolume: 1, reduceMotion: false, uiDensity: 'full' }
  );
  assert.deepEqual([...DEVICE_SETTING_KEYS], ['lang', 'muted', 'volume', 'sfxVolume', 'musicVolume', 'ambienceVolume', 'reduceMotion']);
  for (const k of DEVICE_SETTING_KEYS) assert.equal(DEFAULT_PREFS[k], DEFAULT_SETTINGS[k], `default matches DEFAULT_SETTINGS.${k}`);
  assert.equal(Object.isFrozen(DEFAULT_PREFS), true);
  assert.equal(Object.isFrozen(DEVICE_SETTING_KEYS), true);
});

test('prefs: clampPrefs repairs bad values, clamps volumes and drops unknown keys', () => {
  const c = clampPrefs({ lang: 'fr', muted: 'yes', volume: 9, sfxVolume: -3, musicVolume: 'loud', ambienceVolume: null, reduceMotion: 1, display: 'x' });
  assert.deepEqual(c, { version: 1, lang: 'th', muted: false, volume: 1, sfxVolume: 0, musicVolume: 1, ambienceVolume: 1, reduceMotion: false, uiDensity: 'full' });
  assert.equal('display' in c, false);
  assert.equal(clampPrefs(null).lang, 'th');
  assert.equal(clampPrefs([1, 2]).volume, 0.7);
  const ok = clampPrefs({ lang: 'en', muted: true, volume: 0.45, sfxVolume: 0.4, musicVolume: 0.6, ambienceVolume: 0.8, reduceMotion: true });
  assert.deepEqual(ok, { version: 1, lang: 'en', muted: true, volume: 0.45, sfxVolume: 0.4, musicVolume: 0.6, ambienceVolume: 0.8, reduceMotion: true, uiDensity: 'full' });
  assert.equal(clampPrefs({ version: 7 }).version, 1);
  const copy = { lang: 'en' };
  clampPrefs(copy);
  assert.deepEqual(copy, { lang: 'en' }, 'input object is not mutated');
});

test('prefs: mergePrefs — later valid layers win, invalid fields fall through, defaults fill the rest', () => {
  const m = mergePrefs({ lang: 'en', volume: 0.4, muted: true }, { lang: 'xx', volume: 0.9, reduceMotion: true }, null, { sfxVolume: 0.5, lang: 'th' });
  assert.deepEqual(m, { version: 1, lang: 'th', muted: true, volume: 0.9, sfxVolume: 0.5, musicVolume: 1, ambienceVolume: 1, reduceMotion: true, uiDensity: 'full' });
  assert.deepEqual(mergePrefs(), { ...DEFAULT_PREFS });
});

test('prefs: injectable storage — read/load/save/clear, corrupt JSON and failing storage never throw', () => {
  const st = memStorage();
  assert.equal(readPrefs(st), null);
  assert.deepEqual(loadPrefs(st), { ...DEFAULT_PREFS });
  const saved = savePrefs({ lang: 'en', volume: 5, muted: true }, st);
  assert.equal(saved.volume, 1, 'savePrefs clamps what it writes');
  assert.equal(st.getItem(PREFS_KEY), JSON.stringify(saved));
  assert.deepEqual(loadPrefs(st), saved);
  assert.equal(clearPrefs(st), true);
  assert.equal(readPrefs(st), null);

  const corrupt = memStorage({ [PREFS_KEY]: '{not json' });
  assert.equal(readPrefs(corrupt), null);
  assert.deepEqual(loadPrefs(corrupt), { ...DEFAULT_PREFS });
  const arrayJson = memStorage({ [PREFS_KEY]: '[1,2,3]' });
  assert.equal(readPrefs(arrayJson), null);
  const partial = memStorage({ [PREFS_KEY]: JSON.stringify({ volume: 0.4, lang: 'en' }) });
  assert.deepEqual(loadPrefs(partial), { version: 1, lang: 'en', muted: false, volume: 0.4, sfxVolume: 1, musicVolume: 1, ambienceVolume: 1, reduceMotion: false, uiDensity: 'full' });

  assert.equal(readPrefs(throwingStorage), null);
  assert.deepEqual(loadPrefs(throwingStorage), { ...DEFAULT_PREFS });
  assert.equal(savePrefs({ lang: 'en' }, throwingStorage), null);
  assert.equal(clearPrefs(throwingStorage), false);
  assert.equal(readPrefs(null), null);
  assert.equal(savePrefs({ lang: 'en' }, null), null);
});

test('prefs: prefsFromSettings picks only device fields and drops run settings', () => {
  const state = createInitialState(seed);
  state.settings.lang = 'en';
  state.settings.volume = 0.45;
  state.settings.muted = true;
  state.settings.reduceMotion = true;
  state.settings.speed = 4;
  state.settings.autoLights = true;
  state.settings.aiReportAuto = false;
  state.settings.warView = 'map';
  const p = prefsFromSettings(state.settings);
  assert.deepEqual(Object.keys(p).sort(), ['ambienceVolume', 'lang', 'musicVolume', 'muted', 'reduceMotion', 'sfxVolume', 'uiDensity', 'version', 'volume']);
  assert.equal(p.uiDensity, 'full', 'S59c: uiDensity is a device pref (default full), not read from save.settings');
  assert.equal(p.lang, 'en');
  assert.equal(p.volume, 0.45);
  assert.equal(p.muted, true);
  assert.equal(p.reduceMotion, true);
  assert.equal(p.version, 1);
  assert.equal('speed' in p, false);
  assert.equal('autoLights' in p, false);
  assert.equal('warView' in p, false);
  assert.equal('aiReportAuto' in p, false);
  assert.deepEqual(prefsFromSettings(null), { ...DEFAULT_PREFS });
});

test('prefs: applyPrefsToState mirrors device fields, keeps run settings and SAVE_VERSION = 1', () => {
  const state = createInitialState(seed);
  state.settings.speed = 2;
  state.settings.autoLights = true;
  state.settings.aiReportAuto = false;
  state.settings.warView = 'map';
  state.settings.ruleEditorOpen = true;
  const prefs = { lang: 'en', muted: true, volume: 0.4, sfxVolume: 0.6, musicVolume: 0.8, ambienceVolume: 0.5, reduceMotion: true };
  const out = applyPrefsToState(state, prefs);
  assert.equal(out, state, 'returns the same state object');
  assert.equal(state.settings.lang, 'en');
  assert.equal(state.settings.muted, true);
  assert.equal(state.settings.volume, 0.4);
  assert.equal(state.settings.sfxVolume, 0.6);
  assert.equal(state.settings.musicVolume, 0.8);
  assert.equal(state.settings.ambienceVolume, 0.5);
  assert.equal(state.settings.reduceMotion, true);
  assert.equal(state.settings.speed, 2, 'run setting speed untouched');
  assert.equal(state.settings.autoLights, true, 'run setting autoLights untouched');
  assert.equal(state.settings.aiReportAuto, false, 'run setting aiReportAuto untouched');
  assert.equal(state.settings.warView, 'map', 'run setting warView untouched');
  assert.equal(state.settings.ruleEditorOpen, true, 'run setting ruleEditorOpen untouched');
  assert.equal(state.meta.saveVersion, 1);
  const bare = { settings: null };
  applyPrefsToState(bare, prefs);
  assert.equal(bare.settings.lang, 'en');
  assert.equal(applyPrefsToState(null, prefs), null);
  // A hydrated save with no prefs fields behaves exactly like before (no schema change).
  const raw = JSON.parse(JSON.stringify(createInitialState(seed)));
  const hyd = hydrateState(raw, seed);
  assert.equal(hyd.meta.saveVersion, 1);
  assert.equal(hyd.settings.volume, 0.7);
});

test('prefs: main.js wiring — prefs loaded at boot, mirrored on every device change, applied on New Game/import/reset', () => {
  const main = read('../src/main.js');
  assert.match(main, /import \{ readPrefs, loadPrefs, savePrefs, clampPrefs, prefsFromSettings, applyPrefsToState, DEFAULT_PREFS \} from '\.\/settingsPrefs\.js';/);
  assert.match(main, /const storedPrefs = readPrefs\(\);\s*\n\s*if \(storedPrefs\) prefs = clampPrefs\(storedPrefs\);\s*\n\s*else \{\s*\n\s*prefs = prefsFromSettings\(state\.settings\);\s*\n\s*savePrefs\(prefs\);/);
  assert.match(main, /function writePrefs\(\) \{[\s\S]{0,220}prefsFromSettings\(state\.settings\);\s*\n\s*next\.uiDensity = prefs && prefs\.uiDensity \? prefs\.uiDensity : DEFAULT_PREFS\.uiDensity;\s*\n\s*prefs = clampPrefs\(next\);\s*\n\s*savePrefs\(prefs\);/);
  const sigs = { toggleMute: 'toggleMute() {', setVolume: 'setVolume(pct) {', setSfxVolume: 'setSfxVolume(pct) {', setMusicVolume: 'setMusicVolume(pct) {', setAmbienceVolume: 'setAmbienceVolume(pct) {', toggleReduceMotion: 'toggleReduceMotion() {', setLang: 'setLang(lang) {' };
  for (const [fn, sig] of Object.entries(sigs)) {
    const at = main.indexOf(`  ${sig}`);
    assert.ok(at > 0, `${fn} action found`);
    const body = main.slice(at, at + 900);
    assert.match(body, /writePrefs\(\);/, `${fn} mirrors the device change into prefs`);
  }
  assert.match(main, /const keep = \{ \.\.\.\(prefs \|\| loadPrefs\(\)\), autoLights: state\.settings\.autoLights \};/);
  assert.equal((main.match(/const keep = \{ \.\.\.\(prefs \|\| loadPrefs\(\)\)/g) || []).length, 2, 'confirmNewGame + titleSetupStart');
  assert.match(main, /if \(!prefs\) prefs = loadPrefs\(\);\s*\n\s*applyPrefsToState\(state, prefs\);\s*\n\s*setLang\(state\.settings\.lang \|\| 'th'\);/);
  assert.match(main, /openSettings\(\) \{[\s\S]{0,220}openSettingsModal\(\);/);
  assert.match(main, /resetSettings\(\) \{[\s\S]{0,900}prefs = clampPrefs\(\{\}\);[\s\S]{0,900}applyPrefsToState\(state, prefs\);[\s\S]{0,900}if \(modalKind === 'settings'\) openSettingsModal\(\);/);
  assert.match(main, /case 'open-settings': \/\/ S54[\s\S]{0,80}actions\.openSettings\(\);/);
  assert.match(main, /case 'reset-settings':\s*\n\s*actions\.resetSettings\(\);/);
  // Esc closes an open modal (also over the title gate) before the title resumes.
  const escAt = main.indexOf('// S54: a modal opened over the title gate');
  assert.ok(escAt > 0, 'Escape handler carries the S54 note');
  const esc = main.slice(escAt, escAt + 520);
  assert.match(esc, /if \(shell && shell\.isModalOpen\(\)\) \{[\s\S]{0,80}actions\.closeModal\(\);/);
  assert.ok(esc.indexOf('shell.isModalOpen()') < esc.indexOf('titleVisible()'), 'modal close comes before title resume');
  assert.match(main, /const trapSel = sceneLayer\.isOpen\(\) \? '#scene-layer' : shell && shell\.isModalOpen\(\) \? '#modal-root' : null;\s*\n\s*if \(e\.key === 'Tab' && trapSel\)/);
  assert.match(main, /extraHtml: settingsHtml\(state\),[\s\S]{0,160}cls: 'modal-settings'/);
});

test('prefs: UI wiring — topbar gear, title panel button, modal groups, i18n TH/EN, SW + package', () => {
  const shell = read('../src/ui/shell.js');
  const title = read('../src/ui/title.js');
  const html = read('../index.html');
  const ui = read('../src/ui/settings.js');
  const dom = read('../src/ui/dom.js');
  const sw = read('../sw.js');
  const pkg = JSON.parse(read('../package.json'));
  assert.match(shell, /data-action="open-settings" data-b="settingsBtn" title="\$\{t\('top\.settings'\)\}" aria-label="\$\{t\('top\.settings'\)\}"/);
  assert.match(shell, /function openModal\(\{[\s\S]{0,160}cls = '' \}\)/);
  assert.match(shell, /class="modal \$\{tone \? `is-\$\{tone\}` : ''\}\$\{cls \? ` \$\{esc\(cls\)\}` : ''\}"/);
  assert.match(dom, /  gear: '<circle cx="12" cy="12" r="3"\/>/);
  assert.match(html, /data-action="title-settings" data-b="titleSettings"[\s\S]{0,3000}data-b="titlePanel"[\s\S]{0,1400}data-action="open-settings" data-b="titleOpenSettings"/);
  assert.match(title, /set\('titleOpenSettings', t\('settings\.open'\)\);/);
  assert.equal((ui.match(/data-group="/g) || []).length >= 3, true, 'audio / gameplay / data groups');
  for (const g of ['audio', 'gameplay', 'data']) assert.ok(ui.includes(`data-group="${g}"`), `group ${g}`);
  for (const n of ['volume', 'sfxVolume', 'musicVolume', 'ambienceVolume']) assert.ok(ui.includes(`data-input="\${r.input}"`), `slider ${n}`);
  assert.ok(ui.includes("data-action=\"toggle-mute\"") && ui.includes("data-action=\"test-sound\"") && ui.includes("data-action=\"set-lang\"") && ui.includes("data-action=\"toggle-reduce-motion\"") && ui.includes("data-action=\"toggle-auto-lights\"") && ui.includes("data-action=\"restart-tutorial\""));
  assert.ok(ui.includes("data-action=\"export-save\"") && ui.includes("data-action=\"import-save\"") && ui.includes("data-action=\"reset-settings\""));
  assert.ok(sw.includes("'./src/settingsPrefs.js'") && sw.includes("'./src/ui/settings.js'"), 'SW PRECACHE lists both new modules');
  assert.equal(pkg.scripts['qa:settings'], 'node scripts/qa/run-settings.mjs');
  const css = read('../styles/components.css');
  assert.match(css, /\.modal\.modal-settings \{/);
  for (const lang of ['th', 'en']) {
    setLang(lang);
    for (const k of ['top.settings', 'settings.open', 'settings.title', 'settings.close', 'settings.desc', 'settings.game.h', 'settings.data.h', 'settings.muteRow', 'settings.reset', 'settings.resetHint', 'settings.resetDone']) {
      assert.equal(hasKey(k), true, `${k} exists`);
      assert.ok(tIn(lang, k).length > 0 && !tIn(lang, k).includes(k), `${k} has ${lang} text`);
    }
  }
  setLang('th');
});

test('prefs: module is pure / Node-safe (no DOM, no timers, no imports beyond store)', () => {
  const src = read('../src/settingsPrefs.js');
  assert.equal(/\bdocument\b/.test(src), false, 'no document access');
  assert.equal(/\bwindow\b/.test(src), false, 'no window access');
  assert.equal(/setTimeout|setInterval/.test(src), false, 'no timers');
  const imports = [...src.matchAll(/^import .* from '([^']+)';$/gm)].map((m) => m[1]);
  assert.deepEqual(imports, ['./store.js']);
  const ui = read('../src/ui/settings.js');
  assert.match(ui, /import \{ t \} from '\.\.\/i18n\.js';/);
  assert.equal(/[\u0E00-\u0E7F]/.test(ui.replace(/\/\/.*$/gm, '')), false, 'no hard-coded Thai strings in the UI module (all via i18n)');
});
