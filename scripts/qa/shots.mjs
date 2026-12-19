// scripts/qa/shots.mjs — S14 store screenshots: deterministic 1920×1080 PNGs from the real game.
//
// Usage: start `npm run dev` (or set QA_URL), then `npm run qa:shots`
// Output: store-assets/screenshots/*.png (gitignored; override with STORE_OUT=<dir>)
// States come from scripts/qa/store-state.mjs (real core simulation, fixed seed) injected as a
// normal save; Incident Zero / Title shots come from a clean profile with the normal URL flags.
import { copyFileSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, sleep } from './cdp.mjs';
import { buildStoreStates } from './store-state.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const OUT_DIR = resolve(process.env.STORE_OUT || join(ROOT, 'store-assets', 'screenshots'));
const BASE = process.env.QA_URL || 'http://localhost:5173/';
const SAVE_KEY = 'sovereign-origin-os.save.v1';
const W = 1920;
const H = 1080;

rmSync(OUT_DIR, { recursive: true, force: true });
mkdirSync(OUT_DIR, { recursive: true });

function pngSize(file) {
  const b = readFileSync(file);
  if (b.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a') throw new Error(`not a PNG: ${file}`);
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
}

const results = [];
const built = await buildStoreStates();
const b = await launch({ port: 9381, profile: 'profile-s14-shots' });
try {
  await b.viewport(W, H);
  const errorsClean = [];

  const injectSave = async (state) => {
    await b.goto(BASE + 'manifest.webmanifest');
    await b.eval(`(() => { try { localStorage.clear(); sessionStorage.clear(); localStorage.setItem(${JSON.stringify(SAVE_KEY)}, ${JSON.stringify(JSON.stringify(state))}); } catch (e) { return String(e); } return true; })()`);
    await b.goto(BASE + '?incident=0&title=0&tutorial=0');
    await b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 15000, 'boot hidden');
    await sleep(500);
  };
  const shot = async (name) => {
    const tmp = await b.shot(`store-${name}`);
    const dest = join(OUT_DIR, `${name}.png`);
    copyFileSync(tmp, dest);
    const size = pngSize(dest);
    const ok = size.w === W && size.h === H;
    results.push({ name, ok, size });
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}.png ${size.w}x${size.h}`);
  };
  const tab = async (name) => {
    await b.click(`[data-action="set-tab"][data-tab="${name}"]`);
    await sleep(450);
  };

  // ── progressed run (Day 8, 14:30, paused, TH) ───────────────────────────────
  await injectSave(built.state);
  await tab('command');
  await shot('01-command');
  await tab('energy');
  await shot('02-energy');
  await tab('farm');
  await shot('03-farm');
  await tab('warroom');
  await b.click('[data-action="set-war-view"][data-view="ops"]');
  await sleep(450);
  await shot('04-warroom-ops');
  await b.click('[data-action="set-war-view"][data-view="cyber"]');
  await sleep(700);
  await shot('05-cyber-defense');
  await tab('ai');
  await shot('06-ai-node');
  await tab('life');
  await shot('07-life-ops');

  // ── crisis snapshot (WAR-ROOM CAM-01 during an active crisis) ───────────────
  if (built.crisisState) {
    await injectSave(built.crisisState);
    await tab('warroom');
    await b.click('[data-action="set-war-view"][data-view="ops"]');
    await sleep(600);
    await shot('08-warroom-crisis');
  }

  // ── Incident Zero (fresh run, real opening) ─────────────────────────────────
  await b.goto(BASE + 'manifest.webmanifest');
  await b.eval(`(() => { try { localStorage.clear(); sessionStorage.clear(); } catch {} return true; })()`);
  await b.goto(BASE + '?title=0&tutorial=0');
  await b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 15000, 'boot hidden (incident)');
  await sleep(350);
  await b.click('[data-action="set-speed"][data-speed="0"]');
  await sleep(300);
  await shot('09-incident-zero');

  // ── Title screen (existing save, ?title=1) ───────────────────────────────────
  await b.goto(BASE + '?incident=0&title=1&tutorial=0');
  await b.waitFor(`!document.getElementById('title')?.classList.contains('hidden') === true`, 8000, 'title visible');
  await sleep(450);
  await shot('10-title');

  const appErrors = b.errors.filter((e) => !/favicon\.ico/.test(String(e)));
  if (appErrors.length) console.log('console errors:', JSON.stringify(appErrors).slice(0, 600));
  errorsClean.push(...appErrors);
  const failed = results.filter((r) => !r.ok);
  console.log(`\nstore shots: ${results.length - failed.length}/${results.length} at ${W}x${H} → ${OUT_DIR}`);
  console.log(`incident zero: ${built.reached.status} day ${built.reached.day}; crisis snapshot: ${built.crisisAt ? `day ${built.crisisAt.day} ${built.crisisAt.id}` : 'none'}`);
  if (failed.length || appErrors.length) process.exitCode = 1;
} finally {
  await b.close();
}
