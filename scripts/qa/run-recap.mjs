// scripts/qa/run-recap.mjs — S61 browser QA: NIGHT recap line with real day counts + WAKE morning
// line about yesterday (harvests / crises / guests).
// Checks: NIGHT beat 5 shows "วันนี้: เก็บเกี่ยว 2 ครั้ง · ผ่านวิกฤต 1 ครั้ง · แขก 1 คน" from a staged
// day-3 save (2 plots harvested today, 1 non-timeout crisis today, 1 visitor today; old-day rows and
// timeout rows are ignored), only beat 5 of NIGHT has the note; WAKE beat 2 shows yesterday's counts
// in EN; a quiet yesterday shows the quiet line; day 1 morning shows the first-night line; no extra
// save field / SAVE_VERSION 1; layout fits 1280×800; screenshots .qa/s61-*.png; no console errors.
// Self-contained: dev server (QA_PORT 5207) + Edge/CDP (9407).
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, sleep } from './cdp.mjs';
import { setLang, tIn } from '../../src/i18n.js';

const ROOT = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const PORT = Number(process.env.QA_PORT || 5207);
const CDP_PORT = Number(process.env.QA_CDP_PORT || 9407);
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

  b = await launch({ port: CDP_PORT, profile: 'profile-recap' });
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
      const rit = document.getElementById('ritual');
      const note = q('beatNote');
      return {
        lang: document.documentElement.lang,
        scene: el ? {
          hidden: el.classList.contains('hidden'),
          sceneId: el.dataset.scene || null,
          beat: el.dataset.beat || null,
          step: (q('sceneStep') || {}).textContent || '',
          title: (q('sceneTitle') || {}).textContent || '',
          text: (q('beatText') || {}).textContent || null,
          note: note ? note.textContent : null,
          notes: el.querySelectorAll('[data-b="beatNote"]').length,
        } : null,
        ritual: rit ? { hidden: rit.classList.contains('hidden'), kind: rit.dataset.kind || null } : null,
        saveKeys: save ? Object.keys(save).sort() : null,
        saveVersion: save && save.meta ? save.meta.saveVersion : null,
        saveRaw,
      };
    })()`);
  const fit = () =>
    b.eval(`(() => {
      const el = document.getElementById('scene-layer');
      const inner = el.querySelector('.scene-inner');
      const note = el.querySelector('[data-b="beatNote"]');
      const r = inner.getBoundingClientRect();
      const n = note ? note.getBoundingClientRect() : null;
      return {
        inVp: r.left >= -1 && r.top >= -1 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1,
        noteInVp: !!n && n.left >= -1 && n.right <= innerWidth + 1 && n.top >= -1 && n.bottom <= innerHeight + 1,
        noPageScroll: document.documentElement.scrollWidth <= innerWidth + 1 && document.documentElement.scrollHeight <= innerHeight + 1,
        overflow: inner.scrollWidth <= inner.clientWidth + 1,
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

  // ── A. NIGHT at day 3 22:05: today = 2 harvests, 1 handled crisis, 1 visitor ─────────────────
  await stage(`s.clockMin = 2 * 1440 + 22 * 60 + 5;
    s.status = 'playing';
    if (s.tutorial) s.tutorial.active = false;
    s.settings = s.settings || {}; s.settings.speed = 0; s.settings.lang = 'th';
    s.farm = s.farm || {}; s.farm.plots = s.farm.plots || [];
    while (s.farm.plots.length < 2) s.farm.plots.push({ id: 'QA' + s.farm.plots.length });
    s.farm.plots[0].harvestedClock = 2 * 1440 + 9 * 60;
    s.farm.plots[1].harvestedClock = 2 * 1440 + 15 * 60;
    s.farm.plots[2] && (s.farm.plots[2].harvestedClock = 1440 + 10 * 60);
    s.crisis = s.crisis || {};
    s.crisis.log = [
      { resolvedClock: 2 * 1440 + 11 * 60, timeout: false },
      { resolvedClock: 2 * 1440 + 12 * 60, timeout: true },
      { resolvedClock: 1440 + 12 * 60, timeout: false }
    ];
    s.visitors = s.visitors || {};
    s.visitors.log = [
      { day: 3, resolvedClock: 2 * 1440 + 19 * 60, choice: 'greet' },
      { day: 2, resolvedClock: 1440 + 20 * 60, choice: 'greet' },
      { day: 2, resolvedClock: 1440 + 21 * 60, choice: 'turn_away' }
    ];
    try { const p = JSON.parse(localStorage.getItem('sovereign-origin-os.prefs.v1') || '{}'); p.lang = 'th'; localStorage.setItem('sovereign-origin-os.prefs.v1', JSON.stringify(p)); } catch (e) {}`);
  await b.viewport(1280, 800);
  await sleep(220);
  await openRoutineFromInvite('NIGHT');
  const a1 = await snap();
  check(
    'NIGHT opens at day 3 22:05: beat 1 of 5 has no note line',
    a1.scene.beat === '1' && a1.scene.step === '1 / 5' && a1.scene.notes === 0 && a1.scene.note === null,
    { beat: a1.scene.beat, notes: a1.scene.notes }
  );
  for (let i = 0; i < 4; i++) {
    await b.click('#scene-layer [data-b="routineNext"]');
    await sleep(110);
  }
  const a5 = await snap();
  const wantNight = tIn('th', 'scene.life.night.stats', { h: 2, c: 1, g: 1 });
  check(
    'NIGHT beat 5 shows the real counts of today: 2 harvests, 1 handled crisis (timeout ignored), 1 visitor (old days ignored)',
    a5.scene.beat === '5' && /^วันที่ 3 · /.test(String(a5.scene.text)) && a5.scene.notes === 1 && a5.scene.note === wantNight && wantNight === 'วันนี้: เก็บเกี่ยว 2 ครั้ง · ผ่านวิกฤต 1 ครั้ง · แขก 1 คน',
    { text: a5.scene.text, note: a5.scene.note, want: wantNight }
  );
  const fit1280 = await fit();
  await b.shot('s61-night-stats');
  check('the NIGHT recap with its note fits 1280×800 (inside the viewport, no page scroll or overflow)', fit1280.inVp && fit1280.noteInVp && fit1280.noPageScroll && fit1280.overflow, fit1280);
  await b.viewport(1440, 900);
  await sleep(200);
  await b.key('Escape');
  await sleep(240);
  const aEnd = await snap();
  check(
    'leaving the NIGHT scene adds no save field: top-level save keys match the fresh run and SAVE_VERSION stays 1',
    aEnd.scene.hidden === true && aEnd.saveVersion === 1 && JSON.stringify(aEnd.saveKeys) === JSON.stringify(fresh.saveKeys) && !/daySummary|dayRecap|beatNote/.test(aEnd.saveRaw),
    { v: aEnd.saveVersion, sameKeys: JSON.stringify(aEnd.saveKeys) === JSON.stringify(fresh.saveKeys) }
  );

  // ── B. WAKE at day 4 06:20 (EN): yesterday = day 3 → 2 harvests, 1 crisis, 1 visitor ────────
  await stage(`s.clockMin = 3 * 1440 + 6 * 60 + 20;
    s.status = 'playing';
    if (s.tutorial) s.tutorial.active = false;
    s.settings = s.settings || {}; s.settings.speed = 0; s.settings.lang = 'en';
    s.farm = s.farm || {}; s.farm.plots = s.farm.plots || [];
    while (s.farm.plots.length < 2) s.farm.plots.push({ id: 'QA' + s.farm.plots.length });
    s.farm.plots[0].harvestedClock = 2 * 1440 + 9 * 60;
    s.farm.plots[1].harvestedClock = 2 * 1440 + 15 * 60;
    s.crisis = s.crisis || {};
    s.crisis.log = [
      { resolvedClock: 2 * 1440 + 11 * 60, timeout: false },
      { resolvedClock: 2 * 1440 + 12 * 60, timeout: true }
    ];
    s.visitors = s.visitors || {};
    s.visitors.log = [
      { day: 3, resolvedClock: 2 * 1440 + 19 * 60, choice: 'greet' },
      { day: 2, resolvedClock: 1440 + 20 * 60, choice: 'greet' }
    ];
    try { const p = JSON.parse(localStorage.getItem('sovereign-origin-os.prefs.v1') || '{}'); p.lang = 'en'; localStorage.setItem('sovereign-origin-os.prefs.v1', JSON.stringify(p)); } catch (e) {}`);
  await openRoutineFromInvite('WAKE');
  await b.click('#scene-layer [data-b="routineNext"]');
  await sleep(130);
  const b2 = await snap();
  const wantWakeEn = tIn('en', 'scene.life.wake.last', { h: 2, c: 1, g: 1 });
  check(
    'WAKE beat 2 (EN) mentions yesterday with its real counts: 2 harvests, 1 crisis, 1 visitor',
    b2.lang === 'en' && b2.scene.sceneId === 'WAKE' && b2.scene.title === 'Morning' && b2.scene.beat === '2' && b2.scene.notes === 1 && b2.scene.note === wantWakeEn && wantWakeEn === 'Yesterday: harvests 2 · crises 1 · visitors 1',
    { lang: b2.lang, title: b2.scene.title, beat: b2.scene.beat, note: b2.scene.note, want: wantWakeEn }
  );
  await b.shot('s61-wake-last');
  await b.key('Escape');
  await sleep(240);

  // ── C. WAKE after a quiet day (TH): only a timed-out crisis, no harvest, no visitor ──────────
  await stage(`s.clockMin = 3 * 1440 + 6 * 60 + 20;
    s.status = 'playing';
    if (s.tutorial) s.tutorial.active = false;
    s.settings = s.settings || {}; s.settings.speed = 0; s.settings.lang = 'th';
    s.farm = s.farm || {}; s.farm.plots = s.farm.plots || [];
    s.farm.plots.forEach((p) => { p.harvestedClock = null; });
    s.crisis = s.crisis || {};
    s.crisis.log = [{ resolvedClock: 2 * 1440 + 12 * 60, timeout: true }];
    s.visitors = s.visitors || {};
    s.visitors.log = [];
    try { const p = JSON.parse(localStorage.getItem('sovereign-origin-os.prefs.v1') || '{}'); p.lang = 'th'; localStorage.setItem('sovereign-origin-os.prefs.v1', JSON.stringify(p)); } catch (e) {}`);
  await openRoutineFromInvite('WAKE');
  await b.click('#scene-layer [data-b="routineNext"]');
  await sleep(130);
  const c2 = await snap();
  const wantQuiet = tIn('th', 'scene.life.wake.lastQuiet');
  check(
    'WAKE beat 2 after a quiet yesterday shows the quiet line (no numbers)',
    c2.scene.beat === '2' && c2.scene.note === wantQuiet && wantQuiet === 'เมื่อวานเงียบสงบ — วันนี้เริ่มต้นใหม่',
    { note: c2.scene.note }
  );
  await b.key('Escape');
  await sleep(240);

  // ── D. WAKE on day 1 morning: no yesterday yet ───────────────────────────────────────────────
  await stage(`s.clockMin = 6 * 60 + 20;
    s.status = 'playing';
    if (s.tutorial) s.tutorial.active = false;
    s.settings = s.settings || {}; s.settings.speed = 0; s.settings.lang = 'th';
    s.farm = s.farm || {}; s.farm.plots = s.farm.plots || [];
    s.farm.plots.forEach((p) => { p.harvestedClock = null; });
    s.crisis = s.crisis || {};
    s.crisis.log = [];
    s.visitors = s.visitors || {};
    s.visitors.log = [];`);
  await openRoutineFromInvite('WAKE');
  await b.click('#scene-layer [data-b="routineNext"]');
  await sleep(130);
  const d2 = await snap();
  const wantNone = tIn('th', 'scene.life.wake.lastNone');
  check(
    'WAKE beat 2 on day 1 morning shows the first-night line',
    d2.scene.beat === '2' && d2.scene.note === wantNone && wantNone === 'คืนแรกในเอาต์โพสต์ — ยังไม่มีเมื่อวานให้เล่า',
    { note: d2.scene.note }
  );
  await b.key('Escape');
  await sleep(240);

  const appErrors = b.errors.filter((e) => !/favicon\.ico/.test(String(e)));
  check('no console errors / uncaught exceptions during the whole S61 run', appErrors.length === 0, JSON.stringify(appErrors.slice(0, 6)));
  check('screenshots written: .qa/s61-night-stats.png, .qa/s61-wake-last.png', existsSync(resolve(ROOT, '.qa', 's61-night-stats.png')) && existsSync(resolve(ROOT, '.qa', 's61-wake-last.png')));
  setLang('th');
} catch (err) {
  console.error('S61 recap QA crashed:', err && err.stack ? err.stack : err);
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
console.log(`\nqa:recap: ${results.length - failed.length}/${results.length} passed`);
if (failed.length) {
  console.log('FAILED:');
  for (const f of failed) console.log(` - ${f.name}`);
  process.exitCode = 1;
}
