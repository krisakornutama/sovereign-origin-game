// scripts/qa/run-daylight.mjs — S69 browser QA: diegetic daylight follows the real game clock,
// season and lights. Drives the REAL app (seeded saves staged on disk) and checks that
// main.js syncDaylight() mirrors <html data-day-part data-season data-lights> from
// periodOf()/seasonForDay()/the LIGHTS relay, and that styles/daylight.css actually paints a
// different ambient overlay on #daylight-layer per day part (dawn/day/dusk/night), a season
// tint while awake, a warmer/brighter night when the lights are on, and no transition under
// reduce-motion. Paint is verified twice: computed style of the live layer (background +
// opacity + geometry) AND the decoded pixels of the saved screenshots (a computed style alone
// can belong to an invisible layer — #app::after was opacity:0 in an earlier S69 draft).
//   - dawn 05:30 day 1 SUNNY        -> dawn|early_dry|off  (amber horizon tint)
//   - day 12:00 day 1 SUNNY         -> day|early_dry|off   (near-baseline sky light)
//   - dusk 18:00 day 1 SUNNY        -> dusk|early_dry|off  (violet wash, deeper vignette)
//   - night 23:00 day 1 + LIGHTS on -> night|early_dry|on  (warm relief)
//   - night 23:00 day 1 lights off  -> night|early_dry|off (darkest overlay)
//   - night 23:00 day 30 monsoon    -> night|monsoon|off   (night ignores the season tint)
//   - day 12:00 day 64 heat_wave    -> day|heat_wave|off   (warm season tint while awake)
//   - night 23:00 day 1 + reduce-motion -> transition disabled, attributes still correct
//   - 1440x900 does not scroll; save keys unchanged (SAVE_VERSION 1); no console errors.
// Self-contained: dev server (QA_PORT default 5230) + Edge/CDP (9426). Screenshots .qa/s69-*.png.
import { spawn } from 'node:child_process';
import { readFileSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { inflateSync } from 'node:zlib';
import { launch, sleep } from './cdp.mjs';

const ROOT = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const PORT = Number(process.env.QA_PORT || 5230);
const CDP_PORT = Number(process.env.QA_CDP_PORT || 9426);
const BASE = `http://127.0.0.1:${PORT}/`;
const SAVE_KEY = 'sovereign-origin-os.save.v1';
const QUERY = '?incident=0&title=0&tutorial=0&life_hold=900';
const results = [];
function check(name, cond, detail = '') {
  results.push({ name, ok: !!cond, detail });
  const text = detail ? JSON.stringify(detail).replace(/\s+/g, ' ') : '';
  console.log(`${cond ? 'ok  ' : 'FAIL'} ${name}${text ? ` — ${text.slice(0, 380)}` : ''}`);
}

/** Mean RGB of a PNG screenshot (8-bit RGB/RGBA, non-interlaced — what Chrome captures). */
function pngMeanRgb(file) {
  const buf = readFileSync(file);
  let p = 8;
  let w = 0;
  let h = 0;
  let bitDepth = 0;
  let colorType = 0;
  const idat = [];
  while (p < buf.length) {
    const len = buf.readUInt32BE(p);
    const type = buf.toString('ascii', p + 4, p + 8);
    const data = buf.subarray(p + 8, p + 8 + len);
    if (type === 'IHDR') {
      w = data.readUInt32BE(0);
      h = data.readUInt32BE(4);
      bitDepth = data[8];
      colorType = data[9];
    } else if (type === 'IDAT') idat.push(data);
    p += 12 + len;
  }
  const bpp = colorType === 6 ? 4 : colorType === 2 ? 3 : 0;
  if (!bpp || bitDepth !== 8) throw new Error(`unsupported PNG (colorType ${colorType}, depth ${bitDepth})`);
  const raw = inflateSync(Buffer.concat(idat));
  const stride = w * bpp;
  const out = Buffer.alloc(h * stride);
  let prev = Buffer.alloc(stride);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)];
    const line = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    const cur = Buffer.alloc(stride);
    for (let i = 0; i < stride; i++) {
      const a = i >= bpp ? cur[i - bpp] : 0;
      const b = prev[i];
      const c = i >= bpp ? prev[i - bpp] : 0;
      let v = line[i];
      if (f === 1) v += a;
      else if (f === 2) v += b;
      else if (f === 3) v += (a + b) >> 1;
      else if (f === 4) {
        const pp = a + b - c;
        const pa = Math.abs(pp - a);
        const pb = Math.abs(pp - b);
        const pc = Math.abs(pp - c);
        v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      }
      cur[i] = v & 255;
    }
    cur.copy(out, y * stride);
    prev = cur;
  }
  let rs = 0;
  let gs = 0;
  let bs = 0;
  let n = 0;
  for (let y = 0; y < h; y += 6) {
    for (let x = 0; x < w; x += 6) {
      const i = y * stride + x * bpp;
      rs += out[i];
      gs += out[i + 1];
      bs += out[i + 2];
      n++;
    }
  }
  const r = rs / n;
  const g = gs / n;
  const b = bs / n;
  return { r: +r.toFixed(3), g: +g.toFixed(3), b: +b.toFixed(3), lum: +(0.2126 * r + 0.7152 * g + 0.0722 * b).toFixed(3), w, h };
}

