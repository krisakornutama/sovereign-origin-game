// scripts/qa/run-s17a.mjs — S17a browser QA: AI tab layout repair (P0).
// Covers (through the real app):
//   - layout: left column = LOCAL AI MODEL TIERS + AI NODE CONTROL, right column = AI JOB QUEUE only, full height
//   - pairwise intersection: tiers / node / queue head / gauges / queue list / payoff / results never overlap
//   - no page scroll and no tab overflow at 1280×800, 1440×900 and 1920×1080
//   - heavy case: active job + 2 queued + payoff banner + long results (forecast + 5 diagnosis rows + 2 suggestions + audit)
//     → rows scroll inside .ai-queue-list, results scroll inside .ai-results, payoff stays in flow
//   - queue chip is derived from MAX_AI_QUEUE + 1 (fresh 0/4, heavy 3/4)
//   - TH/EN titles, reduce-motion (no fresh-payoff animation), errors: []
// Usage: start `npm run dev` (or set QA_URL), then `node scripts/qa/run-s17a.mjs`. Screenshots → .qa/s17a-*.png.
import { launch, sleep } from './cdp.mjs';
import { setLang, t } from '../../src/i18n.js';
import { MAX_AI_QUEUE } from '../../src/ai.js';

const BASE = (process.env.QA_URL || 'http://localhost:5173/') + '?incident=0';
const SAVE_KEY = 'sovereign-origin-os.save.v1';
const results = [];
function check(name, cond, detail = '') {
  results.push({ name, ok: !!cond, detail });
  const text = detail ? String(detail).replace(/\s+/g, ' ') : '';
  console.log(`${cond ? 'ok  ' : 'FAIL'} ${name}${text ? ` — ${text.slice(0, 320)}` : ''}`);
}
const L = (lang, key, params) => { setLang(lang); return t(key, params); };
setLang('th');

