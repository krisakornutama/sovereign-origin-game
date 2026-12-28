// scripts/qa/run-brief.mjs — S64 browser QA: the evening scene names tomorrow's real sky and the
// morning invite card names today's real sky before the scene opens.
// Checks: morning invite card (day 2, 06:05, HEAVY_RAIN) shows "วันนี้: ฝนตก — สวนได้น้ำเองแล้ว"
// with data-wx="rain"; a sunny morning (day 3, 07:05) shows the sunny line with data-wx="sunny";
// NIGHT beat 5 (day 2, 22:05, tomorrow main STORM) shows the S61 day line AND the storm forecast
// line (data-b beatNote2) while beats 1–4 have no forecast line; another night (day 3, 23:05,
// tomorrow main SUNNY) shows the sunny forecast line (proves it reads the real schedule); no new
// save field / SAVE_VERSION 1; no console errors; screenshots .qa/s64-*.png.
// Self-contained: dev server (QA_PORT 5210) + Edge/CDP (9410).
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, sleep } from './cdp.mjs';
import { setLang, tIn } from '../../src/i18n.js';

const ROOT = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const PORT = Number(process.env.QA_PORT || 5210);
const CDP_PORT = Number(process.env.QA_CDP_PORT || 9410);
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

  b = await launch({ port: CDP_PORT, profile: 'profile-brief' });
  try {
    await b.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
  } catch {
    /* ignore */
  }

  const waitBoot = async (label) => {
    await b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 20000, 'boot ' + label);
    await sleep(400);
  };
  const snap = () =>
    b.eval(`(() => {
      const saveRaw = localStorage.getItem(${JSON.stringify(SAVE_KEY)});
      let save = null; try { save = JSON.parse(saveRaw); } catch {}
      const el = document.getElementById('scene-layer');
      const q = (n) => (el ? el.querySelector('[data-b="' + n + '"]') : null);
      const note = q('beatNote');
      const note2 = q('beatNote2');
      const rit = document.getElementById('ritual');
      const rn = rit ? rit.querySelector('[data-b="ritualNote"]') : null;
      return {
        scene: el ? {
          hidden: el.classList.contains('hidden'),
          id: el.dataset.scene || null,
          beat: el.dataset.beat || null,
          text: (q('beatText') || {}).textContent || null,
          note: note ? note.textContent : null,
          note2: note2 ? note2.textContent : null,
          note2Count: el.querySelectorAll('[data-b="beatNote2"]').length,
        } : null,
        ritual: rit ? {
          hidden: rit.classList.contains('hidden'),
          kind: rit.dataset.kind || null,
          note: rn ? rn.textContent : null,
          wx: rn ? (rn.dataset.wx || null) : null,
          noteHidden: rn ? rn.classList.contains('hidden') : null,
        } : null,
        saveKeys: save ? Object.keys(save).sort() : null,
        saveVersion: save && save.meta ? save.meta.saveVersion : null,
        saveRaw,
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
  const openRoutineFromInvite = async (expectId) => {
    await b.waitFor(`!document.getElementById('ritual')?.classList.contains('hidden')`, 5000, 'invite ' + expectId);
    await sleep(120);
    await b.click('#ritual [data-b="ritualOpen"]');
    await b.waitFor(`document.getElementById('scene-layer')?.dataset.scene === ${JSON.stringify(expectId)}`, 3000, 'scene ' + expectId);
    await sleep(100);
  };
  const baseMutator = (clockMin) => `s.clockMin = ${clockMin};
    s.status = 'playing';
    if (s.tutorial) s.tutorial.active = false;
    s.settings = s.settings || {}; s.settings.speed = 0; s.settings.lang = 'th';
    s.energy = s.energy || {}; s.energy.inverter = s.energy.inverter || {}; s.energy.inverter.blackout = false;
    try { const p = JSON.parse(localStorage.getItem('sovereign-origin-os.prefs.v1') || '{}'); p.lang = 'th'; localStorage.setItem('sovereign-origin-os.prefs.v1', JSON.stringify(p)); } catch (e) {}`;
  const mkDays = (rows, current) => `s.weather = s.weather || {}; s.weather.days = ${JSON.stringify(rows)}; s.weather.current = ${JSON.stringify(current)};`;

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

  const wantRain = tIn('th', 'ritual.wake.wx.rain');
  const wantSunny = tIn('th', 'ritual.wake.wx.sunny');
  const wantCloudy = tIn('th', 'ritual.wake.wx.cloudy');
  const wantStormNight = tIn('th', 'scene.life.night.tomorrowStorm');
  const wantSunnyNight = tIn('th', 'scene.life.night.tomorrowSunny');
  const wantCloudyNight = tIn('th', 'scene.life.night.tomorrowCloudy');

  // ── A. Morning card, day 2 06:05, rain day → "วันนี้: ฝนตก …" before the scene opens ─────────
  const daysA = [
    { day: 1, main: 'SUNNY', season: 'early_dry', baseTempC: 27, blocks: ['SUNNY', 'SUNNY', 'SUNNY', 'SUNNY'] },
    { day: 2, main: 'HEAVY_RAIN', season: 'early_dry', baseTempC: 27, blocks: ['HEAVY_RAIN', 'HEAVY_RAIN', 'HEAVY_RAIN', 'HEAVY_RAIN'] },
    { day: 3, main: 'SUNNY', season: 'early_dry', baseTempC: 27, blocks: ['SUNNY', 'SUNNY', 'SUNNY', 'SUNNY'] },
  ];
  await stage(`${baseMutator(1440 + 6 * 60 + 5)} ${mkDays(daysA, 'HEAVY_RAIN')}`);
  const a0 = await snap();
  check(
    'morning card (day 2 06:05, rain): visible as wake with today\'s real rain line and data-wx="rain"',
    a0.ritual && a0.ritual.hidden === false && a0.ritual.kind === 'wake' && a0.ritual.wx === 'rain' && a0.ritual.note === wantRain && a0.ritual.noteHidden === false && wantRain === 'วันนี้: ฝนตก — สวนได้น้ำเองแล้ว',
    { ritual: a0.ritual, want: wantRain }
  );
  await b.shot('s64-morning-card-rain');
  await openRoutineFromInvite('WAKE');
  await b.key('Escape');
  await sleep(240);

  // ── B. Morning card, day 3 07:05, sunny day → sunny line (reads the real day, not a constant) ─
  await stage(`${baseMutator(2 * 1440 + 7 * 60 + 5)} ${mkDays(daysA, 'SUNNY')}`);
  const b0 = await snap();
  check(
    'morning card (day 3 07:05, sunny): shows the sunny line with data-wx="sunny"',
    b0.ritual && b0.ritual.hidden === false && b0.ritual.kind === 'wake' && b0.ritual.wx === 'sunny' && b0.ritual.note === wantSunny && wantSunny === 'วันนี้: แดดออก — วันที่ดีสำหรับงานกลางแจ้ง',
    { ritual: b0.ritual, want: wantSunny }
  );

  // ── C. NIGHT, day 2 22:05, tomorrow main STORM → beat 5 shows the S61 day line + storm forecast ─
  const daysC = [
    { day: 1, main: 'SUNNY', season: 'early_dry', baseTempC: 27, blocks: ['SUNNY', 'SUNNY', 'SUNNY', 'SUNNY'] },
    { day: 2, main: 'SUNNY', season: 'early_dry', baseTempC: 27, blocks: ['SUNNY', 'SUNNY', 'SUNNY', 'SUNNY'] },
    { day: 3, main: 'STORM', season: 'early_dry', baseTempC: 26, blocks: ['STORM', 'STORM', 'STORM', 'STORM'] },
  ];
  await stage(`${baseMutator(1440 + 22 * 60 + 5)} ${mkDays(daysC, 'SUNNY')}`);
  await b.viewport(1280, 800);
  await sleep(200);
  const cRit = await snap();
  check(
    'night card has no morning weather line (wake-only line stays hidden at 22:05)',
    !cRit.ritual || cRit.ritual.hidden === true || cRit.ritual.noteHidden === true || cRit.ritual.note === null,
    { ritual: cRit.ritual }
  );
  await openRoutineFromInvite('NIGHT');
  const c1 = await snap();
  check('NIGHT beat 1 has no forecast line', c1.scene.beat === '1' && c1.scene.note2 === null && c1.scene.note2Count === 0, { beat: c1.scene.beat, note2: c1.scene.note2 });
  for (let i = 0; i < 4; i++) {
    await b.click('#scene-layer [data-b="routineNext"]');
    await sleep(110);
  }
  const c5 = await snap();
  const fit = await b.eval(`(() => { const el = document.getElementById('scene-layer'); const n = el.querySelector('[data-b="beatNote2"]'); const inner = el.querySelector('.scene-inner'); const r = inner.getBoundingClientRect(); const nb = n ? n.getBoundingClientRect() : null; return { inVp: r.top >= -1 && r.bottom <= innerHeight + 1 && r.left >= -1 && r.right <= innerWidth + 1, note2InVp: !!nb && nb.left >= -1 && nb.right <= innerWidth + 1 && nb.top >= -1 && nb.bottom <= innerHeight + 1, noPageScroll: document.documentElement.scrollWidth <= innerWidth + 1 && document.documentElement.scrollHeight <= innerHeight + 1 }; })()`);
  check(
    'NIGHT beat 5 (tomorrow STORM in the real schedule): S61 day line stays and a second line shows the storm forecast',
    c5.scene.beat === '5' && c5.scene.note !== null && /^วันนี้/.test(String(c5.scene.note)) && c5.scene.note2Count === 1 && c5.scene.note2 === wantStormNight && wantStormNight === 'พรุ่งนี้: พายุ — คืนนี้ลองตรวจหลังคาอีกครั้ง',
    { beat: c5.scene.beat, note: c5.scene.note, note2: c5.scene.note2, want: wantStormNight }
  );
  check('NIGHT recap with both lines fits 1280×800 (viewport, no page scroll)', fit.inVp && fit.note2InVp && fit.noPageScroll, fit);
  await b.shot('s64-night-tomorrow-storm');
  await b.viewport(1440, 900);
  await sleep(180);
  await b.key('Escape');
  await sleep(240);

  // ── D. NIGHT, day 3 23:05, tomorrow main CLOUDY → the forecast line follows the real schedule ──
  const daysD = [
    { day: 2, main: 'SUNNY', season: 'early_dry', baseTempC: 27, blocks: ['SUNNY', 'SUNNY', 'SUNNY', 'SUNNY'] },
    { day: 3, main: 'SUNNY', season: 'early_dry', baseTempC: 27, blocks: ['SUNNY', 'SUNNY', 'SUNNY', 'SUNNY'] },
    { day: 4, main: 'CLOUDY', season: 'early_dry', baseTempC: 27, blocks: ['CLOUDY', 'CLOUDY', 'CLOUDY', 'CLOUDY'] },
  ];
  await stage(`${baseMutator(2 * 1440 + 23 * 60 + 5)} ${mkDays(daysD, 'SUNNY')}`);
  await openRoutineFromInvite('NIGHT');
  for (let i = 0; i < 4; i++) {
    await b.click('#scene-layer [data-b="routineNext"]');
    await sleep(110);
  }
  const d5 = await snap();
  check(
    'NIGHT beat 5 on another night (tomorrow CLOUDY): shows the cloudy forecast line, not the storm one',
    d5.scene.beat === '5' && d5.scene.note2 === wantCloudyNight && wantCloudyNight !== wantStormNight && wantCloudyNight !== wantSunnyNight && wantCloudyNight === 'พรุ่งนี้: เมฆมาก — ลมจะค่อย ๆ เปลี่ยนทาง',
    { note2: d5.scene.note2, want: wantCloudyNight }
  );
  await b.key('Escape');
  await sleep(240);

  // ── E. NIGHT, day 2 22:05, tomorrow main SUNNY → sunny forecast line ────────────────────────
  await stage(`${baseMutator(1440 + 22 * 60 + 5)} ${mkDays(daysA, 'SUNNY')}`);
  await openRoutineFromInvite('NIGHT');
  for (let i = 0; i < 4; i++) {
    await b.click('#scene-layer [data-b="routineNext"]');
    await sleep(110);
  }
  const e5 = await snap();
  check(
    'NIGHT beat 5 on a clear night (tomorrow SUNNY): shows the sunny forecast line',
    e5.scene.beat === '5' && e5.scene.note2 === wantSunnyNight && wantSunnyNight === 'พรุ่งนี้: แดดออก — คืนนี้ท้องฟ้าคงโปร่ง',
    { note2: e5.scene.note2, want: wantSunnyNight }
  );
  await b.shot('s64-night-tomorrow-sunny');
  await b.key('Escape');
  await sleep(240);

  const fin = await snap();
  check(
    'no extra save field from S64: top-level save keys match the fresh run and SAVE_VERSION stays 1',
    fin.saveVersion === 1 && JSON.stringify(fin.saveKeys) === JSON.stringify(fresh.saveKeys) && !/tomorrowSummary|note2|ritualNote/.test(fin.saveRaw),
    { v: fin.saveVersion, sameKeys: JSON.stringify(fin.saveKeys) === JSON.stringify(fresh.saveKeys) }
  );
  const appErrors = b.errors.filter((e) => !/favicon\.ico/.test(String(e)));
  check('no console errors / uncaught exceptions during the whole S64 run', appErrors.length === 0, JSON.stringify(appErrors.slice(0, 6)));
  check(
    'screenshots written: .qa/s64-morning-card-rain.png, .qa/s64-night-tomorrow-storm.png, .qa/s64-night-tomorrow-sunny.png',
    existsSync(resolve(ROOT, '.qa', 's64-morning-card-rain.png')) && existsSync(resolve(ROOT, '.qa', 's64-night-tomorrow-storm.png')) && existsSync(resolve(ROOT, '.qa', 's64-night-tomorrow-sunny.png'))
  );
} catch (err) {
  console.error('S64 brief QA crashed:', err && err.stack ? err.stack : err);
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
console.log(`\nqa:brief: ${results.length - failed.length}/${results.length} passed`);
if (failed.length) {
  console.log('FAILED:');
  for (const f of failed) console.log(` - ${f.name}`);
  process.exitCode = 1;
}
