// scripts/qa/run-s17f.mjs — S17f browser QA: 4 new advisory AI jobs in the real app (1440×900, then 1280×800 / 1920×1080).
// Covers:
//   - AI tab lists all 8 jobs; powerPlan / ration / pestScan / gateDigest run through the real queue + sim
//   - each new job completes → ONE report card opens (paused time) with its own canvas, TH narrative matching
//     aiReportNarrative(save), its own cue (aiPowerPlan / aiRation / aiPestScan / aiGateDigest), +XP, goto tab,
//     and the locked buff row ("🔒 ปลดล็อกภายหลัง — ยังไม่เปิดใช้")
//   - results rows show the new results; the job writes its real data (weather/spoilage/log counts visible in lines)
//   - tier gate: on 3B pestScan + gateDigest show the lock chip (no RUN), powerPlan runs; switching to 8B unlocks them
//   - old save without the 4 new result slots hydrates them to null (SAVE_VERSION 1)
//   - EN report, 1280×800 + 1920×1080 fit, errors: []
// Usage: start `npm run dev` (or set QA_URL), then `node scripts/qa/run-s17f.mjs`. Screenshots → .qa/s17f-*.png.
import { launch, sleep } from './cdp.mjs';
import { setLang, t } from '../../src/i18n.js';
import { aiReportNarrative } from '../../src/ai.js';
import { loadSeed } from '../../src/seed.js';

const BASE = (process.env.QA_URL || 'http://localhost:5173/') + '?incident=0';
const SAVE_KEY = 'sovereign-origin-os.save.v1';
const seed = await loadSeed();
const results = [];
function check(name, cond, detail = '') {
  results.push({ name, ok: !!cond, detail });
  const text = detail ? String(detail).replace(/\s+/g, ' ') : '';
  console.log(`${cond ? 'ok  ' : 'FAIL'} ${name}${text ? ` — ${text.slice(0, 320)}` : ''}`);
}
const L = (lang, key, params) => { setLang(lang); return t(key, params); };
const expectedLines = (save, id, lang) => { setLang(lang); const n = aiReportNarrative(save, seed, id); return n ? n.lines : null; };
const sameLines = (got, exp) => !!exp && got.length === exp.length && got.every((l, i) => l === exp[i]);
const fits = (d) => d.sw <= d.cw + 1 && d.sh <= d.ch + 1;
const JOB_ORDER = ['forecast', 'diagnose', 'ruleSuggest', 'audit', 'powerPlan', 'ration', 'pestScan', 'gateDigest'];
setLang('th');

