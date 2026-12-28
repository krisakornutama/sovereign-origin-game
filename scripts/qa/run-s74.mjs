// scripts/qa/run-s74.mjs — S74 browser QA: visible consequences (read-only views over the save).
// Checks: FARM cold card renders the pantry ledger (6 items, kcal sums to the real stock, fresh
// items lose kcal/day when spoiling); hot freezer = MELTING status on FARM + COMMAND freezer KPI,
// temperature graph painted from the real history with the melting marker; WAR-ROOM home card
// shows repair progress + elapsed/total/remaining minutes while a task runs; LIFE operator card
// shows the stress signal when stress is high; victory modal shows a deterministic epilogue
// variant picked from the real run stats (two seeds pick different lines); no save field added,
// SAVE_VERSION 1; screenshots .qa/s74-*.png; no console errors.
// Self-contained: dev server (QA_PORT 5214) + Edge/CDP (9414).
import { spawn } from 'node:child_process';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, sleep } from './cdp.mjs';
import { setLang, tIn } from '../../src/i18n.js';
import { epiloguePick } from '../../src/outcomes.js';

const ROOT = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const PORT = Number(process.env.QA_PORT || 5214);
const CDP_PORT = Number(process.env.QA_CDP_PORT || 9414);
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
const DAY10 = 9 * 1440 + 720; // Day 10, 12:00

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

  b = await launch({ port: CDP_PORT, profile: 'profile-s74' });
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
  const stage = (mut) => (s) => {
    s.status = 'playing';
    s.defeatReason = '';
    s.clockMin = DAY10;
    s.settings.speed = 0;
    s.settings.lang = 'th';
    if (s.crisis) { s.crisis.active = null; if (s.crisis.queue) s.crisis.queue = []; }
    s.energy.inverter.blackout = false;
    s.weather.current = 'SUNNY';
    s.home.event = null;
    s.freezer.spoilC = 8;
    s.freezer.criticalC = 12;
    mut(s);
    return s;
  };

  // ── fresh boot ───────────────────────────────────────────────────────────────
  await b.goto(BASE + QUERY);
  await boot('first');
  await b.eval(`(() => { try { localStorage.clear(); sessionStorage.clear(); } catch {} return true; })()`);
  await b.goto(BASE + QUERY);
  await boot('fresh');
  await b.click('[data-action="set-speed"][data-speed="0"]');
  await sleep(300);

  // ── A. cool day: pantry ledger from the real stock ───────────────────────────
  {
    const next = await withSave(
      stage((s) => {
        s.clockMin = DAY10;
        s.freezer.tempC = 4;
        s.food.kcalDry = 66000;
        s.food.kcalFresh = 26400;
        s.food.spoilageRate = 0;
      })
    );
    await openTab('farm');
    const a = await b.eval(`(() => {
      const rows = Array.from(document.querySelectorAll('.pantry-row')).map((el) => ({
        id: el.dataset.pantryItem, kind: el.dataset.kind, status: el.dataset.status, kcal: Number(el.dataset.kcal), loss: Number(el.dataset.loss),
        text: el.textContent.replace(/\\s+/g, ' ').trim(),
      }));
      const p = document.querySelector('[data-b="pantry"]');
      const st = document.querySelector('[data-b="coldStatus"]');
      return { rows, items: p && p.dataset.items, melting: p && p.dataset.melting, statusText: st && st.textContent, statusMelting: st && st.dataset.melting };
    })()`);
    const sum = a.rows.reduce((x, r) => x + r.kcal, 0);
    const want = next.food.kcalDry + next.food.kcalFresh;
    check('A. FARM cold card renders the pantry ledger: 6 items, kcal sums to kcalDry + kcalFresh, cool freezer = fresh/dry, no loss/day',
      a.rows.length === 6 && a.items === '6' && Math.abs(sum - want) <= 6 && a.rows.every((r) => (r.kind === 'dry' ? r.status === 'dry' : r.status === 'fresh') && r.loss === 0) && a.melting === '0' && a.statusMelting === '0',
      { n: a.rows.length, sum, want, first: a.rows[0], last: a.rows[5] });
    await b.shot('s74-farm-pantry-cool');
  }

  // ── B. melting freezer: item conditions, loss/day, MELTING chip, chart, COMMAND KPI ──
  {
    await withSave(
      stage((s) => {
        s.clockMin = DAY10;
        s.freezer.tempC = 9.6;
        s.food.kcalDry = 50000;
        s.food.kcalFresh = 20000;
        s.food.spoilageRate = 0.12;
        const hist = [];
        for (let i = 0; i < 24; i++) hist.push({ t: s.clockMin - (23 - i) * 30, solarW: 0, loadW: 120, soc: 60, freezerC: 5 + i * 0.2 });
        s.energy.history = hist;
      })
    );
    await openTab('farm');
    const fv = await b.eval(`(() => {
      const rows = Array.from(document.querySelectorAll('.pantry-row')).map((el) => ({
        id: el.dataset.pantryItem, kind: el.dataset.kind, status: el.dataset.status, loss: Number(el.dataset.loss), text: el.textContent.replace(/\\s+/g, ' ').trim(),
      }));
      const melt = document.querySelector('[data-b="coldMelt"]');
      const st = document.querySelector('[data-b="coldStatus"]');
      const c = document.querySelector('[data-b="coldChart"]');
      let painted = 0;
      if (c && c.width > 0) {
        const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
        for (let i = 3; i < d.length; i += 4) if (d[i] > 0) painted++;
      }
      return {
        rows,
        meltHidden: melt ? melt.classList.contains('hidden') : true,
        meltText: melt ? melt.textContent.trim() : '',
        statusText: st ? st.textContent.trim() : '',
        statusMelting: st ? st.dataset.melting : '',
        statusTone: st ? st.dataset.tone : '',
        chart: c ? { w: c.width, h: c.height, samples: c.dataset.freezerSamples, melting: c.dataset.freezerMelting, painted } : null,
      };
    })()`);
    const fresh = fv.rows.filter((r) => r.kind === 'fresh');
    check('B1. hot freezer (9.6°C): fresh items show status spoiling with real loss/day (kcal × 12 %), dry items stay dry',
      fresh.length === 3 && fresh.every((r) => r.status === 'spoiling' && r.loss === Math.round(fv.rows.find((x) => x.id === r.id).loss) && r.loss > 0) &&
        fv.rows.filter((r) => r.kind === 'dry').every((r) => r.status === 'dry' && r.loss === 0) &&
        fresh[0].loss === Math.round(20000 * 0.35 * 0.12),
      fresh);
    check('B2. FARM card shows the MELTING chip + status กำลังละลาย and the dataset flags',
      !fv.meltHidden && fv.meltText === tIn('th', 'farm.cold.meltingChip') && fv.statusText === tIn('th', 'farm.cold.melting') && fv.statusMelting === '1' && fv.statusTone === 'warn',
      { meltText: fv.meltText, statusText: fv.statusText, tone: fv.statusTone });
    check('B3. freezer temperature graph is painted from the real history (24 samples, melting marker 1, pixels > 0)',
      fv.chart && fv.chart.w > 0 && fv.chart.samples === '24' && fv.chart.melting === '1' && fv.chart.painted > 500,
      fv.chart);
    await b.shot('s74-farm-melting');
    await openTab('command');
    const kpi = await b.eval(`(() => {
      const k = document.querySelector('[data-b="kpiFreezer"]');
      const s = document.querySelector('[data-b="kpiFreezerSub"]');
      return { melting: k && k.dataset.melting, tone: k && k.dataset.tone, sub: s ? s.textContent.trim() : '' };
    })()`);
    check('B4. COMMAND freezer KPI shows กำลังละลาย + dataset melting=1 / tone=warn',
      kpi.melting === '1' && kpi.tone === 'warn' && kpi.sub.includes(tIn('th', 'farm.cold.melting')),
      kpi);
  }

  // ── C. leak repair progress in the WAR-ROOM home card ────────────────────────
  {
    const mkLeak = (elapsed) => (s) => {
      s.clockMin = DAY10;
      s.home.event = {
        id: 'leak:10:700', kind: 'leak', variant: 'pipe', day: 10,
        startClock: DAY10 - 25, deadlineClock: DAY10 + 395, step: 'working', task: 'patch', nextStep: 'test',
        stepDoneClock: DAY10 + (20 - elapsed), risky: null, valveClosed: true, pumpPrevOn: false, leakL: 0, accFx: [], choicesUsed: 3,
      };
    };
    await withSave(stage(mkLeak(8)));
    await openTab('warroom');
    const c1 = await b.eval(`(() => {
      const w = document.querySelector('[data-b="homeWork"]');
      const p = document.querySelector('[data-b="homeProgress"]');
      const bar = p ? p.querySelector('.bar-fill') : null;
      return {
        task: w && w.dataset.task, pct: w && Number(w.dataset.pct), elapsed: w && Number(w.dataset.elapsed), total: w && Number(w.dataset.total), remain: w && Number(w.dataset.remain),
        text: w ? w.textContent.replace(/\\s+/g, ' ').trim() : '',
        barPct: p ? Number(p.getAttribute('aria-valuenow')) : null, barW: bar ? bar.style.width : '',
      };
    })()`);
    check('C1. WAR-ROOM repair card: progress bar + elapsed/total/remaining minutes for the running patch task',
      c1.task === 'patch' && c1.total === 20 && c1.elapsed === 8 && c1.remain === 12 && c1.pct === 40 && c1.barPct === 40 && c1.barW === '40%' && c1.text.includes('8/20') && c1.text.includes('12'),
      c1);
    await b.shot('s74-warroom-repair-progress');
    await withSave(stage(mkLeak(18)));
    await openTab('warroom');
    const c2 = await b.eval(`(() => {
      const w = document.querySelector('[data-b="homeWork"]');
      const p = document.querySelector('[data-b="homeProgress"]');
      const bar = p ? p.querySelector('.bar-fill') : null;
      return { pct: w && Number(w.dataset.pct), barPct: p ? Number(p.getAttribute('aria-valuenow')) : null, barW: bar ? bar.style.width : '', elapsed: w && Number(w.dataset.elapsed), remain: w && Number(w.dataset.remain) };
    })()`);
    check('C2. progress grows with elapsed time (18/20 → 90 %, 2 min left)',
      c2.pct === 90 && c2.barPct === 90 && c2.barW === '90%' && c2.elapsed === 18 && c2.remain === 2,
      c2);
  }

  // ── D. operator stress signal on the LIFE card ───────────────────────────────
  {
    const mkStress = (stress) => (s) => {
      s.operator.stress = stress;
      s.operator.sleepDebtH = 1;
    };
    await withSave(stage(mkStress(25)));
    await openTab('life');
    const d0 = await b.eval(`(() => {
      const el = document.querySelector('[data-b="stressSignal"]');
      return { hidden: el ? el.classList.contains('hidden') : null, level: el ? el.dataset.level : '', text: el ? el.textContent.trim() : '' };
    })()`);
    await withSave(stage(mkStress(58)));
    await openTab('life');
    const d1 = await b.eval(`(() => {
      const el = document.querySelector('[data-b="stressSignal"]');
      return { hidden: el ? el.classList.contains('hidden') : null, level: el ? el.dataset.level : '', text: el ? el.textContent.trim() : '', cls: el ? el.className : '' };
    })()`);
    await withSave(stage(mkStress(84)));
    await openTab('life');
    const d2 = await b.eval(`(() => {
      const el = document.querySelector('[data-b="stressSignal"]');
      return { hidden: el ? el.classList.contains('hidden') : null, level: el ? el.dataset.level : '', text: el ? el.textContent.trim() : '', cls: el ? el.className : '' };
    })()`);
    check('D1. stress 25 → no signal; 58 → warn chip; 84 → high chip with the stress value + consequence',
      d0.hidden === true && d1.hidden === false && d1.level === 'warn' && d1.text.includes('58') && d2.hidden === false && d2.level === 'high' && d2.text.includes('84') && d2.text === tIn('th', 'life.stressSignal.high', { n: 84, h: '1.0' }) && /is-crimson/.test(d2.cls),
      { d0, d1, d2 });
    await b.shot('s74-life-stress-signal');
  }

  // ── E. victory epilogue variants from real run stats ─────────────────────────
  {
    const victory = (ws, h) => stage((s) => {
      s.meta.worldSeed = ws;
      s.status = 'victory';
      s.endless = false;
      s.clockMin = 89 * 1440 + 600; // Day 90
      s.stats.harvests = h;
      s.stats.spoiledKcal = 4000;
      s.food.kcalDry = 60000;
      s.food.kcalFresh = 20000;
      s.operator.stress = 28;
      s.operator.hp = 86;
      s.home.stats.knock = 6;
      s.home.log = [{ kind: 'knock', choice: 'open' }, { kind: 'knock', choice: 'talk' }, { kind: 'knock', choice: 'ignore' }];
      s.visitors.stats.visits = 20;
      s.visitors.stats.gifts = 8;
      s.stats.alertsSent = 40;
      s.stats.ruleFires = 6;
      s.food.dailyBurnKcal = 2400;
      s.food.spoilageRate = 0;
    });
    // find two world seeds that pick different variants for the same stats
    const statState = { meta: { worldSeed: 1 }, clockMin: 89 * 1440 + 600, stats: { harvests: 14, spoiledKcal: 4000, alertsSent: 40, ruleFires: 6 }, food: { kcalDry: 60000, kcalFresh: 20000, dailyBurnKcal: 2400, spoilageRate: 0 }, home: { stats: { knock: 6 }, log: [{ kind: 'knock', choice: 'open' }, { kind: 'knock', choice: 'talk' }, { kind: 'knock', choice: 'ignore' }] }, visitors: { stats: { visits: 20, gifts: 8 } }, operator: { stress: 28, hp: 86 } };
    const seen = new Map();
    for (let w = 1; w < 400 && seen.size < 2; w++) {
      const p = epiloguePick({ ...statState, meta: { worldSeed: w } });
      if (!seen.has(p.id)) seen.set(p.id, w);
    }
    const picks = [...seen.entries()];
    check('E0. epiloguePick finds two different variants for the same run stats across world seeds', picks.length >= 2, picks);
    const readModal = () => b.eval(`(() => {
      const root = document.getElementById('modal-root');
      const m = root ? root.querySelector('.modal') : null;
      const d = m ? m.querySelector('.modal-desc') : null;
      return { open: !!m, text: d ? d.textContent.trim() : '' };
    })()`);
    const runA = picks[0];
    const nextA = await withSave(victory(runA[1], 14));
    await sleep(500);
    const m1 = await readModal();
    const expA = epiloguePick({ ...nextA, meta: { ...nextA.meta, worldSeed: runA[1] } });
    const lineA = tIn('th', expA.key, expA.params);
    check('E1. victory modal shows the epilogue variant picked from the real stats (line text + params match)',
      m1.open && m1.text.includes(lineA) && expA.params.h === 14 && expA.params.k === 6 && expA.id === runA[0],
      { id: expA.id, line: lineA.slice(0, 90), modal: m1.text.slice(-120) });
    await b.shot('s74-victory-epilogue');
    const runB = picks[1];
    const nextB = await withSave(victory(runB[1], 14));
    await sleep(500);
    const m2 = await readModal();
    const expB = epiloguePick({ ...nextB, meta: { ...nextB.meta, worldSeed: runB[1] } });
    const lineB = tIn('th', expB.key, expB.params);
    check('E2. a different run picks a different epilogue line (two variants shown, both deterministic)',
      m2.open && m2.text.includes(lineB) && expB.id === runB[0] && expB.id !== expA.id && lineA !== lineB,
      { a: expA.id, b: expB.id });
  }

  // ── F. read-only: no new save field, SAVE_VERSION 1 ──────────────────────────
  {
    const s = await getSave();
    check('F. save stays at SAVE_VERSION 1 with no S74 fields (views only)', !!s && s.meta && s.meta.saveVersion === 1 && !/pantry|outcomes|melting|epiloguePick/.test(JSON.stringify(s)), { saveVersion: s && s.meta && s.meta.saveVersion });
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
console.log(`S74 QA: ${passed}/${results.length} passed`);
process.exitCode = failed.length ? 1 : 0;
