// scripts/qa/run-season-mix.mjs — S68 browser QA: season + inverter blackout reshape the live mix.
// Drives the REAL game (seeded saves staged on disk, real autoplay unlock, real AudioParam glides)
// and checks both OUTPOST_DEBUG.mix() and the actual GainNode values on the piano BGM loop, the
// inverter hum ambience, the breeze bed and the night cricket bed:
//   - early_dry sunny noon = old baseline numbers (piano loop 0.21 * trim, hum 0.022, breeze 0.1)
//   - same noon with energy.inverter.blackout = true -> hum x0.25, piano loop x0.5, piano x0.72,
//     breeze/weather untouched and still audible (ambience never vanishes)
//   - heat_wave noon (day 64) -> breeze x0.72, piano loop x0.9, hum x1.06
//   - monsoon noon (day 30) -> breeze x1.12, piano loop x0.96, hum x0.95
//   - monsoon night (day 30 23:00) -> cricket bed x1.1 (0.33) and softer night breeze x1.12
//   - no save schema change (SAVE_VERSION 1), no console errors.
// Self-contained: dev server (QA_PORT default 5220) + Edge/CDP (9420).
import { spawn } from 'node:child_process';
import { rmSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, sleep } from './cdp.mjs';
import { PIANO_BGM_TRIM, mixProfile } from '../../src/audio.js';

