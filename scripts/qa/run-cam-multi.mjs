// scripts/qa/run-cam-multi.mjs — P4C browser QA: multi-camera CCTV around the homestead.
// Verifies the WAR-ROOM CCTV card offers eight perimeter cameras (CAM-01..CAM-08): the picker row
// renders all six, picking one switches the painted vantage (dataset.camId / camZone / base zoom),
// the HUD clock + zone readout follow, every camera paints a distinct, non-empty frame inside the
// frame-time budget, NV mode works on a zoomed camera, CAM-01 stays the default full view, and the
// card fits 1440×900 and 1280×800 with no page scroll, no wrap overflow and no console errors.
// Screenshots: .qa/p4c-*.png. Self-contained: dev server (QA_PORT 5223) + browser/CDP (9423).
import { spawn } from 'node:child_process';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, sleep } from './cdp.mjs';
import { setLang, t } from '../../src/i18n.js';
import { CAMERAS } from '../../src/cameras.js';

const ROOT = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const PORT = Number(process.env.QA_PORT || 5223);
const CDP_PORT = Number(process.env.QA_CDP_PORT || 9423);
const BASE = `http://127.0.0.1:${PORT}/`;
const QUERY = '?incident=0&title=0&tutorial=0';
const results = [];
function check(name, cond, detail = '') {
  results.push({ name, ok: !!cond, detail });
  const text = detail ? String(detail).replace(/\s+/g, ' ') : '';
  console.log(`${cond ? 'ok  ' : 'FAIL'} ${name}${text ? ` — ${text.slice(0, 240)}` : ''}`);
}
setLang('th');

