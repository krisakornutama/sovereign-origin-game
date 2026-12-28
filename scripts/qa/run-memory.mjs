// scripts/qa/run-memory.mjs — S63 browser QA: visitor + knock cards show "remembers you" lines
// built from the existing met / refused / trust maps and the knock log (no choice outcome change).
// Checks: staged visitor (mae: met 2, refused 1, trust 2) → decision popup shows the memory line
// with the same two choices; WAR-ROOM visitor card shows the same line with data-met/refused/trust;
// a first-time visitor shows no memory line; staged knock with 2 earlier knocks (1 answered, 1 not)
// → knock popup shows the both-line, 3 choices unchanged, and no hidden variant word; a first knock
// shows no memory line; met/refused/trust and save keys unchanged, SAVE_VERSION 1; no console
// errors; screenshots .qa/s63-*.png. Self-contained: dev server (QA_PORT 5209) + Edge/CDP (9409).
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, sleep } from './cdp.mjs';
import { setLang, tIn } from '../../src/i18n.js';

const ROOT = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const PORT = Number(process.env.QA_PORT || 5209);
const CDP_PORT = Number(process.env.QA_CDP_PORT || 9409);
const BASE = `http://127.0.0.1:${PORT}/`;
const SAVE_KEY = 'sovereign-origin-os.save.v1';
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

  b = await launch({ port: CDP_PORT, profile: 'profile-memory' });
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
      const root = document.getElementById('modal-root');
      const dec = root ? root.querySelector('.decision-modal') : null;
      const kn = root ? root.querySelector('.knock-modal') : null;
      const q = (p, n) => (p ? p.querySelector('[data-b="' + n + '"]') : null);
      const mem = (el) => (el ? { text: (el.textContent || '').replace(/\\s+/g, ' ').trim(), data: Object.assign({}, el.dataset) } : null);
      const dm = document.querySelector('#stage .tab.is-active [data-b="dmMemory"]');
      return {
        decision: dec ? {
          memory: mem(q(dec, 'decisionMemory')),
          choices: [...dec.querySelectorAll('.decision-choice')].map((x) => x.dataset.id),
          text: (dec.textContent || '').replace(/\\s+/g, ' ').trim(),
        } : null,
        knock: kn ? {
          memory: mem(q(kn, 'knockMemory')),
          choices: [...kn.querySelectorAll('.knock-choice')].map((x) => x.dataset.id),
          text: (kn.textContent || '').replace(/\\s+/g, ' ').trim(),
        } : null,
        dm: dm ? mem(dm) : null,
        save: save ? { met: save.visitors && save.visitors.met, refused: save.visitors && save.visitors.refused, trust: save.visitors && save.visitors.trust, homeLog: save.home && save.home.log && save.home.log.length, v: save.meta && save.meta.saveVersion, keys: Object.keys(save).sort() } : null,
        saveRaw,
        lang: document.documentElement.lang,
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
    s.weather = s.weather || {}; s.weather.current = 'SUNNY';
    s.alerts = []; s.alertState = {};
    s.home = { event: null, log: [], parts: 2, pendingLeakClock: 0, stats: { knock: 0, leak: 0, fixed: 0, taped: 0, ignored: 0, robbed: 0, injured: 0 } };
    s.visitors = { event: null, log: [], trust: {}, heat: {}, met: {}, refused: {}, stats: { visits: 0, greeted: 0, turned: 0, ignored: 0, robbed: 0, gifts: 0, viewed: 0, chains: 0, rare: 0 } };
    try { const p = JSON.parse(localStorage.getItem('sovereign-origin-os.prefs.v1') || '{}'); p.lang = 'th'; localStorage.setItem('sovereign-origin-os.prefs.v1', JSON.stringify(p)); } catch (e) {}`;
  const visitorEvent = (clock, id) => `s.visitors.event = { id: 'visitor:qa:${id}', visitorId: '${id}', trait: 'kind', day: 3, startClock: ${clock}, deadlineClock: ${clock + 30}, startMin: 600, durMin: 20, clues: [{ id: 'help', at: 0.2 }], viewed: true, return: true, stage: 2 };`;
  const knockEvent = (clock) => `s.home.event = { id: 'knock:qa', kind: 'knock', day: 3, startClock: ${clock}, deadlineClock: ${clock + 30}, startMin: 10, step: 'decide', variant: 'neighbor', seed: 0.5, accFx: [] };`;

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
  check('fresh run has a save (SAVE_VERSION 1) to stage from', fresh.save && fresh.save.v === 1, fresh.save && { v: fresh.save.v });

  // ── A. visitor with history (mae: met 2, refused 1, trust 2) → popup + WAR-ROOM card ──────
  await stage(`${baseMutator(2 * 1440 + 600)} s.visitors.met = { mae: 2 }; s.visitors.refused = { mae: 1 }; s.visitors.trust = { mae: 2 }; ${visitorEvent(2 * 1440 + 600, 'mae')}`);
  await b.waitFor(`!!document.querySelector('#modal-root .decision-modal')`, 6000, 'visitor decision popup');
  await sleep(240);
  const a1 = await snap();
  const wantBoth = L('visitor.memory.both', { met: 2, refused: 1, trust: 2 });
  check(
    'visitor popup (with history): shows the memory line from met 2 / refused 1 / trust 2 and keeps the same two choices',
    a1.decision && a1.decision.memory && a1.decision.memory.text === `${L('memory.label')} ${wantBoth}` && a1.decision.choices.join(',') === 'greet,turn_away',
    { memory: a1.decision && a1.decision.memory, choices: a1.decision && a1.decision.choices }
  );
  await b.shot('s63-visitor-popup-memory');
  await b.click('#modal-root [data-action="decision-later"]');
  await sleep(260);
  await b.click('[data-action="set-tab"][data-tab="warroom"]');
  await b.waitFor(`!!document.querySelector('#stage .tab.is-active [data-b="dmMemory"]')`, 5000, 'visitor card memory');
  await sleep(220);
  const a2 = await snap();
  check(
    'WAR-ROOM visitor card: same memory line, data-met 2 / data-refused 1 / data-trust 2, and the met/refused/trust maps are unchanged',
    a2.dm && a2.dm.text === `${L('memory.label')} ${wantBoth}` && a2.dm.data.kind === 'visitor' && a2.dm.data.met === '2' && a2.dm.data.refused === '1' && a2.dm.data.trust === '2' && a2.save.met.mae === 2 && a2.save.refused.mae === 1 && a2.save.trust.mae === 2,
    { dm: a2.dm, save: { met: a2.save.met, refused: a2.save.refused, trust: a2.save.trust } }
  );
  await b.shot('s63-visitor-card-memory');

  // ── B. first-time visitor (tao, no history) → no memory line anywhere ──────────────────────
  await stage(`${baseMutator(2 * 1440 + 600)} ${visitorEvent(2 * 1440 + 600, 'tao')}`);
  await b.waitFor(`!!document.querySelector('#modal-root .decision-modal')`, 6000, 'first visitor popup');
  await sleep(240);
  const b1 = await snap();
  await b.click('#modal-root [data-action="decision-later"]');
  await sleep(260);
  await b.click('[data-action="set-tab"][data-tab="warroom"]');
  await sleep(320);
  const b2 = await snap();
  check(
    'first-time visitor: no memory line in the popup and none on the WAR-ROOM card (only real history shows it)',
    b1.decision && b1.decision.memory === null && b1.decision.choices.join(',') === 'greet,turn_away' && b2.dm === null,
    { popupMem: b1.decision && b1.decision.memory, cardMem: b2.dm }
  );

  // ── C. knock with 2 earlier knocks (1 answered, 1 not answered) → popup shows both-line ────
  await stage(`${baseMutator(2 * 1440 + 60)} s.home.log = [{ kind: 'knock', choice: 'talk', timeout: false, variant: 'stranger', outcome: 'talk_gift', effects: [] }, { kind: 'knock', choice: 'ignore', timeout: true, variant: 'thief', outcome: 'missed', effects: [] }, { kind: 'leak', choice: 'patch', timeout: false, effects: [] }]; ${knockEvent(2 * 1440 + 60)}`);
  await b.waitFor(`!!document.querySelector('#modal-root .knock-modal')`, 6000, 'knock popup');
  await sleep(240);
  const c1 = await snap();
  const wantKnock = L('home.knock.memory.both', { n: 2, a: 1, i: 1 });
  check(
    'knock popup (2 earlier knocks: 1 answered, 1 not): shows the both-line, keeps open/talk/ignore, and never names the hidden variant',
    c1.knock && c1.knock.memory && c1.knock.memory.text === `${L('memory.label')} ${wantKnock}` && c1.knock.memory.data.n === '2' && c1.knock.memory.data.a === '1' && c1.knock.memory.data.i === '1' && c1.knock.choices.join(',') === 'open,talk,ignore' && !/neighbor|stranger|thief|เพื่อนบ้าน|คนแปลกหน้า|ขโมย/i.test(c1.knock.memory.text),
    { memory: c1.knock && c1.knock.memory, choices: c1.knock && c1.knock.choices }
  );
  await b.shot('s63-knock-popup-memory');
  await b.click('#modal-root [data-action="knock-later"]');
  await sleep(240);
  await b.click('[data-action="set-tab"][data-tab="warroom"]');
  await sleep(360);
  const c2 = await snap();
  check(
    'WAR-ROOM knock card: same memory line, answered vs not answered, and the knock log is unchanged',
    c2.dm && c2.dm.text === `${L('memory.label')} ${wantKnock}` && c2.dm.data.kind === 'knock' && c2.dm.data.n === '2' && c2.dm.data.a === '1' && c2.dm.data.i === '1' && c2.save.homeLog === 3,
    { dm: c2.dm, homeLog: c2.save.homeLog }
  );

  // ── D. first knock (empty log) → no memory line ─────────────────────────────────────────────
  await stage(`${baseMutator(2 * 1440 + 60)} ${knockEvent(2 * 1440 + 60)}`);
  await b.waitFor(`!!document.querySelector('#modal-root .knock-modal')`, 6000, 'first knock popup');
  await sleep(240);
  const d1 = await snap();
  check(
    'first knock: no memory line in the popup, choices still open/talk/ignore',
    d1.knock && d1.knock.memory === null && d1.knock.choices.join(',') === 'open,talk,ignore',
    { memory: d1.knock && d1.knock.memory, choices: d1.knock && d1.knock.choices }
  );
  await b.click('#modal-root [data-action="knock-later"]');
  await sleep(240);
  await b.click('[data-action="set-tab"][data-tab="warroom"]');
  await sleep(360);
  const d2 = await snap();
  check('first knock: no memory line on the WAR-ROOM knock card either', d2.dm === null, { dm: d2.dm });

  const fin = await snap();
  check(
    'S63 adds no save field: top-level save keys match the fresh run and SAVE_VERSION stays 1',
    fin.save && fin.save.v === 1 && JSON.stringify(fin.save.keys) === JSON.stringify(fresh.save.keys),
    { v: fin.save && fin.save.v, sameKeys: fin.save && JSON.stringify(fin.save.keys) === JSON.stringify(fresh.save.keys) }
  );
  const appErrors = b.errors.filter((e) => !/favicon\.ico/.test(String(e)));
  check('no console errors / uncaught exceptions during the whole S63 run', appErrors.length === 0, JSON.stringify(appErrors.slice(0, 6)));
  check('screenshots written: .qa/s63-visitor-popup-memory.png, .qa/s63-visitor-card-memory.png, .qa/s63-knock-popup-memory.png', existsSync(resolve(ROOT, '.qa', 's63-visitor-popup-memory.png')) && existsSync(resolve(ROOT, '.qa', 's63-visitor-card-memory.png')) && existsSync(resolve(ROOT, '.qa', 's63-knock-popup-memory.png')));
} catch (err) {
  console.error('S63 memory QA crashed:', err && err.stack ? err.stack : err);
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
console.log(`\nqa:memory: ${results.length - failed.length}/${results.length} passed`);
if (failed.length) {
  console.log('FAILED:');
  for (const f of failed) console.log(` - ${f.name}`);
  process.exitCode = 1;
}
