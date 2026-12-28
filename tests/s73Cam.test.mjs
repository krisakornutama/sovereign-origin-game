// tests/s73Cam.test.mjs — S73 CAM-01 realism pass (Canvas 2D paint-only, read-only state):
// IR night mode, rain on the lens, incident compression banding + seconds OSD, wind shake.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { camMotion, CAM_PAN_MAX, CAM_ZOOM_MAX } from '../src/camera.js';
import { camWind, camOsd } from '../src/ui/charts.js';
import { mixProfile } from '../src/audio.js';
import { genDayWeather, weatherAt, rainLevelAt } from '../src/weather.js';
import { dayOf } from '../src/util.js';

const SEED = 0x50c0a1;
const charts = readFileSync(new URL('../src/ui/charts.js', import.meta.url), 'utf8');

/** State view with just what camWind reads (weather + clock + crisis + reduce motion). */
function wxState(weather, clockMin, extra = {}) {
  return {
    clockMin,
    weather: { current: weather, days: [] },
    crisis: { active: null },
    settings: { reduceMotion: false },
    ...extra,
  };
}

test('s73: camMotion wind is identity at 0 and adds bounded buffeting when wind > 0 (reduced motion stays frozen)', () => {
  const base = { t: 12.34, mode: 'DAY', daylight: true, seed: SEED };
  const a = camMotion(base);
  const w0 = camMotion({ ...base, wind: 0 });
  assert.equal(w0.shake, a.shake);
  assert.equal(w0.panX, a.panX);
  assert.equal(w0.roll, a.roll);
  assert.equal(w0.wind, 0);
  const w1 = camMotion({ ...base, wind: 1 });
  assert.ok(w1.wind === 1);
  assert.ok(w1.shake > a.shake, `wind buffets the housing (${a.shake} → ${w1.shake})`);
  assert.notEqual(w1.roll, a.roll);
  const half = camMotion({ ...base, wind: 0.5 });
  assert.ok(half.shake > a.shake && half.shake < w1.shake, 'wind shake grows with the wind level');
  for (const mode of ['DAY', 'NV', 'THERMAL', 'PATROL']) {
    for (let t = 0; t < 40; t += 1.3) {
      const m = camMotion({ t, mode, daylight: t % 2 === 0, storm: t % 3 === 0, event: t % 4 < 1 ? { kind: 'intruder', progress: 0.5 } : null, wind: 1, seed: SEED + t });
      assert.ok(Math.abs(m.panX) <= CAM_PAN_MAX && Math.abs(m.panY) <= 0.1, 'pan stays clamped');
      assert.ok(m.zoom >= 1.02 && m.zoom <= CAM_ZOOM_MAX);
      assert.ok(m.zoom + 1e-6 >= 1 / (1 - 2 * Math.abs(m.panX)), 'zoomed frame still covers its edges');
      assert.ok(m.zoom + 1e-6 >= 1 / (1 - 2 * Math.abs(m.panY)));
      assert.ok(Number.isFinite(m.roll) && Number.isFinite(m.shake) && m.shake >= 0);
    }
  }
  const red = camMotion({ ...base, wind: 1, reduced: true, mode: 'NV', event: { kind: 'intruder', progress: 0.5 }, storm: true });
  assert.equal(red.shake, 0);
  assert.equal(red.panX, 0);
  assert.equal(red.roll, 0);
  assert.equal(red.wind, 1, 'wind level is still reported under reduce motion');
});

test('s73: camWind reads the same windGain as the audio wind bed (identity on a calm day, 0 under reduce motion)', () => {
  // calm day: no wind bed → camera untouched
  assert.equal(camWind(wxState('SUNNY', 720)), 0);
  assert.equal(camWind(null), 0);
  // cloudy breeze: audio windGain 0.06
  const cloudy = camWind(wxState('CLOUDY', 720));
  assert.equal(cloudy, 0.06);
  const refCloudy = mixProfile({ clockMin: 720, weather: 'CLOUDY', season: 'early_dry' }).windGain;
  assert.equal(cloudy, refCloudy, 'exactly the audio windGain');
  // reduce motion kills the bed (and the shake)
  assert.equal(camWind(wxState('CLOUDY', 720, { settings: { reduceMotion: true } })), 0);
  // a real storm spell: wind bed > 0 and equal to mixProfile with the same rain arc level
  let seed = null;
  for (let ws = 1; ws < 4000 && seed === null; ws++) {
    if (weatherAt({ clockMin: 720, weather: { days: [genDayWeather(ws, 1)] } }, 720).weather === 'STORM') seed = ws;
  }
  assert.ok(seed, 'found a STORM weather seed');
  const st = wxState('STORM', 720);
  st.weather = { current: 'STORM', days: [genDayWeather(seed, 1)], weatherSeed: seed };
  const stormWind = camWind(st);
  assert.ok(stormWind >= 0.1 && stormWind <= 0.17, 'storm windGain in range: ' + stormWind);
  const arc = rainLevelAt(st, 720);
  assert.equal(stormWind, mixProfile({ clockMin: 720, weather: 'STORM', rainLevel: arc, season: 'early_dry' }).windGain);
  // crisis-only storm (storm_outage) draws the same storm on screen → wind too
  assert.ok(camWind(wxState('SUNNY', 720, { crisis: { active: { id: 'storm_outage' } } })) > 0.05);
});

