// scripts/qa/run-day90.mjs — S28 browser QA: Day-90 result when the run survives 90 days but
// does not meet every victory criterion (the "played 90 days and nothing happened" bug).
// Drives the real app in headless Edge at 1440×900 with seeded saves:
//   1. legacy save already on Day 91 (no day90Seen) + runway < 30 → Day-90 notice opens once,
//      names the RUNWAY gap, freezes time, KEEP PLAYING closes it, state.day90Seen saves, time
//      resumes, reload does not re-open it;
//   2. fixing runway + healthy containers after the notice → normal victory modal fires;
//   3. crossing Day 90 with DB DOWN → notice names "DB DOWN", then fixing DB → victory fires.
// Self-contained: starts its own dev server (QA_PORT default 5193) and Edge/CDP (9400).
import { spawn } from 'node:child_process';
import { rmSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, sleep } from './cdp.mjs';
import { setLang, t } from '../../src/i18n.js';

const ROOT = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const PORT = Number(process.env.QA_PORT || 5193);
const CDP_PORT = Number(process.env.QA_CDP_PORT || 9400);
const BASE = `http://127.0.0.1:${PORT}/`;
const APP = BASE + '?incident=0&title=0';
const SAVE_KEY = 'sovereign-origin-os.save.v1';
const results = [];
function check(name, cond, detail = '') {
  results.push({ name, ok: !!cond, detail });
  const text = detail ? JSON.stringify(detail).replace(/\s+/g, ' ') : '';
  console.log(`${cond ? 'ok  ' : 'FAIL'} ${name}${text ? ` — ${text.slice(0, 320)}` : ''}`);
}
setLang('th');
const L = (k, p) => t(k, p);

