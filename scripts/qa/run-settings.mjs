// scripts/qa/run-settings.mjs — S54 browser QA: Settings Phase 1 (global device prefs + SETTINGS modal).
// Checks: topbar gear opens one SETTINGS modal (AUDIO / GAMEPLAY / DATA), the game pauses while it
// is open, Esc / backdrop / Close dismiss it; every control has a real effect (4 sliders → state +
// prefs + save mirror + audio buses + hall sends + LIFE card + mixer popover), mute, test sounds,
// reduce motion, auto lights, language switch (TH/EN, modal re-renders), replay tutorial, export
// toast, import (device prefs win over the file, run settings come from the file), reset settings
// (defaults restored, save kept), reload persistence, New Game keeps prefs, old save seeds prefs,
// title-panel entry (modal over the gate; Esc closes the modal first), Tab focus trap, layout fit
// at 1024×640 / 1280×800 / 1440×900 / 1920×1080 with screenshots .qa/s54-*.png, no console errors.
// Self-contained: starts its own dev server (QA_PORT default 5194) and Edge/CDP (9397).
import { spawn } from 'node:child_process';
import { rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, sleep } from './cdp.mjs';
import { setLang, t, tIn } from '../../src/i18n.js';

const ROOT = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const PORT = Number(process.env.QA_PORT || 5194);
const CDP_PORT = Number(process.env.QA_CDP_PORT || 9397);
const BASE = `http://127.0.0.1:${PORT}/`;
const SAVE_KEY = 'sovereign-origin-os.save.v1';
const PREFS_KEY = 'sovereign-origin-os.prefs.v1';
const IMPORT_PATH = join(ROOT, '.qa', 's54-import.json');
const results = [];
function check(name, cond, detail = '') {
  results.push({ name, ok: !!cond, detail });
  const text = detail ? JSON.stringify(detail).replace(/\s+/g, ' ') : '';
  console.log(`${cond ? 'ok  ' : 'FAIL'} ${name}${text ? ` — ${text.slice(0, 360)}` : ''}`);
}