test('s73: camOsd shows the game day + HH:MM and real ticking seconds (frozen under reduce motion)', () => {
  const a = camOsd(360, 5.4);
  assert.equal(a.day, 1);
  assert.equal(a.hhmm, '06:00');
  assert.equal(a.ss, 5);
  assert.equal(a.text, 'D01 06:00:05');
  assert.equal(camOsd(360, 6.9).text, 'D01 06:00:06', 'seconds follow the real paint clock');
  assert.equal(camOsd(360, 59.99).ss, 59);
  assert.equal(camOsd(360, 60.2).ss, 0, 'wraps every minute');
  const night = camOsd((3 - 1) * 1440 + 22 * 60 + 41, 30);
  assert.equal(night.day, 3);
  assert.equal(night.text, 'D03 22:41:30');
  assert.equal(dayOf((3 - 1) * 1440 + 22 * 60 + 41), 3);
  assert.equal(camOsd(360, 0.6).text, camOsd(360, 0.6).text, 'deterministic (reduce motion passes fixed 0.6)');
  for (const bad of [NaN, undefined, -10, 'x']) {
    const r = camOsd(360, bad);
    assert.ok(/^D01 06:00:\d\d$/.test(r.text), 'bad tSec is safe: ' + r.text);
  }
});

test('s73: charts.js paints IR hotspots, wet-lens drops, incident banding + OSD and passes the audio windGain to camMotion', () => {
  assert.match(charts, /export function camWind\(state\)/);
  assert.match(charts, /export function camOsd\(clockMin, tSec\)/);
  assert.match(charts, /function paintLensRain\(ctx, w, h, T, effMode, t, rm, storm\)/);
  assert.match(charts, /function paintIncidentFeed\(ctx, w, h, T, clockMin, tSec, t, rm, effMode\)/);
  // IR hotspot on figures + IR illuminator pool (NV only)
  assert.match(charts, /S73: IR illuminator hotspot[\s\S]{0,320}mode === 'NV'/);
  assert.match(charts, /S73: IR illuminator pool/);
  // rain lens: edge haze + sliding droplets, no ctx.filter / offscreen copy (cheap)
  assert.match(charts, /S73: rain on the lens[\s\S]*?ctx\.ellipse\(x, y, r \* 0\.82, r \* 1\.12/);
  assert.ok(!/ctx\.filter\s*=/.test(charts.slice(charts.indexOf('function paintLensRain'), charts.indexOf('function paintIncidentFeed'))));
  // incident feed: macroblocks + tear lines + OSD text
  assert.match(charts, /S73: degraded incident uplink/);
  assert.match(charts, /COMP ▼/);
  assert.match(charts, /if \(crisis\) paintIncidentFeed|paintIncidentFeed\(ctx, w, h, T, clockMin/);
  // wiring in drawCctv
  assert.match(charts, /const windGain = camWind\(state\);/);
  assert.match(charts, /const camWind01 = Math\.min\(1, Math\.max\(0, windGain \/ 0\.17\)\);/);
  assert.match(charts, /const motion = camMotion\(\{ t, mode: effMode, daylight: sky\.daylight, storm, event: camEvent, reduced: rm, seed: worldSeed, wind: camWind01 \}\);/);
  assert.match(charts, /if \(rain\) paintLensRain\(ctx, w, h, T, effMode, t, rm, storm\);/);
  assert.match(charts, /dataset\.camIr = effMode === 'NV' && !sky\.daylight \? '1' : '0'/);
  assert.match(charts, /dataset\.camLens = rain \? 'wet' : 'dry'/);
  assert.match(charts, /dataset\.camFeed = crisis \? 'incident' : clip \? 'clip' : 'live'/);
  assert.match(charts, /dataset\.camOsd = crisis \? osdNow\.text : ''/);
  assert.match(charts, /dataset\.camWindGain = windGain\.toFixed\(3\)/);
  // Canvas 2D only: no raster/video assets added by S73
  const s73 = charts.slice(charts.indexOf('S73: wind seen by the CAM-01'), charts.indexOf('function finishCamTiming'));
  assert.ok(!/\.(png|jpe?g|webp|gif|mp4|webm)/i.test(s73));
  assert.ok(!/new Image\(|createElement\('video'\)|<video/.test(s73));
});