const server = spawn(process.execPath, ['scripts/serve.mjs'], {
  cwd: ROOT,
  env: { ...process.env, PORT: String(PORT), HOST: '127.0.0.1' },
  stdio: 'ignore',
});
let b = null;
try {
  let up = false;
  for (let i = 0; i < 60 && !up; i++) {
    try { up = (await fetch(BASE + 'index.html')).ok; } catch { /* not up yet */ }
    if (!up) await sleep(100);
  }
  if (!up) throw new Error('dev server did not start');
  check('dev server starts', up, BASE);
  b = await launch({ port: CDP_PORT, profile: 'profile-p4c' });
  await b.viewport(1440, 900, 1);
  await b.goto(BASE + QUERY);
  await b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 20000, 'boot');
  await sleep(400);
  await b.click('[data-action="set-tab"][data-tab="warroom"]');
  await b.waitFor(`!!document.querySelector('#stage .tab.is-active[data-tab="warroom"] [data-b="cctv"]')`, 8000, 'cctv');
  await sleep(700);

  const SNAP = `(() => {
    const cv = document.querySelector('[data-b="cctv"]');
    if (!cv) return null;
    const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
    let sum = 0, drawn = 0;
    for (let i = 0; i < d.length; i += 4 * 97) { sum = (sum * 31 + d[i] + d[i + 1] * 3 + d[i + 2] * 7) % 1000000007; if (d[i + 3] > 0) drawn++; }
    const q = (s) => { const e = document.querySelector(s); return e ? e.textContent.trim() : ''; };
    const wrap = document.querySelector('.cctv-wrap');
    const pick = document.querySelector('.cam-picker');
    const wr = wrap ? wrap.getBoundingClientRect() : null;
    const pr = pick ? pick.getBoundingClientRect() : null;
    return {
      cam: cv.dataset.camId, zone: cv.dataset.camZone, bz: cv.dataset.camBaseZoom, mode: cv.dataset.camMode,
      cache: cv.dataset.camCache, ms: Number(cv.dataset.camMsAvg || 0), sum, drawn,
      clock: q('[data-b="cctvClock"]'), zoneTxt: q('[data-b="cctvZone"]'),
      btns: [...document.querySelectorAll('.cam-pick-btn')].map((x) => x.dataset.cam),
      active: (document.querySelector('.cam-pick-btn.is-active') || {}).dataset ? document.querySelector('.cam-pick-btn.is-active').dataset.cam : '',
      wrapOverflow: wrap ? wrap.scrollWidth > wrap.clientWidth + 1 : null,
      pickInside: !!(pr && wr && pr.left >= wr.left - 1 && pr.right <= wr.right + 1 && pr.top >= wr.top - 1 && pr.bottom <= wr.bottom + 1),
      doc: { sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, cw: document.documentElement.clientWidth, ch: document.documentElement.clientHeight },
    };
  })()`;
  const snap = () => b.eval(SNAP);
  // A cache key can flip once when the live clock crosses a dawn/weather boundary (e.g. sunrise ≈ 06:39);
  // poll briefly so "built then cached" is judged after the static cache has settled, not on the flip frame.
  const settleHit = async () => {
    let s = await snap();
    for (let i = 0; i < 20 && (!s || s.cache !== 'hit'); i++) { await sleep(150); s = await snap(); }
    return s;
  };
  const pickCam = async (id) => {
    await b.click(`.cam-pick-btn[data-cam="${id}"]`);
    await sleep(450); // let the first frame rebuild the static cache for the new vantage
    await settleHit();
    await sleep(900); // settle the frame-time average
    return settleHit();
  };

  // ── A. default: CAM-01, picker row, HUD ──
  const s0 = await snap();
  await b.shot('p4c-CAM-01');
  check('CCTV card opens on CAM-01 (default, base zoom 1.000) with the full front-yard feed still painted',
    s0 && s0.cam === 'CAM-01' && s0.zone === 'north' && s0.bz === '1.000' && s0.mode === 'DAY' && s0.drawn > 500 && s0.clock.startsWith('CAM-01 · DAY') && s0.zoneTxt === `CAM-01 · ${t('cam.zone.north')}`,
    JSON.stringify({ cam: s0 && s0.cam, bz: s0 && s0.bz, clock: s0 && s0.clock, zone: s0 && s0.zoneTxt }));
  check('picker row lists all eight perimeter cameras (CAM-01..CAM-08) with CAM-01 active',
    s0 && s0.btns.join(',') === CAMERAS.map((c) => c.id).join(',') && s0.active === 'CAM-01',
    s0 && JSON.stringify({ btns: s0.btns, active: s0.active }));

  // ── B. every other camera: own vantage, HUD, distinct frame, inside budget ──
  const sums = { 'CAM-01': s0.sum };
  for (const cam of CAMERAS.slice(1)) {
    const s = await pickCam(cam.id);
    await b.shot(`p4c-${cam.id}`);
    sums[cam.id] = s.sum;
    const okCam = s && s.cam === cam.id && s.zone === cam.zone && Number(s.bz) === cam.zoom && s.active === cam.id &&
      s.clock.startsWith(`${cam.id} · DAY`) && s.zoneTxt === `${cam.id} · ${t(`cam.zone.${cam.zone}`)}` && s.drawn > 500 && s.cache === 'hit' &&
      s.sum !== s0.sum && s.sum !== sums[`CAM-0${CAMERAS.indexOf(cam)}`] && s.ms < 6;
    check(`${cam.id} (${cam.zone}): own vantage (zoom ${cam.zoom}), HUD clock + zone label follow, distinct frame, built then cached, avg ${s ? s.ms.toFixed(2) : '?'} ms < 6 ms`, okCam,
      JSON.stringify({ cam: s && s.cam, bz: s && s.bz, clock: s && s.clock, zone: s && s.zoneTxt, ms: s && s.ms, cache: s && s.cache }));
  }
  check('all eight cameras paint eight different frames', new Set(Object.values(sums)).size === CAMERAS.length, JSON.stringify(sums));

  // ── C. back to CAM-01 restores the full view ──
  const back = await pickCam('CAM-01');
  check('picking CAM-01 again restores the full front-yard view (base zoom 1.000, north zone)',
    back && back.cam === 'CAM-01' && back.bz === '1.000' && back.zoneTxt === `CAM-01 · ${t('cam.zone.north')}` && back.clock.startsWith('CAM-01 · DAY'), JSON.stringify({ cam: back && back.cam, bz: back && back.bz }));

  // ── D. NV mode works on a zoomed camera ──
  const zDay = await pickCam('CAM-02');
  await b.click('[data-action="cam-mode"]'); await sleep(300); // AUTO -> DAY
  await b.click('[data-action="cam-mode"]'); await sleep(500); // DAY -> NV
  await snap(); await sleep(900);
  const zNv = await snap();
  await b.shot('p4c-CAM-02-nv');
  check(`CAM-02 in NV mode: night-vision palette painted on the zoomed vantage (mode NV, base zoom ${CAMERAS[1].zoom.toFixed(3)}, different frame)`,
    zDay && zNv && zNv.cam === 'CAM-02' && zNv.mode === 'NV' && Number(zNv.bz) === CAMERAS[1].zoom && zNv.sum !== zDay.sum && zNv.drawn > 500 && zNv.ms < 6,
    JSON.stringify({ mode: zNv && zNv.mode, bz: zNv && zNv.bz, ms: zNv && zNv.ms }));

  // ── E. layout: 1440×900 and 1280×800 — picker inside the wrap, no overflow, no page scroll ──
  await b.viewport(1280, 800, 1);
  await sleep(450);
  const small = await snap();
  const fit = (s) => s && s.wrapOverflow === false && s.pickInside && s.doc.sw <= s.doc.cw + 1 && s.doc.sh <= s.doc.ch + 1;
  check('1440×900: camera picker sits inside the CCTV wrap, no wrap overflow, no page scroll', fit(s0) && fit(back), JSON.stringify({ overflow: s0 && s0.wrapOverflow, inside: back && back.pickInside }));
  check('1280×800: camera picker still fits inside the wrap with no page scroll', fit(small), JSON.stringify({ overflow: small && small.wrapOverflow, inside: small && small.pickInside, doc: small && small.doc }));

  // ── F. view-only: no game state / save touched by switching cameras ──
  const readSave = () => b.eval(`(() => { try { return localStorage.getItem('sovereign-origin-os.save.v1') || ''; } catch { return ''; } })()`);
  const save0 = await readSave();
  await sleep(1300); // control window with no camera click (the game clock autosave may fire here too)
  const saveCtl = await readSave();
  await pickCam('CAM-05');
  const save1 = await readSave();
  const keysOf = (raw) => { try { return Object.keys(JSON.parse(raw)).sort().join(','); } catch { return ''; } };
  const autosave = save0 !== saveCtl;
  const diffKeys = (() => { try { const A = JSON.parse(save0), B = JSON.parse(save1); return Object.keys(A).filter((k) => JSON.stringify(A[k]) !== JSON.stringify(B[k])); } catch { return ['parse']; } })();
  // the 10 s autosave in main.js can land between the control read and the camera click: only meta.savedAt then changes
  const metaOnlySave = diffKeys.length > 0 && diffKeys.every((k) => k === 'meta');
  check('camera switching is view-only: no camera field, same save keys, save only differs when the clock autosaved on its own', save0.length > 0 && !/camId|camSel|"camera"/i.test(save1) && keysOf(save0) === keysOf(save1) && (save0 === save1 || autosave || metaOnlySave), JSON.stringify({ same: save0 === save1, autosave, metaOnlySave, len: save1.length, diffKeys }));

  const errs = (b.errors || []).filter((e) => !/favicon/.test(e));
  check('no console errors / uncaught exceptions during the whole multi-camera run', errs.length === 0, JSON.stringify(errs).slice(0, 500));
} catch (err) {
  check('run completed without throwing', false, String(err && err.stack ? err.stack : err));
  console.error(err);
} finally {
  try { if (b && b.close) await b.close(); } catch { /* ignore */ }
  try { server.kill(); } catch { /* ignore */ }
}
const failed = results.filter((r) => !r.ok);
console.log(`\nP4C multi-camera QA: ${results.length - failed.length}/${results.length} passed`);
if (failed.length) {
  console.log('FAILED:');
  for (const f of failed) console.log(` - ${f.name}`);
  process.exitCode = 1;
}
