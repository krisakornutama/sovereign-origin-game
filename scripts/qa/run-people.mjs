// scripts/qa/run-people.mjs — S71 browser QA: realistic people, read-only part.
// Checks: a scheduled knock on a storm day plays the soft wet-door cue (knockWet) and the knock
// popup shows the rain talk line; a scheduled knock on a sunny day plays the normal knock; a
// returning monsoon visitor (mae: met 2) shows the rain/back talk line in the popup and the same
// line on the WAR-ROOM card; a first-time heat_wave visitor shows the heat/first talk line and no
// memory line; no choice outcome changes, no save field added, SAVE_VERSION 1; screenshots
// .qa/s71-*.png; no console errors. Self-contained: dev server (QA_PORT 5212) + Edge/CDP (9412).
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, sleep } from './cdp.mjs';
import { setLang, tIn } from '../../src/i18n.js';
import { homeSchedule } from '../../src/homeEvents.js';
import { peopleTalk } from '../../src/originStory.js';
import { seasonForDay } from '../../src/weather.js';
import { dayOf } from '../../src/util.js';

const ROOT = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const PORT = Number(process.env.QA_PORT || 5212);
const CDP_PORT = Number(process.env.QA_CDP_PORT || 9412);
const BASE = `http://127.0.0.1:${PORT}/`;
const SAVE_KEY = 'sovereign-origin-os.save.v1';
const PREFS_KEY = 'sovereign-origin-os.prefs.v1';
const QUERY = '?incident=0&title=0&tutorial=0';
const ALL_ARCHIVE = ['day1', 'day7', 'day30', 'day60', 'after_crisis', 'day90'];
const results = [];
function check(name, cond, detail = '') {
  results.push({ name, ok: !!cond, detail });
  const text = detail ? JSON.stringify(detail).replace(/\s+/g, ' ') : '';
  console.log(`${cond ? 'ok  ' : 'FAIL'} ${name}${text ? ` — ${text.slice(0, 360)}` : ''}`);
}

