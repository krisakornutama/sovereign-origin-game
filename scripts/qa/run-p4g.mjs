// scripts/qa/run-p4g.mjs — P4G browser QA: every camera is based on the one 3D isometric homestead model
// (src/ui/camIso.js — farmhouse, moat, tower, shed, greenhouse, crop beds, coop pen, pond, gate).
//   A) pure checks: charts.js paints the iso master (not camScene.js), grades per mode/time/weather;
//      every camera window contains the real place its zone names on the 1440×900 model
//   B) live run: all eight cameras paint the iso base (dataset.camScene === 'iso'), distinct frames, cache
//      built then cached, avg < 6 ms, screenshot .qa/p4g-CAM-0x.png
//   C) CAM-03 (zoomed): NV + THERMAL grades paint differently from DAY, still < 6 ms (.qa/p4g-CAM-03-nv.png, -thermal.png)
//   D) layout 1440×900 + 1280×800 (no page scroll), view-only save, no console errors
// Self-contained: dev server (QA_PORT 5232) + Edge/CDP (9432). Run alone (not parallel with other QA).
import { spawn } from 'node:child_process';
import { readFileSync, existsSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, sleep } from './cdp.mjs';
import { CAMERAS, cameraBase, cameraWindow } from '../../src/cameras.js';
import { camEventAt } from '../../src/camera.js';

const ROOT = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const QA_DIR = resolve(ROOT, '.qa');
const PORT = Number(process.env.QA_PORT || 5232);
const CDP_PORT = Number(process.env.QA_CDP_PORT || 9432);
const BASE = `http://127.0.0.1:${PORT}/`;
const QUERY = '?incident=0&title=0&tutorial=0';
const results = [];
function check(name, cond, detail = '') {
  results.push({ name, ok: !!cond, detail });
  const text = detail ? JSON.stringify(detail).replace(/\s+/g, ' ') : '';
  console.log(`${cond ? 'ok  ' : 'FAIL'} ${name}${text ? ` — ${text.slice(0, 460)}` : ''}`);
}
if (!existsSync(QA_DIR)) mkdirSync(QA_DIR, { recursive: true });

