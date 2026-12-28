// scripts/qa/run-cues.mjs — S62 browser QA: life scenes pick real existing sounds from the real
// sky and power (storm / sunny / steady rain at the arc peak vs edge / blackout).
// Checks: GARDEN in a storm plays rainHeavy then rainStorm + thunderNear; GARDEN in the sun plays
// gateLatch + birdTrill and no rain/thunder; WAKE on a rain-arc peak plays rainHeavy +
// thunderDistant (no rainLight); SHOWER at the rain-arc edge plays rainLight and no heavy rain or
// thunder; NIGHT with a blackout plays drip and never fanRattle, with power it plays fanRattle;
// no new save field / SAVE_VERSION 1; screenshots .qa/s62-*.png; no console errors.
// Self-contained: dev server (QA_PORT 5208) + Edge/CDP (9408).
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, sleep } from './cdp.mjs';

const ROOT = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const PORT = Number(process.env.QA_PORT || 5208);
const CDP_PORT = Number(process.env.QA_CDP_PORT || 9408);
const BASE = `http://127.0.0.1:${PORT}/`;
const SAVE_KEY = 'sovereign-origin-os.save.v1';
const QUERY = '?incident=0&title=0&tutorial=0&life_hold=900';
const results = [];
function check(name, cond, detail = '') {
  results.push({ name, ok: !!cond, detail });
  const text = detail ? JSON.stringify(detail).replace(/\s+/g, ' ') : '';
  console.log(`${cond ? 'ok  ' : 'FAIL'} ${name}${text ? ` — ${text.slice(0, 360)}` : ''}`);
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
      up = (await fetch(BASE + 'index.html')).ok;
    } catch {
      /* not up yet */
    }
    if (!up) await sleep(100);
  }
  if (!up) throw new Error('dev server did not start');
  check('dev server starts', up, BASE);

  b = await launch({ port: CDP_PORT, profile: 'profile-cues' });
  try {
    await b.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
  } catch {
    /* ignore */
  }

  const waitBoot = async (label) => {
    await b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 20000, 'boot ' + label);
    await sleep(400);
    await b.eval(`(() => { const a = window.OUTPOST_DEBUG && window.OUTPOST_DEBUG.audio(); if (a && !a.master && typeof a.unlock === 'function') a.unlock(); return true; })()`);
    await sleep(220);
  };
  const snap = () =>
    b.eval(`(() => {
      const saveRaw = localStorage.getItem(${JSON.stringify(SAVE_KEY)});
      let save = null; try { save = JSON.parse(saveRaw); } catch {}
      const el = document.getElementById('scene-layer');
      const q = (n) => (el ? el.querySelector('[data-b="' + n + '"]') : null);
      const a = window.OUTPOST_DEBUG && window.OUTPOST_DEBUG.audio ? window.OUTPOST_DEBUG.audio() : null;
      const rit = document.getElementById('ritual');
      return {
        scene: el ? {
          hidden: el.classList.contains('hidden'),
          id: el.dataset.scene || null,
          beat: el.dataset.beat || null,
          text: (q('beatText') || {}).textContent || null,
        } : null,
        ritual: rit ? { hidden: rit.classList.contains('hidden'), kind: rit.dataset.kind || null } : null,
        history: a ? (a.history || []).map((x) => (x && x.name) || String(x)) : [],
        saveKeys: save ? Object.keys(save).sort() : null,
        saveVersion: save && save.meta ? save.meta.saveVersion : null,
        saveRaw,
        modalOpen: !!document.querySelector('#modal-root .modal'),
      };
    })()`);
  /** Leave the app, edit the save on a static same-origin page, then boot straight into the run. */
  const stage = async (mutator, query = QUERY) => {
    await b.goto(BASE + 'manifest.webmanifest');
    const res = await b.eval(`(() => { try { const s = JSON.parse(localStorage.getItem(${JSON.stringify(SAVE_KEY)}) || 'null'); if (!s) return 'no-save'; ${mutator}; localStorage.setItem(${JSON.stringify(SAVE_KEY)}, JSON.stringify(s)); return true; } catch (e) { return String(e); } })()`);
    if (res !== true) throw new Error('save staging failed: ' + JSON.stringify(res));
    await b.goto(BASE + query);
    await waitBoot('staged');
  };
  const baseMutator = (clockMin, blackout) => `s.clockMin = ${clockMin};
    s.status = 'playing';
    if (s.tutorial) s.tutorial.active = false;
    s.settings = s.settings || {}; s.settings.speed = 0; s.settings.lang = 'th';
    s.energy = s.energy || {}; s.energy.inverter = s.energy.inverter || {}; s.energy.inverter.blackout = ${blackout ? 'true' : 'false'};`;
  const openFromRitual = async (expectId) => {
    await b.waitFor(`!document.getElementById('ritual')?.classList.contains('hidden')`, 5000, 'invite ' + expectId);
    await sleep(120);
    await b.click('#ritual [data-b="ritualOpen"]');
    await b.waitFor(`document.getElementById('scene-layer')?.dataset.scene === ${JSON.stringify(expectId)}`, 3000, 'scene ' + expectId);
    await sleep(100);
  };
  const openFromLife = async (expectId) => {
    await b.click('[data-action="set-tab"][data-tab="life"]');
    await sleep(280);
    await b.click('[data-b="routineBtn"]');
    await b.waitFor(`document.getElementById('scene-layer')?.dataset.scene === ${JSON.stringify(expectId)}`, 3000, 'scene ' + expectId);
    await sleep(100);
  };
  const next = async (n = 1) => {
    for (let i = 0; i < n; i++) {
      await b.click('#scene-layer [data-b="routineNext"]');
      await sleep(120);
    }
  };

  // Fresh run to produce a real save, then keep its top-level key list as the baseline shape.
  await b.goto(BASE + QUERY);
  await waitBoot('fresh');
  const hasSave = () => b.eval(`localStorage.getItem(${JSON.stringify(SAVE_KEY)}) !== null`);
  for (let i = 0; i < 12 && !(await hasSave()); i++) await sleep(120);
  if (!(await hasSave())) {
    await b.click('.speed-btn.is-active');
    await sleep(300);
  }
  const fresh = await snap();
  check('fresh run has a save (SAVE_VERSION 1) to stage from', fresh.saveVersion === 1 && Array.isArray(fresh.saveKeys) && fresh.saveKeys.length > 10, { v: fresh.saveVersion });

  const STORM_DAYS = `s.weather = s.weather || {};
    s.weather.current = 'STORM';
    s.weather.days = [
      { day: 1, main: 'STORM', season: 'early_dry', baseTempC: 27, blocks: ['STORM', 'STORM', 'STORM', 'STORM'] }
    ];`;
  const SUNNY_DAYS = `s.weather = s.weather || {};
    s.weather.current = 'SUNNY';
    s.weather.days = [
      { day: 1, main: 'SUNNY', season: 'early_dry', baseTempC: 27, blocks: ['SUNNY', 'SUNNY', 'SUNNY', 'SUNNY'] },
      { day: 2, main: 'SUNNY', season: 'early_dry', baseTempC: 27, blocks: ['SUNNY', 'SUNNY', 'SUNNY', 'SUNNY'] }
    ];`;
  // Rain spell from day 1 18:00 to day 2 12:00 (18 h).
  const RAIN_DAYS = `s.weather = s.weather || {};
    s.weather.current = 'HEAVY_RAIN';
    s.weather.days = [
      { day: 1, main: 'HEAVY_RAIN', season: 'early_dry', baseTempC: 27, blocks: ['SUNNY', 'SUNNY', 'SUNNY', 'HEAVY_RAIN'] },
      { day: 2, main: 'HEAVY_RAIN', season: 'early_dry', baseTempC: 27, blocks: ['HEAVY_RAIN', 'HEAVY_RAIN', 'SUNNY', 'SUNNY'] }
    ];`;

  // ── A. GARDEN at 15:05 in a storm → storm rain + thunder ────────────────────────────────────
  await stage(`${baseMutator(15 * 60 + 5, false)} ${STORM_DAYS}`);
  const a0 = await snap();
  await openFromLife('GARDEN');
  const a1 = await snap();
  await next(1);
  const a2 = await snap();
  const aCues = a2.history.slice(a0.history.length);
  check(
    'storm GARDEN: beat 1 plays gateLatch + heavy rain, beat 2 plays storm rain + near thunder',
    a1.scene.id === 'GARDEN' && a2.scene.beat === '2' && aCues.includes('gateLatch') && aCues.includes('rainHeavy') && aCues.includes('rainStorm') && aCues.includes('thunderNear'),
    { beat: a2.scene.beat, cues: aCues }
  );
  await b.shot('s62-garden-storm');
  await b.key('Escape');
  await sleep(230);

  // ── B. GARDEN at 15:05 in the sun → gate latch + birds, no rain/thunder ─────────────────────
  await stage(`${baseMutator(15 * 60 + 5, false)} ${SUNNY_DAYS}`);
  const b0 = await snap();
  await openFromLife('GARDEN');
  await next(1);
  const b2 = await snap();
  const bCues = b2.history.slice(b0.history.length);
  check(
    'sunny GARDEN: beat 1 gateLatch, beat 2 birdTrill, and no rain or thunder cue at all',
    b2.scene.beat === '2' && bCues.includes('gateLatch') && bCues.includes('birdTrill') && bCues.every((c) => !/^(rain|thunder)/.test(c)),
    { beat: b2.scene.beat, cues: bCues }
  );
  await b.shot('s62-garden-sunny');
  await b.key('Escape');
  await sleep(230);

  // ── C. WAKE at day 2 06:05, rain-arc peak → heavy rain + distant thunder, no light rain ─────
  await stage(`${baseMutator(1440 + 6 * 60 + 5, false)} ${RAIN_DAYS}`);
  const c0 = await snap();
  await openFromRitual('WAKE');
  await next(2);
  const c3 = await snap();
  const cCues = c3.history.slice(c0.history.length);
  check(
    'rain peak WAKE (day 2 06:05): beat 3 plays heavy rain + distant thunder and never light rain or storm rain',
    c3.scene.id === 'WAKE' && c3.scene.beat === '3' && cCues.includes('rainHeavy') && cCues.includes('thunderDistant') && !cCues.includes('rainLight') && !cCues.includes('rainStorm'),
    { beat: c3.scene.beat, cues: cCues }
  );
  await b.shot('s62-wake-rain-peak');
  await b.key('Escape');
  await sleep(230);

  // ── D. SHOWER at day 2 11:05, rain-arc edge → light rain only, no heavy/storm/thunder ────────
  await stage(`${baseMutator(1440 + 11 * 60 + 5, false)} ${RAIN_DAYS}`);
  const d0 = await snap();
  await openFromLife('SHOWER');
  await next(3);
  const d4 = await snap();
  const dCues = d4.history.slice(d0.history.length);
  check(
    'rain edge SHOWER (day 2 11:05): beat 3/4 play light rain, with no heavy rain, storm rain or thunder',
    d4.scene.id === 'SHOWER' && d4.scene.beat === '4' && dCues.includes('rainLight') && dCues.includes('drip') && !dCues.includes('rainHeavy') && !dCues.includes('rainStorm') && dCues.every((c) => !/^thunder/.test(c)),
    { beat: d4.scene.beat, cues: dCues }
  );
  await b.key('Escape');
  await sleep(230);

  // ── E. NIGHT at day 2 22:05 with a blackout → drip, never the inverter fan ──────────────────
  await stage(`${baseMutator(1440 + 22 * 60 + 5, true)} ${SUNNY_DAYS}`);
  const e0 = await snap();
  await openFromRitual('NIGHT');
  await next(2);
  const e3 = await snap();
  const eCues = e3.history.slice(e0.history.length);
  check(
    'blackout NIGHT: beat 3 plays drip and the inverter fan never plays while the power is out',
    e3.scene.id === 'NIGHT' && e3.scene.beat === '3' && eCues.includes('drip') && !eCues.includes('fanRattle'),
    { beat: e3.scene.beat, cues: eCues }
  );
  await b.key('Escape');
  await sleep(230);

  // ── F. Same night with power → the inverter fan hums ────────────────────────────────────────
  await stage(`${baseMutator(1440 + 22 * 60 + 5, false)} ${SUNNY_DAYS}`);
  const f0 = await snap();
  await openFromRitual('NIGHT');
  await next(2);
  const f3 = await snap();
  const fCues = f3.history.slice(f0.history.length);
  check(
    'powered NIGHT: beat 3 plays fanRattle (the inverter fan hums when the power is on)',
    f3.scene.beat === '3' && fCues.includes('fanRattle') && fCues.includes('owl'),
    { beat: f3.scene.beat, cues: fCues }
  );
  await b.key('Escape');
  await sleep(230);

  const fin = await snap();
  check(
    'no extra save field from S62: top-level save keys match the fresh run and SAVE_VERSION stays 1',
    fin.saveVersion === 1 && JSON.stringify(fin.saveKeys) === JSON.stringify(fresh.saveKeys) && !/rainCue|thunderCue|lifeCues/.test(fin.saveRaw),
    { v: fin.saveVersion, sameKeys: JSON.stringify(fin.saveKeys) === JSON.stringify(fresh.saveKeys) }
  );
  const appErrors = b.errors.filter((e) => !/favicon\.ico/.test(String(e)));
  check('no console errors / uncaught exceptions during the whole S62 run', appErrors.length === 0, JSON.stringify(appErrors.slice(0, 6)));
  check('screenshots written: .qa/s62-garden-storm.png, .qa/s62-garden-sunny.png, .qa/s62-wake-rain-peak.png', existsSync(resolve(ROOT, '.qa', 's62-garden-storm.png')) && existsSync(resolve(ROOT, '.qa', 's62-garden-sunny.png')) && existsSync(resolve(ROOT, '.qa', 's62-wake-rain-peak.png')));
} catch (err) {
  console.error('S62 cues QA crashed:', err && err.stack ? err.stack : err);
  console.error('errors so far:', JSON.stringify(b ? b.errors.slice(0, 8) : []));
  process.exitCode = 1;
} finally {
  try {
    server.kill();
  } catch {
    /* ignore */
  }
  if (b) await b.close();
}

const failed = results.filter((r) => !r.ok);
console.log(`\nqa:cues: ${results.length - failed.length}/${results.length} passed`);
if (failed.length) {
  console.log('FAILED:');
  for (const f of failed) console.log(` - ${f.name}`);
  process.exitCode = 1;
}