const b = await launch({ port: 9379, profile: 'profile-s17a' });
try {
  const saveExpr = `(() => { try { return JSON.parse(localStorage.getItem(${JSON.stringify(SAVE_KEY)}) || 'null'); } catch { return null; } })()`;
  const getSave = () => b.eval(saveExpr);

  // Geometry probe: every visible block of #tab-ai + pairwise overlap + internal scroll info.
  const auditExpr = `(() => {
    const tab = document.querySelector('#tab-ai');
    if (!tab) return { tab: null };
    const de = document.documentElement;
    const R = (el) => { const r = el.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height }; };
    const q = (s) => tab.querySelector(s);
    const tiers = tab.querySelector(':scope > section:first-child');
    const node = q('.ai-node-card');
    const queue = q('.ai-queue-card');
    const head = queue ? queue.querySelector('.card-head') : null;
    const body = queue ? queue.querySelector('.card-body') : null;
    const g = q('.ai-gauges');
    const list = q('.ai-queue-list');
    const payoff = q('.ai-payoff');
    const res = q('.ai-results');
    const visible = (el) => !!el && !el.classList.contains('hidden') && getComputedStyle(el).display !== 'none' && el.getBoundingClientRect().height > 0;
    const blocks = [];
    const add = (name, el) => { if (visible(el)) blocks.push(Object.assign({ name }, R(el))); };
    add('tiers', tiers); add('node', node); add('queueHead', head); add('gauges', g); add('queueList', list); add('payoff', payoff); add('results', res);
    const overlaps = [];
    for (let i = 0; i < blocks.length; i++) for (let j = i + 1; j < blocks.length; j++) {
      const a = blocks[i], b2 = blocks[j];
      const ox = Math.min(a.r, b2.r) - Math.max(a.l, b2.l);
      const oy = Math.min(a.b, b2.b) - Math.max(a.t, b2.t);
      if (ox > 1.5 && oy > 1.5) overlaps.push(a.name + '×' + b2.name + ' ' + Math.round(ox) + '×' + Math.round(oy));
    }
    const tr = R(tab);
    const outside = blocks.filter((x) => x.l < tr.l - 1 || x.r > tr.r + 1 || x.t < tr.t - 1 || x.b > tr.b + 1).map((x) => x.name);
    const clip = (el) => { if (!visible(el)) return null; const cs = getComputedStyle(el); return { sh: el.scrollHeight, ch: el.clientHeight, sw: el.scrollWidth, cw: el.clientWidth, oy: cs.overflowY, ox: cs.overflowX }; };
    let listScrollTop = 0;
    if (list && list.scrollHeight > list.clientHeight + 1) { list.scrollTop = 30; listScrollTop = list.scrollTop; list.scrollTop = 0; }
    let resScrollTop = 0;
    if (res && res.scrollHeight > res.clientHeight + 1) { res.scrollTop = 30; resScrollTop = res.scrollTop; res.scrollTop = 0; }
    const rows = list ? Array.from(list.querySelectorAll('.queue-row')) : [];
    const resRows = res ? Array.from(res.querySelectorAll('.ai-res-row')) : [];
    const box = (el) => (el && visible(el) ? R(el) : null);
    const rowOut = rows.filter((rw) => { const r = R(rw); const lr = R(list); return r.l < lr.l - 1 || r.r > lr.r + 1; }).length;
    return {
      tab: tab.dataset.tab, lang: document.documentElement.dataset.lang,
      doc: { sw: de.scrollWidth, sh: de.scrollHeight, cw: de.clientWidth, ch: de.clientHeight },
      tabBox: { sw: tab.scrollWidth, sh: tab.scrollHeight, cw: tab.clientWidth, ch: tab.clientHeight },
      tabRect: tr, blocks, overlaps, outside, rows: rows.length, resRows: resRows.length, rowOut,
      list: clip(list), results: clip(res), body: clip(body), payoff: clip(payoff),
      listScrollTop, resScrollTop,
      bodyOverflow: body ? getComputedStyle(body).overflowY : '',
      geom: { tiers: box(tiers), node: box(node), queue: box(queue), body: box(body), list: box(list), payoff: box(payoff), results: box(res) },
      chip: (q('[data-b="queueChip"]') || {}).textContent || '',
      titles: [tab.querySelector('.card-title'), q('.ai-queue-card .card-title'), q('.ai-node-card .card-title')].map((x) => (x && x.textContent ? x.textContent.trim() : '')),
      payoffCls: payoff ? payoff.className : '',
      reduce: de.dataset.reduceMotion || '',
    };
  })()`;

  const geomOk = (a) => {
    const g = a.geom;
    if (!g.tiers || !g.node || !g.queue || !g.body || !g.list || !g.results) return false;
    return Math.abs(g.node.l - g.tiers.l) <= 2 // AI NODE CONTROL sits under the tiers card
      && g.node.t >= g.tiers.b - 1
      && g.queue.l >= Math.max(g.tiers.r, g.node.r) - 1 // queue is the right column
      && Math.abs(g.queue.t - g.tiers.t) <= 2 // queue starts at the top
      && g.queue.b >= g.node.b - 1 && g.queue.h > g.node.h // queue fills the full height
      && Math.abs(g.queue.b - a.tabRect.b) <= 3;
  };
  const baseOk = (a) => !!a && a.tab === 'ai' && a.doc.sw <= a.doc.cw + 1 && a.doc.sh <= a.doc.ch + 1
    && a.tabBox.sh <= a.tabBox.ch + 4 && a.overlaps.length === 0 && a.outside.length === 0 && a.rowOut === 0
    && a.bodyOverflow === 'hidden' && !!a.list && a.list.oy === 'auto' && !!a.results && a.results.oy === 'auto'
    && (!!a.payoff === false || a.geom.payoff.b <= a.geom.body.b + 1) && a.geom.results.b <= a.geom.body.b + 1
    && geomOk(a);
  const brief = (a) => JSON.stringify({
    doc: a.doc, tab: a.tabBox, chip: a.chip, rows: a.rows, resRows: a.resRows, overlaps: a.overlaps, outside: a.outside,
    list: a.list && { sh: a.list.sh, ch: a.list.ch, oy: a.list.oy }, results: a.results && { sh: a.results.sh, ch: a.results.ch, oy: a.results.oy },
    body: a.body && { sh: a.body.sh, ch: a.body.ch }, geoms: Object.fromEntries(Object.entries(a.geom).map(([k, v]) => [k, v ? [Math.round(v.t), Math.round(v.b), Math.round(v.l), Math.round(v.r)] : null])),
    listScrollTop: a.listScrollTop, resScrollTop: a.resScrollTop,
  });

  async function openTab(tab) {
    await b.click(`[data-action="set-tab"][data-tab="${tab}"]`);
    await b.waitFor(`!!document.querySelector('#stage .tab.is-active[data-tab="${tab}"]')`, 5000, `tab ${tab}`);
    await sleep(300);
  }
  let base = null;
  async function withSave(mutator) {
    const next = mutator(JSON.parse(JSON.stringify(base)));
    await b.goto(BASE.replace(/\?.*$/, '') + 'manifest.webmanifest');
    await b.eval(`(() => { try { localStorage.setItem(${JSON.stringify(SAVE_KEY)}, ${JSON.stringify(JSON.stringify(next))}); } catch { return false; } return true; })()`);
    await b.goto(BASE);
    await b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 15000, 'boot reload');
    await sleep(260);
    return next;
  }
  const atClock = (clock) => (s) => {
    s.clockMin = clock;
    s.settings.speed = 0;
    s.settings.lang = 'th';
    s.settings.reduceMotion = false;
    s.weather.current = 'SUNNY';
    if (s.crisis) { s.crisis.active = null; s.crisis.queue = []; }
    s.energy.inverter.blackout = false;
    s.energy.relays.AI_NODE = { on: true, watts: 230 };
    return s;
  };
  const normalSave = (s) => atClock((6 - 1) * 1440 + 12 * 60)(s);
  const heavySave = (s) => {
    atClock((6 - 1) * 1440 + 12 * 60)(s);
    const clk = s.clockMin;
    s.ai = Object.assign({}, s.ai, {
      active: { jobId: 'diagnose', remainingMin: 41, totalMin: 75, startedClock: clk - 34 },
      queue: [
        { jobId: 'audit', remainingMin: 60, totalMin: 60 },
        { jobId: 'forecast', remainingMin: 50, totalMin: 50 },
      ],
      lastJob: { jobId: 'diagnose', status: 'done', clock: clk - 8 },
      results: {
        forecast: { day: 7, weather: 'SUNNY', loC: 24, hiC: 33, accuracy: 0.87 },
        diagnosis: [
          { plotId: 1, issues: ['dry', 'nutrient'] },
          { plotId: 2, issues: ['dry'] },
          { plotId: 3, issues: ['wet', 'health'] },
          { plotId: 4, issues: ['nutrient'] },
          { plotId: 5, issues: ['dry', 'health'] },
        ],
        suggestions: [
          { name: { th: 'รดน้ำตอนเช้าเมื่อความชื้นต่ำกว่า 45%', en: 'Water in the morning when moisture drops below 45%' }, spec: {} },
          { name: { th: 'ตัดไฟ LIGHTS ระหว่าง 01:00–05:00', en: 'Cut LIGHTS between 01:00–05:00' }, spec: {} },
        ],
        audit: { atClock: clk - 40, total: 14, suppressed: 2, warns: 5, crits: 1, accuracy: 0.9 },
      },
    });
    return s;
  };

  // ── A. fresh boot → base save ────────────────────────────────────────────────
  await b.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
  await b.viewport(1440, 900);
  await b.goto(BASE);
  await b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 15000, 'boot');
  await sleep(300);
  await b.click('[data-action="set-speed"][data-speed="0"]');
  await b.waitFor(saveExpr + ' !== null', 5000, 'first save');
  await sleep(200);
  base = JSON.parse(JSON.stringify(await getSave()));
  check('fresh save loaded (speed paused) for the AI layout probe', !!base.ai && Number.isFinite(base.clockMin), JSON.stringify({ tier: base.ai && base.ai.tier, clock: base.clockMin }));

  // ── B. three viewports: normal + heavy ───────────────────────────────────────
  for (const [w, hgt] of [[1280, 800], [1440, 900], [1920, 1080]]) {
    await b.viewport(w, hgt);
    await withSave(normalSave);
    await openTab('ai');
    const a = await b.eval(auditExpr);
    check(`${w}×${hgt} normal: left column = TIERS + AI NODE CONTROL, right column = AI JOB QUEUE full height; no overlap, no page scroll, queue chip 0/${MAX_AI_QUEUE + 1}`,
      baseOk(a) && a.chip === `0/${MAX_AI_QUEUE + 1}` && a.rows === 4,
      brief(a));
    await b.shot(`s17a-${w}-ai`);

    await withSave(heavySave);
    await openTab('ai');
    await sleep(120);
    const hA = await b.eval(auditExpr);
    const heavyOk = baseOk(hA) && hA.chip === `3/${MAX_AI_QUEUE + 1}` && hA.rows === 4 && hA.resRows === 9
      && !!hA.geom.payoff && hA.geom.payoff.h >= 40 && hA.payoffCls.includes('is-done')
      && hA.geom.list.b <= hA.geom.payoff.t + 1 && hA.geom.payoff.b <= hA.geom.results.t + 1
      && (hA.results.sh <= hA.results.ch + 1 || hA.resScrollTop > 0) && hA.results.ch <= 215
      && (hA.list.sh <= hA.list.ch + 1 || hA.listScrollTop > 0);
    check(`${w}×${hgt} heavy (active + 2 queued + payoff + 9 result rows): rows scroll inside the queue list, results scroll inside .ai-results, payoff stays in flow, nothing overlaps, chip 3/${MAX_AI_QUEUE + 1}`,
      heavyOk, brief(hA));
    await b.shot(`s17a-${w}-ai-heavy`);
  }

  // ── C. EN titles at 1440×900 ─────────────────────────────────────────────────
  await b.viewport(1440, 900);
  const enSave = (s) => { normalSave(s); s.settings.lang = 'en'; return s; };
  await withSave(enSave);
  await openTab('ai');
  const en = await b.eval(auditExpr);
  const expTitles = [L('en', 'ai.tiers.title'), L('en', 'ai.queue.title'), L('en', 'ai.node.title')];
  check('EN: AI tab titles read LOCAL AI MODEL TIERS / AI JOB QUEUE / AI NODE CONTROL, layout still clean, no overlap, no page scroll',
    baseOk(en) && en.lang === 'en' && JSON.stringify(en.titles) === JSON.stringify(expTitles) && en.chip === `0/${MAX_AI_QUEUE + 1}`,
    JSON.stringify({ titles: en.titles, exp: expTitles, chip: en.chip, overlaps: en.overlaps, doc: en.doc }));

  // ── D. reduce motion: heavy state still clean, fresh payoff animation is off ──
  await b.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await withSave((s) => { heavySave(s); s.settings.reduceMotion = true; return s; });
  await openTab('ai');
  const rm = await b.eval(auditExpr);
  const rmAnim = await b.eval(`(() => {
    const el = document.querySelector('#tab-ai [data-b="aiPayoff"]');
    if (!el) return { name: '', dur: '', cls: '' };
    el.classList.add('is-fresh');
    const cs = getComputedStyle(el);
    const out = { name: cs.animationName, dur: cs.animationDuration, cls: el.className };
    el.classList.remove('is-fresh');
    return out;
  })()`);
  check('REDUCE MOTION: layout stays clean on the heavy state and the fresh payoff banner does not animate (animation-name none, duration ≈ 0)',
    baseOk(rm) && rm.reduce === 'on' && rmAnim.name === 'none' && parseFloat(rmAnim.dur) <= 0.001,
    JSON.stringify({ reduce: rm.reduce, anim: rmAnim, overlaps: rm.overlaps }));
  await b.shot('s17a-1440-ai-reduce');
  await b.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });

  // ── E. errors ────────────────────────────────────────────────────────────────
  const appErrors = b.errors.filter((e) => !/favicon\.ico/.test(String(e)));
  check('no console errors / uncaught exceptions during the whole S17a run', appErrors.length === 0, JSON.stringify(appErrors).slice(0, 500));
} finally {
  await b.close();
}

const failed = results.filter((r) => !r.ok);
console.log(`\nS17a QA: ${results.length - failed.length}/${results.length} passed`);
if (failed.length) {
  console.log('FAILED:');
  for (const f of failed) console.log(` - ${f.name}${f.detail ? ` — ${String(f.detail).slice(0, 500)}` : ''}`);
  process.exitCode = 1;
}