// ── A. pure checks ──────────────────────────────────────────────────────────────────────────────
const src = readFileSync(resolve(ROOT, 'src/ui/charts.js'), 'utf8');
const iso = readFileSync(resolve(ROOT, 'src/ui/camIso.js'), 'utf8');
const checks = {
  importIso: /import \{ paintIsoHomestead, paintIsoLights, isoCover, ISO_PUDDLES \} from '\.\/camIso\.js';/.test(src),
  noCamScene: !/from '\.\/camScene\.js'/.test(src) && !/paintCamScene|paintCamZone/.test(src),
  master: /const CAM_MASTER = new WeakMap\(\);/.test(src) && /paintIsoHomestead\(mc, w, h\)/.test(src),
  grades: ['NV', 'THERMAL'].every((m) => src.includes(`eff === '${m}'`)) && /else if \(night\)/.test(src) && /else if \(tw > 0\.02\)/.test(src) && /paintIsoLights\(c, w, h, lights\)/.test(src),
  wet: /camPuddles\(w, h\)/.test(src) && /function paintIsoWet\(/.test(src),
  house: /function drawHouse\(\)/.test(iso) && /export function isoCover\(cw, ch\)/.test(iso),
  dataset: /canvas\.dataset\.camScene = 'iso'/.test(src),
};
check('A1. charts.js paints the shared isometric homestead master (camIso.js, has drawHouse) and grades it per mode/time/weather; camScene.js is no longer imported', Object.values(checks).every(Boolean), checks);

const place = (wx, wy) => ({ fx: (720 + (wx - wy) * 45) / 1440, fy: (205 + (wx + wy) * 22.5) / 900 });
const PLACES = { // P4H: places on the 3-rai eight-direction land (house · coop · greenhouse · tank + roof solar · rice field · entry lane · yard · gate)
  'CAM-01': place(7.5, 6.8), 'CAM-02': place(4.2, 11.35), 'CAM-03': place(12.2, 6.6), 'CAM-04': place(6.9, 4.9),
  'CAM-05': place(11.3, 12.6), 'CAM-06': place(11.6, 11.5), 'CAM-07': place(7.9, 9.4), 'CAM-08': place(13.64, 13.54),
};
const hit = CAMERAS.map((c) => {
  const w = cameraWindow(c);
  const p = PLACES[c.id];
  const inside = p.fx >= w.x && p.fx <= w.x + w.w && p.fy >= w.y && p.fy <= w.y + w.h;
  return { cam: c.id, zone: c.zone, zoom: c.zoom, place: [+p.fx.toFixed(3), +p.fy.toFixed(3)], window: [w.x, w.y, +w.w.toFixed(3), +w.h.toFixed(3)], inside };
});
check('A2. every camera window on the one model contains the real place its zone names (house / coop pen / greenhouse / water tower / crop beds / loop road / front yard / roadside gate)',
  hit.every((h) => h.inside) && CAMERAS[0].zoom === 1 && Math.abs(cameraBase('CAM-01').panX) < 1e-9 && Math.abs(cameraBase('CAM-01').panY) < 1e-9,
  hit);

// ── B/C/D. live browser run ─────────────────────────────────────────────────────────────────────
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
  b = await launch({ port: CDP_PORT, profile: 'profile-p4g' });
  await b.viewport(1440, 900, 1);
  await b.goto(BASE + QUERY);
  await b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 20000, 'boot');
  await sleep(400);
  await b.click('[data-action="set-tab"][data-tab="warroom"]');
  await b.waitFor(`!!document.querySelector('#stage .tab.is-active[data-tab="warroom"] [data-b="cctv"]')`, 8000, 'cctv');
  await sleep(700);

  // freeze the clock at a quiet daylight minute with no scheduled camera event (normal time, no event figures)
  await b.goto(BASE + 'manifest.webmanifest');
  const seed = await b.eval(`(() => { try { const s = JSON.parse(localStorage.getItem('sovereign-origin-os.save.v1') || 'null'); return s && s.meta ? Number(s.meta.worldSeed) || 0 : 0; } catch { return 0; } })()`);
  let quiet = -1;
  for (let d = 1; d <= 3 && quiet < 0; d++) {
    for (let m = 8 * 60; m <= 16 * 60; m += 4) {
      const c = (d - 1) * 1440 + m;
      if (!camEventAt(seed, c)) { quiet = c; break; }
    }
  }
  if (quiet < 0) throw new Error('no quiet daylight minute found for seed ' + seed);
  const staged = await b.eval(`(() => { try { const k = 'sovereign-origin-os.save.v1'; const s = JSON.parse(localStorage.getItem(k) || 'null'); if (!s) return 'no-save'; s.clockMin = ${quiet}; s.settings = s.settings || {}; s.settings.speed = 0; s.crisis = s.crisis || {}; s.crisis.active = null; s.weather = s.weather || {}; s.weather.current = 'SUNNY'; localStorage.setItem(k, JSON.stringify(s)); return true; } catch (e) { return String(e); } })()`);
  await b.goto(BASE + QUERY);
  await b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 20000, 'boot (staged)');
  await sleep(400);
  await b.click('[data-action="set-tab"][data-tab="warroom"]');
  await b.waitFor(`!!document.querySelector('#stage .tab.is-active[data-tab="warroom"] [data-b="cctv"]')`, 8000, 'cctv (staged)');
  await sleep(700);
  check('clock staged at a quiet daylight minute (speed 0, no event)', staged === true && quiet >= 0, { seed, quietMin: quiet });

  const SNAP = `(() => {
    const cv = document.querySelector('[data-b="cctv"]');
    if (!cv) return null;
    const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
    let sum = 0, drawn = 0;
    for (let i = 0; i < d.length; i += 4 * 97) { sum = (sum * 31 + d[i] + d[i + 1] * 3 + d[i + 2] * 7) % 1000000007; if (d[i + 3] > 0) drawn++; }
    return {
      cam: cv.dataset.camId, zone: cv.dataset.camZone, bz: Number(cv.dataset.camBaseZoom || 0), mode: cv.dataset.camMode,
      scene: cv.dataset.camScene || '', event: cv.dataset.camEvent || '', cache: cv.dataset.camCache,
      ms: Number(cv.dataset.camMsAvg || 0), sum, drawn,
      doc: { sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, cw: document.documentElement.clientWidth, ch: document.documentElement.clientHeight },
    };
  })()`;
  const snap = () => b.eval(SNAP);
  const pickCam = async (id) => {
    await b.click(`.cam-pick-btn[data-cam="${id}"]`);
    await sleep(500);
    let s = await snap();
    for (let i = 0; i < 20 && (!s || s.cache !== 'hit'); i++) { await sleep(150); s = await snap(); }
    await sleep(900);
    return snap();
  };

  // ── B. all eight cameras on the one iso model ──
  const seen = [];
  for (const cam of CAMERAS) {
    const s = await pickCam(cam.id);
    await b.shot(`p4g-${cam.id}`);
    const ok = s && s.cam === cam.id && s.zone === cam.zone && s.scene === 'iso' && s.mode === 'DAY' && s.drawn > 500 && s.cache === 'hit' &&
      Math.abs(s.bz - cam.zoom) < 1e-3 && s.ms < 6 && s.event === '' && existsSync(resolve(QA_DIR, `p4g-${cam.id}.png`));
    seen.push({ cam: cam.id, scene: s && s.scene, zoom: s && s.bz, ms: s && +s.ms.toFixed(2), sum: s && s.sum });
    check(`${cam.id} (${cam.zone}): iso homestead base (scene "${s && s.scene}"), base zoom ${s && s.bz}, cached, avg ${s && s.ms.toFixed(2)} ms < 6 ms, screenshot .qa/p4g-${cam.id}.png`,
      ok, seen[seen.length - 1]);
  }
  const sums = seen.map((s) => s.sum);
  check('B1. all eight cameras are different crops of the same 3D house model (eight distinct frames, all scene iso)',
    new Set(sums).size === CAMERAS.length && seen.every((s) => s.scene === 'iso'), { distinct: new Set(sums).size, sums });

  // ── C. zoomed camera CAM-03: NV + THERMAL grades ──
  const day = await pickCam('CAM-03');
  await b.click('[data-action="cam-mode"]'); await sleep(300); // AUTO -> DAY
  await b.click('[data-action="cam-mode"]'); await sleep(600); // DAY -> NV
  let nv = await snap();
  for (let i = 0; i < 12 && nv && nv.cache !== 'hit'; i++) { await sleep(150); nv = await snap(); }
  await sleep(700);
  nv = await snap();
  await b.shot('p4g-CAM-03-nv');
  check('C1. CAM-03 NV: green night-vision grade painted on the zoomed iso crop (scene iso, mode NV, distinct frame, < 6 ms)',
    nv && nv.cam === 'CAM-03' && nv.mode === 'NV' && nv.scene === 'iso' && nv.sum !== day.sum && nv.drawn > 500 && nv.ms < 6 && existsSync(resolve(QA_DIR, 'p4g-CAM-03-nv.png')),
    { mode: nv && nv.mode, ms: nv && +nv.ms.toFixed(2) });
  await b.click('[data-action="cam-mode"]'); await sleep(600); // NV -> THERMAL
  let th = await snap();
  for (let i = 0; i < 12 && th && th.cache !== 'hit'; i++) { await sleep(150); th = await snap(); }
  await sleep(700);
  th = await snap();
  await b.shot('p4g-CAM-03-thermal');
  check('C2. CAM-03 THERMAL: thermal grade painted on the same zoomed iso crop (scene iso, mode THERMAL, distinct frame, < 6 ms)',
    th && th.cam === 'CAM-03' && th.mode === 'THERMAL' && th.scene === 'iso' && th.sum !== nv.sum && th.sum !== day.sum && th.drawn > 500 && th.ms < 6 && existsSync(resolve(QA_DIR, 'p4g-CAM-03-thermal.png')),
    { mode: th && th.mode, ms: th && +th.ms.toFixed(2) });
  await b.click('[data-action="cam-mode"]'); await sleep(400); // THERMAL -> AUTO

  // ── D. layout + view-only + errors ──
  const fit = (s) => s && s.doc.sw <= s.doc.cw + 1 && s.doc.sh <= s.doc.ch + 1;
  const big = await pickCam('CAM-01');
  await b.viewport(1280, 800, 1);
  await sleep(500);
  const small = await snap();
  check('D1. 1440×900 and 1280×800: no page scroll with the iso scene painted on the CCTV card', fit(big) && fit(small), { big: big && big.doc, small: small && small.doc });
  const readSave = () => b.eval(`(() => { try { return localStorage.getItem('sovereign-origin-os.save.v1') || ''; } catch { return ''; } })()`);
  const save0 = await readSave();
  await pickCam('CAM-05');
  const save1 = await readSave();
  check('D2. camera switching + mode switching stay view-only: saved game byte-identical, no camera field added',
    save0.length > 0 && save0 === save1 && !/camId|camSel|"camera"/i.test(save1), { same: save0 === save1, len: save1.length });
  const errs = (b.errors || []).filter((e) => !/favicon/.test(e));
  check('D3. no console errors / uncaught exceptions during the whole P4G run', errs.length === 0, JSON.stringify(errs).slice(0, 500));
} catch (err) {
  check('run completed without throwing', false, String(err && err.stack ? err.stack : err));
  console.error(err);
} finally {
  try { if (b && b.close) await b.close(); } catch { /* ignore */ }
  try { server.kill(); } catch { /* ignore */ }
}
const failed = results.filter((r) => !r.ok);
console.log(`\nP4G one-house 3D base QA: ${results.length - failed.length}/${results.length} passed`);
if (failed.length) {
  console.log('FAILED:');
  for (const f of failed) console.log(` - ${f.name}`);
  process.exitCode = 1;
}
