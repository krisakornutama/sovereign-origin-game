// scripts/qa/run-s71b.mjs — S71b browser QA: timing reasons on the visitor card, the knock card
// and the CAM ticker (read-only views over the existing schedule timing fields).
// Checks: late visitor card (heavy rain +45, persona habit +35, usual 12:37); persona-only card
// (-10); late knock card (heavy rain +45, usual 01:10); ticker note on a rain-delayed visitor;
// ticker cancelled row (storm, seed 4); standby note for a storm-cancelled knock (seed 8);
// no save field added (SAVE_VERSION 1); no console errors. Screenshots .qa/s71b-*.png.
// Self-contained: dev server (QA_PORT 5215) + Edge/CDP (9415).
import { spawn } from 'node:child_process';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, sleep } from './cdp.mjs';
import { setLang } from '../../src/i18n.js';
import { visitorSchedule } from '../../src/visitors.js';
import { homeSchedule } from '../../src/homeEvents.js';

const ROOT = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const PORT = Number(process.env.QA_PORT || 5215);
const CDP_PORT = Number(process.env.QA_CDP_PORT || 9415);
const BASE = `http://127.0.0.1:${PORT}/`;
const SAVE_KEY = 'sovereign-origin-os.save.v1';
const PREFS_KEY = 'sovereign-origin-os.prefs.v1';
const QUERY = '?incident=0&title=0&tutorial=0';
const results = [];
function check(name, cond, detail = '') {
  results.push({ name, ok: !!cond, detail });
  const text = detail ? JSON.stringify(detail).replace(/\s+/g, ' ') : '';
  console.log(`${cond ? 'ok  ' : 'FAIL'} ${name}${text ? ` — ${text.slice(0, 360)}` : ''}`);
}