const dist = (a, b) => Math.hypot(a.r - b.r, a.g - b.g, a.b - b.b) || 0;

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
      up = (await fetch(BASE + 'index.html')).ok;
    } catch {
      /* not up yet */
    }
    if (!up) await sleep(100);
  }
  if (!up) throw new Error('dev server did not start');
  check('dev server starts', up, BASE);

  b = await launch({ port: CDP_PORT, profile: 'profile-daylight' });
  await b.viewport(1440, 900);
  try {
    await b.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
  } catch {
    /* ignore */
  }

  const waitBoot = async (label) => {
    await b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 20000, 'boot ' + label);
    // Let the 420 ms colour cross-fade settle before measuring styles / pixels.
    await sleep(750);
  };
  /** Leave the app, edit the save on a static same-origin page, then boot straight into the run. */
  const stage = async (clockMin, weather, season, day, { lights = false, reduceMotion = false } = {}) => {
    await b.goto(BASE + 'manifest.webmanifest');
    const blocks = JSON.stringify([weather, weather, weather, weather]);
    const mutator = `s.clockMin = ${clockMin};
      s.status = 'playing';
      if (s.tutorial) s.tutorial.active = false;
      s.settings = s.settings || {};
      s.settings.speed = 0; s.settings.lang = 'th'; s.settings.muted = false; s.settings.volume = 0.7;
      s.settings.sfxVolume = 1; s.settings.musicVolume = 1; s.settings.ambienceVolume = 1; s.settings.reduceMotion = ${reduceMotion ? 'true' : 'false'};
      s.operator = s.operator || {}; s.operator.stress = 20;
      s.crisis = s.crisis || {}; s.crisis.active = null;
      s.energy = s.energy || {};
      s.energy.inverter = s.energy.inverter || {}; s.energy.inverter.blackout = false; s.energy.inverter.online = true;
      s.energy.relays = s.energy.relays || {}; s.energy.relays.LIGHTS = Object.assign({ on: false, watts: 40 }, s.energy.relays.LIGHTS);
      s.energy.relays.LIGHTS.on = ${lights ? 'true' : 'false'};
      s.weather = s.weather || {};
      s.weather.current = ${JSON.stringify(weather)};
      s.weather.days = [{ day: ${day}, season: ${JSON.stringify(season)}, main: ${JSON.stringify(weather)}, baseTempC: 27, blocks: ${blocks} }];
      s.weather.lastBlockKey = 'qa-s69';`;
    const res = await b.eval(`(() => { try { const s = JSON.parse(localStorage.getItem(${JSON.stringify(SAVE_KEY)}) || 'null'); if (!s) return 'no-save'; ${mutator}; localStorage.setItem(${JSON.stringify(SAVE_KEY)}, JSON.stringify(s)); localStorage.removeItem('sovereign-origin-os.prefs.v1'); return true; } catch (e) { return String(e); } })()`);
    if (res !== true) throw new Error('save staging failed: ' + JSON.stringify(res));
    await b.goto(BASE + QUERY);
    await waitBoot('staged');
  };

  const snap = () =>
    b.eval(`(() => {
      const root = document.documentElement;
      const layer = document.getElementById('daylight-layer');
      const cs = layer ? getComputedStyle(layer) : null;
      const rect = layer ? layer.getBoundingClientRect() : null;
      const save = JSON.parse(localStorage.getItem(${JSON.stringify(SAVE_KEY)}) || 'null');
      return {
        dayPart: root.dataset.dayPart || null,
        season: root.dataset.season || null,
        lights: root.dataset.lights || null,
        reduce: root.dataset.reduceMotion || null,
        layer: cs ? {
          flat: cs.backgroundColor, image: cs.backgroundImage, transitionDuration: cs.transitionDuration,
          opacity: cs.opacity, zIndex: cs.zIndex, pointerEvents: cs.pointerEvents,
          w: rect ? Math.round(rect.width) : 0, h: rect ? Math.round(rect.height) : 0,
        } : null,
        doc: { sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, cw: document.documentElement.clientWidth, ch: document.documentElement.clientHeight },
        saveVersion: save && save.meta ? save.meta.saveVersion : null,
        saveKeys: save ? Object.keys(save).sort() : null,
      };
    })()`);

  // Fresh run to capture the untouched save shape (S69 must not add a single field).
  await b.goto(BASE + QUERY);
  await waitBoot('fresh');
  // The first save lands on the first interaction (same fixture trick as run-s15b).
  try {
    await b.click('[data-action="set-speed"][data-speed="0"]');
  } catch {
    /* already paused */
  }
  for (let i = 0; i < 30 && (await b.eval(`localStorage.getItem(${JSON.stringify(SAVE_KEY)}) !== null`)) === false; i++) await sleep(150);
  const fresh = await snap();
  check('fresh run save exists (SAVE_VERSION 1) to stage from', fresh.saveVersion === 1 && fresh.saveKeys && fresh.saveKeys.length > 10, { v: fresh.saveVersion });

  const SCENARIOS = [
    { id: 'dawn', label: 'dawn 05:30 day 1', clockMin: 330, day: 1, weather: 'SUNNY', season: 'early_dry', opts: {}, shot: 's69-daylight-dawn' },
    { id: 'day', label: 'day 12:00 day 1', clockMin: 12 * 60, day: 1, weather: 'SUNNY', season: 'early_dry', opts: {}, shot: 's69-daylight-day' },
    { id: 'dusk', label: 'dusk 18:00 day 1', clockMin: 18 * 60, day: 1, weather: 'SUNNY', season: 'early_dry', opts: {}, shot: 's69-daylight-dusk' },
    { id: 'night_lights', label: 'night 23:00 day 1 + LIGHTS on', clockMin: 23 * 60, day: 1, weather: 'SUNNY', season: 'early_dry', opts: { lights: true }, shot: 's69-daylight-night' },
    { id: 'night_dark', label: 'night 23:00 day 1 lights off', clockMin: 23 * 60, day: 1, weather: 'SUNNY', season: 'early_dry', opts: {}, shot: 's69-daylight-night-dark' },
    { id: 'night_monsoon', label: 'night 23:00 day 30 monsoon', clockMin: 29 * 1440 + 23 * 60, day: 30, weather: 'SUNNY', season: 'monsoon', opts: {} },
    { id: 'day_heat', label: 'day 12:00 day 64 heat_wave', clockMin: 63 * 1440 + 12 * 60, day: 64, weather: 'SUNNY', season: 'heat_wave', opts: {} },
    { id: 'rm_night', label: 'night 23:00 day 1 + reduce motion', clockMin: 23 * 60, day: 1, weather: 'SUNNY', season: 'early_dry', opts: { reduceMotion: true } },
  ];
  const rows = {};
  const partOf = (clockMin) => {
    const m = ((clockMin % 1440) + 1440) % 1440;
    if (m >= 5 * 60 && m < 7 * 60) return 'dawn';
    if (m >= 7 * 60 && m < 17 * 60) return 'day';
    if (m >= 17 * 60 && m < 19.5 * 60) return 'dusk';
    return 'night';
  };
  for (const cfg of SCENARIOS) {
    await stage(cfg.clockMin, cfg.weather, cfg.season, cfg.day, cfg.opts);
    const d = await snap();
    rows[cfg.id] = d;
    const want = `${partOf(cfg.clockMin)}|${cfg.season}|${cfg.opts.lights ? 'on' : 'off'}`;
    check(
      `${cfg.label}: html data attributes follow the real clock/season/lights (${want})`,
      d.dayPart === partOf(cfg.clockMin) && d.season === cfg.season && d.lights === want.split('|')[2] &&
        d.saveVersion === 1 && JSON.stringify(d.saveKeys) === JSON.stringify(fresh.saveKeys),
      { got: `${d.dayPart}|${d.season}|${d.lights}`, want, v: d.saveVersion },
    );
    if (cfg.shot) {
      const file = await b.shot(cfg.shot);
      d.px = pngMeanRgb(file);
    }
  }

  const A = rows.dawn;
  const D = rows.day;
  const K = rows.dusk;
  const N = rows.night_lights;
  const ND = rows.night_dark;
  const NM = rows.night_monsoon;
  const H = rows.day_heat;
  const RM = rows.rm_night;

  check(
    'the daylight layer is a real, visible, viewport-sized, click-through overlay (opacity 1, 1440×900, pointer-events none)',
    [A, D, K, N, ND].every((r) => r.layer && r.layer.opacity === '1' && r.layer.pointerEvents === 'none' && r.layer.w === 1440 && r.layer.h === 900 && r.layer.zIndex === '55') &&
      N.layer.flat !== ND.layer.flat,
    { opacity: [A.layer.opacity, N.layer.opacity], size: `${D.layer.w}x${D.layer.h}`, z: D.layer.zIndex, pe: D.layer.pointerEvents },
  );
  check(
    'daylight.css paints a DIFFERENT ambient overlay per day part (computed flat + gradients all change)',
    A.layer.flat !== D.layer.flat && D.layer.flat !== K.layer.flat && K.layer.flat !== ND.layer.flat && ND.layer.flat !== N.layer.flat && A.layer.image.includes('radial-gradient'),
    { dawn: A.layer.flat, day: D.layer.flat, dusk: K.layer.flat, nightLights: N.layer.flat, nightDark: ND.layer.flat },
  );
  check(
    'screenshots PROVE the paint: both night states are darker than day, dark night is darkest, and LIGHTS on lifts the same night warmer (still darker than day)',
    D.px.lum - N.px.lum >= 0.6 && N.px.lum - ND.px.lum >= 1.5 && N.px.r / N.px.b > ND.px.r / ND.px.b + 0.05 && N.px.r / N.px.b > D.px.r / D.px.b,
    { day: D.px, nightDark: ND.px, nightLights: N.px },
  );
  check(
    'screenshots PROVE the paint per day part: dawn, day, dusk and dark night each have a measurably different pixel mean',
    dist(A.px, D.px) >= 0.35 && dist(D.px, K.px) >= 0.35 && dist(K.px, ND.px) >= 1 && dist(A.px, K.px) >= 0.35,
    { dawn: A.px, day: D.px, dusk: K.px, nightDark: ND.px, dAD: +dist(A.px, D.px).toFixed(2), dDK: +dist(D.px, K.px).toFixed(2), dKN: +dist(K.px, ND.px).toFixed(2) },
  );
  check(
    'monsoon night keeps the night darkness (season tint only while awake) and heat_wave day warms the sky',
    NM.layer.flat === ND.layer.flat && NM.layer.image === ND.layer.image && H.layer.flat === D.layer.flat && H.layer.image !== D.layer.image,
    { monsoonNightFlat: NM.layer.flat, nightDarkFlat: ND.layer.flat, dayFlat: D.layer.flat, heatImageSame: H.layer.image === D.layer.image },
  );
  const rmSeconds = parseFloat(RM.layer.transitionDuration) || 0;
  check(
    'reduce-motion: no transition on the daylight layer, attributes still correct',
    RM.reduce === 'on' && rmSeconds <= 1e-5 && RM.dayPart === 'night' && RM.layer.opacity === '1',
    { reduce: RM.reduce, transition: RM.layer.transitionDuration, dayPart: RM.dayPart },
  );
  check(
    '1440×900 page does not scroll with the daylight layer up',
    D.doc.sh <= D.doc.ch && D.doc.sw <= D.doc.cw,
    D.doc,
  );
  const appErrors = b.errors.filter((e) => !/favicon\.ico/.test(String(e)));
  check('no console errors / uncaught exceptions during the whole S69 run', appErrors.length === 0, appErrors.slice(0, 5));
} catch (err) {
  console.error('S69 daylight QA crashed:', err && err.stack ? err.stack : err);
  check('QA run completed without throwing', false, String(err && err.message ? err.message : err));
  if (b) console.error('errors so far:', JSON.stringify(b.errors.slice(0, 6)));
} finally {
  try {
    if (b) await b.close();
  } catch {
    /* ignore */
  }
  try {
    server.kill();
  } catch {
    /* ignore */
  }
  try {
    rmSync(resolve(ROOT, '.qa', 'profile-daylight'), { recursive: true, force: true });
  } catch {
    /* ignore */
  }
}

const failed = results.filter((r) => !r.ok);
console.log(`\nqa:daylight: ${results.length - failed.length}/${results.length} passed`);
if (failed.length) {
  console.log('FAILED:');
  for (const f of failed) console.log(` - ${f.name}`);
  process.exit(1);
}
