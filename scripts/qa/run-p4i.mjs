// scripts/qa/run-p4i.mjs — P4I browser QA (owner 2027-01-02): the real painted 3D house from the original
// Sovereign project (assets/art/house.png, the single owner-approved raster) drawn over the farmhouse footprint.
//   A) pure: sprite = original 960×800 PNG (bytes + sha256 = the source file), SW precache + desktop sync, wiring
//   B) live (art): every camera reports dataset.camHouse = "art"; CAM-01 art vs the procedural fallback (image
//      load swallowed before page script) differ in the house region → the picture really is what is painted;
//      all eight cameras paint the art; NV night + natural-night (requested DAY) CAM-01 keep the sprite + lit sprite window
//      screenshots: .qa/p4i-CAM-01-procedural.png, .qa/p4i-CAM-01-art.png, .qa/p4i-CAM-01-night.png, .qa/p4i-CAM-01-natural-night.png
//   C) layout 1440×900 (no page scroll), console errors []
// Self-contained: dev server (QA_PORT 5234) + Edge/CDP (9434). Run alone (not parallel with other QA).
import { spawn } from 'node:child_process';
import { readFileSync, existsSync, mkdirSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, sleep } from './cdp.mjs';
import { CAMERAS } from '../../src/cameras.js';
import { camEventAt } from '../../src/camera.js';

const ROOT = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const QA_DIR = resolve(ROOT, '.qa');
const PORT = Number(process.env.QA_PORT || 5234);
const CDP_PORT = Number(process.env.QA_CDP_PORT || 9434);
const BASE = `http://127.0.0.1:${PORT}/`;
const QUERY = '?incident=0&title=0&tutorial=0';
const results = [];
function check(name, cond, detail = '') {
  results.push({ name, ok: !!cond, detail });
  const text = detail ? JSON.stringify(detail).replace(/\s+/g, ' ') : '';
  console.log(`${cond ? 'ok  ' : 'FAIL'} ${name}${text ? ` — ${text.slice(0, 460)}` : ''}`);
}
if (!existsSync(QA_DIR)) mkdirSync(QA_DIR, { recursive: true });

// ── A. pure checks ──────────────────────────────────────────────────────────
const artPath = resolve(ROOT, 'assets/art/house.png');
const artBuf = existsSync(artPath) ? readFileSync(artPath) : Buffer.alloc(0);
const sha = createHash('sha256').update(artBuf).digest('hex');
const wPng = artBuf.length > 24 ? artBuf.readUInt32BE(16) : 0;
const hPng = artBuf.length > 24 ? artBuf.readUInt32BE(20) : 0;
check('A1. assets/art/house.png is the original 960×800 stilt-house sprite from the Sovereign project (bytes + sha256 match the source)',
  artBuf.length === statSync(artPath).size && artBuf.length === 492897 && wPng === 960 && hPng === 800 &&
  artBuf.subarray(1, 4).toString('latin1') === 'PNG' && sha === '8feaf8ca9428784114b237f0e2d6bc7537fcf2d8d1c41f534d6f40cafee10794',
  { bytes: artBuf.length, w: wPng, h: hPng, sha: sha.slice(0, 16) });