const ROOT = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const PORT = Number(process.env.QA_PORT || 5220);
const CDP_PORT = Number(process.env.QA_CDP_PORT || 9420);
const BASE = `http://127.0.0.1:${PORT}/`;
const SAVE_KEY = 'sovereign-origin-os.save.v1';
const QUERY = '?incident=0&title=0&tutorial=0&life_hold=900';
const SETTLE_MS = 6400; // piano BGM loop fades with tau 1.6 s -> 98% settled after ~6.4 s
const results = [];
function check(name, cond, detail = '') {
  results.push({ name, ok: !!cond, detail });
  const text = detail ? JSON.stringify(detail).replace(/\s+/g, ' ') : '';
  console.log(`${cond ? 'ok  ' : 'FAIL'} ${name}${text ? ` — ${text.slice(0, 380)}` : ''}`);
}
const near = (a, b, tol) => Number.isFinite(a) && Math.abs(a - b) <= tol;
const r3 = (x) => Math.round(x * 1000) / 1000;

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

  b = await launch({ port: CDP_PORT, profile: 'profile-season-mix', autoplayPolicy: 'document-user-activation-required' });
  await b.viewport(1440, 900);
  try {
    await b.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
  } catch {
    /* ignore */
  }

  const waitBoot = async (label) => {
    await b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 20000, 'boot ' + label);
    await sleep(380);
  };
  /** Leave the app, edit the save on a static same-origin page, then boot straight into the run. */
  const stage = async (clockMin, weather, season, day, blackout) => {
    await b.goto(BASE + 'manifest.webmanifest');
    const blocks = JSON.stringify([weather, weather, weather, weather]);
    const mutator = `s.clockMin = ${clockMin};
      s.status = 'playing';
      if (s.tutorial) s.tutorial.active = false;
      s.settings = s.settings || {};
      s.settings.speed = 0; s.settings.lang = 'th'; s.settings.muted = false; s.settings.volume = 0.7;
      s.settings.sfxVolume = 1; s.settings.musicVolume = 1; s.settings.ambienceVolume = 1; s.settings.reduceMotion = false;
      s.operator = s.operator || {}; s.operator.stress = 20;
      s.crisis = s.crisis || {}; s.crisis.active = null;
      s.energy = s.energy || {}; s.energy.inverter = s.energy.inverter || {};
      s.energy.inverter.blackout = ${blackout ? 'true' : 'false'};
      s.energy.inverter.online = ${blackout ? 'false' : 'true'};
      s.weather = s.weather || {};
      s.weather.current = ${JSON.stringify(weather)};
      s.weather.days = [{ day: ${day}, season: ${JSON.stringify(season)}, main: ${JSON.stringify(weather)}, baseTempC: 27, blocks: ${blocks} }];
      s.weather.lastBlockKey = 'qa-season';`;
    const res = await b.eval(`(() => { try { const s = JSON.parse(localStorage.getItem(${JSON.stringify(SAVE_KEY)}) || 'null'); if (!s) return 'no-save'; ${mutator}; localStorage.setItem(${JSON.stringify(SAVE_KEY)}, JSON.stringify(s)); return true; } catch (e) { return String(e); } })()`);
    if (res !== true) throw new Error('save staging failed: ' + JSON.stringify(res));
    await b.goto(BASE + QUERY);
    await waitBoot('staged');
    // Real user gesture so the real autoplay policy unlocks the AudioContext.
    await b.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 720, y: 450 });
    await b.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: 720, y: 450, button: 'left', clickCount: 1 });
    await b.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 720, y: 450, button: 'left', clickCount: 1 });
    await b.waitFor(`window.OUTPOST_DEBUG?.audio()?.ctx?.state === 'running'`, 6000, 'ctx running');
    await b.waitFor(
      `(() => { const a = window.OUTPOST_DEBUG.audio(); return !!(a.ambience && a.breezeBed && a.cricketBed && a.pianoBgm && a.samples && a.samples['piano-bgm']); })()`,
      15000,
      'audio nodes + piano-bgm sample',
    );
  };

  // Fresh run to produce a real save (schema + SAVE_VERSION check).
  await b.goto(BASE + QUERY);
  await waitBoot('fresh');
  const hasSave = () => b.eval(`localStorage.getItem(${JSON.stringify(SAVE_KEY)}) !== null`);
  for (let i = 0; i < 12 && !(await hasSave()); i++) await sleep(120);
  if (!(await hasSave())) {
    await b.click('.speed-btn.is-active');
    await sleep(300);
  }
  const fresh = await b.eval(`(() => { const s = JSON.parse(localStorage.getItem(${JSON.stringify(SAVE_KEY)}) || 'null'); return s ? { keys: Object.keys(s).sort(), version: s.meta && s.meta.saveVersion } : null; })()`);
  check('fresh run has a save (SAVE_VERSION 1) to stage from', !!fresh && fresh.version === 1 && fresh.keys.length > 10, { v: fresh && fresh.version });

  const SCENARIOS = [
    { id: 'early_day', label: 'early_dry day', day: 1, clock: 12 * 60, weather: 'SUNNY', season: 'early_dry', blackout: false },
    { id: 'blackout_day', label: 'early_dry day + blackout', day: 1, clock: 12 * 60, weather: 'SUNNY', season: 'early_dry', blackout: true },
    { id: 'heat_day', label: 'heat_wave day', day: 64, clock: 12 * 60, weather: 'SUNNY', season: 'heat_wave', blackout: false },
    { id: 'monsoon_day', label: 'monsoon day', day: 30, clock: 12 * 60, weather: 'SUNNY', season: 'monsoon', blackout: false },
    { id: 'monsoon_night', label: 'monsoon night', day: 30, clock: 23 * 60, weather: 'SUNNY', season: 'monsoon', blackout: false },
  ];
  const rows = {};
  for (const cfg of SCENARIOS) {
    const clockMin = (cfg.day - 1) * 1440 + cfg.clock;
    await stage(clockMin, cfg.weather, cfg.season, cfg.day, cfg.blackout);
    await sleep(SETTLE_MS); // Node-side sleep: AudioParam glides advance while the page is free
    const d = await b.eval(`(() => {
      const a = window.OUTPOST_DEBUG.audio();
      const m = window.OUTPOST_DEBUG.mix();
      const st = window.OUTPOST_DEBUG.state();
      const g = (node) => (node && node.g && node.g.gain ? node.g.gain.value : null);
      return {
        ctxState: a.ctx ? a.ctx.state : null,
        mix: {
          key: m.key, season: m.season, blackout: m.blackout, power: m.power, period: m.period, pianoOn: m.pianoOn,
          pianoBgmGain: m.pianoBgmGain, pianoGain: m.pianoGain, humGain: m.humGain,
          breezeGain: m.breezeGain, cricketGain: m.cricketGain, roofGain: m.roofGain, rainGain: m.rainGain, windGain: m.windGain,
        },
        nodes: { hum: g(a.ambience), pianoBgm: g(a.pianoBgm), breeze: g(a.breezeBed), cricket: g(a.cricketBed), rain: g(a.rainBed), wind: g(a.windBed) },
        state: { clockMin: st.clockMin, blackout: !!(st.energy && st.energy.inverter && st.energy.inverter.blackout), weather: st.weather && st.weather.current },
      };
    })()`);
    const exp = mixProfile({ clockMin, weather: cfg.weather, stress: 20, crisis: false, crisisId: null, reduceMotion: false, rainLevel: 0, season: cfg.season, blackout: cfg.blackout });
    const row = { cfg, clockMin, exp, ...d };
    rows[cfg.id] = row;
    console.log('  scenario', cfg.label, JSON.stringify({ key: d.mix.key, mix: d.mix, nodes: d.nodes }));
    const fieldsOk = ['key', 'season', 'blackout', 'power', 'period', 'pianoOn', 'pianoBgmGain', 'pianoGain', 'humGain', 'breezeGain', 'cricketGain', 'roofGain', 'rainGain', 'windGain']
      .every((k) => d.mix[k] === exp[k]);
    check(
      `${cfg.label}: live state drives the mix — season ${cfg.season}, blackout ${cfg.blackout}, power ${cfg.blackout ? 'out' : 'on'}, profile matches pure mixProfile()`,
      d.ctxState === 'running' && d.mix.season === cfg.season && d.mix.blackout === cfg.blackout && d.mix.power === (cfg.blackout ? 'out' : 'on') &&
        d.state.clockMin === clockMin && d.state.blackout === cfg.blackout && d.state.weather === cfg.weather && fieldsOk,
      { key: d.mix.key, expKey: exp.key, state: d.state, fieldsOk },
    );
    const tgtPiano = exp.pianoBgmGain * PIANO_BGM_TRIM;
    const tgtHum = exp.humGain;
    // S72: on a blackout the engine kills the mains hum (target 0) — the pure profile still
    // reports the S68 quiet 0.25x level (checked in fieldsOk above).
    const humTarget = cfg.blackout ? 0 : tgtHum;
    const tgtBreeze = exp.breezeGain;
    const tgtCricket = exp.cricketGain;
    check(
      `${cfg.label}: real GainNodes settle to the profile targets (piano loop, hum${cfg.blackout ? ' dead on blackout' : ''}, breeze, cricket)`,
      near(d.nodes.pianoBgm, tgtPiano, tgtPiano * 0.16) && d.nodes.pianoBgm > 0 && d.nodes.pianoBgm <= tgtPiano * 1.02 &&
        (cfg.blackout ? d.nodes.hum < 0.0004 : near(d.nodes.hum, humTarget, Math.max(0.0006, humTarget * 0.1)) && d.nodes.hum <= humTarget * 1.03) &&
        near(d.nodes.breeze, tgtBreeze, 0.006) && near(d.nodes.cricket, tgtCricket, 0.008) &&
        d.nodes.rain < 1e-4 && d.nodes.wind < 1e-4,
      { pianoBgm: +d.nodes.pianoBgm.toFixed(4), tgtPiano: +tgtPiano.toFixed(4), hum: +d.nodes.hum.toFixed(5), tgtHum: +humTarget.toFixed(5), profileHum: exp.humGain, breeze: +d.nodes.breeze.toFixed(4), cricket: +d.nodes.cricket.toFixed(4) },
    );
  }

  const A = rows.early_day;
  const B = rows.blackout_day;
  const H = rows.heat_day;
  const M = rows.monsoon_day;
  const N = rows.monsoon_night;

  // ── Blackout: real node ratios vs the powered baseline ────────────────────────────────────
  const humRatio = B.nodes.hum / A.nodes.hum;
  const pianoRatio = B.nodes.pianoBgm / A.nodes.pianoBgm;
  const humProfileRatio = B.mix.humGain / A.mix.humGain;
  check(
    'blackout: live piano loop GainNode drops to ~0.50x and the hum GainNode is dead (~0, S72 power-down decay) while the pure profile keeps humGain x0.25',
    near(pianoRatio, 0.5, 0.035) && near(humProfileRatio, 0.25, 1e-6) && B.nodes.pianoBgm > 0.12 && B.nodes.hum < 0.0004 &&
      B.mix.key !== A.mix.key && A.mix.pianoBgmGain === 0.21 && B.mix.pianoBgmGain === 0.105 && B.mix.pianoGain === +(A.mix.pianoGain * 0.72).toFixed(6),
    { pianoRatio: +pianoRatio.toFixed(3), humRatio: +humRatio.toFixed(4), humProfileRatio, pianoB: +B.nodes.pianoBgm.toFixed(4), humB: +B.nodes.hum.toFixed(5), pianoA: +A.nodes.pianoBgm.toFixed(4), humA: +A.nodes.hum.toFixed(5) },
  );
  check(
    'blackout: outdoor breeze bed and weather beds are untouched by the power cut (breeze node 0.10 on both)',
    B.mix.breezeGain === A.mix.breezeGain && B.mix.rainGain === A.mix.rainGain && B.mix.windGain === A.mix.windGain &&
      near(B.nodes.breeze, A.nodes.breeze, 0.003) && near(B.mix.pianoGain / A.mix.pianoGain, 0.72, 0.001),
    { breezeA: +A.nodes.breeze.toFixed(4), breezeB: +B.nodes.breeze.toFixed(4), pianoGainRatio: +(B.mix.pianoGain / A.mix.pianoGain).toFixed(3) },
  );

  // ── Season: real node ratios vs the early_dry baseline ───────────────────────────────────
  check(
    'heat_wave day: piano loop GainNode ~0.90x, breeze GainNode ~0.72x, hum GainNode ~1.06x (season gently reshapes beds)',
    near(H.nodes.pianoBgm / A.nodes.pianoBgm, 0.9, 0.035) && near(H.nodes.breeze, 0.072, 0.006) && near(H.nodes.breeze / A.nodes.breeze, 0.72, 0.05) &&
      near(H.nodes.hum / A.nodes.hum, 1.06, 0.05) && H.mix.key !== A.mix.key && H.mix.season === 'heat_wave' &&
      H.exp.pianoBgmGain === r3(0.21 * 0.9) && H.exp.breezeGain === 0.072 && H.exp.cricketGain === 0,
    { pianoRatio: +(H.nodes.pianoBgm / A.nodes.pianoBgm).toFixed(3), breeze: +H.nodes.breeze.toFixed(4), breezeRatio: +(H.nodes.breeze / A.nodes.breeze).toFixed(3), humRatio: +(H.nodes.hum / A.nodes.hum).toFixed(3) },
  );
  check(
    'monsoon day: piano loop GainNode ~0.96x, breeze GainNode ~1.12x, hum GainNode ~0.95x vs early_dry',
    near(M.nodes.pianoBgm / A.nodes.pianoBgm, 0.96, 0.03) && near(M.nodes.breeze, 0.112, 0.006) && near(M.nodes.breeze / A.nodes.breeze, 1.12, 0.05) &&
      near(M.nodes.hum / A.nodes.hum, 0.95, 0.05) && M.mix.key !== A.mix.key && M.mix.season === 'monsoon',
    { pianoRatio: +(M.nodes.pianoBgm / A.nodes.pianoBgm).toFixed(3), breeze: +M.nodes.breeze.toFixed(4), breezeRatio: +(M.nodes.breeze / A.nodes.breeze).toFixed(3), humRatio: +(M.nodes.hum / A.nodes.hum).toFixed(3) },
  );
  check(
    'monsoon night: cricket GainNode rises 1.1x to 0.33 and the softer night breeze rides 1.12x (0.0806) — real bed nodes follow the season',
    N.mix.period === 'night' && near(N.nodes.cricket, 0.33, 0.01) && near(N.nodes.breeze, 0.0806, 0.006) &&
      N.exp.cricketGain === 0.33 && N.exp.breezeGain === 0.0806 && N.nodes.pianoBgm > 0.2,
    { cricket: +N.nodes.cricket.toFixed(4), breeze: +N.nodes.breeze.toFixed(4), pianoBgm: +N.nodes.pianoBgm.toFixed(4) },
  );

  // ── No schema change + clean console ────────────────────────────────────────────────────
  const final = await b.eval(`(() => { const s = JSON.parse(localStorage.getItem(${JSON.stringify(SAVE_KEY)}) || 'null'); return s ? { keys: Object.keys(s).sort(), version: s.meta && s.meta.saveVersion, raw: JSON.stringify(s) } : null; })()`);
  check(
    'S68 is audio-only: top-level save keys match the fresh run, SAVE_VERSION stays 1 and no S68 field was written',
    !!final && final.version === 1 && JSON.stringify(final.keys) === JSON.stringify(fresh.keys) && !/SEASON_MIX|BLACKOUT_MIX|seasonMix/.test(final.raw),
    { v: final && final.version, sameKeys: !!final && JSON.stringify(final.keys) === JSON.stringify(fresh.keys) },
  );
  const appErrors = b.errors.filter((e) => !/favicon\.ico/.test(String(e)));
  check('no console errors / uncaught exceptions during the whole S68 run', appErrors.length === 0, appErrors.slice(0, 5));
} catch (err) {
  console.error('S68 season-mix QA crashed:', err && err.stack ? err.stack : err);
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
    rmSync(resolve(ROOT, '.qa', 'profile-season-mix'), { recursive: true, force: true });
  } catch {
    /* ignore */
  }
}

const failed = results.filter((r) => !r.ok);
console.log(`\nqa:season: ${results.length - failed.length}/${results.length} passed`);
if (failed.length) {
  console.log('FAILED:');
  for (const f of failed) console.log(` - ${f.name}`);
  process.exit(1);
}