const server = spawn(process.execPath, ['scripts/serve.mjs'], {
  cwd: ROOT,
  env: { ...process.env, PORT: String(PORT), HOST: '127.0.0.1' },
  stdio: 'ignore',
});
let b = null;
try {
  let up = false;
  for (let i = 0; i < 60 && !up; i++) {
    try { up = (await fetch(BASE + 'index.html')).ok; } catch { /* not up yet */ }
    if (!up) await sleep(100);
  }
  if (!up) throw new Error('dev server did not start');
  check('dev server starts', up, BASE);

  b = await launch({ port: CDP_PORT, profile: 'profile-day90' });
  await b.viewport(1440, 900);

  const readSave = () => b.eval(`(() => { try { return JSON.parse(localStorage.getItem(${JSON.stringify(SAVE_KEY)}) || 'null'); } catch { return null; } })()`);
  const boot = async (tag) => {
    await b.goto(APP);
    await b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 20000, 'boot ' + tag);
    await sleep(350);
  };
  const seedSave = async (mutate) => {
    const base = await readSave();
    const next = mutate(JSON.parse(JSON.stringify(base)));
    await b.goto(BASE + 'manifest.webmanifest');
    await b.eval(`(() => { localStorage.setItem(${JSON.stringify(SAVE_KEY)}, ${JSON.stringify(JSON.stringify(next))}); return true; })()`);
    await boot('seeded');
    return next;
  };
  const modalInfo = () => b.eval(`(() => {
    const m = document.querySelector('#modal-root .modal, .modal');
    if (!m) return null;
    const r = m.getBoundingClientRect();
    return {
      cls: m.className,
      kicker: m.querySelector('.modal-kicker')?.textContent || '',
      title: m.querySelector('.modal-title')?.textContent || '',
      desc: m.querySelector('.modal-desc')?.textContent || '',
      stats: [...m.querySelectorAll('.modal-stat')].map((s) => (s.textContent || '').replace(/\\s+/g, ' ').trim()),
      actions: [...m.querySelectorAll('.modal-actions [data-action]')].map((x) => ({ action: x.dataset.action, label: (x.textContent || '').trim(), kind: x.className })),
      inView: r.top >= 0 && r.bottom <= innerHeight + 1 && r.left >= 0 && r.right <= innerWidth + 1,
    };
  })()`);
  const modalGone = () => b.waitFor(`!document.querySelector('.modal')`, 5000, 'modal closed');
  // In-memory game time from the top-bar HUD (DAY 91 · 00:57) → total game minutes.
  const hudMins = () => b.eval(`(() => {
    const d = (document.querySelector('[data-b="day"]')?.textContent || '').match(/\\d+/);
    const hm = (document.querySelector('[data-b="hm"]')?.textContent || '').match(/(\\d+):(\\d+)/);
    return d && hm ? (Number(d[0]) - 1) * 1440 + Number(hm[1]) * 60 + Number(hm[2]) : null;
  })()`);
  const day90TitleShowing = (title) => b.eval(`document.querySelector('.modal .modal-title')?.textContent === ${JSON.stringify(title)}`);
  const waitSaveStatus = (status) => b.waitFor(`(() => { try { const s = JSON.parse(localStorage.getItem(${JSON.stringify(SAVE_KEY)}) || 'null'); return !!(s && s.status === ${JSON.stringify(status)}); } catch { return false; } })()`, 14000, 'save status ' + status);
  // A seeded Day-91 save can land on a minute where another game layer auto-opens at boot (CAM
  // intruder popup, knock, decision). Dismiss such layers so the next minute can be stepped and
  // the victory check can run — those layers are unrelated to the Day-90 result being tested.
  const settleUntilVictory = async () => {
    const sel = '#modal-root [data-action="intruder-ok"], #modal-root [data-action="knock-later"], #modal-root [data-action="decision-later"], #modal-root [data-action="close-modal"]';
    for (let i = 0; i < 24; i++) {
      const st = await b.eval(`(() => {
        if (document.querySelector('.modal.is-victory')) return 'victory';
        const btn = document.querySelector(${JSON.stringify(sel)});
        return btn ? 'dismiss' : 'none';
      })()`);
      if (st === 'victory') return true;
      if (st === 'dismiss') {
        await b.click(sel);
        await sleep(400);
      } else {
        await sleep(250);
      }
    }
    return false;
  };

  // ── baseline save from a real fresh boot ─────────────────────────────────────────────────
  await boot('fresh');
  await b.click('[data-action="toggle-mute"]');
  const base = await b.waitFor(`(() => { try { const s = JSON.parse(localStorage.getItem(${JSON.stringify(SAVE_KEY)}) || 'null'); return s && s.food ? s : null; } catch { return null; } })()`, 12000, 'baseline save');
  const burn = base.food.dailyBurnKcal;
  const THRESHOLD = 90 * 1440;
  check('baseline: fresh boot writes a save with monthly food burn and no day90Seen flag needed for old saves', !!base && burn > 0 && base.clockMin < 1440, { clockMin: base.clockMin, dailyBurnKcal: burn });

  // ── 1. legacy save already on Day 91 with low runway ─────────────────────────────────────
  const seededA = await seedSave((s) => {
    delete s.day90Seen; // legacy save created before S28
    s.clockMin = THRESHOLD + 30; // Day 91 00:30
    s.status = 'playing';
    s.endless = false;
    s.settings.muted = false;
    s.settings.speed = 4;
    s.food.kcalDry = Math.round(burn * 8); // ~8 days runway (< 30)
    s.food.kcalFresh = 0;
    s.food.spoilageRate = 0;
    s.operator.hp = 80;
    s.operator.stress = 20;
    for (const k of Object.keys(s.ops.containers)) s.ops.containers[k].status = k === 'VISION' ? 'ACTIVE' : 'OK';
    return s;
  });
  await b.waitFor(`!!document.querySelector('.modal')`, 8000, 'day90 modal');
  await sleep(300);
  const mA = await modalInfo();
  const expectA = {
    kicker: L('modal.day90.kicker'),
    title: L('modal.day90.title'),
    keep: L('modal.btn.keepPlaying'),
    newGame: L('modal.btn.newGame'),
  };
  check('Day 91 legacy save with RUNWAY 8d: Day-90 notice opens (warn tone, TH labels, D90 stat, KEEP PLAYING + NEW GAME, inside viewport)',
    mA && mA.cls.includes('is-warn') && mA.kicker === expectA.kicker && mA.title === expectA.title && mA.inView &&
      mA.stats.some((s) => s.includes('D90')) && mA.stats.some((s) => s.includes('8.0d')) &&
      mA.actions.length === 2 && mA.actions[1].label === expectA.keep && mA.actions[0].label === expectA.newGame,
    { cls: mA && mA.cls, kicker: mA && mA.kicker, title: mA && mA.title, actions: mA && mA.actions, stats: mA && mA.stats });
  const expectDesc = L('modal.day90.missing.runway', { cur: '8.0', min: 30 });
  check('notice names the exact missing criterion: RUNWAY 8.0 days (needs at least 30) + hint that victory fires once fixed',
    mA && mA.desc.includes(expectDesc) && mA.desc.includes(L('modal.day90.hint')) && !mA.desc.includes('คอนเทนเนอร์ไม่ปกติ'),
    { desc: mA && mA.desc });

  // Time is frozen while the notice is open (an open modal pauses the loop).
  const hud0 = await hudMins();
  await sleep(1200);
  const hud1 = await hudMins();
  check('while the Day-90 notice is open the game time is frozen (HUD clock does not move)',
    hud0 !== null && hud0 === hud1, { hud0, hud1 });

  // KEEP PLAYING closes the notice, saves day90Seen, resumes time, and the notice does not pop back.
  await b.click('.modal [data-action="close-modal"]');
  await modalGone();
  await waitSaveStatus('playing');
  const afterClose = await readSave();
  const hudAfter = await b.waitFor(`(() => {
    const d = (document.querySelector('[data-b="day"]')?.textContent || '').match(/\\d+/);
    const hm = (document.querySelector('[data-b="hm"]')?.textContent || '').match(/(\\d+):(\\d+)/);
    const m = d && hm ? (Number(d[0]) - 1) * 1440 + Number(hm[1]) * 60 + Number(hm[2]) : null;
    return m !== null && m > ${Number(hud1)} ? m : 0;
  })()`, 4000, 'time resumes');
  check('KEEP PLAYING closes the notice, saves day90Seen = true, and the game clock resumes ticking (run still below RUNWAY 30)',
    afterClose && afterClose.day90Seen === true && afterClose.status === 'playing' && (await day90TitleShowing(expectA.title)) === false && hudAfter > hud1,
    { day90Seen: afterClose && afterClose.day90Seen, status: afterClose && afterClose.status, hud1, hudAfter });

  // Reload must not reopen the notice.
  await boot('reload after keep playing');
  await sleep(1400);
  const afterReload = await b.eval(`(() => ({ day90: document.querySelector('.modal .modal-title')?.textContent === ${JSON.stringify(expectA.title)}, status: (JSON.parse(localStorage.getItem(${JSON.stringify(SAVE_KEY)}) || '{}')).status }))()`);
  check('reload after KEEP PLAYING: no Day-90 notice again, run still playing', afterReload.day90 === false && afterReload.status === 'playing', afterReload);

  // ── 2. fixing the gap after the notice → normal victory ───────────────────────────────────
  await seedSave((s) => {
    s.clockMin = Math.max(s.clockMin, THRESHOLD + 100);
    s.status = 'playing';
    s.day90Seen = true;
    s.settings.speed = 4;
    s.food.kcalDry = Math.round(burn * 40);
    s.food.kcalFresh = 0;
    s.operator.hp = 80;
    for (const k of Object.keys(s.ops.containers)) s.ops.containers[k].status = k === 'VISION' ? 'ACTIVE' : 'OK';
    return s;
  });
  const gotV = await settleUntilVictory();
  if (!gotV) await b.waitFor(`!!document.querySelector('.modal.is-victory')`, 4000, 'victory modal');
  await sleep(300);
  const mV = await modalInfo();
  await waitSaveStatus('victory');
  const saveV = await readSave();
  check('after fixing RUNWAY to 40d with healthy containers: the normal victory modal fires (OUTPOST 90 SECURED, D90, ENDLESS button) and save.status = victory',
    mV && mV.cls.includes('is-victory') && mV.title === L('modal.victory.title') && mV.stats.some((s) => s.includes('D90')) &&
      mV.actions.some((a) => a.action === 'endless') && saveV && saveV.status === 'victory',
    { title: mV && mV.title, actions: mV && mV.actions, status: saveV && saveV.status });

  // ── 3. crossing Day 90 with DB DOWN → notice names DB DOWN; fixing DB → victory ───────────
  await seedSave((s) => {
    delete s.day90Seen;
    s.clockMin = THRESHOLD - 1; // Day 90 23:59
    s.status = 'playing';
    s.endless = false;
    s.settings.speed = 4;
    s.food.kcalDry = Math.round(burn * 40);
    s.food.kcalFresh = 0;
    s.food.spoilageRate = 0;
    s.operator.hp = 80;
    s.operator.stress = 20;
    for (const k of Object.keys(s.ops.containers)) s.ops.containers[k].status = k === 'VISION' ? 'ACTIVE' : 'OK';
    s.ops.containers.DB.status = 'DOWN';
    return s;
  });
  await b.waitFor(`!!document.querySelector('.modal.is-warn')`, 8000, 'day90 modal DB DOWN');
  await sleep(300);
  const mC = await modalInfo();
  const descC = L('modal.day90.missing.containers', { list: 'DB DOWN' });
  check('crossing Day 90 with DB DOWN and RUNWAY 40d: notice opens and names only the container gap (DB DOWN)',
    mC && mC.desc.includes(descC) && !mC.desc.includes('RUNWAY ') && mC.actions.some((a) => a.action === 'close-modal'),
    { desc: mC && mC.desc });
  await b.click('.modal [data-action="close-modal"]');
  await modalGone();
  await seedSave((s) => {
    s.clockMin = Math.max(s.clockMin, THRESHOLD + 10);
    s.status = 'playing';
    s.day90Seen = true;
    s.settings.speed = 4;
    s.food.kcalDry = Math.round(burn * 40);
    s.food.kcalFresh = 0;
    s.operator.hp = 80;
    for (const k of Object.keys(s.ops.containers)) s.ops.containers[k].status = k === 'VISION' ? 'ACTIVE' : 'OK';
    return s;
  });
  const gotC = await settleUntilVictory();
  if (!gotC) await b.waitFor(`!!document.querySelector('.modal.is-victory')`, 4000, 'victory modal after DB fix');
  await waitSaveStatus('victory');
  const saveC = await readSave();
  check('after the DB container is healthy again the next tick fires the normal victory (save.status = victory)', saveC && saveC.status === 'victory', { status: saveC && saveC.status, seededA: seededA.clockMin });

  check('no console/page errors during the Day-90 QA run', b.errors.length === 0, { errors: b.errors.slice(0, 4) });
} catch (err) {
  check('QA run completed without throwing', false, String(err && err.message ? err.message : err));
} finally {
  try { if (b) await b.close(); } catch { /* ignore */ }
  try { server.kill(); } catch { /* ignore */ }
  try { rmSync(resolve(ROOT, '.qa', 'profile-day90'), { recursive: true, force: true }); } catch { /* ignore */ }
}

const failed = results.filter((r) => !r.ok);
console.log(`\nqa:day90: ${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);
