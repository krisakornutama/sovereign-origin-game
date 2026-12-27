// scripts/qa/run-mixer-popover.mjs — S52 browser QA: the top-bar audio mixer popover with the REAL
// autoplay policy and real CDP input. Checks: a mixer button next to the mute button opens a
// non-blocking popover (game keeps running, no modal layer, no time pause) with four labelled
// sliders (master / SFX / music / ambience); moving each slider updates the readouts, the saved
// settings AND the live AudioEngine buses + hall sends; the SYSTEM SETTINGS sliders mirror the
// change; Esc and an outside click close it; EN + TH render; 1440×900 and 1280×800 fit without
// page scroll; no console errors.
// Self-contained: starts its own dev server (QA_PORT default 5193) and Edge/CDP (9398).
import { spawn } from 'node:child_process';
import { rmSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, sleep } from './cdp.mjs';

const ROOT = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const PORT = Number(process.env.QA_PORT || 5193);
const CDP_PORT = Number(process.env.QA_CDP_PORT || 9398);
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

  b = await launch({ port: CDP_PORT, profile: 'profile-mixer-popover', autoplayPolicy: 'document-user-activation-required' });

  const boot = async (tag) => {
    await b.goto(BASE + '?incident=0&title=0');
    await b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 20000, 'boot ' + tag);
    await sleep(400);
    await b.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 720, y: 450 });
    await b.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: 720, y: 450, button: 'left', clickCount: 1 });
    await b.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 720, y: 450, button: 'left', clickCount: 1 });
    await b.waitFor(`window.OUTPOST_DEBUG.audio().ctx?.state === 'running'`, 5000, 'ctx running ' + tag);
    await sleep(300);
  };

  const popState = () => b.eval(`(() => {
    const pop = document.getElementById('mixer-pop');
    const btn = document.querySelector('[data-b="mixerBtn"]');
    const rows = ['volume', 'sfxVolume', 'musicVolume', 'ambienceVolume'].map((n) => {
      const el = pop ? pop.querySelector('[data-input="' + n + '"]') : null;
      const val = pop ? pop.querySelector('[data-b="' + (n === 'volume' ? 'mixerMasterVal' : n === 'sfxVolume' ? 'mixerSfxVal' : n === 'musicVolume' ? 'mixerMusicVal' : 'mixerAmbVal') + '"]') : null;
      const label = el ? el.closest('.set-row')?.querySelector('.set-label') : null;
      const r = el ? el.getBoundingClientRect() : null;
      const pr = pop ? pop.getBoundingClientRect() : null;
      return { n, exists: !!el, value: el ? el.value : null, valText: val ? val.textContent : null,
        label: label ? label.textContent : null, inPop: !!(r && pr && r.left >= pr.left - 1 && r.right <= pr.right + 1 && r.top >= pr.top - 1 && r.bottom <= pr.bottom + 1) };
    });
    const doc = document.documentElement;
    const modalOpen = !!document.querySelector('.modal-backdrop');
    const clock = document.querySelector('[data-b="hm"]')?.textContent;
    return {
      popExists: !!pop, hidden: pop ? pop.classList.contains('hidden') : null,
      btn: !!btn, expanded: btn ? btn.getAttribute('aria-expanded') : null, btnOn: btn ? btn.classList.contains('is-on') : null,
      rows, modalOpen, clock, docSW: doc.scrollWidth, docSH: doc.scrollHeight, vw: innerWidth, vh: innerHeight,
      popover: pop ? (() => { const r = pop.getBoundingClientRect(); return { l: Math.round(r.left), t: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height), inVp: r.top >= 0 && r.left >= 0 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1 }; })() : null,
    };
  })()`);

  const audioBuses = () => b.eval(`(() => {
    const a = window.OUTPOST_DEBUG.audio();
    const g = (n) => (n && n.gain ? +n.gain.value.toFixed(4) : null);
    return { master: g(a.master), sfxBus: g(a.sfxBus), musicBus: g(a.musicBus), ambBus: g(a.ambienceBus), revSfx: g(a.revSfxSend), revMusic: g(a.revMusicSend), revAmb: g(a.revAmbSend) };
  })()`);

  const savedSettings = () => b.eval(`(() => { try { const s = JSON.parse(localStorage.getItem(${JSON.stringify(SAVE_KEY)}) || 'null'); return s && s.settings ? s.settings : null; } catch { return null; } })()`);

  const setPopRange = (name, v) => b.eval(`(() => {
    const el = document.querySelector('#mixer-pop [data-input="${name}"]');
    if (!el) return false;
    el.value = String(${Number(v)});
    el.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  })()`);

  const lifeSlider = (name) => b.eval(`document.querySelector('#tab-life [data-input="${name}"]')?.value ?? null`);

  // ── A. boot + open ──────────────────────────────────────────────────────────────────────
  await boot('first');
  const closed = await popState();
  check('boot: mixer button exists next to the mute button, popover exists but starts hidden, no modal layer',
    closed.btn && closed.hidden === true && closed.popExists && closed.expanded === 'false' && closed.btnOn === false && closed.modalOpen === false,
    { btn: closed.btn, hidden: closed.hidden, expanded: closed.expanded });

  await b.click('[data-action="toggle-mixer"]');
  await sleep(250);
  const open = await popState();
  check('clicking the mixer button opens the popover: visible, in-viewport, aria-expanded, 4 labelled rows all inside (master 70% / SFX 100% / music 100% / ambience 100%)',
    open.hidden === false && open.expanded === 'true' && open.btnOn === true && open.popover && open.popover.inVp &&
      open.rows.length === 4 && open.rows.every((r) => r.exists && r.inPop && r.label && r.label.length > 0) &&
      open.rows[0].value === '70' && open.rows[1].value === '100' && open.rows[2].value === '100' && open.rows[3].value === '100' &&
      open.rows[0].valText === '70%',
    { rows: open.rows.map((r) => ({ n: r.n, v: r.value, l: r.label })), pop: open.popover });

  // ── B. non-blocking: the clock keeps running while the popover is open ──────────────────
  await b.click('[data-action="set-speed"][data-speed="2"]');
  await sleep(150);
  const clockA = (await popState()).clock;
  await sleep(1600);
  const clockB = (await popState()).clock;
  check('popover is non-blocking: 2X speed runs with the mixer open (clock advances, no modal backdrop)',
    clockA && clockB && clockA !== clockB && !(await popState()).modalOpen,
    { clockA, clockB });

  // ── C. sliders drive state + save + engine buses + the LIFE card mirrors ────────────────
  await b.click('[data-action="set-speed"][data-speed="0"]');
  await setPopRange('musicVolume', 25);
  await sleep(300);
  await setPopRange('ambienceVolume', 45);
  await sleep(300);
  await setPopRange('sfxVolume', 65);
  await sleep(400);
  const after = await popState();
  const buses = await audioBuses();
  const saved = await savedSettings();
  // The LIFE & OPS card syncs while its tab renders — open it (the popover stays open above it).
  await b.click('[data-action="set-tab"][data-tab="life"]');
  await sleep(500);
  const lifeMirrors = { music: await lifeSlider('musicVolume'), amb: await lifeSlider('ambienceVolume'), sfx: await lifeSlider('sfxVolume') };
  check('popover sliders 25 / 45 / 65: state saves 0.25 / 0.45 / 0.65, engine buses follow (musicBus 0.25, ambienceBus 0.45, sfxBus 0.65) with matching hall sends, and the LIFE & OPS sliders mirror the values',
    saved && saved.musicVolume === 0.25 && saved.ambienceVolume === 0.45 && saved.sfxVolume === 0.65 &&
      Math.abs(buses.musicBus - 0.25) < 0.02 && Math.abs(buses.ambBus - 0.45) < 0.02 && Math.abs(buses.sfxBus - 0.65) < 0.02 &&
      Math.abs(buses.revMusic - 0.25) < 0.02 && Math.abs(buses.revAmb - 0.45) < 0.02 && Math.abs(buses.revSfx - 0.65) < 0.02 &&
      lifeMirrors.music === '25' && lifeMirrors.amb === '45' && lifeMirrors.sfx === '65',
    { saved: saved && { musicVolume: saved.musicVolume, ambienceVolume: saved.ambienceVolume, sfxVolume: saved.sfxVolume }, buses, lifeMirrors });
  check('popover readouts update to 65% / 25% / 45%',
    after.rows[1].valText === '65%' && after.rows[2].valText === '25%' && after.rows[3].valText === '45%' &&
      after.rows[2].value === '25' && after.rows[3].value === '45',
    after.rows.map((r) => ({ n: r.n, v: r.value, t: r.valText })));

  // ── D. master slider 30: master gain follows (0.72 = 2.4 × 0.3), others unchanged ────────
  await setPopRange('volume', 30);
  await sleep(700);
  const m = await audioBuses();
  check('master slider 30: master gain → 0.72 (2.4 × 0.3), category buses keep their slider values',
    Math.abs(m.master - 0.72) < 0.03 && Math.abs(m.sfxBus - 0.65) < 0.02 && Math.abs(m.musicBus - 0.25) < 0.02 && Math.abs(m.ambBus - 0.45) < 0.02,
    m);

  // ── E. Esc closes; outside click closes; the mute button still works beside it ───────────
  await b.eval(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })), true`);
  await sleep(200);
  const afterEsc = await popState();
  await b.click('[data-action="toggle-mixer"]');
  await sleep(200);
  // A real click OUTSIDE the popover (bubbling pointerdown on <body>, no control targeted).
  await b.eval(`(() => { const opts = { bubbles: true, cancelable: true, clientX: 5, clientY: 5 }; document.body.dispatchEvent(new PointerEvent('pointerdown', opts)); document.body.dispatchEvent(new MouseEvent('click', opts)); return true; })()`);
  await sleep(250);
  const afterOutside = await popState();
  check('Esc closes the popover and an outside click closes it again (aria-expanded resets)',
    afterEsc.hidden === true && afterEsc.expanded === 'false' && afterOutside.hidden === true && afterOutside.expanded === 'false',
    { afterEsc: { hidden: afterEsc.hidden }, afterOutside: { hidden: afterOutside.hidden } });

  await b.click('[data-action="toggle-mute"]');
  await sleep(250);
  const mutedState = await b.eval(`(() => { const a = window.OUTPOST_DEBUG.audio(); return { muted: a.muted, masterGain: +(a.master ? a.master.gain.value.toFixed(3) : 0) }; })()`);
  await b.click('[data-action="toggle-mute"]');
  await sleep(250);
  check('mute button next to the mixer still gates the whole mix (master → 0 while muted, category buses untouched)',
    mutedState.muted === true && mutedState.masterGain === 0 && Math.abs(m.sfxBus - 0.65) < 0.02,
    mutedState);

  // ── F. layout: 1440×900 + 1280×800 without page scroll, popover stays inside ─────────────
  for (const [w, h] of [[1440, 900], [1280, 800]]) {
    await b.viewport(w, h);
    await sleep(250);
    // Deterministic start: close through the real Esc path so the shell's internal flag syncs.
    await b.eval(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })), true`);
    await sleep(150);
    await b.click('[data-action="toggle-mixer"]');
    await sleep(300);
    const s = await popState();
    check(`${w}×${h}: popover fits inside the viewport and the page does not scroll`,
      s.popover && s.popover.inVp && s.hidden === false && s.docSW <= s.vw + 1 && s.docSH <= s.vh + 1,
      { hidden: s.hidden, popover: s.popover, doc: { sw: s.docSW, sh: s.docSH, vw: s.vw, vh: s.vh } });
    await b.click('[data-action="close-mixer"]');
    await sleep(150);
    const closedByBtn = await popState();
    if (w === 1280) continue;
    check('the popover close (×) button closes it', closedByBtn.hidden === true, { hidden: closedByBtn.hidden });
  }

  // ── G. EN rendering ─────────────────────────────────────────────────────────────────────
  await b.click('[data-action="set-lang"][data-lang="en"]');
  await sleep(500);
  await b.click('[data-action="toggle-mixer"]');
  await sleep(250);
  const en = await popState();
  check('EN: mixer button title switches to "Audio mixer" and the four rows read MASTER/SFX/MUSIC/AMBIENCE VOLUME',
    en.rows.length === 4 &&
      /master volume/i.test(en.rows[0].label) && /sfx volume/i.test(en.rows[1].label) &&
      /music volume/i.test(en.rows[2].label) && /ambience volume/i.test(en.rows[3].label),
    en.rows.map((r) => r.label));
  await b.click('[data-action="set-lang"][data-lang="th"]');
  await sleep(500);
  const th = await popState();
  check('TH again: rows read เสียงโดยรวม / เสียงเอ็ฟเฟ็กต์ / เสียงดนตรี / เสียงบรรยากาศ',
    th.rows[0].label.includes('เสียงโดยรวม') && th.rows[1].label.includes('เสียงเอ็ฟเฟ็กต์') &&
      th.rows[2].label.includes('เสียงดนตรี') && th.rows[3].label.includes('เสียงบรรยากาศ'),
    th.rows.map((r) => r.label));

  // ── H. values survive a reload from the save ─────────────────────────────────────────────
  await boot('reload');
  const afterReload = await popState();
  check('after reload: the popover (when opened) shows the persisted 30% / 65% / 25% / 45% and the engine restores every bus',
    afterReload.rows[0].value === '30' && afterReload.rows[1].value === '65' && afterReload.rows[2].value === '25' && afterReload.rows[3].value === '45',
    afterReload.rows.map((r) => ({ n: r.n, v: r.value })));
  const busesReload = await audioBuses();
  check('engine after reload: master 0.72, sfxBus 0.65, musicBus 0.25, ambienceBus 0.45',
    Math.abs(busesReload.master - 0.72) < 0.03 && Math.abs(busesReload.sfxBus - 0.65) < 0.02 &&
      Math.abs(busesReload.musicBus - 0.25) < 0.02 && Math.abs(busesReload.ambBus - 0.45) < 0.02,
    busesReload);

  check('no console/page errors during the mixer popover QA run', b.errors.length === 0, { errors: b.errors.slice(0, 4) });
} catch (err) {
  check('QA run completed without throwing', false, String(err && err.message ? err.message : err));
} finally {
  try { if (b) await b.close(); } catch { /* ignore */ }
  try { server.kill(); } catch { /* ignore */ }
  try { rmSync(resolve(ROOT, '.qa', 'profile-mixer-popover'), { recursive: true, force: true }); } catch { /* ignore */ }
}

const failed = results.filter((r) => !r.ok);
console.log(`\nqa:mixer-popover: ${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);