const server = spawn(process.execPath, ['scripts/serve.mjs'], {
  cwd: ROOT,
  env: { ...process.env, PORT: String(PORT), HOST: '127.0.0.1' },
  stdio: 'ignore',
});
let b = null;
try {
  let up = false;
  for (let i = 0; i < 60 && !up; i++) {
    try {
      const res = await fetch(BASE + 'index.html');
      up = res.ok;
    } catch {
      /* not up yet */
    }
    if (!up) await sleep(100);
  }
  if (!up) throw new Error('dev server did not start');
  check('dev server starts', up, BASE);

  b = await launch({ port: CDP_PORT, profile: 'profile-settings' });
  setLang('th');
  const T = (k) => t(k);

  const boot = async (query) => {
    await b.goto(BASE + query);
    await b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 20000, 'boot ' + query);
    await sleep(450);
    if (query.includes('title=0')) {
      // in-game boots: the run save appears on the first sim-minute / autosave tick (10 s); if it
      // is not there yet, re-press the active speed button — that path calls saveNow().
      const hasSave = () => b.eval(`localStorage.getItem(${JSON.stringify(SAVE_KEY)}) !== null`);
      for (let i = 0; i < 12 && !(await hasSave()); i++) await sleep(120);
      if (!(await hasSave())) {
        await b.click('.speed-btn.is-active');
        await sleep(280);
      }
    }
    // the audio context is created lazily on the first user gesture: unlock() (what the first trusted key/pointer does) so gain values are readable
    await b.eval(`(() => { const a = window.OUTPOST_DEBUG && window.OUTPOST_DEBUG.audio(); if (a && !a.master && typeof a.unlock === 'function') a.unlock(); return true; })()`);
    await sleep(260);
  };
  const modalOpen = () => b.eval(`!!document.querySelector('#modal-root .modal')`);
  const openGear = async () => {
    await b.click('[data-b="settingsBtn"]');
    await b.waitFor(`!!document.querySelector('#modal-root .modal.modal-settings')`, 4000, 'settings modal');
    await sleep(180);
  };
  const setModalRange = async (name, value) => {
    const ok = await b.eval(`(() => { const el = document.querySelector('#modal-root [data-b="settings-input-${name}"]'); if (!el) return false; el.value = '${value}'; el.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);
    await sleep(260);
    return ok;
  };
  const setInputFile = async (selector, filePath) => {
    const { root } = await b.send('DOM.getDocument', { depth: 1 });
    const { nodeId } = await b.send('DOM.querySelector', { nodeId: root.nodeId, selector });
    if (!nodeId) throw new Error(`file input not found: ${selector}`);
    await b.send('DOM.setFileInputFiles', { files: [filePath], nodeId });
  };
  const snap = () =>
    b.eval(`(() => {
      const prefsRaw = localStorage.getItem(${JSON.stringify(PREFS_KEY)});
      let prefs = null; try { prefs = JSON.parse(prefsRaw); } catch {}
      const save = JSON.parse(localStorage.getItem(${JSON.stringify(SAVE_KEY)}) || 'null');
      const a = window.OUTPOST_DEBUG && window.OUTPOST_DEBUG.audio ? window.OUTPOST_DEBUG.audio() : null;
      const g = (n) => (n ? +n.gain.value.toFixed(3) : null);
      const modal = document.querySelector('#modal-root .modal');
      const q = (sel) => (modal ? modal.querySelector(sel) : null);
      const names = ['volume', 'sfxVolume', 'musicVolume', 'ambienceVolume'];
      return {
        prefs, prefsRaw,
        save: save ? { settings: save.settings, worldSeed: save.meta && save.meta.worldSeed, clockMin: save.clockMin, saveVersion: save.meta && save.meta.saveVersion, tutorialActive: !!(save.tutorial && save.tutorial.active), rules: (save.rules || []).length } : null,
        lang: document.documentElement.lang, dataLang: document.documentElement.dataset.lang,
        reduce: document.documentElement.dataset.reduceMotion,
        modal: modal ? { open: true, cls: modal.className, title: (q('.modal-title') || {}).textContent || '', desc: (q('.modal-desc') || {}).textContent || '', groups: Array.from(modal.querySelectorAll('.settings-group')).map((x) => x.dataset.group) } : { open: false },
        seed: q('[data-b="settings-seed"]') ? q('[data-b="settings-seed"]').textContent : null,
        vals: names.map((n) => (q('[data-b="settings-input-' + n + '"]') || {}).value ?? null),
        reads: names.map((n) => (q('[data-b="settings-val-' + n + '"]') || {}).textContent ?? null),
        toggles: ['mute', 'motion', 'autolights'].map((k) => { const el = q('[data-b="settings-b-' + k + '"]'); return el ? { text: el.textContent, pressed: el.getAttribute('aria-pressed'), on: el.classList.contains('is-on') } : null; }),
        langBtns: modal ? Array.from(modal.querySelectorAll('[data-action="set-lang"]')).map((x) => ({ l: x.dataset.lang, on: x.classList.contains('is-active') })) : null,
        soundBtns: modal ? modal.querySelectorAll('[data-action="test-sound"]').length : 0,
        lifeSliders: names.map((n) => (document.querySelector('#tab-life [data-input="' + n + '"]') || {}).value ?? null),
        lifeReads: ['setVolVal', 'setSfxVal', 'setMusicVal', 'setAmbVal'].map((k) => (document.querySelector('[data-b="' + k + '"]') || {}).textContent ?? null),
        mixerSliders: names.map((n) => (document.querySelector('#mixer-pop [data-input="' + n + '"]') || {}).value ?? null),
        audio: a ? { ctx: a.ctx ? a.ctx.state : null, muted: a.muted, master: g(a.master), sfxBus: g(a.sfxBus), musicBus: g(a.musicBus), ambBus: g(a.ambienceBus), revSfx: g(a.revSfxSend), revMusic: g(a.revMusicSend), revAmb: g(a.revAmbSend), history: (a.history || []).slice(-6).map((x) => (x && x.name) || String(x)) } : null,
        muteBtnOff: !!(document.querySelector('[data-b="muteBtn"]') || {}).classList && document.querySelector('[data-b="muteBtn"]').classList.contains('is-off'),
        titleVis: !document.getElementById('title').classList.contains('hidden'),
        toasts: Array.from(document.querySelectorAll('#toast-root .toast')).map((x) => x.textContent),
        hm: (document.querySelector('[data-b="hm"]') || {}).textContent,
        tab: (document.querySelector('#stage .tab.is-active') || { dataset: {} }).dataset.tab || null,
        saveExists: localStorage.getItem(${JSON.stringify(SAVE_KEY)}) !== null,
      };
    })()`);

  // ── A. fresh in-game boot: prefs seeded, gear in the topbar ─────────────────────────────────
  await boot('?incident=0&title=0&tutorial=0');
  const s0 = await snap();
  check(
    'first boot seeds device prefs under sovereign-origin-os.prefs.v1 with DEFAULT_PREFS (and mirrors them into save.settings)',
    s0.prefs && s0.prefsRaw && s0.prefs.version === 1 && s0.prefs.lang === 'th' && s0.prefs.muted === false && s0.prefs.volume === 0.7 && s0.prefs.sfxVolume === 1 && s0.prefs.musicVolume === 1 && s0.prefs.ambienceVolume === 1 && s0.prefs.reduceMotion === false && s0.save.settings.volume === 0.7 && s0.save.settings.lang === 'th' && s0.save.saveVersion === 1,
    { prefs: s0.prefs, savedVol: s0.save && s0.save.settings.volume, v: s0.save && s0.save.saveVersion }
  );
  const gear = await b.eval(`(() => { const btn = document.querySelector('[data-b="settingsBtn"]'); return btn ? { action: btn.dataset.action, label: btn.getAttribute('aria-label'), title: btn.title, hasSvg: !!btn.querySelector('svg'), inTopbar: !!btn.closest('#topbar'), modal: !!document.getElementById('modal-root').firstElementChild } : null; })()`);
  check(
    'topbar gear button (data-action="open-settings") exists with TH label/title + icon and does not open anything yet',
    gear && gear.action === 'open-settings' && gear.label === T('top.settings') && gear.title === T('top.settings') && gear.label === 'ตั้งค่า' && gear.hasSvg && gear.inTopbar && gear.modal === false,
    gear
  );

  // ── B. open the modal: pause, content, Esc / backdrop ───────────────────────────────────────
  const beforeOpen = await snap();
  await openGear();
  const m1 = await snap();
  const before = beforeOpen.save.clockMin;
  await sleep(900);
  const m2 = await snap();
  check(
    'gear opens one SETTINGS modal (modal-settings) with TH title, desc and AUDIO / GAMEPLAY / DATA groups; no second modal layer',
    m1.modal.open && m1.modal.cls.includes('modal-settings') && m1.modal.title === T('settings.title') && m1.modal.title === 'ตั้งค่า' && m1.modal.desc === T('settings.desc') && m1.modal.groups.join(',') === 'audio,gameplay,data' && (await b.eval(`document.querySelectorAll('#modal-root .modal').length === 1 && !document.querySelector('#mixer-pop:not(.hidden)')`)),
    { modal: m1.modal, h: m1.hm }
  );
  check(
    'the modal pauses the simulation (clock + HUD minute stay frozen while it is open)',
    m1.hm === m2.hm && m2.save.clockMin === before,
    { hm: [m1.hm, m2.hm], clock: [before, m2.save.clockMin] }
  );
  check(
    'modal shows the current values: 4 sliders 70/100/100/100, mute ON, motion OFF, auto lights OFF, TH active, 6 test sounds, formatted run seed',
    m1.vals.join('/') === '70/100/100/100' && m1.reads.join('/') === '70%/100%/100%/100%' && m1.toggles[0].text === 'ON' && m1.toggles[0].pressed === 'true' && m1.toggles[0].on === true && m1.toggles[1].text === 'OFF' && m1.toggles[1].pressed === 'false' && m1.toggles[2].text === 'OFF' && m1.toggles[2].pressed === 'false' && m1.langBtns[0].on === true && m1.langBtns[1].on === false && m1.soundBtns === 6 && /^0x[0-9A-F]{8}$/.test(String(m1.seed)),
    { vals: m1.vals, reads: m1.reads, toggles: m1.toggles, lang: m1.langBtns, sound: m1.soundBtns, seed: m1.seed }
  );
  await b.key('Escape');
  await sleep(250);
  const afterEsc = await modalOpen();
  const escSnap = await snap();
  await sleep(1000);
  const resumed = await snap();
  check('Esc closes the modal and the clock runs again', afterEsc === false && resumed.hm !== escSnap.hm, { open: afterEsc, hm: [escSnap.hm, resumed.hm] });
  await openGear();
  await b.click('#modal-root [data-action="modal-backdrop"]');
  await sleep(200);
  const afterBackdrop = await modalOpen();
  check('a click on the backdrop closes the modal', afterBackdrop === false);

  // ── C. audio sliders inside the modal ───────────────────────────────────────────────────────
  const beforeSlider = await snap();
  await openGear();
  await setModalRange('volume', 50);
  await setModalRange('sfxVolume', 40);
  await setModalRange('musicVolume', 60);
  await setModalRange('ambienceVolume', 80);
  await sleep(300);
  const s3 = await snap();
  check(
    '4 sliders 50 / 40 / 60 / 80: modal readouts + state.settings + prefs blob + save.settings mirror all agree',
    s3.vals.join('/') === '50/40/60/80' && s3.reads.join('/') === '50%/40%/60%/80%' && s3.save.settings.volume === 0.5 && s3.save.settings.sfxVolume === 0.4 && s3.save.settings.musicVolume === 0.6 && s3.save.settings.ambienceVolume === 0.8 && s3.prefs.volume === 0.5 && s3.prefs.sfxVolume === 0.4 && s3.prefs.musicVolume === 0.6 && s3.prefs.ambienceVolume === 0.8,
    { vals: s3.vals, reads: s3.reads, saved: [s3.save.settings.volume, s3.save.settings.sfxVolume, s3.save.settings.musicVolume, s3.save.settings.ambienceVolume], prefs: [s3.prefs.volume, s3.prefs.sfxVolume, s3.prefs.musicVolume, s3.prefs.ambienceVolume] }
  );
  check(
    'the audio engine follows: sfxBus 0.4, musicBus 0.6, ambienceBus 0.8, master 1.2 (2.4 × 0.5) and all three hall sends follow',
    s3.audio && s3.audio.sfxBus === 0.4 && s3.audio.musicBus === 0.6 && s3.audio.ambBus === 0.8 && Math.abs(s3.audio.master - 1.2) < 0.03 && Math.abs(s3.audio.revSfx - 0.4) < 0.03 && Math.abs(s3.audio.revMusic - 0.6) < 0.03 && Math.abs(s3.audio.revAmb - 0.8) < 0.03,
    s3.audio && { master: s3.audio.master, buses: [s3.audio.sfxBus, s3.audio.musicBus, s3.audio.ambBus], rev: [s3.audio.revSfx, s3.audio.revMusic, s3.audio.revAmb] }
  );
  check(
    'the game stays paused while dragging sliders (clock unchanged) and LIFE & OPS + the mixer popover show the same 4 values',
    s3.hm === beforeSlider.hm && s3.lifeSliders.join('/') === '50/40/60/80' && s3.lifeReads.join('/') === '50%/40%/60%/80%' && s3.mixerSliders.join('/') === '50/40/60/80',
    { hm: [beforeSlider.hm, s3.hm], life: s3.lifeSliders, lifeReads: s3.lifeReads, mixer: s3.mixerSliders }
  );

  // ── D. mute, test sounds, reduce motion, auto lights inside the modal ──────────────────────
  await b.click('#modal-root [data-b="settings-b-mute"]');
  await sleep(200);
  const mu1 = await snap();
  await b.click('#modal-root [data-b="settings-b-mute"]');
  await sleep(200);
  const mu2 = await snap();
  check(
    'mute toggle: OFF state → muted true in save + prefs + engine, button OFF, topbar mute icon marked; ON again restores everything',
    mu1.save.settings.muted === true && mu1.prefs.muted === true && mu1.audio.muted === true && mu1.toggles[0].text === 'OFF' && mu1.toggles[0].pressed === 'false' && mu1.muteBtnOff === true && mu2.save.settings.muted === false && mu2.prefs.muted === false && mu2.audio.muted === false && mu2.toggles[0].text === 'ON' && mu2.toggles[0].pressed === 'true' && mu2.muteBtnOff === false,
    { off: mu1.toggles[0], on: mu2.toggles[0], muted: [mu1.audio.muted, mu2.audio.muted] }
  );
  const histBefore = mu2.audio.history[mu2.audio.history.length - 1] || null;
  await b.click('#modal-root [data-action="test-sound"][data-sound="thunder"]');
  await sleep(320);
  const snd = await snap();
  check(
    'TEST SOUND in the modal plays real cues (thunder → thunderNear in the audio cue history), modal stays open',
    snd.audio.history.includes('thunderNear') && histBefore !== 'thunderNear' && snd.modal.open === true,
    { last: snd.audio.history, before: histBefore }
  );
  await b.click('#modal-root [data-b="settings-b-motion"]');
  await sleep(200);
  const rm1 = await snap();
  await b.click('#modal-root [data-b="settings-b-motion"]');
  await sleep(200);
  const rm2 = await snap();
  check(
    'reduce motion toggle: html[data-reduce-motion] on/off, save.settings + prefs reduceMotion follow, button ON/OFF',
    rm1.reduce === 'on' && rm1.save.settings.reduceMotion === true && rm1.prefs.reduceMotion === true && rm1.toggles[1].text === 'ON' && rm1.toggles[1].on === true && rm2.reduce === 'off' && rm2.save.settings.reduceMotion === false && rm2.prefs.reduceMotion === false && rm2.toggles[1].text === 'OFF',
    { on: rm1.toggles[1], off: rm2.toggles[1], html: [rm1.reduce, rm2.reduce] }
  );
  await b.click('#modal-root [data-b="settings-b-autolights"]');
  await sleep(250);
  const al1 = await snap();
  check(
    'auto lights toggle: run setting goes to save.settings only (not part of device prefs), button ON',
    al1.save.settings.autoLights === true && al1.toggles[2].text === 'ON' && al1.toggles[2].pressed === 'true' && al1.prefsRaw.includes('autoLights') === false,
    { toggles: al1.toggles[2], prefsHasAutoLights: al1.prefsRaw.includes('autoLights') }
  );

  // ── E. language switch inside the modal (TH → EN → TH → EN) ────────────────────────────────
  await b.click('#modal-root [data-action="set-lang"][data-lang="en"]');
  await sleep(500);
  const en1 = await snap();
  check(
    'EN from the modal: html lang + state + prefs switch to en and the open modal re-renders in English (title, desc, groups) keeping the slider values',
    en1.lang === 'en' && en1.dataLang === 'en' && en1.save.settings.lang === 'en' && en1.prefs.lang === 'en' && en1.modal.open && en1.modal.title === 'Settings' && en1.modal.desc === tIn('en', 'settings.desc') && en1.modal.groups.join(',') === 'audio,gameplay,data' && en1.vals.join('/') === '50/40/60/80' && en1.reads.join('/') === '50%/40%/60%/80%' && en1.langBtns[1].on === true && en1.toggles[0].text === 'ON' && en1.toggles[1].text === 'OFF' && en1.seed === m1.seed,
    { modal: en1.modal, lang: en1.lang, vals: en1.vals, toggles: en1.toggles }
  );
  await b.click('#modal-root [data-action="set-lang"][data-lang="th"]');
  await sleep(500);
  const th1 = await snap();
  check(
    'TH back from the modal: title returns to ตั้งค่า, values survive (50/40/60/80), TH button active',
    th1.lang === 'th' && th1.prefs.lang === 'th' && th1.modal.title === 'ตั้งค่า' && th1.vals.join('/') === '50/40/60/80' && th1.langBtns[0].on === true,
    { title: th1.modal.title, lang: th1.lang }
  );
  await b.click('#modal-root [data-action="set-lang"][data-lang="en"]');
  await sleep(500);
  const en2 = await snap();
  check('EN again (kept for the reload test)', en2.lang === 'en' && en2.prefs.lang === 'en');

  // ── F. keyboard focus stays inside the modal (Tab / Shift+Tab) ─────────────────────────────
  await b.eval(`document.activeElement && document.activeElement.blur ? document.activeElement.blur() : null, true`);
  await b.key('Tab');
  await sleep(140);
  const tab0 = await b.eval(`(() => { const a = document.activeElement; return { inModal: !!a.closest('#modal-root'), key: a.dataset ? a.dataset.input || a.dataset.action || a.tagName : null }; })()`);
  check(
    'Tab from the page lands on the first modal control (volume slider) — focus enters the dialog, not the page behind',
    tab0.inModal === true && tab0.key === 'volume',
    tab0
  );
  let stayed = true;
  for (let i = 0; i < 6; i++) {
    await b.key('Tab');
    await sleep(90);
    const okIn = await b.eval(`!!document.activeElement.closest('#modal-root .modal')`);
    if (!okIn) stayed = false;
  }
  check('6 further Tab presses keep focus inside the modal (wraps at the end instead of escaping to the topbar)', stayed === true);
  await b.eval(`(() => { const a = document.querySelector('#modal-root .modal-actions [data-action="close-modal"]'); a.focus(); return true; })()`);
  await b.key('Tab');
  await sleep(140);
  const wrapFwd = await b.eval(`(() => { const a = document.activeElement; return { key: a.dataset ? a.dataset.input || a.dataset.action || a.tagName : null, inModal: !!a.closest('#modal-root') }; })()`);
  await b.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Tab', code: 'Tab', modifiers: 8 });
  await b.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Tab', code: 'Tab', modifiers: 8 });
  await sleep(140);
  const wrapBack = await b.eval(`(() => { const a = document.activeElement; return { key: a.dataset ? a.dataset.input || a.dataset.action || a.tagName : null, inModal: !!a.closest('#modal-root') }; })()`);
  check(
    'Tab on the last control (Close) wraps to the first one; Shift+Tab on the first wraps back to Close',
    wrapFwd.inModal && wrapFwd.key === 'volume' && wrapBack.inModal && wrapBack.key === 'close-modal',
    { fwd: wrapFwd, back: wrapBack }
  );

  // ── G. export toast + replay tutorial from the modal ───────────────────────────────────────
  await b.eval(`window.__s54Toast = [], true`);
  await b.click('#modal-root [data-action="export-save"]');
  await sleep(500);
  const exp = await snap();
  check('EXPORT SAVE in the modal runs the export (success toast in EN)', exp.toasts.some((x) => x.includes(tIn('en', 'toast.save_exported'))), exp.toasts.slice(-3));
  await b.click('#modal-root [data-action="restart-tutorial"]');
  await sleep(450);
  const tut = await snap();
  const tutInfo = await b.eval(`(() => { const el = document.querySelector('[data-b="tutNext"]'); return { exists: !!el, shown: !!(el && el.getClientRects().length > 0) }; })()`);
  check(
    'REPLAY TUTORIAL in the modal closes the modal, starts the basic tutorial and opens COMMAND with the tutorial panel visible',
    tut.modal.open === false && tut.save.tutorialActive === true && tut.tab === 'command' && tutInfo.shown === true,
    { modal: tut.modal.open, tut: tut.save.tutorialActive, tab: tut.tab, panel: tutInfo }
  );
  await b.click('[data-action="tutorial-end"]');
  await sleep(350);
  const tutEnd = await snap();
  check('tutorial can be ended again (back to normal play, save updated)', tutEnd.save.tutorialActive === false);

  // ── H. reload keeps prefs + mirrored save (EN, 50/40/60/80) ────────────────────────────────
  await boot('?incident=0&title=0&tutorial=0');
  const rl = await snap();
  check(
    'reload: prefs survive (en, 0.5/0.4/0.6/0.8), state + save.settings mirror them, html is EN, SAVE_VERSION still 1',
    rl.lang === 'en' && rl.dataLang === 'en' && rl.prefs.lang === 'en' && rl.prefs.volume === 0.5 && rl.prefs.sfxVolume === 0.4 && rl.prefs.musicVolume === 0.6 && rl.prefs.ambienceVolume === 0.8 && rl.save.settings.volume === 0.5 && rl.save.settings.sfxVolume === 0.4 && rl.save.settings.musicVolume === 0.6 && rl.save.settings.ambienceVolume === 0.8 && rl.save.settings.lang === 'en' && rl.save.saveVersion === 1,
    { prefs: rl.prefs, saved: rl.save.settings, lang: rl.lang }
  );
  check(
    'reload: the audio engine restores master 1.2, sfxBus 0.4, musicBus 0.6, ambienceBus 0.8 and the three hall sends',
    rl.audio && Math.abs(rl.audio.master - 1.2) < 0.03 && rl.audio.sfxBus === 0.4 && rl.audio.musicBus === 0.6 && rl.audio.ambBus === 0.8 && Math.abs(rl.audio.revSfx - 0.4) < 0.03 && Math.abs(rl.audio.revMusic - 0.6) < 0.03 && Math.abs(rl.audio.revAmb - 0.8) < 0.03,
    rl.audio && { master: rl.audio.master, buses: [rl.audio.sfxBus, rl.audio.musicBus, rl.audio.ambBus], rev: [rl.audio.revSfx, rl.audio.revMusic, rl.audio.revAmb] }
  );
  await openGear();
  const rlModal = await snap();
  check(
    'reload: the modal opens in English with the kept values (50/40/60/80), EN active',
    rlModal.modal.title === 'Settings' && rlModal.vals.join('/') === '50/40/60/80' && rlModal.reads.join('/') === '50%/40%/60%/80%' && rlModal.langBtns[1].on === true,
    { title: rlModal.modal.title, vals: rlModal.vals }
  );
  await b.key('Escape');
  await sleep(200);

  // ── I. New Game keeps the device prefs (values from prefs, not defaults) ───────────────────
  const beforeNG = await snap();
  await b.click('[data-b="titleBtn"]');
  await b.waitFor(`!document.getElementById('title')?.classList.contains('hidden')`, 4000, 'title gate');
  await sleep(250);
  await b.click('[data-action="title-start"]');
  await b.waitFor(`!document.querySelector('[data-b="titleSetup"]')?.classList.contains('hidden')`, 4000, 'title setup');
  await sleep(200);
  await b.click('[data-action="title-setup-start"]');
  await b.waitFor(`!!document.querySelector('#modal-root [data-action="confirm-new-game"]')`, 4000, 'confirm modal');
  await sleep(200);
  await b.click('#modal-root [data-action="confirm-new-game"]');
  await sleep(800);
  const ng = await snap();
  check(
    'New Game: new run seed, but device prefs (en, 0.5/0.4/0.6/0.8) come from prefs → state + save mirror the same; prefs blob kept',
    ng.save.worldSeed !== beforeNG.save.worldSeed && ng.prefs.lang === 'en' && ng.prefs.volume === 0.5 && ng.prefs.sfxVolume === 0.4 && ng.prefs.musicVolume === 0.6 && ng.prefs.ambienceVolume === 0.8 && ng.save.settings.lang === 'en' && ng.save.settings.volume === 0.5 && ng.save.settings.sfxVolume === 0.4 && ng.save.settings.musicVolume === 0.6 && ng.save.settings.ambienceVolume === 0.8 && ng.lang === 'en',
    { seed: [beforeNG.save.worldSeed, ng.save.worldSeed], saved: ng.save.settings, prefs: ng.prefs }
  );
  check(
    'New Game keeps the run setting autoLights (carried from the previous run) and the engine still plays at 0.5/0.4/0.6/0.8',
    ng.save.settings.autoLights === true && ng.audio.sfxBus === 0.4 && ng.audio.musicBus === 0.6 && ng.audio.ambBus === 0.8 && Math.abs(ng.audio.master - 1.2) < 0.03,
    { autoLights: ng.save.settings.autoLights, audio: ng.audio && { master: ng.audio.master, buses: [ng.audio.sfxBus, ng.audio.musicBus, ng.audio.ambBus] } }
  );
  const ngSeed = ng.save.worldSeed;

  // ── J. import: device prefs win, run settings come from the file ───────────────────────────
  await openGear();
  const envText = await b.eval(`(() => { const s = JSON.parse(localStorage.getItem(${JSON.stringify(SAVE_KEY)})); s.clockMin += 30; s.settings.volume = 0.8; s.settings.sfxVolume = 0.25; s.settings.musicVolume = 0.15; s.settings.ambienceVolume = 0.35; s.settings.lang = 'th'; s.settings.muted = true; s.settings.reduceMotion = true; s.settings.autoLights = false; s.settings.aiReportAuto = false; s.settings.warView = 'cyber'; return JSON.stringify({ format: 'sovereign-origin-save', formatVersion: 1, appVersion: 'qa', save: s, achievements: { unlocked: { custom_rule: Date.now() } } }); })()`);
  writeFileSync(IMPORT_PATH, envText, 'utf8');
  const impFrom = JSON.parse(envText).save;
  await setInputFile('[data-input="import-save"]', IMPORT_PATH);
  await sleep(900);
  const im = await snap();
  check(
    'import with the settings modal open: the modal closes, imported run data (clock +30, seed) loads, run settings (autoLights false, aiReportAuto false, warView cyber) come from the file',
    im.modal.open === false && im.save.clockMin === impFrom.clockMin && im.save.worldSeed === ngSeed && im.save.settings.autoLights === false && im.save.settings.aiReportAuto === false && im.save.settings.warView === 'cyber' && im.toasts.some((x) => x.includes(tIn('en', 'toast.save_imported'))),
    { modal: im.modal.open, clock: [ng.save.clockMin, im.save.clockMin, impFrom.clockMin], run: { autoLights: im.save.settings.autoLights, aiReportAuto: im.save.settings.aiReportAuto, warView: im.save.settings.warView }, toasts: im.toasts.slice(-2) }
  );
  check(
    'import keeps THIS device\'s prefs (en, 0.5/0.4/0.6/0.8, unmuted, motion off) over the file\'s device fields (th, 0.8/0.25/0.15/0.35, muted, motion on) — mirror + engine agree',
    im.prefs.lang === 'en' && im.prefs.volume === 0.5 && im.prefs.muted === false && im.prefs.reduceMotion === false && im.save.settings.lang === 'en' && im.save.settings.volume === 0.5 && im.save.settings.sfxVolume === 0.4 && im.save.settings.musicVolume === 0.6 && im.save.settings.ambienceVolume === 0.8 && im.save.settings.muted === false && im.save.settings.reduceMotion === false && im.lang === 'en' && im.reduce === 'off' && im.audio.muted === false && im.audio.sfxBus === 0.4 && im.audio.musicBus === 0.6 && im.audio.ambBus === 0.8 && Math.abs(im.audio.master - 1.2) < 0.03,
    { prefs: im.prefs, saved: im.save.settings, audio: im.audio && { master: im.audio.master, buses: [im.audio.sfxBus, im.audio.musicBus, im.audio.ambBus], muted: im.audio.muted } }
  );
  check('import merged the global achievement from the file (1/20 on LIFE)', await b.eval(`(document.querySelector('[data-b="achSub"]')?.textContent || '').includes('1/20')`), await b.eval(`document.querySelector('[data-b="achSub"]')?.textContent || ''`));

  // ── K. reset settings: defaults back, save NOT deleted ─────────────────────────────────────
  await openGear();
  const beforeReset = await snap();
  await b.click('#modal-root [data-action="reset-settings"]');
  await sleep(600);
  const rs = await snap();
  check(
    'RESET SETTINGS: prefs → DEFAULT_PREFS (th, 0.7/1/1/1, unmuted, motion off), state + save mirror reset, html back to TH, engine master 1.68 / buses 1 / sends 1',
    rs.prefs.lang === 'th' && rs.prefs.volume === 0.7 && rs.prefs.sfxVolume === 1 && rs.prefs.musicVolume === 1 && rs.prefs.ambienceVolume === 1 && rs.prefs.muted === false && rs.prefs.reduceMotion === false && rs.save.settings.lang === 'th' && rs.save.settings.volume === 0.7 && rs.save.settings.sfxVolume === 1 && rs.save.settings.musicVolume === 1 && rs.save.settings.ambienceVolume === 1 && rs.lang === 'th' && rs.dataLang === 'th' && rs.reduce === 'off' && rs.audio && Math.abs(rs.audio.master - 1.68) < 0.03 && rs.audio.sfxBus === 1 && rs.audio.musicBus === 1 && rs.audio.ambBus === 1 && Math.abs(rs.audio.revAmb - 1) < 0.03,
    { prefs: rs.prefs, saved: rs.save.settings, audio: rs.audio && { master: rs.audio.master, buses: [rs.audio.sfxBus, rs.audio.musicBus, rs.audio.ambBus] } }
  );
  check(
    'RESET SETTINGS keeps the run: same save (worldSeed, clock, achievements 1/20, rules, run-only settings autoLights false / warView cyber untouched) and the modal stays open with TH labels + defaults',
    rs.save.worldSeed === beforeReset.save.worldSeed && rs.hm === beforeReset.hm && rs.save.settings.autoLights === false && rs.save.settings.warView === 'cyber' && rs.modal.open && rs.modal.title === 'ตั้งค่า' && rs.vals.join('/') === '70/100/100/100' && rs.reads.join('/') === '70%/100%/100%/100%' && rs.langBtns[0].on === true && rs.toggles[0].text === 'ON' && rs.toggles[1].text === 'OFF' && rs.seed === beforeReset.seed && rs.toasts.some((x) => x.includes(t('settings.resetDone'))),
    { modal: rs.modal, vals: rs.vals, toggles: rs.toggles, seed: [beforeReset.seed, rs.seed], saved: { autoLights: rs.save.settings.autoLights, warView: rs.save.settings.warView } }
  );
  await b.click('#modal-root .modal-actions [data-action="close-modal"]');
  await sleep(250);
  check('Close button in the modal actions dismisses it', (await modalOpen()) === false);

  // ── L. old save without prefs seeds prefs from save.settings ───────────────────────────────
  // Rewrite SAVE_KEY + drop PREFS_KEY at the NEXT document start (before app scripts run), so the
  // live page's beforeunload save cannot overwrite the crafted old save.
  const injOld = await b.send('Page.addScriptToEvaluateOnNewDocument', {
    source: `try { var s = JSON.parse(localStorage.getItem(${JSON.stringify(SAVE_KEY)})); if (s) { s.settings = Object.assign({}, s.settings, { lang: 'th', volume: 0.45, muted: true, reduceMotion: true, sfxVolume: 1, musicVolume: 1, ambienceVolume: 1 }); localStorage.setItem(${JSON.stringify(SAVE_KEY)}, JSON.stringify(s)); } localStorage.removeItem(${JSON.stringify(PREFS_KEY)}); } catch (e) {}`,
  });
  await b.reload();
  await b.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: injOld.identifier });
  await b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 20000, 'boot old save');
  await sleep(450);
  await b.eval(`(() => { const a = window.OUTPOST_DEBUG && window.OUTPOST_DEBUG.audio(); if (a && !a.master && typeof a.unlock === 'function') a.unlock(); return true; })()`);
  await sleep(260);
  const ld = await snap();
  check(
    'a save with no prefs seeds the prefs blob from save.settings (lang th, 0.45, muted, reduce motion) and applies it (engine muted → master 0, buses 1, html reduce-motion on)',
    ld.prefs && ld.prefs.volume === 0.45 && ld.prefs.muted === true && ld.prefs.reduceMotion === true && ld.prefs.lang === 'th' && ld.save.settings.volume === 0.45 && ld.reduce === 'on' && ld.audio.muted === true && ld.audio.master === 0 && Math.abs(ld.audio.sfxBus - 1) < 0.03 && Math.abs(ld.audio.musicBus - 1) < 0.03 && Math.abs(ld.audio.ambBus - 1) < 0.03,
    { prefs: ld.prefs, audio: ld.audio && { master: ld.audio.master, muted: ld.audio.muted }, reduce: ld.reduce }
  );

  // ── M. title panel entry: modal over the title gate, Esc closes modal first ─────────────────
  // Fresh install: clear storage at the next document start (before app scripts, so the old page's
  // beforeunload save cannot recreate SAVE_KEY / PREFS_KEY).
  const injClear = await b.send('Page.addScriptToEvaluateOnNewDocument', {
    source: `try { localStorage.clear(); } catch (e) {}`,
  });
  await boot('?title=1&incident=0&tutorial=0');
  await b.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: injClear.identifier });
  const t0 = await snap();
  await b.click('[data-action="title-settings"]');
  await sleep(200);
  await b.click('[data-b="titleOpenSettings"]');
  await b.waitFor(`!!document.querySelector('#modal-root .modal.modal-settings')`, 4000, 'title settings modal');
  await sleep(250);
  const t1 = await snap();
  await setModalRange('volume', 30);
  const t2 = await snap();
  check(
    'title panel → "Open all settings" opens the same SETTINGS modal over the title gate (title stays visible), changing volume saves prefs only — no save is created behind the gate',
    t0.titleVis === true && t0.saveExists === false && t1.titleVis === true && t1.modal.open === true && t1.modal.title === 'ตั้งค่า' && t2.titleVis === true && t2.prefs.volume === 0.3 && t2.vals[0] === '30' && t2.reads[0] === '30%' && t2.saveExists === false && Math.abs(t2.audio.master - 0.72) < 0.03,
    { title: [t0.titleVis, t1.titleVis, t2.titleVis], modal: t1.modal.open, prefsVol: t2.prefs && t2.prefs.volume, master: t2.audio && t2.audio.master, saveExists: t2.saveExists }
  );
  await b.key('Escape');
  await sleep(300);
  const t3 = await snap();
  check(
    'Esc on that modal closes the modal only — the title gate stays up (the staged run is not resumed)',
    t3.modal.open === false && t3.titleVis === true && t3.saveExists === false,
    { modal: t3.modal.open, titleVis: t3.titleVis, saveExists: t3.saveExists }
  );
  await b.click('[data-b="titleOpenSettings"]');
  await b.waitFor(`!!document.querySelector('#modal-root .modal.modal-settings')`, 4000, 'title settings modal 2');
  await sleep(200);
  await b.click('#modal-root [data-action="reset-settings"]');
  await sleep(450);
  await b.click('#modal-root .modal-actions [data-action="close-modal"]');
  await sleep(250);
  const t4 = await snap();
  check(
    'reset inside the title modal restores defaults (prefs 0.7) and Close returns to the gate, still without creating a save',
    t4.prefs.volume === 0.7 && t4.prefs.lang === 'th' && t4.modal.open === false && t4.titleVis === true && t4.saveExists === false && Math.abs(t4.audio.master - 1.68) < 0.03,
    { prefsVol: t4.prefs && t4.prefs.volume, modal: t4.modal.open, titleVis: t4.titleVis, saveExists: t4.saveExists }
  );

  // ── N. layout fit at four sizes + screenshots ───────────────────────────────────────────────
  await boot('?incident=0&title=0&tutorial=0');
  const sizes = [
    [1024, 640],
    [1280, 800],
    [1440, 900],
    [1920, 1080],
  ];
  const layout = [];
  for (const [w, h] of sizes) {
    await b.viewport(w, h);
    await sleep(320);
    if (!(await modalOpen())) await openGear();
    await sleep(220);
    const fit = await b.eval(`(() => {
      const m = document.querySelector('#modal-root .modal');
      const r = m.getBoundingClientRect();
      const doc = document.documentElement;
      const last = document.querySelector('#modal-root .settings-group[data-group="data"] [data-action="reset-settings"]');
      const lr = last.getBoundingClientRect();
      return {
        vw: innerWidth, vh: innerHeight,
        rect: [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)],
        inVp: r.left >= -1 && r.top >= -1 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1,
        noPageScroll: doc.scrollWidth <= innerWidth + 1 && doc.scrollHeight <= innerHeight + 1,
        scrolls: m.scrollHeight > m.clientHeight + 1,
        narrow: Array.from(m.querySelectorAll('.set-row')).every((row) => row.scrollWidth <= row.clientWidth + 1),
        resetReachable: !!last && (m.scrollHeight <= m.clientHeight + 1 || lr.width > 0),
        title: (m.querySelector('.modal-title') || {}).textContent || '',
      };
    })()`);
    await b.shot(`s54-${w}x${h}`);
    layout.push({ w, h, ...fit });
  }
  check(
    'layout 1024×640 / 1280×800 / 1440×900 / 1920×1080: the SETTINGS modal stays inside the viewport, no page scroll, rows never overflow horizontally (modal scrolls internally when short)',
    layout.every((x) => x.inVp && x.noPageScroll && x.narrow !== false && x.resetReachable),
    layout.map((x) => ({ s: `${x.w}x${x.h}`, rect: x.rect, inVp: x.inVp, noPage: x.noPageScroll, scrolls: x.scrolls, narrow: x.narrow }))
  );
  check('screenshots written: .qa/s54-1024x640.png … .qa/s54-1920x1080.png', true, layout.map((x) => x.w + 'x' + x.h).join(', '));
  await b.key('Escape');
  await sleep(200);
  await b.viewport(1440, 900);
  await boot('?incident=0&title=0&tutorial=0');

  // ── O. no console errors, save version unchanged ────────────────────────────────────────────
  const fin = await snap();
  const appErrors = b.errors.filter((e) => !/favicon\.ico/.test(String(e)));
  check('no console errors / uncaught exceptions during the whole S54 settings run', appErrors.length === 0, JSON.stringify(appErrors.slice(0, 6)));
  check('SAVE_VERSION stays 1 and no extra keys were added to save.settings by S54', fin.save.saveVersion === 1 && Object.keys(fin.save.settings).sort().join(',') === 'aiReportAuto,ambienceVolume,autoLights,lang,musicVolume,muted,presetsOpen,reduceMotion,ruleEditorOpen,sfxVolume,speed,volume,warView', Object.keys(fin.save.settings).sort());
} catch (err) {
  console.error('S54 settings QA crashed:', err && err.stack ? err.stack : err);
  console.error('errors so far:', JSON.stringify(b ? b.errors.slice(0, 8) : []));
  process.exitCode = 1;
} finally {
  try {
    server.kill();
  } catch {
    /* ignore */
  }
  try {
    rmSync(IMPORT_PATH, { force: true });
  } catch {
    /* ignore */
  }
  if (b) await b.close();
}

const failed = results.filter((r) => !r.ok);
console.log(`\nqa:settings: ${results.length - failed.length}/${results.length} passed`);
if (failed.length) {
  console.log('FAILED:');
  for (const f of failed) console.log(` - ${f.name}`);
  process.exitCode = 1;
}