setLang('th');
const L = (k, p) => tIn('th', k, p);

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

  b = await launch({ port: CDP_PORT, profile: 'profile-people' });
  try {
    await b.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
  } catch {
    /* ignore */
  }

  const waitBoot = async (label) => {
    await b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 20000, 'boot ' + label);
    await sleep(400);
    await b.eval(`(() => { const a = window.OUTPOST_DEBUG && window.OUTPOST_DEBUG.audio(); if (a && !a.master && typeof a.unlock === 'function') a.unlock(); return true; })()`);
    await sleep(240);
  };
  const snap = () =>
    b.eval(`(() => {
      const saveRaw = localStorage.getItem(${JSON.stringify(SAVE_KEY)});
      let save = null; try { save = JSON.parse(saveRaw); } catch {}
      const root = document.getElementById('modal-root');
      const dec = root ? root.querySelector('.decision-modal') : null;
      const kn = root ? root.querySelector('.knock-modal') : null;
      const q = (p, n) => (p ? p.querySelector('[data-b="' + n + '"]') : null);
      const mem = (el) => (el ? { text: (el.textContent || '').replace(/\\\\s+/g, ' ').trim(), data: Object.assign({}, el.dataset) } : null);
      const dm = document.querySelector('#stage .tab.is-active [data-b="peopleTalk"]');
      const a = window.OUTPOST_DEBUG && window.OUTPOST_DEBUG.audio ? window.OUTPOST_DEBUG.audio() : null;
      return {
        decision: dec ? {
          memory: mem(q(dec, 'decisionMemory')),
          talk: mem(q(dec, 'decisionTalk')),
          text: (dec.textContent || '').replace(/\\s+/g, ' ').trim(),
          choices: [...dec.querySelectorAll('.decision-choice')].map((x) => x.dataset.id),
        } : null,
        knock: kn ? {
          memory: mem(q(kn, 'knockMemory')),
          talk: mem(q(kn, 'peopleTalk')),
          choices: [...kn.querySelectorAll('.knock-choice')].map((x) => x.dataset.id),
        } : null,
        dmTalk: mem(dm),
        hist: a ? (a.history || []).map((x) => (x && x.name) || String(x)) : [],
        save: save ? { met: save.visitors && save.visitors.met, refused: save.visitors && save.visitors.refused, trust: save.visitors && save.visitors.trust, v: save.meta && save.meta.saveVersion, keys: Object.keys(save).sort() } : null,
        saveRaw,
      };
    })()`);
  const stage = async (mutator) => {
    await b.goto(BASE + 'manifest.webmanifest');
    const res = await b.eval(`(() => { try { const s = JSON.parse(localStorage.getItem(${JSON.stringify(SAVE_KEY)}) || 'null'); if (!s) return 'no-save'; ${mutator}; localStorage.setItem(${JSON.stringify(SAVE_KEY)}, JSON.stringify(s)); return true; } catch (e) { return String(e); } })()`);
    if (res !== true) throw new Error('save staging failed: ' + JSON.stringify(res));
    await b.goto(BASE + QUERY);
    await waitBoot('staged');
  };
  const baseMutator = (clock) => `s.clockMin = ${clock};
    s.status = 'playing';
    s.endless = true;
    if (s.tutorial) { s.tutorial.active = false; s.tutorial.mode = 'off'; }
    s.settings = s.settings || {}; s.settings.speed = 0; s.settings.lang = 'th';
    s.origin = s.origin || {}; s.origin.prologueSeen = true; s.origin.archiveSeen = ${JSON.stringify(ALL_ARCHIVE)};
    s.crisis = s.crisis || {}; s.crisis.active = null; s.crisis.queue = [];
    s.energy = s.energy || {}; s.energy.inverter = s.energy.inverter || {}; s.energy.inverter.blackout = false;
    s.energy.relays = s.energy.relays || {}; s.energy.relays.CAMERAS = { on: true, watts: 60 };
    s.alerts = []; s.alertState = {};
    s.home = { event: null, log: [], parts: 2, pendingLeakClock: 0, stats: { knock: 0, leak: 0, fixed: 0, taped: 0, ignored: 0, robbed: 0, injured: 0 } };
    s.visitors = { event: null, log: [], trust: {}, heat: {}, met: {}, refused: {}, stats: { visits: 0, greeted: 0, turned: 0, ignored: 0, robbed: 0, gifts: 0, viewed: 0, chains: 0, rare: 0 } };
    try { const p = JSON.parse(localStorage.getItem(${JSON.stringify(PREFS_KEY)}) || '{}'); p.lang = 'th'; localStorage.setItem(${JSON.stringify(PREFS_KEY)}, JSON.stringify(p)); } catch (e) {}`;
  const wxDay = (day, wx, season) => `s.weather = s.weather || {}; s.weather.current = '${wx}';
    s.weather.days = [{ day: ${day}, main: '${wx}', season: '${season}', baseTempC: 27, blocks: ['${wx}', '${wx}', '${wx}', '${wx}'] }];`;
  const visitorEvent = (clock, id, over = '') => `s.visitors.event = { id: 'visitor:qa:${id}', visitorId: '${id}', trait: 'kind', day: 3, startClock: ${clock}, deadlineClock: ${clock + 30}, startMin: 600, durMin: 20, clues: [{ id: 'help', at: 0.2 }], viewed: true, return: false, stage: 0 }; ${over}`;
  const setSpeed = async (speed) => {
    await b.eval(`document.querySelector('[data-action="set-speed"][data-speed="${speed}"]')?.click()`);
    await sleep(180);
  };
  const clearHist = () => b.eval(`(() => { const a = window.OUTPOST_DEBUG.audio(); if (a) a.history.length = 0; return true; })()`);

  // Fresh run to produce a real save, then keep its top-level key list and worldSeed.
  await b.goto(BASE + QUERY);
  await waitBoot('fresh');
  const hasSave = () => b.eval(`localStorage.getItem(${JSON.stringify(SAVE_KEY)}) !== null`);
  for (let i = 0; i < 12 && !(await hasSave()); i++) await sleep(120);
  if (!(await hasSave())) {
    await b.click('.speed-btn.is-active');
    await sleep(300);
  }
  const fresh = await snap();
  const ws = await b.eval(`(() => { try { return JSON.parse(localStorage.getItem(${JSON.stringify(SAVE_KEY)})).meta.worldSeed; } catch { return null; } })()`);
  check('fresh run has a save (SAVE_VERSION 1) with worldSeed to stage from', fresh.save && fresh.save.v === 1 && Number.isFinite(ws), { v: fresh.save && fresh.save.v, ws });

  // Two deterministic knocks: one on day A (we force a STORM) and one on day B > A (we force SUNNY).
  const knockA = (() => { for (let d = 3; d <= 40; d++) { const s = homeSchedule(ws, d).find((e) => e.kind === 'knock'); if (s) return s; } return null; })();
  const knockB = (() => { for (let d = (knockA ? knockA.day : 3) + 1; d <= 60; d++) { const s = homeSchedule(ws, d).find((e) => e.kind === 'knock'); if (s) return s; } return null; })();
  check('deterministic schedule provides two knocks to stage (day A storm, day B sunny)', !!(knockA && knockB), { a: knockA && knockA.id, b: knockB && knockB.id });

  // ── A. storm knock → wet-door cue + rain talk line (first knock) ───────────────────────────
  await stage(`${baseMutator(knockA.startAbs - 1)} ${wxDay(knockA.day, 'STORM', seasonForDay(knockA.day).id)}`);
  await clearHist();
  await setSpeed(4);
  await b.waitFor(`!!document.querySelector('#modal-root .knock-modal')`, 9000, 'storm knock popup');
  await setSpeed(0);
  await sleep(240);
  const a1 = await snap();
  const aEv = { kind: 'knock', day: knockA.day, startClock: knockA.startAbs };
  const aWant = peopleTalk({ clockMin: knockA.startAbs, weather: { current: 'STORM' }, home: { log: [] } }, 'knock', aEv);
  const aKey = a1.knock && a1.knock.talk && a1.knock.talk.data.ctx ? `talk.knock.${a1.knock.talk.data.ctx}.first.${aWant.line}` : '';
  check(
    'storm knock: the wet-door cue (knockWet) plays, not the dry knock, and the popup shows the rain talk line',
    a1.hist.includes('knockWet') && !a1.hist.includes('knock') && a1.knock && a1.knock.talk &&
      a1.knock.talk.data.wx === 'storm' && a1.knock.talk.data.ctx === 'rain' && a1.knock.talk.data.mem === 'first' && a1.knock.talk.data.season === seasonForDay(knockA.day).id &&
      a1.knock.talk.text === `${L('talk.label')} ${L(aKey, aWant.params)}` && a1.knock.choices.join(',') === 'open,talk,ignore',
    { hist: a1.hist, talk: a1.knock && a1.knock.talk, want: aKey }
  );
  await b.shot('s71-knock-rain');

  // ── B. sunny knock on day B → normal knock cue + calm / season-group line ───────────────────
  await stage(`${baseMutator(knockB.startAbs - 1)} ${wxDay(knockB.day, 'SUNNY', seasonForDay(knockB.day).id)}`);
  await clearHist();
  await setSpeed(4);
  await b.waitFor(`!!document.querySelector('#modal-root .knock-modal')`, 9000, 'sunny knock popup');
  await setSpeed(0);
  await sleep(240);
  const b1 = await snap();
  const bWant = peopleTalk({ clockMin: knockB.startAbs, weather: { current: 'SUNNY' }, home: { log: [] } }, 'knock', { kind: 'knock', day: knockB.day, startClock: knockB.startAbs });
  const bKey = b1.knock && b1.knock.talk ? `talk.knock.${b1.knock.talk.data.ctx}.first.${bWant.line}` : '';
  check(
    'sunny knock: the normal knock cue plays (no knockWet) and the popup shows the dry-day talk line for the real season',
    b1.hist.includes('knock') && !b1.hist.includes('knockWet') && b1.knock && b1.knock.talk &&
      b1.knock.talk.data.wx === 'sunny' && b1.knock.talk.data.ctx === bWant.ctx && b1.knock.talk.data.mem === 'first' && b1.knock.talk.data.season === bWant.season &&
      b1.knock.talk.text === `${L('talk.label')} ${L(bKey, bWant.params)}`,
    { hist: b1.hist, ctx: b1.knock && b1.knock.talk && b1.knock.talk.data.ctx, want: bWant.ctx, season: bWant.season }
  );

  // ── C. returning visitor in a monsoon storm (mae: met 2, trust 2) → rain / back line ───────
  const cClock = (35 - 1) * 1440 + 600;
  await stage(`${baseMutator(cClock)} ${wxDay(35, 'STORM', 'monsoon')} s.visitors.met = { mae: 2 }; s.visitors.trust = { mae: 2 }; ${visitorEvent(cClock, 'mae', 's.visitors.event.return = true; s.visitors.event.stage = 2;')}`);
  await b.waitFor(`!!document.querySelector('#modal-root .decision-modal')`, 7000, 'monsoon visitor popup');
  await sleep(260);
  const c1 = await snap();
  const cWant = peopleTalk({ clockMin: cClock, weather: { current: 'STORM' }, visitors: { met: { mae: 2 }, refused: {}, trust: { mae: 2 } } }, 'visitor', { visitorId: 'mae', day: 3, startClock: cClock });
  const cKey = c1.decision && c1.decision.talk ? `talk.visitor.${c1.decision.talk.data.ctx}.${c1.decision.talk.data.mem}.${cWant.line}` : '';
  check(
    'monsoon storm visitor (mae, met 2): popup talk line is the rain / back line with the real visit count, choices unchanged, maps unchanged',
    c1.decision && c1.decision.talk &&       c1.decision.talk.data.wx === 'storm' && c1.decision.talk.data.ctx === 'rain' && c1.decision.talk.data.mem === 'back' &&
      c1.decision.talk.data.season === 'monsoon' && c1.decision.talk.text === `${L('talk.label')} ${L(cKey, cWant.params)}` && c1.decision.text.includes('2') &&
      c1.decision.choices.join(',') === 'greet,turn_away' && c1.save.met.mae === 2 && c1.save.refused.mae === undefined && c1.save.trust.mae === 2,
    { talk: c1.decision && c1.decision.talk, want: cKey, choices: c1.decision && c1.decision.choices }
  );
  await b.shot('s71-visitor-rain');
  await b.click('#modal-root [data-action="decision-later"]');
  await sleep(260);
  await b.click('[data-action="set-tab"][data-tab="warroom"]');
  await b.waitFor(`!!document.querySelector('#stage .tab.is-active [data-b="peopleTalk"]')`, 5000, 'warroom talk line');
  await sleep(220);
  const c2 = await snap();
  check(
    'WAR-ROOM visitor card shows the same talk line and the same context data as the popup',
    c2.dmTalk && c2.dmTalk.text === c1.decision.talk.text && c2.dmTalk.data.who === 'visitor' && c2.dmTalk.data.ctx === 'rain' && c2.dmTalk.data.mem === 'back',
    { dm: c2.dmTalk }
  );
  await b.shot('s71-visitor-card');

  // ── D. first-time visitor in a heat_wave day → heat / first line, no memory line ──────────
  const dClock = (70 - 1) * 1440 + 600;
  await stage(`${baseMutator(dClock)} ${wxDay(70, 'SUNNY', 'heat_wave')} ${visitorEvent(dClock, 'tao')}`);
  await b.waitFor(`!!document.querySelector('#modal-root .decision-modal')`, 7000, 'heat visitor popup');
  await sleep(260);
  const d1 = await snap();
  const dWant = peopleTalk({ clockMin: dClock, weather: { current: 'SUNNY' }, visitors: { met: {}, refused: {}, trust: {} } }, 'visitor', { visitorId: 'tao', day: 3, startClock: dClock });
  const dKey = d1.decision && d1.decision.talk ? `talk.visitor.${d1.decision.talk.data.ctx}.first.${dWant.line}` : '';
  check(
    'heat_wave first-time visitor (tao): talk line is heat / first, no memory line, choices unchanged',
    d1.decision && d1.decision.memory === null && d1.decision.talk && d1.decision.talk.data.ctx === 'heat' && d1.decision.talk.data.mem === 'first' &&
      d1.decision.talk.data.season === 'heat_wave' && d1.decision.talk.data.wx === 'sunny' && d1.decision.talk.text === `${L('talk.label')} ${L(dKey, dWant.params)}` &&
      d1.decision.choices.join(',') === 'greet,turn_away',
    { talk: d1.decision && d1.decision.talk, want: dKey }
  );
  await b.shot('s71-visitor-heat');

  const fin = await snap();
  check(
    'S71 adds no save field: top-level save keys match the fresh run, SAVE_VERSION stays 1 and no talk field is persisted',
    fin.save && fin.save.v === 1 && JSON.stringify(fin.save.keys) === JSON.stringify(fresh.save.keys) && !/peopleTalk|talkKey|knockWet/.test(fin.saveRaw),
    { v: fin.save && fin.save.v, sameKeys: fin.save && JSON.stringify(fin.save.keys) === JSON.stringify(fresh.save.keys) }
  );
  const appErrors = b.errors.filter((e) => !/favicon\.ico/.test(String(e)));
  check('no console errors / uncaught exceptions during the whole S71 run', appErrors.length === 0, JSON.stringify(appErrors.slice(0, 6)));
  check('screenshots written: .qa/s71-knock-rain.png, .qa/s71-visitor-rain.png, .qa/s71-visitor-heat.png', existsSync(resolve(ROOT, '.qa', 's71-knock-rain.png')) && existsSync(resolve(ROOT, '.qa', 's71-visitor-rain.png')) && existsSync(resolve(ROOT, '.qa', 's71-visitor-heat.png')));
} catch (err) {
  console.error('S71 people QA crashed:', err && err.stack ? err.stack : err);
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
console.log(`\nqa:people: ${results.length - failed.length}/${results.length} passed`);
if (failed.length) {
  console.log('FAILED:');
  for (const f of failed) console.log(` - ${f.name}`);
  process.exitCode = 1;
}
