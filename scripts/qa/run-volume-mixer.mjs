// scripts/qa/run-volume-mixer.mjs — S27/S52 browser QA: SYSTEM SETTINGS audio mixer on a desktop
// viewport (1440×900) with the REAL autoplay policy and real CDP mouse input.
// Checks: four sliders (master / SFX / music / ambience) in the LIFE ▸ SYSTEM SETTINGS card,
// live AudioEngine buses (sfxBus, musicBus, ambienceBus, rev sends, master) follow each slider,
// SFX mute when the SFX slider is 0 (click plays nothing at the master output), music 0 silences
// the music bus while ambience keeps playing, values persist across reload, legacy S27 saves
// with bgmVolume seed both new faders, and the sound-test row still fits.
// Self-contained: starts its own dev server (QA_PORT default 5192) and Edge/CDP (9399).
// NOTE: each step is its own short page eval + a Node-side sleep. AudioParam automation does not
// advance while one long awaited Runtime.evaluate occupies the page, so steps must not share a
// single awaited eval.
import { spawn } from 'node:child_process';
import { rmSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, sleep } from './cdp.mjs';

const ROOT = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const PORT = Number(process.env.QA_PORT || 5192);
const CDP_PORT = Number(process.env.QA_CDP_PORT || 9399);
const BASE = `http://127.0.0.1:${PORT}/`;
const SAVE_KEY = 'sovereign-origin-os.save.v1';
const PREFS_KEY = 'sovereign-origin-os.prefs.v1';
const results = [];
function check(name, cond, detail = '') {
  results.push({ name, ok: !!cond, detail });
  const text = detail ? JSON.stringify(detail).replace(/\s+/g, ' ') : '';
  console.log(`${cond ? 'ok  ' : 'FAIL'} ${name}${text ? ` — ${text.slice(0, 320)}` : ''}`);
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
    } catch { /* not up yet */ }
    if (!up) await sleep(100);
  }
  if (!up) throw new Error('dev server did not start');
  check('dev server starts', up, BASE);

  b = await launch({ port: CDP_PORT, profile: 'profile-volume-mixer', autoplayPolicy: 'document-user-activation-required' });
  await b.viewport(1440, 900);

  const unlock = async (tag) => {
    await b.goto(BASE + '?incident=0&title=0');
    await b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 20000, 'boot ' + tag);
    await sleep(450);
    await b.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 720, y: 450 });
    await b.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: 720, y: 450, button: 'left', clickCount: 1 });
    await b.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 720, y: 450, button: 'left', clickCount: 1 });
    await b.waitFor(`window.OUTPOST_DEBUG.audio().ctx?.state === 'running'`, 5000, 'ctx running ' + tag);
    await sleep(350);
  };

  const uiInfo = () => b.eval(`(() => {
    const card = document.querySelector('#tab-life [data-input="volume"]')?.closest('.card');
    const q = (s) => card ? card.querySelector(s) : null;
    const rows = ['volume', 'sfxVolume', 'musicVolume', 'ambienceVolume'].map((n) => {
      const el = q('[data-input="' + n + '"]');
      const label = el ? el.closest('.set-row')?.querySelector('.set-label') : null;
      const val = el ? el.closest('.set-row')?.querySelector('.set-val') : null;
      const r = el ? el.getBoundingClientRect() : null;
      const cr = card ? card.getBoundingClientRect() : null;
      return {
        name: n, exists: !!el, value: el ? el.value : null, valText: val ? val.textContent : null,
        label: label ? label.textContent : null,
        labelClipped: !!(label && label.scrollWidth > label.clientWidth + 1),
        inCard: !!(r && cr && r.left >= cr.left - 1 && r.right <= cr.right + 1 && r.top >= cr.top - 1 && r.bottom <= cr.bottom + 1),
      };
    });
    const btns = Array.from(document.querySelectorAll('#tab-life [data-action="test-sound"]'));
    const row = btns[0] ? btns[0].closest('.set-row') : null;
    const rr = row ? row.getBoundingClientRect() : null;
    const rowInVp = !!(rr && rr.top >= 0 && rr.bottom <= innerHeight + 1 && rr.left >= 0 && rr.right <= innerWidth + 1);
    const doc = document.documentElement;
    return { rows, rowInVp, noPageScroll: doc.scrollWidth <= innerWidth + 1 && doc.scrollHeight <= innerHeight + 1 };
  })()`);
  const audioInfo = () => b.eval(`(() => {
    const a = window.OUTPOST_DEBUG.audio();
    const g = (n) => (n && n.gain ? +n.gain.value.toFixed(4) : null);
    return {
      ctx: a.ctx ? a.ctx.state : null,
      sfxVol: a.sfxVolume, musicVol: a.musicVolume, ambVol: a.ambienceVolume, masterVol: a.volume, muted: a.muted,
      sfxBus: g(a.sfxBus), musicBus: g(a.musicBus), ambBus: g(a.ambienceBus),
      revSfx: g(a.revSfxSend), revMusic: g(a.revMusicSend), revAmb: g(a.revAmbSend), master: g(a.master),
    };
  })()`);
  const setRange = (name, v) => b.eval(`(() => {
    const el = document.querySelector('#tab-life [data-input="${name}"]');
    if (!el) return false;
    el.value = String(${Number(v)});
    el.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  })()`);
  const savedSettings = () => b.eval(`(() => { try { const s = JSON.parse(localStorage.getItem(${JSON.stringify(SAVE_KEY)}) || 'null'); return s && s.settings ? s.settings : null; } catch { return null; } })()`);

  // Peak sampler: install analyser taps on the SFX bus and on the limiter/master output, then
  // let a light page-side interval accumulate peaks while Node sleeps and fires single cues.
  const installTaps = () => b.eval(`(() => {
    const a = window.OUTPOST_DEBUG.audio();
    const mk = (node) => { const an = a.ctx.createAnalyser(); an.fftSize = 2048; node.connect(an); return an; };
    const taps = { sfx: mk(a.sfxBus), out: mk(a.bus || a.master) };
    const bufs = { sfx: new Float32Array(2048), out: new Float32Array(2048) };
    const peaks = { sfx: 0, out: 0 };
    window.__mixTap = { peaks, reset() { peaks.sfx = 0; peaks.out = 0; } };
    if (window.__mixTapTimer) clearInterval(window.__mixTapTimer);
    window.__mixTapTimer = setInterval(() => {
      for (const k of ['sfx', 'out']) {
        taps[k].getFloatTimeDomainData(bufs[k]);
        for (let i = 0; i < bufs[k].length; i++) { const v = Math.abs(bufs[k][i]); if (v > peaks[k]) peaks[k] = v; }
      }
    }, 25);
    return true;
  })()`);
  const readPeaks = () => b.eval(`(() => { const p = window.__mixTap.peaks; return { sfx: +p.sfx.toFixed(4), out: +p.out.toFixed(4) }; })()`);
  const playCues = (cues) => b.eval(`${JSON.stringify(cues)}.forEach((c) => window.OUTPOST_DEBUG.audio().play(c)), true`);
  const peek = () => b.eval(`(() => { const p = window.__mixTap.peaks; return { sfx: +p.sfx.toFixed(4), out: +p.out.toFixed(4) }; })()`);

  // ── first load ──────────────────────────────────────────────────────────────────────────
  await unlock('first');
  await b.click('[data-action="set-tab"][data-tab="life"]');
  await b.waitFor(`!!document.querySelector('#tab-life [data-input="sfxVolume"]')`, 5000, 'life settings');
  await sleep(450);

  const ui0 = await uiInfo();
  const rows0 = ui0.rows;
  check('SYSTEM SETTINGS has four labelled sliders: master (70%), SFX (100%), music (100%), ambience (100%), all inside the card and not clipped',
    rows0.length === 4 && rows0.every((r) => r.exists && r.inCard && !r.labelClipped && r.label && r.label.length > 0) &&
      rows0[0].value === '70' && rows0[1].value === '100' && rows0[2].value === '100' && rows0[3].value === '100' &&
      rows0[1].valText === '100%' && rows0[2].valText === '100%' && rows0[3].valText === '100%' &&
      rows0[0].label.includes('เสียง') && rows0[1].label.includes('เอ็ฟเฟ็กต์') && rows0[2].label.includes('ดนตรี') && rows0[3].label.includes('บรรยากาศ'),
    { rows: rows0.map((r) => ({ n: r.name, v: r.value, label: r.label, inCard: r.inCard, clipped: r.labelClipped })) });
  check('layout 1440×900: the sound-test row stays in the viewport and the settings card does not add page scroll',
    ui0.rowInVp && ui0.noPageScroll, { rowInVp: ui0.rowInVp, noPageScroll: ui0.noPageScroll });

  const a0 = await audioInfo();
  check('audio engine starts with category buses at full (sfxBus 1, musicBus 1, ambienceBus 1, hall sends 1) and master 1.68 (2.4 × 0.7)',
    a0.ctx === 'running' && a0.sfxBus === 1 && a0.musicBus === 1 && a0.ambBus === 1 && a0.revSfx === 1 && a0.revMusic === 1 && a0.revAmb === 1 && Math.abs(a0.master - 1.68) < 0.01 && a0.muted === false,
    a0);
  await installTaps();

  // ── isolate the measurement: pause the clock and stop every auto source (S36 dawn wildlife,
  // bird timer, piano loop) so only the explicit test cues and the faders move the meters ──
  await b.click('[data-action="set-speed"][data-speed="0"]');
  await b.eval(`(() => { const a = window.OUTPOST_DEBUG.audio(); a.setMix({ ...a.profile, pianoOn: false, nature: null }); return true; })()`);
  await sleep(400);

  // ── music slider → 0: musicBus silent, ambience bus unchanged, SFX bus unchanged ─────────
  await setRange('musicVolume', 0);
  await sleep(1100);
  const a1 = await audioInfo();
  const s1 = await savedSettings();
  check('music slider 0: state.settings.musicVolume = 0, musicBus → 0 (hall music send → 0), ambience + SFX buses stay 1, master stays 1.68',
    s1 && s1.musicVolume === 0 && a1.musicVol === 0 && a1.musicBus < 0.01 && a1.revMusic < 0.01 && a1.ambBus === 1 && a1.sfxBus === 1 && Math.abs(a1.master - 1.68) < 0.01,
    { settings: s1 && { sfxVolume: s1.sfxVolume, musicVolume: s1.musicVolume, ambienceVolume: s1.ambienceVolume, volume: s1.volume }, audio: a1 });

  // ── all three category sliders → 0: the whole mix goes silent (click adds nothing) ───────
  // S36 note: boot at 06:00 auto-plays the dawn wildlife (roosterFar / chickens / birds) and the
  // hall tail rings for seconds, so "quiet" needs every category fader at 0 AND a decay wait.
  await setRange('sfxVolume', 0);
  await setRange('ambienceVolume', 0);
  await sleep(5200);
  // Flush the analyser window, record the quiet baseline, then fire a click: it may not add
  // anything at the SFX bus and the master output must not rise above that baseline.
  await b.eval(`window.__mixTap.reset(), true`);
  await sleep(400);
  const quiet = await readPeaks();
  await playCues(['click']);
  await sleep(700);
  const silent = await readPeaks();
  const a2 = await audioInfo();
  const s2 = await savedSettings();
  check('SFX slider 0: state.sfxVolume = 0, sfxBus → 0 (hall SFX send → 0), a click adds no signal at the SFX bus or master output (all faders 0 → bus floor below 0.03)',
    s2 && s2.sfxVolume === 0 && a2.sfxBus < 0.01 && a2.revSfx < 0.01 && quiet.out < 0.03 && silent.sfx < 0.002 && silent.out - quiet.out < 0.006 && silent.out < 0.03,
    { sfxBus: a2.sfxBus, revSfx: a2.revSfx, quiet, silent });

  // ── sliders 40 / 60 / 80 / 50 ───────────────────────────────────────────────────────────
  await setRange('sfxVolume', 40);
  await sleep(200);
  await setRange('musicVolume', 60);
  await sleep(200);
  await setRange('ambienceVolume', 80);
  await sleep(200);
  await setRange('volume', 50);
  await sleep(1100);
  const a3 = await audioInfo();
  const s3 = await savedSettings();
  await b.eval(`window.__mixTap.reset(), true`);
  await playCues(['thunderNear']);
  await sleep(900);
  const loud = await peek();
  check('sliders 40 / 60 / 80 / 50: state saves 0.4 / 0.6 / 0.8 / 0.5 and the buses follow (sfxBus 0.4, musicBus 0.6, ambienceBus 0.8, master 1.2, hall sends follow), ambience signal returns (thunder is ambience)',
    s3 && s3.sfxVolume === 0.4 && s3.musicVolume === 0.6 && s3.ambienceVolume === 0.8 && s3.volume === 0.5 &&
      Math.abs(a3.sfxBus - 0.4) < 0.02 && Math.abs(a3.musicBus - 0.6) < 0.02 && Math.abs(a3.ambBus - 0.8) < 0.02 && Math.abs(a3.master - 1.2) < 0.02 &&
      Math.abs(a3.revSfx - 0.4) < 0.02 && Math.abs(a3.revMusic - 0.6) < 0.02 && Math.abs(a3.revAmb - 0.8) < 0.02 && loud.out > 0.01,
    { settings: s3 && { sfxVolume: s3.sfxVolume, musicVolume: s3.musicVolume, ambienceVolume: s3.ambienceVolume, volume: s3.volume }, audio: a3, loud });

  const ui3 = await uiInfo();
  check('slider readouts update to 50% / 40% / 60% / 80% after the change',
    ui3.rows[0].value === '50' && ui3.rows[1].value === '40' && ui3.rows[2].value === '60' && ui3.rows[3].value === '80' &&
      ui3.rows[0].valText === '50%' && ui3.rows[1].valText === '40%' && ui3.rows[2].valText === '60%' && ui3.rows[3].valText === '80%',
    ui3.rows.map((r) => ({ n: r.name, v: r.value, t: r.valText })));

  // ── reload: sliders + engine buses come back from the save ────────────────────────────────
  await unlock('reload');
  await b.click('[data-action="set-tab"][data-tab="life"]');
  await b.waitFor(`!!document.querySelector('#tab-life [data-input="sfxVolume"]')`, 5000, 'life settings after reload');
  await sleep(500);
  const ui4 = await uiInfo();
  const a4 = await audioInfo();
  check('after reload: sliders show 50% / 40% / 60% / 80% and the engine restores sfxBus 0.4, musicBus 0.6, ambienceBus 0.8, master 1.2',
    ui4.rows[0].value === '50' && ui4.rows[1].value === '40' && ui4.rows[2].value === '60' && ui4.rows[3].value === '80' &&
      Math.abs(a4.sfxBus - 0.4) < 0.02 && Math.abs(a4.musicBus - 0.6) < 0.02 && Math.abs(a4.ambBus - 0.8) < 0.02 && Math.abs(a4.master - 1.2) < 0.02,
    { ui: ui4.rows.map((r) => r.value), audio: a4 });

  // ── S27 legacy save (bgmVolume only) seeds BOTH new faders ───────────────────────────────
  // beforeunload saves the live state, so the legacy save must be injected at document start of
  // the NEXT page (same pattern as the victory-save injection in qa:s1). S54: drop the device prefs
  // too, so the migrated legacy settings seed the prefs on that boot and both new faders show 35%.
  const legacySrc = `try { const K = ${JSON.stringify(SAVE_KEY)}; const s = JSON.parse(localStorage.getItem(K) || 'null'); if (s && s.settings) { s.settings = { ...s.settings, bgmVolume: 0.35 }; delete s.settings.musicVolume; delete s.settings.ambienceVolume; localStorage.setItem(K, JSON.stringify(s)); } localStorage.removeItem(${JSON.stringify(PREFS_KEY)}); } catch (e) {}`;
  const legacyInj = await b.send('Page.addScriptToEvaluateOnNewDocument', { source: legacySrc });
  await unlock('legacy');
  await b.click('[data-action="set-tab"][data-tab="life"]');
  await b.waitFor(`!!document.querySelector('#tab-life [data-input="sfxVolume"]')`, 5000, 'life settings after legacy load');
  await sleep(500);
  const ui5 = await uiInfo();
  // Touching a slider with the inherited value still triggers actions.setMusicVolume → saveNow,
  // so the migrated fields land in localStorage for the assertion below.
  await setRange('musicVolume', 35);
  await sleep(400);
  const legacy = await savedSettings();
  const a5 = await audioInfo();
  try { await b.send('Page.removeScriptToEvaluateOnNewDocument', { scriptId: legacyInj.scriptId }); } catch { /* optional */ }
  check(`legacy S27 save (bgmVolume 0.35) migrates: both faders hydrate to 35%, buses follow 0.35, the retired field is gone from the saved settings`,
    ui5.rows[2].value === '35' && ui5.rows[3].value === '35' &&
      legacy && legacy.musicVolume === 0.35 && legacy.ambienceVolume === 0.35 && !('bgmVolume' in legacy) &&
      Math.abs(a5.musicBus - 0.35) < 0.02 && Math.abs(a5.ambBus - 0.35) < 0.02,
    { ui: [ui5.rows[2].value, ui5.rows[3].value], saved: legacy && { musicVolume: legacy.musicVolume, ambienceVolume: legacy.ambienceVolume }, audio: { musicBus: a5.musicBus, ambBus: a5.ambBus, master: a5.master } });

  check('no console/page errors during the volume mixer QA run', b.errors.length === 0, { errors: b.errors.slice(0, 4) });
} catch (err) {
  check('QA run completed without throwing', false, String(err && err.message ? err.message : err));
} finally {
  try { if (b) await b.close(); } catch { /* ignore */ }
  try { server.kill(); } catch { /* ignore */ }
  try { rmSync(resolve(ROOT, '.qa', 'profile-volume-mixer'), { recursive: true, force: true }); } catch { /* ignore */ }
}

const failed = results.filter((r) => !r.ok);
console.log(`\nqa:mixer: ${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);