const b = await launch({ port: 9384, profile: 'profile-s17f' });
try {
  const saveExpr = `(() => { try { return JSON.parse(localStorage.getItem(${JSON.stringify(SAVE_KEY)}) || 'null'); } catch { return null; } })()`;
  const getSave = () => b.eval(saveExpr);
  const hist = () => b.eval(`(() => { try { return window.OUTPOST_DEBUG.audio().history.map((h) => h.name); } catch { return []; } })()`);
  async function unlockAudio() {
    await b.key('Shift', 'ShiftLeft');
    await sleep(140);
  }
  async function openTab(tab) {
    await b.click(`[data-action="set-tab"][data-tab="${tab}"]`);
    await b.waitFor(`!!document.querySelector('#stage .tab.is-active[data-tab="${tab}"]')`, 5000, `tab ${tab}`);
    await sleep(260);
  }
  let base = null;
  async function withSave(mutator) {
    const next = mutator(JSON.parse(JSON.stringify(base)));
    await b.goto(BASE.replace(/\?.*$/, '') + 'manifest.webmanifest');
    await b.eval(`(() => { try { localStorage.setItem(${JSON.stringify(SAVE_KEY)}, ${JSON.stringify(JSON.stringify(next))}); } catch { return false; } return true; })()`);
    await b.goto(BASE);
    await b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 15000, 'boot reload');
    await sleep(200);
    await unlockAudio();
    await sleep(100);
    return next;
  }
  // Paused at Day 5 08:00 with a job 2 game minutes from done (speed 4 → ~70 ms/min).
  const jobSave = (jobId, extra = {}, opts = {}) => (s) => {
    if (!base) throw new Error('base save not ready');
    s.clockMin = (5 - 1) * 1440 + 8 * 60;
    s.status = 'playing';
    s.settings.speed = opts.speed != null ? opts.speed : 4;
    s.settings.lang = opts.lang || 'th';
    s.settings.reduceMotion = !!opts.reduceMotion;
    s.settings.aiReportAuto = true;
    s.settings.ruleEditorOpen = false;
    s.settings.presetsOpen = false;
    s.weather.current = opts.weather || 'SUNNY';
    s.weather.tempC = 27;
    if (s.tutorial) { s.tutorial.active = false; s.tutorial.mode = 'off'; }
    if (s.crisis) { s.crisis.active = null; s.crisis.queue = []; }
    s.energy.inverter.blackout = false;
    s.energy.relays.AI_NODE.on = true;
    if (s.operator) { s.operator.stamina = 90; s.operator.stress = 24; s.operator.hp = 100; }
    s.ai.tier = opts.tier || '8B';
    s.ai.reportSeen = null;
    s.ai.lastJob = null;
    s.ai.queue = [];
    if (jobId) s.ai.active = { jobId, remainingMin: 2, totalMin: 60, startedClock: s.clockMin };
    else s.ai.active = null;
    if (typeof extra === 'function') extra(s);
    else Object.assign(s, extra);
    return s;
  };
  const modalInfo = () => b.eval(`(() => {
    const m = document.querySelector('#modal-root .ai-report');
    const de = document.documentElement;
    const tabFacts = {
      doc: { sw: de.scrollWidth, sh: de.scrollHeight, cw: de.clientWidth, ch: de.clientHeight },
      vw: de.clientWidth, vh: de.clientHeight,
    };
    if (!m) return { open: false, rootKids: document.querySelectorAll('#modal-root > *').length, ...tabFacts };
    const r = m.getBoundingClientRect();
    const c = m.querySelector('.ai-report-canvas');
    let px = { hash: 0, opaque: 0 };
    if (c) {
      try {
        const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
        let h = 0, opaque = 0;
        for (let i = 0; i < d.length; i += 4 * 53) { const v = d[i] + d[i + 1] * 3 + d[i + 2] * 7 + d[i + 3] * 11; h = (h * 31 + v) >>> 0; if (d[i + 3] > 0) opaque++; }
        px = { hash: h, opaque };
      } catch (e) { px.error = String(e); }
    }
    return {
      open: true,
      reports: document.querySelectorAll('#modal-root .ai-report').length,
      backdrops: document.querySelectorAll('#modal-root .modal-backdrop').length,
      job: m.getAttribute('data-report') || '',
      title: m.querySelector('.ai-report-title') ? m.querySelector('.ai-report-title').textContent.trim() : '',
      meta: m.querySelector('.ai-report-meta') ? m.querySelector('.ai-report-meta').textContent.trim() : '',
      lines: [...m.querySelectorAll('.ai-report-analysis li')].map((x) => x.textContent.trim()),
      canvas: c ? { w: c.width, h: c.height, cssW: Math.round(c.getBoundingClientRect().width), cssH: Math.round(c.getBoundingClientRect().height), label: c.getAttribute('aria-label') || '', ...px } : null,
      buff: m.querySelector('.ai-report-buff') ? m.querySelector('.ai-report-buff').textContent.trim() : '',
      actions: [...m.querySelectorAll('.ai-report-actions button')].map((x) => ({ text: x.textContent.trim(), action: x.dataset.action || '', tab: x.dataset.tab || '' })),
      rect: { l: Math.round(r.left), t: Math.round(r.top), r: Math.round(r.right), b: Math.round(r.bottom), w: Math.round(r.width), h: Math.round(r.height) },
      focusInModal: m.contains(document.activeElement),
      ...tabFacts,
    };
  })()`);
  const waitReport = (label) => b.waitFor(`!!document.querySelector('#modal-root .ai-report')`, 8000, label || 'report modal');
  const waitClosed = (label) => b.waitFor(`!document.querySelector('#modal-root .ai-report')`, 5000, label || 'report closed');
  const queueInfo = () => b.eval(`(() => [...document.querySelectorAll('#stage .tab.is-active .queue-row')].map((r) => ({
    locked: r.classList.contains('is-locked'),
    hasRun: !!r.querySelector('[data-action="ai-run-job"]'),
    lockChip: r.querySelector('[data-b^="tierLock"]') ? r.querySelector('[data-b^="tierLock"]').textContent.trim() : '',
    text: r.textContent.replace(/\\s+/g, ' ').trim(),
  })))()`);

  // ── A. boot → base save, AI tab lists 8 jobs ──────────────────────────────────
  await b.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
  await b.viewport(1440, 900);
  await b.goto(BASE);
  await b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 15000, 'boot');
  await sleep(300);
  await unlockAudio();
  await b.click('[data-action="set-speed"][data-speed="0"]');
  await b.waitFor(saveExpr + ' !== null', 5000, 'first save');
  await sleep(200);
  base = JSON.parse(JSON.stringify(await getSave()));
  await openTab('ai');
  const rows0 = await queueInfo();
  const namesOk = ['powerPlan', 'ration', 'pestScan', 'gateDigest'].every((id) => rows0[JOB_ORDER.indexOf(id)] && rows0[JOB_ORDER.indexOf(id)].text.includes(L('th', `ai.queue.${id}`)) && rows0[JOB_ORDER.indexOf(id)].text.includes(L('th', `ai.payoff.${id}`)));
  check('AI tab lists 8 jobs; the 4 new ones show their name, meta and payoff line', rows0.length === 8 && namesOk,
    JSON.stringify({ n: rows0.length, newOnes: rows0.slice(4).map((r) => r.text.slice(0, 70)) }));

  // ── B. powerPlan: report auto-opens, canvas, lines, cue, locked buff row, COMMAND goto ──
  await withSave(jobSave('powerPlan'));
  await waitReport('powerPlan report');
  const mP = await modalInfo();
  const sP = await getSave();
  const hP = await hist();
  await b.shot('s17f-1440-powerplan');
  check('powerPlan: report opens with aiPowerPlan cue, 3 lines matching the save, +12 XP, canvas drawn, COMMAND goto',
    mP.open && mP.reports === 1 && mP.job === 'powerPlan' && mP.title.includes(L('th', 'ai.queue.powerPlan')) && /\+12 XP/.test(mP.meta) && hP.includes('aiPowerPlan') &&
      sameLines(mP.lines, expectedLines(sP, 'powerPlan', 'th')) && mP.canvas.opaque > 50 && mP.canvas.label === L('th', 'ai.report.canvas.powerPlan') &&
      mP.actions.some((a) => a.action === 'ai-report-goto' && a.tab === 'command') && !!sP.ai.results.powerPlan && sP.ai.results.powerPlan.peakW > 500,
    JSON.stringify({ cue: hP.slice(-3), meta: mP.meta, lines: mP.lines, res: sP.ai.results.powerPlan }));
  check('powerPlan: report shows the locked buff row (lock text + buff description)',
    mP.buff.includes(L('th', 'ai.report.buff.lock')) && mP.buff.includes(L('th', 'ai.buff.powerPlan')),
    JSON.stringify({ buff: mP.buff }));
  await b.click('#modal-root .ai-report-actions .btn-primary');
  await waitClosed('powerPlan close');

  // ── C. ration with a warm freezer + spoilage → high risk lines ───────────────
  await withSave(jobSave('ration', (s) => {
    s.food.kcalDry = 33000;
    s.food.kcalFresh = 22000;
    s.food.spoilageRate = 0.1;
    s.freezer.tempC = 9.5;
    return s;
  }));
  await waitReport('ration report');
  const mR = await modalInfo();
  const sR = await getSave();
  const hR = await hist();
  await b.shot('s17f-1440-ration');
  const thR = mR.lines.join('\n');
  const rr = sR.ai.results.ration || {};
  check('ration: report opens with aiRation cue, LIFE goto, real numbers (dry + fresh = total days), high freezer risk, canvas drawn',
    mR.job === 'ration' && mR.title.includes(L('th', 'ai.queue.ration')) && /\+10 XP/.test(mR.meta) && hR.includes('aiRation') &&
      sameLines(mR.lines, expectedLines(sR, 'ration', 'th')) && rr.risk === 'high' && rr.dryDays === 15 && thR.includes(`อาหารแห้ง ${rr.dryDays} วัน`) && thR.includes(`สด (หักเสื่อม ${Math.round((rr.spoilRate || 0) * 100)}%) ${rr.freshDays} วัน`) && thR.includes(`รวม ${rr.totalDays} วัน`) && thR.includes('ความเสี่ยงเสื่อม: สูง') &&
      mR.canvas.opaque > 50 && mR.canvas.label === L('th', 'ai.report.canvas.ration') && mR.actions.some((a) => a.action === 'ai-report-goto' && a.tab === 'life'),
    JSON.stringify({ cue: hR.slice(-3), res: rr, lines: mR.lines }));
  await b.click('#modal-root .ai-report-actions .btn-primary');
  await waitClosed('ration close');

  // ── D. pestScan on a save with wet / low-health / low-nutrient beds ──────────
  await withSave(jobSave('pestScan', (s) => {
    s.weather.current = 'STORM';
    s.weather.tempC = 22.4;
    s.farm.plots.forEach((p) => { if (!p.dead) p.status = 'growing'; p.moisture = 60; p.n = 40; p.p = 40; p.k = 40; p.health = 90; });
    s.farm.plots[0].moisture = 95;
    s.farm.plots[1].health = 20;
    s.farm.plots[2].n = 4;
    return s;
  }));
  await waitReport('pestScan report');
  const mS = await modalInfo();
  const sS = await getSave();
  const hS = await hist();
  await b.shot('s17f-1440-pestscan');
  const thS = mS.lines.join('\n');
  const sp = sS.ai.results.pestScan || {};
  check('pestScan: report opens with aiPestScan cue, FARM goto, 3 flagged beds with reasons and storm note, canvas drawn',
    mS.job === 'pestScan' && mS.title.includes(L('th', 'ai.queue.pestScan')) && /\+12 XP/.test(mS.meta) && hS.includes('aiPestScan') &&
      sameLines(mS.lines, expectedLines(sS, 'pestScan', 'th')) && (sp.plots || []).length === 3 && sp.wet === 1 && sp.nut === 1 && sp.hp === 1 && thS.includes(`เสี่ยง ${sp.plots.length} แปลง`) && thS.includes('ชื้นเกิน >80 % 1') && thS.includes(sp.rainRisk ? 'ฝนหรือพายุ' : 'อากาศปกติ') && thS.includes('ไม่ได้รดน้ำหรือใส่ปุ๋ย') &&
      mS.canvas.opaque > 50 && mS.canvas.label === L('th', 'ai.report.canvas.pestScan') && mS.actions.some((a) => a.action === 'ai-report-goto' && a.tab === 'farm'),
    JSON.stringify({ cue: hS.slice(-3), lines: mS.lines }));
  await b.click('#modal-root .ai-report-actions .btn-primary');
  await waitClosed('pestScan close');

  // ── E. gateDigest with 7-day visitor + home logs ─────────────────────────────
  await withSave(jobSave('gateDigest', (s) => {
    const c = s.clockMin;
    s.visitors.log = [
      { id: 'v1', visitorId: 'trader', intent: 'benign', trait: 'gift', choice: 'greet', resolvedClock: c - 100 },
      { id: 'v2', visitorId: 'scout', intent: 'hostile', trait: 'scout', choice: 'greet', resolvedClock: c - 200 },
      { id: 'v3', visitorId: 'wanderer', intent: 'neutral', trait: 'help', choice: 'turn_away', resolvedClock: c - 300 },
      { id: 'v4', visitorId: 'old', intent: 'benign', trait: 'gift', choice: 'greet', resolvedClock: c - 8 * 1440 },
    ];
    s.home.log = [
      { id: 'h1', kind: 'leak', variant: 'pipe', choice: 'fix', resolvedClock: c - 150 },
      { id: 'h2', kind: 'knock', choice: 'ignore', timeout: true, resolvedClock: c - 250 },
    ];
    return s;
  }));
  await waitReport('gateDigest report');
  const mG = await modalInfo();
  const sG = await getSave();
  const hG = await hist();
  await b.shot('s17f-1440-gatedigest');
  const thG = mG.lines.join('\n');
  check('gateDigest: report opens with aiGateDigest cue, WAR-ROOM goto, 7-day window counts (3 visits, 1 gift, 1 robbed, 1 suspect, 2 home), canvas drawn',
    mG.job === 'gateDigest' && mG.title.includes(L('th', 'ai.queue.gateDigest')) && /\+8 XP/.test(mG.meta) && hG.includes('aiGateDigest') &&
      sameLines(mG.lines, expectedLines(sG, 'gateDigest', 'th')) && /ผู้มาเยือน 3 ครั้ง \(ต้อนรับ 2 · ปฏิเสธ 1 · ไม่ตอบ 0\)/.test(thG) && /ของขวัญ 1 ครั้ง · ถูกปล้น 1 ครั้ง · น่าสงสัย 1 ครั้ง \(scout\)/.test(thG) && /เหตุการณ์บ้าน 2 ครั้ง \(จัดการ 1 · ไม่ได้จัดการ 1\)/.test(thG) &&
      mG.canvas.opaque > 50 && mG.canvas.label === L('th', 'ai.report.canvas.gateDigest') && mG.actions.some((a) => a.action === 'ai-report-goto' && a.tab === 'warroom'),
    JSON.stringify({ cue: hG.slice(-3), lines: mG.lines }));
  await b.click('#modal-root .ai-report-actions .btn-primary');
  await waitClosed('gateDigest close');
  await sleep(250);
  await openTab('ai');
  const rowTxt = await b.eval(`(() => [...document.querySelectorAll('#stage .tab.is-active .ai-res-row')].map((r) => r.textContent.replace(/\\s+/g, ' ').trim()))()`);
  check('AI tab results row shows the new gateDigest result (7 days: visitors 3 · home 2 · suspect 1) next to REPORT READY',
    rowTxt.some((x) => x.includes('7 วัน: ผู้มาเยือน 3') && x.includes('เหตุบ้าน 2') && x.includes('น่าสงสัย 1')) && rowTxt.some((x) => x.includes('REPORT READY')),
    JSON.stringify(rowTxt.slice(0, 3)));

  // ── F. tier gate: 3B locks pestScan + gateDigest; powerPlan still runs; 8B unlocks ──
  await withSave(jobSave(null, (s) => { s.ai.tier = '3B'; return s; }, { speed: 0 }));
  await openTab('ai');
  const q3 = await queueInfo();
  const iPs = JOB_ORDER.indexOf('pestScan');
  const iGd = JOB_ORDER.indexOf('gateDigest');
  const iPp = JOB_ORDER.indexOf('powerPlan');
  const iRa = JOB_ORDER.indexOf('ration');
  check('tier 3B: pestScan + gateDigest rows are locked (lock chip "ต้องใช้ 8B+", no RUN), powerPlan + ration still have RUN',
    q3[iPs].locked && q3[iPs].lockChip === L('th', 'ai.queue.minTier', { tier: '8B' }) && !q3[iPs].hasRun && q3[iGd].locked && !q3[iGd].hasRun && !q3[iPp].locked && q3[iPp].hasRun && !q3[iRa].locked && q3[iRa].hasRun,
    JSON.stringify({ ps: q3[iPs], gd: q3[iGd], pp: q3[iPp] }));
  await b.click('#stage .tab.is-active .queue-row [data-action="ai-run-job"][data-id="powerPlan"]');
  await sleep(320);
  const s3 = await getSave();
  check('tier 3B: pressing RUN on powerPlan queues it (active job = powerPlan in the save)', s3.ai.active && s3.ai.active.jobId === 'powerPlan', JSON.stringify(s3.ai.active));
  await b.click('#stage .tab.is-active [data-action="set-ai-tier"][data-id="8B"]');
  await sleep(320);
  const q8 = await queueInfo();
  check('switch to 8B: pestScan + gateDigest unlock (lock chip gone, RUN available)',
    !q8[iPs].locked && q8[iPs].hasRun && !q8[iPs].lockChip && !q8[iGd].locked && q8[iGd].hasRun,
    JSON.stringify({ ps: q8[iPs], gd: q8[iGd] }));

  // ── G. old save without the 4 new result slots hydrates them to null ─────────
  await withSave((s) => {
    jobSave(null, {}, { speed: 0 })(s);
    delete s.ai.results.powerPlan;
    delete s.ai.results.ration;
    delete s.ai.results.pestScan;
    delete s.ai.results.gateDigest;
    return s;
  });
  await openTab('ai');
  await b.click('#stage .tab.is-active [data-b="reportAuto"]');
  await sleep(320);
  const sOld = await getSave();
  check('old save (no powerPlan/ration/pestScan/gateDigest results): hydrates all four to null and keeps SAVE_VERSION 1',
    sOld.ai.results.powerPlan === null && sOld.ai.results.ration === null && sOld.ai.results.pestScan === null && sOld.ai.results.gateDigest === null && sOld.meta.saveVersion === 1 && sOld.version === undefined,
    JSON.stringify({ r: sOld.ai.results, sv: sOld.meta.saveVersion }));

  // ── H. EN report (powerPlan) ──────────────────────────────────────────────────
  await withSave(jobSave('powerPlan', {}, { lang: 'en' }));
  await waitReport('EN powerPlan report');
  const mE = await modalInfo();
  const sE = await getSave();
  check('EN: powerPlan report title, canvas label, locked buff row and analysis lines are English and match the save',
    mE.title.includes('Power Dispatch') && mE.canvas.label === L('en', 'ai.report.canvas.powerPlan') && mE.buff.includes('Unlocks later') && mE.buff.includes('starting battery') &&
      mE.actions.some((a) => a.action === 'ai-report-close' && a.text === 'CLOSE') && sameLines(mE.lines, expectedLines(sE, 'powerPlan', 'en')),
    JSON.stringify({ title: mE.title, buff: mE.buff, lines: mE.lines }));
  await b.click('#modal-root .ai-report-actions .btn-primary');
  await waitClosed('EN close');

  // ── I. viewport 1280×800 and 1920×1080 with new reports open ─────────────────
  for (const [w, h, job] of [[1280, 800, 'ration'], [1920, 1080, 'pestScan']]) {
    await b.viewport(w, h);
    await withSave(jobSave(job));
    await waitReport(`${job} ${w}`);
    const mv = await modalInfo();
    const inView = mv.rect.l >= 0 && mv.rect.t >= 0 && mv.rect.r <= mv.vw && mv.rect.b <= mv.vh;
    check(`${w}×${h}: ${job} report fits the viewport (≤720×560), page does not scroll, canvas still drawn`,
      mv.open && inView && mv.rect.w <= 722 && mv.rect.h <= 562 && fits(mv.doc) && mv.canvas.opaque > 50,
      JSON.stringify({ rect: mv.rect, vw: mv.vw, vh: mv.vh, doc: mv.doc }));
    await b.shot(`s17f-${w}-${job}`);
    await b.click('#modal-root .ai-report-actions .btn-primary');
    await waitClosed(`close ${job} ${w}`);
  }

  const errs = b.errors.filter((e) => !/favicon\.ico/.test(String(e)));
  check('no console errors / uncaught exceptions during the whole S17f run', errs.length === 0, JSON.stringify(errs.slice(0, 4)));
} finally {
  await b.close();
}
const passed = results.filter((r) => r.ok).length;
console.log(`\nqa:s17f ${passed}/${results.length} passed`);
if (passed !== results.length) process.exit(1);
