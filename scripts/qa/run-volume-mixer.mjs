// scripts/qa/run-volume-mixer.mjs — S27 browser QA: SYSTEM SETTINGS audio mixer on a desktop
// viewport (1440×900) with the REAL autoplay policy and real CDP mouse input.
// Checks: three sliders (master / SFX / background) in the LIFE ▸ SYSTEM SETTINGS card,
// live AudioEngine buses (sfxBus, bgmBus, rev sends, master) follow each slider, SFX mute when
// the SFX slider is 0 (click + thunderNear play nothing at the master output), background
// volume 0 silences the BGM bus, values persist across reload, and the sound-test row still fits.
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
    const rows = ['volume', 'sfxVolume', 'bgmVolume'].map((n) => {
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
      sfxVol: a.sfxVolume, bgmVol: a.bgmVolume, masterVol: a.volume, muted: a.muted,
      sfxBus: g(a.sfxBus), bgmBus: g(a.bgmBus), revSfx: g(a.revSfxSend), revBgm: g(a.revBgmSend), master: g(a.master),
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
  check('SYSTEM SETTINGS has three labelled sliders: master (70%), SFX (100%), background (100%), all inside the card and not clipped',
    rows0.length === 3 && rows0.every((r) => r.exists && r.inCard && !r.labelClipped && r.label && r.label.length > 0) &&
      rows0[0].value === '70' && rows0[1].value === '100' && rows0[2].value === '100' &&
      rows0[1].valText === '100%' && rows0[2].valText === '100%' && rows0[0].label.includes('เสียง') && rows0[1].label.includes('เอ็ฟเฟ็กต์') && rows0[2].label.includes('พื้นหลัง'),
    { rows: rows0.map((r) => ({ n: r.name, v: r.value, label: r.label, inCard: r.inCard, clipped: r.labelClipped })) });
  check('layout 1440×900: the sound-test row stays in the viewport and the settings card does not add page scroll',
    ui0.rowInVp && ui0.noPageScroll, { rowInVp: ui0.rowInVp, noPageScroll: ui0.noPageScroll });

  const a0 = await audioInfo();
  check('audio engine starts with category buses at full (sfxBus 1, bgmBus 1, hall sends 1) and master 1.68 (2.4 × 0.7)',
    a0.ctx === 'running' && a0.sfxBus === 1 && a0.bgmBus === 1 && a0.revSfx === 1 && a0.revBgm === 1 && Math.abs(a0.master - 1.68) < 0.01 && a0.muted === false,
    a0);
  await installTaps();

  // ── background slider → 0: BGM bus silent, SFX bus unchanged, master unchanged ───────────
  await setRange('bgmVolume', 0);
  await sleep(1100);
  const a1 = await audioInfo();
  const s1 = await savedSettings();
  check('background slider 0: state.settings.bgmVolume = 0, bgmBus → 0 (hall BGM send → 0), SFX bus stays 1, master stays 1.68',
    s1 && s1.bgmVolume === 0 && a1.bgmVol === 0 && a1.bgmBus < 0.01 && a1.revBgm < 0.01 && a1.sfxBus === 1 && Math.abs(a1.master - 1.68) < 0.01,
    { settings: s1 && { sfxVolume: s1.sfxVolume, bgmVolume: s1.bgmVolume, volume: s1.volume }, audio: a1 });

  // ── SFX slider → 0: click + thunderNear are silent at the SFX bus AND the master output ──
  await setRange('sfxVolume', 0);
  await sleep(1100);
  // Flush the analyser window, record the quiet baseline (hall tail of earlier cues may ring
  // faintly), then fire click + thunderNear: neither cue may add anything at the SFX bus and
  // the master output must not rise above that baseline.
  await b.eval(`window.__mixTap.reset(), true`);
  await sleep(400);
  const quiet = await readPeaks();
  await playCues(['click', 'thunderNear']);
  await sleep(900);
  const silent = await readPeaks();
  const a2 = await audioInfo();
  const s2 = await savedSettings();
  check('SFX slider 0: state.sfxVolume = 0, sfxBus → 0 (hall SFX send → 0), click + thunderNear add no signal at the SFX bus or master output',
    s2 && s2.sfxVolume === 0 && a2.sfxBus < 0.01 && a2.revSfx < 0.01 && silent.sfx < 0.002 && silent.out - quiet.out < 0.006 && silent.out < 0.03,
    { sfxBus: a2.sfxBus, revSfx: a2.revSfx, quiet, silent });

  // ── sliders 40 / 80 / 50 ────────────────────────────────────────────────────────────────
  await setRange('sfxVolume', 40);
  await sleep(200);
  await setRange('bgmVolume', 80);
  await sleep(200);
  await setRange('volume', 50);
  await sleep(1100);
  const a3 = await audioInfo();
  const s3 = await savedSettings();
  await b.eval(`window.__mixTap.reset(), true`);
  await playCues(['thunderNear']);
  await sleep(900);
  const loud = await peek();
  check('sliders 40 / 80 / 50: state saves 0.4 / 0.8 / 0.5 and the buses follow (sfxBus 0.4, bgmBus 0.8, master 1.2, hall sends 0.4 / 0.8), SFX signal returns',
    s3 && s3.sfxVolume === 0.4 && s3.bgmVolume === 0.8 && s3.volume === 0.5 &&
      Math.abs(a3.sfxBus - 0.4) < 0.02 && Math.abs(a3.bgmBus - 0.8) < 0.02 && Math.abs(a3.master - 1.2) < 0.02 &&
      Math.abs(a3.revSfx - 0.4) < 0.02 && Math.abs(a3.revBgm - 0.8) < 0.02 && loud.sfx > 0.01 && loud.out > 0.01,
    { settings: s3 && { sfxVolume: s3.sfxVolume, bgmVolume: s3.bgmVolume, volume: s3.volume }, audio: a3, loud });

  const ui3 = await uiInfo();
  check('slider readouts update to 50% / 40% / 80% after the change',
    ui3.rows[0].value === '50' && ui3.rows[1].value === '40' && ui3.rows[2].value === '80' &&
      ui3.rows[0].valText === '50%' && ui3.rows[1].valText === '40%' && ui3.rows[2].valText === '80%',
    ui3.rows.map((r) => ({ n: r.name, v: r.value, t: r.valText })));

  // ── reload: sliders + engine buses come back from the save ────────────────────────────────
  await unlock('reload');
  await b.click('[data-action="set-tab"][data-tab="life"]');
  await b.waitFor(`!!document.querySelector('#tab-life [data-input="sfxVolume"]')`, 5000, 'life settings after reload');
  await sleep(500);
  const ui4 = await uiInfo();
  const a4 = await audioInfo();
  check('after reload: sliders show 50% / 40% / 80% and the engine restores sfxBus 0.4, bgmBus 0.8, master 1.2',
    ui4.rows[0].value === '50' && ui4.rows[1].value === '40' && ui4.rows[2].value === '80' &&
      Math.abs(a4.sfxBus - 0.4) < 0.02 && Math.abs(a4.bgmBus - 0.8) < 0.02 && Math.abs(a4.master - 1.2) < 0.02,
    { ui: ui4.rows.map((r) => r.value), audio: a4 });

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
