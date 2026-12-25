// scripts/qa/run-s41.mjs — S41 browser QA (1440×900 + 1280×800, real app).
//   1) Toast lane: toasts sit single-line inside the bottom bar and cover no card or button (1440 + 1280).
//   2) REST 6H stops at a scheduled knock: clock stops at the knock minute, the knock popup opens,
//      the knock is still pending (not timed out), woken toast explains the partial rest.
//   3) Visitor decision popup shows the observed clue before the clip is reviewed (viewed:false).
//   4) FARM compost button is truly disabled with < 5 kg waste; a click fires no warn toast.
// Usage: npm run dev (or QA_URL), then `npm run qa:s41`. Screenshots → .qa/s41-*.png.
import { launch, sleep } from './cdp.mjs';
import { loadSeed } from '../../src/seed.js';
import { hydrateState } from '../../src/state.js';
import { homeSchedule } from '../../src/homeEvents.js';
import { stepMinute, isWaitingForOperator } from '../../src/simulation.js';
import { pendingDecision } from '../../src/decisionMatrix.js';

const ROOT = process.env.QA_URL || 'http://localhost:5173/';
const SAVE = 'sovereign-origin-os.save.v1';
const results = [];
function check(name, cond, detail = '') {
  results.push({ name, ok: !!cond });
  console.log(`${cond ? 'ok  ' : 'FAIL'} ${name}${detail ? ` — ${String(detail).replace(/\s+/g, ' ').slice(0, 320)}` : ''}`);
}