setLang('th');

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

  b = await launch({ port: CDP_PORT, profile: 'profile-s71b' });
  try {
    await b.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
  } catch {
    /* ignore */
  }
  await b.viewport(1440, 900);

  const saveExpr = `(() => { try { return JSON.parse(localStorage.getItem(${JSON.stringify(SAVE_KEY)}) || 'null'); } catch { return null; } })()`;
  const getSave = () => b.eval(saveExpr);
  const boot = async (label) => {
    await b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 20000, 'boot ' + label);
    await sleep(350);
  };
  async function withSave(mutator) {
    const save = await getSave();
    if (!save) throw new Error('no save to mutate');
    const next = mutator(JSON.parse(JSON.stringify(save)));
    await b.goto(BASE.replace(/\?.*$/, '') + 'manifest.webmanifest');
    await b.eval(`(() => { try {
      localStorage.setItem(${JSON.stringify(SAVE_KEY)}, ${JSON.stringify(JSON.stringify(next))});
      const cur = JSON.parse(localStorage.getItem(${JSON.stringify(PREFS_KEY)}) || '{}') || {};
      cur.version = 1;
      cur.reduceMotion = true;
      localStorage.setItem(${JSON.stringify(PREFS_KEY)}, JSON.stringify(cur));
    } catch {} return true; })()`);
    await b.goto(BASE + QUERY);
    await boot('reload');
    return next;
  }
  async function openTab(tab) {
    await b.click(`[data-action="set-tab"][data-tab="${tab}"]`);
    await b.waitFor(`!!document.querySelector('#stage .tab.is-active[data-tab="${tab}"]')`, 6000, 'tab ' + tab);
    await sleep(320);
  }
  const reset = (s, ws, clock) => {
    s.status = 'playing';
    s.defeatReason = '';
    s.clockMin = clock;
    s.meta.worldSeed = ws;
    s.settings.speed = 0;
    s.settings.lang = 'th';
    if (s.crisis) { s.crisis.active = null; if (s.crisis.queue) s.crisis.queue = []; }
    s.energy.inverter.blackout = false;
    s.weather.current = 'SUNNY';
    s.home.event = null;
    if (s.outpost) s.outpost.event = null;
    return s;
  };
  const visitorEvent = (ws, day, startMin, clock) => {
    const row = visitorSchedule(ws, day).find((r) => r.startMin === startMin);
    if (!row) throw new Error(`no visitor row ${ws}/${day}/${startMin}`);
    return {
      id: row.id,
      visitorId: row.visitorId,
      trait: row.trait,
      intent: row.intent,
      rare: !!row.rare,
      day,
      startClock: clock,
      deadlineClock: clock + 60,
      startMin: row.startMin,
      endMin: row.endMin,
      durMin: row.durMin,
      clues: (row.clues || []).map((c) => ({ id: c.id, at: c.at })),
      viewed: false,
      return: false,
      stage: 0,
    };
  };
  const knockEvent = (ws, day, startMin, clock) => {
    const row = homeSchedule(ws, day).find((r) => r.kind === 'knock' && r.startMin === startMin);
    if (!row) throw new Error(`no knock row ${ws}/${day}/${startMin}`);
    return {
      id: row.id,
      kind: 'knock',
      variant: row.variant || 'stranger',
      day,
      startClock: clock,
      deadlineClock: clock + 30,
      step: 'decide',
      task: null,
      nextStep: null,
      stepDoneClock: 0,
      valveClosed: false,
      pumpPrevOn: false,
      leakL: 0,
      accFx: [],
      choicesUsed: 0,
    };
  };

  // ── fresh boot ───────────────────────────────────────────────────────────────
  await b.goto(BASE + QUERY);
  await boot('first');
  await b.eval(`(() => { try { localStorage.clear(); sessionStorage.clear(); } catch {} return true; })()`);
  await b.goto(BASE + QUERY);
  await boot('fresh');
  await b.click('[data-action="set-speed"][data-speed="0"]');
  await sleep(300);

  // ── A. late visitor card: heavy rain +45, persona +35, usual 12:37 ───────────
  {
    const clock = 2 * 1440 + 837; // day 3 13:57
    await withSave((s) => {
      reset(s, 1, clock);
      s.visitors.event = visitorEvent(1, 3, 837, clock);
      return s;
    });
    await openTab('warroom');
    const a = await b.eval(`(() => {
      const el = document.querySelector('[data-b="visitorTiming"]');
      return el ? { delay: el.dataset.delay, persona: el.dataset.persona, base: el.dataset.base, text: el.textContent.replace(/\\s+/g, ' ').trim() } : null;
    })()`);
    check('A. visitor card shows timing: late because heavy rain +45 min, personal habit +35 min, usual 12:37',
      !!a && a.delay === '45' && a.persona === '35' && a.base === '757' && /\+45/.test(a.text) && /\+35/.test(a.text) && /12:37/.test(a.text) && !/ไม่ระบุ|undefined|NaN/.test(a.text),
      a);
    await b.shot('s71b-visitor-late');
  }

  // ── B. persona-only visitor card: −10 min, no rain ───────────────────────────
  {
    const clock = 741; // day 1 12:21
    await withSave((s) => {
      reset(s, 1, clock);
      s.visitors.event = visitorEvent(1, 1, 741, clock);
      return s;
    });
    await openTab('warroom');
    const a = await b.eval(`(() => {
      const el = document.querySelector('[data-b="visitorTiming"]');
      return el ? { delay: el.dataset.delay, persona: el.dataset.persona, base: el.dataset.base, text: el.textContent.replace(/\\s+/g, ' ').trim() } : null;
    })()`);
    check('B. visitor card shows a persona-only shift (−10 min, usual 12:31) with no rain line',
      !!a && a.delay === '0' && a.persona === '-10' && a.base === '751' && /-10/.test(a.text) && /12:31/.test(a.text) && !/ฝน/.test(a.text),
      a);
  }

  // ── C. late knock card: heavy rain +45, usual 01:10 ──────────────────────────
  {
    const clock = 4 * 1440 + 115; // day 5 01:55
    await withSave((s) => {
      reset(s, 1, clock);
      s.home.event = knockEvent(1, 5, 115, clock);
      return s;
    });
    await openTab('warroom');
    const a = await b.eval(`(() => {
      const el = document.querySelector('[data-b="knockTiming"]');
      return el ? { delay: el.dataset.delay, base: el.dataset.base, text: el.textContent.replace(/\\s+/g, ' ').trim() } : null;
    })()`);
    check('C. knock card shows timing: late because heavy rain +45 min, usual 01:10',
      !!a && a.delay === '45' && a.base === '70' && /\+45/.test(a.text) && /01:10/.test(a.text) && /เคาะช้า/.test(a.text),
      a);
    await b.shot('s71b-knock-late');
  }

  // ── D. CAM ticker: rain-delayed visitor note ─────────────────────────────────
  {
    const clock = 2 * 1440 + 900; // day 3 15:00 (after the 13:57 visitor window)
    await withSave((s) => {
      reset(s, 1, clock);
      s.visitors.event = null;
      return s;
    });
    const a = await b.eval(`(() => {
      const row = document.querySelector('[data-b="camTicker"] .cam-tick[data-delay="45"]');
      const note = row ? row.querySelector('.cam-tick-note') : null;
      return row ? { kind: row.dataset.kind, note: note ? note.textContent.trim() : '', text: row.textContent.replace(/\\s+/g, ' ').trim() } : null;
    })()`);
    check('D. CAM ticker marks the rain-delayed visitor: "มาช้าเพราะฝน +45 น."',
      !!a && a.kind === 'visitor' && /มาช้าเพราะฝน \+45/.test(a.note) && /D3 13:57/.test(a.text),
      a);
  }

  // ── E. CAM ticker: cancelled visit row (seed 4, day 7, storm) ───────────────
  {
    const clock = 6 * 1440 + 520; // day 7 08:40 (right after the cancelled 08:16 window)
    await withSave((s) => {
      reset(s, 4, clock);
      s.visitors.event = null;
      return s;
    });
    const a = await b.eval(`(() => {
      const row = document.querySelector('[data-b="camTicker"] .cam-tick.is-cancelled');
      const note = row ? row.querySelector('.cam-tick-note') : null;
      return row ? { reason: row.dataset.cancelled, note: note ? note.textContent.trim() : '', text: row.textContent.replace(/\\s+/g, ' ').trim() } : null;
    })()`);
    check('E. CAM ticker shows the storm-cancelled visit with its reason: "ยกเลิกเพราะพายุ"',
      !!a && a.reason === 'storm' && /ยกเลิกเพราะพายุ/.test(a.note) && /D7 08:16/.test(a.text),
      a);
    await b.shot('s71b-ticker-cancelled');
  }

  // ── F. standby: storm-cancelled knock note (seed 8, day 3) ───────────────────
  {
    const clock = 3028; // day 3 02:28 (after the cancelled 02:23 knock)
    await withSave((s) => {
      reset(s, 8, clock);
      s.visitors.event = null;
      return s;
    });
    await openTab('warroom');
    const a = await b.eval(`(() => {
      const el = document.querySelector('[data-b="knockCancelled"]');
      return el ? { reason: el.dataset.reason, day: el.dataset.day, text: el.textContent.replace(/\\s+/g, ' ').trim() } : null;
    })()`);
    check('F. standby card notes the storm-cancelled knock: "คืนนี้ไม่มีคนเคาะ — พายุกลบเสียงทั้งหมด"',
      !!a && a.reason === 'storm' && a.day === '3' && /ไม่มีคนเคาะ/.test(a.text) && /พายุ/.test(a.text),
      a);
  }

  // ── G. read-only: no new save field, SAVE_VERSION 1, no page errors ──────────
  {
    const s = await getSave();
    check('G. save stays at SAVE_VERSION 1 with no S71b fields (views only)',
      !!s && s.meta && s.meta.saveVersion === 1 && !/visitorTiming|knockTiming|cancelledVisits|timingReason/.test(JSON.stringify(s)),
      { saveVersion: s && s.meta && s.meta.saveVersion });
    check('no page errors', (b.errors || []).filter((e) => !/favicon/.test(e)).length === 0, b.errors || []);
  }
} catch (err) {
  check('run completed without throwing', false, String(err && err.stack ? err.stack : err));
  console.error(err);
} finally {
  try {
    if (b && b.close) await b.close();
  } catch {
    /* ignore */
  }
  try {
    server.kill();
  } catch {
    /* ignore */
  }
}

const failed = results.filter((r) => !r.ok);
const passed = results.length - failed.length;
console.log('');
if (failed.length) {
  console.log('FAILED:');
  for (const f of failed) console.log(`  - ${f.name}`);
}
console.log(`S71b QA: ${passed}/${results.length} passed`);
process.exitCode = failed.length ? 1 : 0;