const chartsSrc = readFileSync(resolve(ROOT, 'src/ui/charts.js'), 'utf8');
const iso = readFileSync(resolve(ROOT, 'src/ui/camIso.js'), 'utf8');
const swSrc = readFileSync(resolve(ROOT, 'sw.js'), 'utf8');
check('A2. wiring: camIso drawHouseArt + procedural fallback, charts preload → master cache bump → dataset.camHouse, sw precache, desktop sync',
  /export function setHouseSprite\(/.test(iso) && /export function hasHouseSprite\(/.test(iso) && /function drawHouseArt\(/.test(iso) &&
  /if \(houseArt\) \{ drawHouseArt\(\); return; \}/.test(iso) && /ctx\.drawImage\(houseArt, cxp - wpx \/ 2, baseY - hpx, wpx, hpx\)/.test(iso) &&
  /houseArtImg\.onload = \(\) => \{ setHouseSprite\(houseArtImg\); houseArtVer \+= 1; \}/.test(chartsSrc) && /master\.hv !== houseArtVer/.test(chartsSrc) &&
  /canvas\.dataset\.camHouse = hasHouseSprite\(\) \? 'art' : 'procedural'/.test(chartsSrc) && swSrc.includes("'./assets/art/house.png'") &&
  /'assets\/art'/.test(readFileSync(resolve(ROOT, 'desktop/scripts/sync-web.mjs'), 'utf8')));

// ── B/C. live browser run ───────────────────────────────────────────────────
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
  b = await launch({ port: CDP_PORT, profile: 'profile-p4i' });
  await b.viewport(1440, 900, 1);
  await b.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
  const openCctv = async (tag) => {
    await b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 20000, `boot ${tag}`);
    await sleep(400);
    await b.click('[data-action="set-tab"][data-tab="warroom"]');
    await b.waitFor(`!!document.querySelector('#stage .tab.is-active[data-tab="warroom"] [data-b="cctv"]')`, 8000, `cctv ${tag}`);
    await sleep(700);
  };

  // first load: stage the save (quiet daylight minute, speed 0) for deterministic frames
  await b.goto(BASE + QUERY);
  await openCctv('first');
  await b.goto(BASE + 'manifest.webmanifest');
  const seed = await b.eval(`(() => { try { const s = JSON.parse(localStorage.getItem('sovereign-origin-os.save.v1') || 'null'); return s && s.meta ? Number(s.meta.worldSeed) || 0 : 0; } catch { return 0; } })()`);
  let quietDay = -1;
  for (let d = 1; d <= 3 && quietDay < 0; d++) {
    for (let m = 9 * 60; m <= 15 * 60; m += 4) {
      const c = (d - 1) * 1440 + m;
      if (!camEventAt(seed, c)) { quietDay = c; break; }
    }
  }
  let quietNight = -1;
  for (let d = 1; d <= 3 && quietNight < 0; d++) {
    for (let m = 20 * 60; m <= 23 * 60; m += 4) {
      const c = (d - 1) * 1440 + m;
      if (!camEventAt(seed, c)) { quietNight = c; break; }
    }
  }
  const stage = (clockMin) => b.eval(`(() => { try { const k = 'sovereign-origin-os.save.v1'; const s = JSON.parse(localStorage.getItem(k) || 'null'); if (!s) return 'no-save'; s.clockMin = ${clockMin}; s.settings = s.settings || {}; s.settings.speed = 0; s.crisis = s.crisis || {}; s.crisis.active = null; localStorage.setItem(k, JSON.stringify(s)); return true; } catch { return 'err'; } })()`);
  check('staging: quiet daylight + night minutes exist for the seed (speed 0, no scheduled camera event)', seed > 0 && quietDay >= 0 && quietNight >= 0, { seed: seed % 100000, quietDay, quietNight });

  const SNAP = `(() => {
    const cv = document.querySelector('[data-b="cctv"]');
    if (!cv) return null;
    const r = cv.getBoundingClientRect();
    return {
      cam: cv.dataset.camId, zone: cv.dataset.camZone, scene: cv.dataset.camScene || '', land: cv.dataset.camLand || '',
      house: cv.dataset.camHouse || '', mode: cv.dataset.camMode, req: cv.dataset.camRequested || '', phase: cv.dataset.camPhase || '', cache: cv.dataset.camCache,
      event: cv.dataset.camEvent || '', ms: Number(cv.dataset.camMsAvg || 0), w: Math.round(r.width), h: Math.round(r.height),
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
  // pixel sum of a canvas CSS-px rectangle (house region on the live CCTV canvas, DPR-aware)
  const regionSum = (x0, y0, x1, y1) => b.eval(`(() => {
    const cv = document.querySelector('[data-b="cctv"]');
    const r = cv.getBoundingClientRect(); const dpr = cv.width / r.width;
    const sx = Math.max(0, Math.floor(${x0} * dpr)), sy = Math.max(0, Math.floor(${y0} * dpr));
    const sw = Math.max(1, Math.min(cv.width - sx, Math.ceil((${x1} - ${x0}) * dpr))), sh = Math.max(1, Math.min(cv.height - sy, Math.ceil((${y1} - ${y0}) * dpr)));
    const d = cv.getContext('2d').getImageData(sx, sy, sw, sh).data;
    let sum = 0, lit = 0;
    for (let i = 0; i < d.length; i += 4) { sum = (sum * 31 + d[i] + d[i + 1] * 3 + d[i + 2] * 7) % 1000000007; if (d[i + 3] > 0) lit++; }
    return { sum, lit, w: sw, h: sh };
  })()`);
  // house box on the 726×507 CAM-01 canvas (design 611..803 × 401..562 → cover fit 0.5633, ox -42.6, oy 0)
  const HOUSE_BOX = [292, 212, 424, 328];

  // ── B1. procedural fallback: swallow every Image load before page scripts → charts keeps the drawn house ──
  const swallow = await b.send('Page.addScriptToEvaluateOnNewDocument', {
    source: `(() => { const O = window.Image; window.Image = function () { const i = new O(); Object.defineProperty(i, 'src', { configurable: true, get() { return ''; }, set() {} }); return i; }; })();`,
  });
  await stage(quietDay);
  await b.goto(BASE + QUERY);
  await openCctv('procedural');
  const proc = await pickCam('CAM-01');
  const procBox = await regionSum(...HOUSE_BOX);
  await b.shot('p4i-CAM-01-procedural');
  check('B1. without the picture (Image load swallowed) CAM-01 falls back to the procedural farmhouse: camHouse "procedural", scene iso, frame drawn',
    proc && proc.cam === 'CAM-01' && proc.scene === 'iso' && proc.land === '3rai-octagon-8dir' && proc.house === 'procedural' && proc.mode === 'DAY' && proc.cache === 'hit' && procBox.lit > 5000 &&
    existsSync(resolve(QA_DIR, 'p4i-CAM-01-procedural.png')),
    { house: proc && proc.house, mode: proc && proc.mode, box: procBox });

  // ── B2. the real sprite: normal load → assets/art/house.png painted over the farmhouse footprint ──
  if (swallow && swallow.identifier) await b.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: swallow.identifier });
  await b.goto(BASE + QUERY);
  await openCctv('art');
  const artReady = await b.waitFor(`document.querySelector('[data-b="cctv"]')?.dataset.camHouse === 'art'`, 10000, 'house art loaded').catch(() => false);
  const art = await pickCam('CAM-01');
  const artBox = await regionSum(...HOUSE_BOX);
  await b.shot('p4i-CAM-01-art');
  check('B2. normal load: the painted house sprite (assets/art/house.png) is decoded and drawn in CAM-01 — camHouse "art", house region differs from the procedural fallback, screenshot .qa/p4i-CAM-01-art.png',
    artReady === true && art && art.cam === 'CAM-01' && art.house === 'art' && art.scene === 'iso' && art.mode === 'DAY' && art.cache === 'hit' &&
    artBox.sum !== procBox.sum && artBox.lit > 5000 && existsSync(resolve(QA_DIR, 'p4i-CAM-01-art.png')),
    { house: art && art.house, artBox, procBox, changed: artBox.sum !== procBox.sum });

  // ── B3. every camera paints the painted house (same shared master model) ──
  const camHouses = [];
  for (const cam of CAMERAS) {
    const s = await pickCam(cam.id);
    camHouses.push({ cam: cam.id, house: s && s.house, cache: s && s.cache });
  }
  check('B3. all eight cameras paint the painted house sprite (dataset.camHouse "art" on CAM-01..CAM-08, cached master)',
    camHouses.length === 8 && camHouses.every((c) => c.house === 'art' && c.cache === 'hit'), camHouses);

  // ── B4. night CAM-01: the sprite stays, and the only lit pane is the sprite window (no procedural panes) ──
  await b.goto(BASE + 'manifest.webmanifest');
  await stage(quietNight);
  await b.goto(BASE + QUERY);
  await openCctv('night');
  await b.waitFor(`document.querySelector('[data-b="cctv"]')?.dataset.camHouse === 'art'`, 10000, 'house art loaded (night)').catch(() => false);
  const night = await pickCam('CAM-01');
  await sleep(700);
  const nightBox = await regionSum(...HOUSE_BOX);
  await b.shot('p4i-CAM-01-night');
  check('B4. night CAM-01: painted house still painted (camHouse "art"), frame graded for night, screenshot .qa/p4i-CAM-01-night.png',
    night && night.cam === 'CAM-01' && night.house === 'art' && night.phase === 'night' && night.cache === 'hit' && nightBox.sum !== artBox.sum && nightBox.lit > 5000 &&
    existsSync(resolve(QA_DIR, 'p4i-CAM-01-night.png')),
    { house: night && night.house, phase: night && night.phase, mode: night && night.mode, nightBox, dayBox: artBox });

  // ── B5. natural night (requested DAY camera at the same night minute): warm window glow on the sprite window only ──
  let req = '';
  for (let k = 0; k < 6; k++) {
    req = await b.eval(`document.querySelector('[data-b="cctv"]')?.dataset.camRequested`);
    if (req === 'DAY') break;
    await b.click('[data-b="camModeBtn"]');
    await sleep(300);
  }
  let nat = await snap();
  for (let i = 0; i < 20 && (!nat || nat.cache !== 'hit'); i++) { await sleep(150); nat = await snap(); }
  await sleep(900);
  nat = await snap();
  const natBox = await regionSum(...HOUSE_BOX);
  await b.shot('p4i-CAM-01-natural-night');
  check('B5. natural night (DAY camera at the night minute): painted house stays (camHouse "art"), warm night grade + lit sprite window pane (no procedural panes over the art), screenshot .qa/p4i-CAM-01-natural-night.png',
    nat && nat.cam === 'CAM-01' && nat.house === 'art' && nat.mode === 'DAY' && nat.req === 'DAY' && nat.phase === 'night' && nat.cache === 'hit' &&
    natBox.sum !== artBox.sum && natBox.sum !== nightBox.sum && natBox.lit > 5000 && existsSync(resolve(QA_DIR, 'p4i-CAM-01-natural-night.png')),
    { house: nat && nat.house, mode: nat && nat.mode, req: nat && nat.req, phase: nat && nat.phase, natBox, nvBox: nightBox, dayBox: artBox });

  // ── C. layout + errors ──
  const fit = (s) => s && s.doc.sw <= s.doc.cw + 1 && s.doc.sh <= s.doc.ch + 1;
  check('C1. 1440×900: no page scroll with the painted house in the CCTV card', fit(nat) && fit(art), { art: art && art.doc, naturalNight: nat && nat.doc });
  const errs = (b.errors || []).filter((e) => !/favicon/.test(e));
  check('C2. no console errors / uncaught exceptions during the whole P4I run', errs.length === 0, JSON.stringify(errs).slice(0, 500));
} catch (err) {
  check('run completed without throwing', false, String(err && err.stack ? err.stack : err));
  console.error(err);
} finally {
  try { if (b && b.close) await b.close(); } catch { /* ignore */ }
  try { server.kill(); } catch { /* ignore */ }
}
const failed = results.filter((r) => !r.ok);
console.log(`\nP4I painted 3D house art QA: ${results.length - failed.length}/${results.length} passed`);
if (failed.length) {
  console.log('FAILED:');
  for (const f of failed) console.log(` - ${f.name}`);
  process.exitCode = 1;
}