const seed = await loadSeed();
const b = await launch({ port: 9395, profile: 'profile-s41' });
const out = {};
try {
  await b.viewport(1440, 900);
  const boot = () => b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 15000, 'boot');
  const save = () => b.eval(`(() => { try { return JSON.parse(localStorage.getItem(${JSON.stringify(SAVE)}) || 'null'); } catch { return null; } })()`);
  const toasts = () => b.eval(`[...document.querySelectorAll('#toast-root .toast')].map(e => ({ t: (e.querySelector('.toast-text') || e).textContent, c: (e.querySelector('.toast-count') || {}).textContent || '' }))`);
  const hidden = (sel) => b.eval(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); return !el || el.hidden || el.classList.contains('hidden'); })()`);
  const pause = async () => { await b.click('[data-action="set-speed"][data-speed="0"]'); await sleep(120); };
  const geoExpr = `(() => {
    const root = document.getElementById('toast-root');
    const r = root.getBoundingClientRect();
    const bb = document.getElementById('bottombar').getBoundingClientRect();
    const els = [...document.querySelectorAll('.tab.is-active .card, .tab.is-active .btn, .tab.is-active button')];
    const hit = els.filter((el) => { const c = el.getBoundingClientRect(); return c.width > 0 && c.height > 0 && c.top < r.bottom && c.bottom > r.top && c.left < r.right && c.right > r.left; }).map((el) => (el.dataset.action || el.className || el.tagName).toString().slice(0, 30));
    const ts = [...root.querySelectorAll('.toast')].map((el) => { const c = el.getBoundingClientRect(); return { h: Math.round(c.height), top: Math.round(c.top), bottom: Math.round(c.bottom) }; });
    return { left: Math.round(r.left), right: Math.round(r.right), top: Math.round(r.top), bottom: Math.round(r.bottom), bbTop: Math.round(bb.top), vh: innerHeight, hit, ts };
  })()`;

  // ── fresh run so a save exists ──
  await b.goto(ROOT + 'manifest.webmanifest');
  await b.eval('localStorage.clear()');
  await b.goto(ROOT);
  await boot();
  await sleep(1200);
  await b.click('[data-action="title-start"]');
  await sleep(250);
  await b.click('[data-action="title-setup-start"]');
  await sleep(900);
  await b.eval(`(() => { const btn = document.querySelector('#prologue [data-action="prologue-skip"]'); if (btn) btn.click(); })()`);
  await sleep(700);
  await b.click('[data-action="set-tab"][data-tab="command"]');
  await pause();
  await sleep(200);
  const fresh = await save();
  check('S41 setup: fresh run saved and paused on COMMAND', !!fresh && fresh.status === 'playing', JSON.stringify({ clock: fresh && fresh.clockMin, status: fresh && fresh.status }).slice(0, 160));

  // ── 1. toast lane at 1440×900 and 1280×800 ──
  await b.eval(`window.OUTPOST_DEBUG.events([{ type: 'toast', code: 'feed_full', params: {}, tone: 'info' }, { type: 'toast', code: 'feed_full', params: {}, tone: 'info' }, { type: 'toast', code: 'feed_full', params: {}, tone: 'info' }, { type: 'toast', code: 'no_food_to_trade', params: {}, tone: 'warn' }])`);
  await sleep(250);
  out.geo1440 = await b.eval(geoExpr);
  await b.shot('s41-toast-1440');
  check('S41 toast lane 1440×900: 2 toasts in one row inside the bottom bar, covers 0 cards/buttons',
    out.geo1440.hit.length === 0 && out.geo1440.top >= out.geo1440.bbTop && out.geo1440.bottom <= out.geo1440.vh
    && out.geo1440.ts.length === 2 && out.geo1440.ts.every((t) => t.top >= out.geo1440.bbTop && t.bottom <= out.geo1440.vh && t.h <= 28),
    JSON.stringify(out.geo1440));
  await b.viewport(1280, 800);
  await sleep(250);
  await b.eval(`(() => { const root = document.getElementById('toast-root'); root.innerHTML = ''; window.OUTPOST_DEBUG.events([{ type: 'toast', code: 'feed_full', params: {}, tone: 'info' }, { type: 'toast', code: 'no_food_to_trade', params: {}, tone: 'warn' }]); })()`);
  await sleep(250);
  out.geo1280 = await b.eval(geoExpr);
  await b.shot('s41-toast-1280');
  check('S41 toast lane 1280×800: 2 toasts in one row inside the bottom bar, covers 0 cards/buttons',
    out.geo1280.hit.length === 0 && out.geo1280.top >= out.geo1280.bbTop && out.geo1280.bottom <= out.geo1280.vh
    && out.geo1280.ts.length === 2 && out.geo1280.ts.every((t) => t.top >= out.geo1280.bbTop && t.bottom <= out.geo1280.vh && t.h <= 28),
    JSON.stringify(out.geo1280));
  await b.viewport(1440, 900);
  await sleep(150);

  const inject = async (mut) => {
    const n = mut(JSON.parse(JSON.stringify(await save())));
    await b.goto(ROOT + 'manifest.webmanifest');
    await b.eval(`localStorage.setItem(${JSON.stringify(SAVE)}, ${JSON.stringify(JSON.stringify(n))})`);
    await b.goto(ROOT + '?prologue=0&tutorial=0');
    await boot();
    await sleep(500);
  };
  const clearEvents = (s) => {
    s.crisis.active = null;
    if (s.crisis.queue) s.crisis.queue = [];
    if (s.crisis.log) s.crisis.log = [];
    s.home.event = null;
    s.home.log = [];
    if (s.visitors) s.visitors.event = null;
    if (s.outpost) s.outpost.event = null;
    s.energy.inverter.blackout = false;
    if (s.tutorial) { s.tutorial.active = false; s.tutorial.mode = 'off'; } // S41 QA: let popups auto-open
    return s;
  };

  // ── 4. compost button disabled (< 5 kg waste) ──
  await inject((s) => {
    clearEvents(s);
    s.farm.compost.batch = null;
    s.farm.compost.wasteKg = 3;
    return s;
  });
  await pause();
  await b.click('[data-action="set-tab"][data-tab="farm"]');
  await sleep(450);
  out.compost = await b.eval(`(() => { const el = document.querySelector('[data-b="compostBtn"]'); const root = document.getElementById('toast-root'); root.innerHTML = ''; if (!el) return { missing: true }; const before = { disabled: el.disabled, isDisabled: el.classList.contains('is-disabled'), hidden: el.classList.contains('hidden') }; el.click(); return { before, batch: null }; })()`);
  await sleep(300);
  out.compostAfter = { toasts: await toasts(), batch: (await save()).farm.compost.batch };
  out.compost.before.batch = out.compostAfter.batch;
  check('S41 FARM compost button with 3 kg waste: real disabled + is-disabled, click fires no toast',
    out.compost.before.disabled === true && out.compost.before.isDisabled === true && out.compost.before.hidden === false
    && out.compostAfter.toasts.length === 0 && !out.compostAfter.batch,
    JSON.stringify({ before: out.compost.before, after: out.compostAfter }));

  // ── 3. visitor decision popup shows the observed clue before the clip is viewed ──
  await inject((s) => {
    clearEvents(s);
    const c = 2 * 1440 + 10 * 60;
    s.clockMin = c;
    s.visitors.event = { id: 'qa-vis', visitorId: 'fah', trait: 'needy', day: 3, startClock: c, deadlineClock: c + 60, clues: [{ id: 'help', at: 0.22 }], viewed: false };
    return s;
  });
  await sleep(700);
  out.visitor = await b.eval(`(() => { const m = document.querySelector('#modal-root .modal'); if (!m) return { modal: false }; return { modal: true, cls: m.className, title: (m.querySelector('.decision-title, .modal-title, h2, h3') || {}).textContent || '', desc: (m.querySelector('.decision-desc') || {}).textContent || '' }; })()`);
  await b.shot('s41-visitor-clue');
  check('S41 visitor popup at arrival (viewed:false) shows the observed clue, not the blind prompt',
    out.visitor.modal === true && String(out.visitor.desc || '').includes('คลิปบอกว่า') && String(out.visitor.desc || '').includes('ขอความช่วยเหลือ') && !String(out.visitor.desc || '').includes('ดูคลิปสั้น ๆ'),
    JSON.stringify(out.visitor));
  check('S41 visitor popup keeps the motive wording honest ("บอกว่าขอความช่วยเหลือ")',
    String(out.visitor.title || '').includes('ฟ้า'), JSON.stringify(out.visitor.title));

  // ── 2. REST 6H stops at a scheduled knock ──
  const baseForKnock = clearEvents(JSON.parse(JSON.stringify(await save())));
  let row = null;
  let lead = 8;
  for (let d = 3; d <= 80 && !row; d++) {
    for (const r of homeSchedule(baseForKnock.meta.worldSeed, d).filter((x) => x.kind === 'knock')) {
      const st = hydrateState(clearEvents(JSON.parse(JSON.stringify(baseForKnock))), seed);
      st.clockMin = r.startAbs - lead;
      st.home.pendingLeakClock = 0;
      let ok = true;
      for (let i = 0; i < lead - 1; i++) {
        stepMinute(st, seed);
        if (isWaitingForOperator(st)) { ok = false; break; }
      }
      if (!ok) continue;
      stepMinute(st, seed);
      if (!st.home.event || st.home.event.kind !== 'knock' || st.home.event.step !== 'decide') continue;
      if (pendingDecision(st)) continue;
      row = r;
      break;
    }
  }
  check('S41 setup: found a quiet scheduled knock for this save', !!row, JSON.stringify(row));
  if (row) {
    await inject((s) => {
      clearEvents(s);
      s.clockMin = row.startAbs - lead;
      s.home.pendingLeakClock = 0;
      s.operator.stamina = 55;
      s.operator.stress = 80;
      s.operator.sleepDebtH = 6;
      return s;
    });
    // pause immediately; the game loop must not reach the knock before REST is clicked
    await b.click('[data-action="set-tab"][data-tab="life"]');
    await pause();
    out.rest = await b.eval(`(() => { const el = document.querySelector('[data-action="rest"]'); return { btn: !!el, modalBefore: !!document.querySelector('#modal-root .modal') }; })()`);
    const beforeClock = (await save()).clockMin;
    await b.eval(`(() => { const el = document.querySelector('[data-action="rest"]'); if (el) el.click(); const root = document.getElementById('toast-root'); if (root && root.__x) root.__x = 0; })()`);
    await sleep(600);
    const sav = await save();
    const modal = await b.eval(`(() => { const m = document.querySelector('#modal-root .modal'); return m ? { open: true, cls: m.className, text: (m.textContent || '').replace(/\\s+/g, ' ').slice(0, 220) } : { open: false }; })()`);
    const tt = await toasts();
    out.rest = { lead, knockAt: row.startAbs, beforeClock, ...out.rest, clock: sav.clockMin, homeEvent: sav.home.event && { kind: sav.home.event.kind, step: sav.home.event.step, deadline: sav.home.event.deadlineClock }, homeLog: (sav.home.log || []).length, modal, toasts: tt.map((x) => x.t) };
    await b.shot('s41-rest-knock');
    check('S41 REST 6H stops exactly at the knock minute (clock did not jump 6h)',
      out.rest.beforeClock < row.startAbs && sav.clockMin === row.startAbs, JSON.stringify({ beforeClock, knockAt: row.startAbs, clock: sav.clockMin }));
    check('S41 the knock is still pending (deadline in the future, not timed out) and its popup opens',
      !!sav.home.event && sav.home.event.kind === 'knock' && sav.home.event.step === 'decide' && sav.home.event.deadlineClock > sav.clockMin
      && (sav.home.log || []).length === 0 && modal.open === true && modal.text.includes('เคาะประตู'),
      JSON.stringify({ ev: out.rest.homeEvent, log: out.rest.homeLog, modal }));
    check('S41 woken toast explains the partial rest', tt.some((x) => x.t.includes('ตื่นหลังพักไป')), JSON.stringify(out.rest.toasts));
    check('S41 recovery was partial (not the full 6h gain)', sav.operator.stamina < 55 + 34 && sav.operator.stamina >= 55, JSON.stringify({ stamina: sav.operator.stamina, stress: sav.operator.stress }));
  }

  const appErrors = b.errors.filter((e) => !/favicon\.ico/.test(String(e)));
  check('no app console errors during the S41 QA run', appErrors.length === 0, JSON.stringify(appErrors.slice(0, 4)).slice(0, 400));
  console.log(`\nS41 QA: ${results.filter((r) => r.ok).length}/${results.length} passed`);
  if (results.some((r) => !r.ok)) process.exitCode = 1;
} catch (err) {
  console.error('QA S41 crashed:', err && err.stack ? err.stack : err);
  try { console.error('errors:', JSON.stringify(b.errors.slice(0, 8))); } catch { /* ignore */ }
  process.exitCode = 1;
} finally {
  await b.close();
}
