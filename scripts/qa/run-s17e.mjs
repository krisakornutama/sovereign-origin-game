// scripts/qa/run-s17e.mjs — S17e browser QA: AI REPORT card in the real app (1440×900, then 1280×800 and 1920×1080).
// Covers:
//   - a job finishing through the real sim tick auto-opens ONE report card in #modal-root (no stacking)
//   - while the card is open game time is frozen (topbar clock unchanged, save clock unchanged on close)
//     and resumes at the SAME speed after closing; close works via button, Esc and backdrop
//   - header (job, tier, accuracy, clock, +XP), Canvas visual is drawn (opaque pixels, hash != 0),
//     analysis lines equal aiReportNarrative(save) in TH and EN, per-job cue plays (aiForecast/…)
//   - ruleSuggest: ADD inside the card adds a real rule and the card re-renders with fewer suggestions
//   - crisis active → no auto-open; result row shows fresh REPORT READY + AI rail dot; resolving the crisis
//     opens the deferred report once
//   - auto-open toggle off → no auto-open, opens manually from the results row; toggle persists
//   - reload after a seen report → no replay; old save (no reportSeen / aiReportAuto) hydrates to null / on
//   - reduce motion → static canvas frame (same pixel hash over time); layout 1280×800 + 1920×1080; errors: []
// Usage: start `npm run dev` (or set QA_URL), then `node scripts/qa/run-s17e.mjs`. Screenshots → .qa/s17e-*.png.
import { launch, sleep } from './cdp.mjs';
import { setLang, t } from '../../src/i18n.js';
import { aiReportNarrative } from '../../src/ai.js';
import { loadSeed } from '../../src/seed.js';

const BASE = (process.env.QA_URL || 'http://localhost:5173/') + '?incident=0';
const SAVE_KEY = 'sovereign-origin-os.save.v1';
const PREFS_KEY = 'sovereign-origin-os.prefs.v1';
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
setLang('th');

const b = await launch({ port: 9383, profile: 'profile-s17e' });
try {
  const saveExpr = `(() => { try { return JSON.parse(localStorage.getItem(${JSON.stringify(SAVE_KEY)}) || 'null'); } catch { return null; } })()`;
  const getSave = () => b.eval(saveExpr);
  const hist = () => b.eval(`(() => { try { return window.OUTPOST_DEBUG.audio().history.map((h) => h.name); } catch { return []; } })()`);
  const topClock = () => b.eval(`(() => { const d = document.querySelector('#topbar [data-b="day"]'); const h = document.querySelector('#topbar [data-b="hm"]'); return (d ? d.textContent.trim() : '') + ' ' + (h ? h.textContent.trim() : ''); })()`);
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
    // S54: device prefs (localStorage) win over the save's device fields — drop them so this crafted
    // fixture's settings (lang / reduceMotion) seed the prefs on the next boot.
    await b.eval(`(() => { try { localStorage.setItem(${JSON.stringify(SAVE_KEY)}, ${JSON.stringify(JSON.stringify(next))}); localStorage.removeItem(${JSON.stringify(PREFS_KEY)}); } catch { return false; } return true; })()`);
    await b.goto(BASE);
    await b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 15000, 'boot reload');
    await sleep(200);
    await unlockAudio();
    await sleep(100);
    return next;
  }
  // A save paused at Day 5 08:00 with a job about to finish in a few game minutes (speed 4 → ~70 ms/min).
  const jobSave = (jobId, extra = {}, opts = {}) => (s) => {
    if (!base) throw new Error('base save not ready');
    s.clockMin = (5 - 1) * 1440 + 8 * 60;
    s.status = 'playing';
    s.settings.speed = opts.speed != null ? opts.speed : 4;
    s.settings.lang = opts.lang || 'th';
    s.settings.reduceMotion = !!opts.reduceMotion;
    s.settings.aiReportAuto = opts.auto !== false;
    s.settings.ruleEditorOpen = false;
    s.settings.presetsOpen = false;
    s.weather.current = 'SUNNY';
    s.weather.tempC = 27;
    if (s.tutorial) { s.tutorial.active = false; s.tutorial.mode = 'off'; }
    if (s.crisis) { s.crisis.active = null; s.crisis.queue = []; }
    s.energy.inverter.blackout = false;
    s.energy.relays.AI_NODE.on = true;
    if (s.operator) { s.operator.stamina = 90; s.operator.stress = 24; s.operator.hp = 100; }
    s.ai.reportSeen = null;
    s.ai.lastJob = null;
    s.ai.queue = [];
    s.ai.active = { jobId, remainingMin: 2, totalMin: 60, startedClock: s.clockMin };
    if (typeof extra === 'function') extra(s);
    else Object.assign(s, extra);
    return s;
  };
  const modalInfo = () => b.eval(`(() => {
    const m = document.querySelector('#modal-root .ai-report');
    const de = document.documentElement;
    const tabFacts = {
      fresh: !!document.querySelector('#stage .tab.is-active .ai-res-row.is-report.is-fresh'),
      reportRow: !!document.querySelector('#stage .tab.is-active .ai-res-row.is-report'),
      railAiAlert: !!document.querySelector('[data-b="rail-ai"].has-alert'),
      bodyClass: document.body.classList.contains('has-ai-report'),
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
      sug: [...m.querySelectorAll('.ai-report-sug-row')].map((x) => x.textContent.trim()),
      actions: [...m.querySelectorAll('.ai-report-actions button')].map((x) => ({ text: x.textContent.trim(), action: x.dataset.action || '', tab: x.dataset.tab || '' })),
      rect: { l: Math.round(r.left), t: Math.round(r.top), r: Math.round(r.right), b: Math.round(r.bottom), w: Math.round(r.width), h: Math.round(r.height) },
      focusInModal: m.contains(document.activeElement),
      ...tabFacts,
    };
  })()`);
  const waitReport = (label) => b.waitFor(`!!document.querySelector('#modal-root .ai-report')`, 8000, label || 'report modal');
  const waitClosed = (label) => b.waitFor(`!document.querySelector('#modal-root .ai-report')`, 5000, label || 'report closed');
  const waitTrue = async (expr, ms, label) => {
    try {
      await b.waitFor(expr, ms, label || 'cond');
      return true;
    } catch {
      return false;
    }
  };

  // ── A. boot → base save ──────────────────────────────────────────────────────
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
  check('fresh save: reportSeen null, aiReportAuto true by default', base.ai.reportSeen === null && base.settings.aiReportAuto === true, JSON.stringify({ seen: base.ai.reportSeen, auto: base.settings.aiReportAuto }));

  // ── B. forecast job completes → report auto-opens, time frozen, close resumes at same speed ──
  await withSave(jobSave('forecast'));
  await waitReport('forecast report');
  const m1 = await modalInfo();
  const s1 = await getSave();
  const exp1 = expectedLines(s1, 'forecast', 'th');
  const key1 = `forecast:${s1.ai.lastJob.clock}`;
  check('forecast: ONE report card in #modal-root with header, +8 XP meta, close + goto actions',
    m1.open && m1.reports === 1 && m1.backdrops === 1 && m1.job === 'forecast' && m1.title.includes(L('th', 'ai.queue.forecast')) && /\+8 XP/.test(m1.meta) && m1.actions.some((a) => a.action === 'ai-report-close') && m1.actions.some((a) => a.action === 'ai-report-goto' && a.tab === 'command') && m1.focusInModal && m1.bodyClass,
    JSON.stringify({ job: m1.job, title: m1.title, meta: m1.meta, actions: m1.actions }));
  check('forecast: analysis lines equal aiReportNarrative(save) in TH, no unfilled params / STALE',
    sameLines(m1.lines, exp1) && m1.lines.every((l) => l.length > 10 && !/[{}]/.test(l) && !/STALE/i.test(l)),
    JSON.stringify({ got: m1.lines, want: exp1 }));
  check('forecast: canvas drawn from real state (opaque pixels, non-zero hash, aria label)',
    !!m1.canvas && m1.canvas.w > 600 && m1.canvas.cssW >= 600 && m1.canvas.h > 180 && m1.canvas.opaque > 50 && m1.canvas.hash !== 0 && m1.canvas.label === L('th', 'ai.report.canvas.forecast'),
    JSON.stringify(m1.canvas));
  const h1 = await hist();
  check('forecast: per-job cue aiForecast played at completion; report marked seen in the save',
    h1.includes('aiForecast') && s1.ai.reportSeen === key1 && s1.settings.speed === 4,
    JSON.stringify({ cue: h1.slice(-4), seen: s1.ai.reportSeen, key: key1 }));
  await b.shot('s17e-1440-forecast');
  const t0 = await topClock();
  const c0 = s1.clockMin;
  await sleep(1100);
  const t1 = await topClock();
  check('time is frozen while the card is open (topbar clock unchanged over 1.1 s at 4×)', t0 === t1 && t0.length > 3, JSON.stringify({ before: t0, after: t1 }));
  await b.click('#modal-root .ai-report-actions .btn-primary');
  await waitClosed('close button');
  await sleep(120);
  const s2 = await getSave();
  check('closing via the button resumes at the SAME speed (4×) and the clock did not advance while open',
    s2.settings.speed === 4 && s2.clockMin <= c0 + 2 && s2.clockMin >= c0 && s2.ai.reportSeen === key1 && (await modalInfo()).open === false,
    JSON.stringify({ before: c0, afterClose: s2.clockMin, speed: s2.settings.speed }));
  const ta = await topClock();
  await sleep(800);
  const tb = await topClock();
  check('after closing, game time runs again at the same speed (topbar clock advances)', ta !== tb && ta.length > 3 && tb.length > 3, JSON.stringify({ closed: ta, later: tb }));

  // ── C. re-read from the results row, close with Esc ───────────────────────────
  await openTab('ai');
  const seenRow = await modalInfo();
  check('AI tab: results row shows REPORT (seen, not fresh); rail dot not lit by the seen report',
    seenRow.reportRow && !seenRow.fresh && !seenRow.railAiAlert, JSON.stringify({ row: seenRow.reportRow, fresh: seenRow.fresh, rail: seenRow.railAiAlert }));
  await b.click('#stage .tab.is-active .ai-res-row.is-report [data-action="ai-open-report"]');
  await waitReport('re-open from results');
  const m2 = await modalInfo();
  check('re-opening from the results row shows the same forecast report again (still one card)',
    m2.open && m2.job === 'forecast' && m2.reports === 1 && m2.lines.length === exp1.length && m2.lines[0] === exp1[0] && m2.lines[1] === exp1[1] && m2.lines[2].includes('°C') && m2.canvas.opaque > 50,
    JSON.stringify({ job: m2.job, reports: m2.reports, got: m2.lines, exp: exp1 }));
  await b.key('Escape', 'Escape');
  await waitClosed('Esc close');
  check('Esc closes the report card (and removes the body lock)', (await modalInfo()).open === false && !(await b.eval(`document.body.classList.contains('has-ai-report')`)), '');

  // ── D. diagnose: backdrop close + visual ─────────────────────────────────────
  await withSave(jobSave('diagnose'));
  await waitReport('diagnose report');
  const m3 = await modalInfo();
  const sD = await getSave();
  const hD = await hist();
  await b.shot('s17e-1440-diagnose');
  check('diagnose: card opens with aiDiagnose cue, own canvas label, FARM goto, and lines matching the save',
    m3.job === 'diagnose' && hD.includes('aiDiagnose') && m3.canvas.label === L('th', 'ai.report.canvas.diagnose') && m3.canvas.opaque > 50 && m3.actions.some((a) => a.action === 'ai-report-goto' && a.tab === 'farm') && sameLines(m3.lines, expectedLines(sD, 'diagnose', 'th')),
    JSON.stringify({ cue: hD.slice(-4), got: m3.lines, want: expectedLines(sD, 'diagnose', 'th') }));
  await b.click('#modal-root .modal-backdrop');
  await waitClosed('backdrop close');
  check('clicking the backdrop closes the report card', (await modalInfo()).open === false, '');

  // ── E. ruleSuggest: suggestions in the card, ADD adds a real rule and redraws ──
  await withSave(jobSave('ruleSuggest', (s) => { s.operator.stress = 84; s.energy.battery.tempC = 46; return s; }));
  await waitReport('ruleSuggest report');
  const m4 = await modalInfo();
  const sR1 = await getSave();
  const hR = await hist();
  await b.shot('s17e-1440-rulesuggest');
  check('ruleSuggest: card lists suggestions with ADD buttons, aiRuleSuggest cue, ENERGY goto, 3 analysis lines',
    m4.job === 'ruleSuggest' && hR.includes('aiRuleSuggest') && m4.sug.length >= 1 && m4.sug[0].includes(L('th', 'ai.results.add')) && m4.actions.some((a) => a.action === 'ai-report-goto' && a.tab === 'energy') && sameLines(m4.lines, expectedLines(sR1, 'ruleSuggest', 'th')),
    JSON.stringify({ sug: m4.sug.length, got: m4.lines }));
  const rulesBefore = sR1.rules.length;
  await b.click('#modal-root [data-action="ai-add-suggestion"]');
  await sleep(420);
  const m5 = await modalInfo();
  const sR2 = await getSave();
  check('ruleSuggest: pressing ADD inside the card adds one real rule and the open card re-renders (fewer suggestions, new lines)',
    sR2.rules.length === rulesBefore + 1 && m5.open && m5.job === 'ruleSuggest' && m5.sug.length === m4.sug.length - 1 && sameLines(m5.lines, expectedLines(sR2, 'ruleSuggest', 'th')),
    JSON.stringify({ rules: [rulesBefore, sR2.rules.length], sug: [m4.sug.length, m5.sug.length], lines: m5.lines }));
  await b.click('#modal-root .ai-report-x');
  await waitClosed('X close');
  check('the X button in the header closes the report card', (await modalInfo()).open === false, '');

  // ── F. audit job + War-ROOM goto + screenshot ────────────────────────────────
  await withSave(jobSave('audit'));
  await waitReport('audit report');
  const m6 = await modalInfo();
  const sA = await getSave();
  const hA = await hist();
  await b.shot('s17e-1440-audit');
  check('audit: card opens with aiAudit cue, audit canvas label, WAR-ROOM goto, lines matching the save',
    m6.job === 'audit' && hA.includes('aiAudit') && m6.canvas.label === L('th', 'ai.report.canvas.audit') && m6.canvas.opaque > 50 && m6.actions.some((a) => a.action === 'ai-report-goto' && a.tab === 'warroom') && sameLines(m6.lines, expectedLines(sA, 'audit', 'th')),
    JSON.stringify({ cue: hA.slice(-4), got: m6.lines }));
  await b.click('#modal-root .ai-report-actions .btn-primary');
  await waitClosed('audit close');

  // ── G. crisis active → no auto-open; fresh REPORT READY + rail dot; flush after resolving ──
  await withSave(jobSave('forecast', (s) => {
    s.crisis.active = { id: 'sensor_drift', startedClock: s.clockMin, deadlineClock: s.clockMin + 900, defaultChoice: 'recalibrate', severity: 'warn', meta: {} };
    return s;
  }));
  // S53: S22 auto-opens the DECISION MATRIX popup for the active crisis and pauses game time while it
  // is open. A player who wants to deal with it later presses "decide later" (or Esc) — do the
  // same, so the AI job can finish while the crisis stays active.
  const crisisPopup = await waitTrue(`!!document.querySelector('#modal-root .decision-modal[data-decision-kind="crisis"]')`, 5000);
  check('crisis at boot opens its DECISION MATRIX popup with time paused', crisisPopup, '');
  if (crisisPopup) {
    await b.click('#modal-root [data-action="decision-later"]');
    await waitTrue(`!document.querySelector('#modal-root .decision-modal')`, 4000);
  }
  await openTab('ai');
  await b.waitFor(`!!document.querySelector('#stage .tab.is-active .ai-res-row.is-report.is-fresh')`, 8000, 'fresh report row during crisis');
  await sleep(400);
  const g1 = await modalInfo();
  const sG = await getSave();
  check('crisis active: no report auto-opens; result row shows fresh REPORT READY, AI rail dot lit, report unseen in save',
    g1.open === false && g1.reportRow && g1.fresh && g1.railAiAlert && sG.ai.reportSeen === null && (sG.ai.lastJob === null || sG.ai.lastJob.jobId === 'forecast'),
    JSON.stringify({ open: g1.open, row: g1.reportRow, fresh: g1.fresh, rail: g1.railAiAlert, seen: sG.ai.reportSeen, last: sG.ai.lastJob }));
  await b.shot('s17e-1440-report-ready');
  await openTab('warroom');
  await b.waitFor(`!!document.querySelector('#stage .tab.is-active [data-action="crisis-choice"]:not([disabled])')`, 5000, 'crisis choice');
  await b.click('#stage .tab.is-active [data-action="crisis-choice"]:not([disabled])');
  await waitReport('deferred report after crisis resolved');
  const mG = await modalInfo();
  const sG2 = await getSave();
  check('resolving the crisis flushes the deferred report once (forecast card, now seen)',
    mG.open && mG.job === 'forecast' && mG.reports === 1 && sG2.ai.lastJob && sG2.ai.reportSeen === `forecast:${sG2.ai.lastJob.clock}`,
    JSON.stringify({ job: mG.job, reports: mG.reports, seen: sG2.ai.reportSeen, clock: sG2.ai.lastJob && sG2.ai.lastJob.clock }));
  await b.key('Escape', 'Escape');
  await waitClosed('deferred close');

  // ── H. auto-open off → no auto-open; manual open works; toggle persists ───────
  await withSave(jobSave('forecast', {}, { auto: false, speed: 4 }));
  await openTab('ai');
  await b.waitFor(`!!document.querySelector('#stage .tab.is-active .ai-res-row.is-report.is-fresh')`, 8000, 'fresh report row (auto off)');
  await sleep(400);
  const hOff = await modalInfo();
  const sH = await getSave();
  const toggleOff = await b.eval(`!!document.querySelector('#stage .tab.is-active [data-b="reportAuto"]') && !document.querySelector('#stage .tab.is-active [data-b="reportAuto"]').classList.contains('is-on')`);
  check('auto-open OFF: no card opens, row stays fresh REPORT READY, report unseen, toggle shown off in AI node card',
    hOff.open === false && hOff.reportRow && hOff.fresh && sH.ai.reportSeen === null && sH.settings.aiReportAuto === false && toggleOff,
    JSON.stringify({ open: hOff.open, fresh: hOff.fresh, auto: sH.settings.aiReportAuto, toggleOff }));
  await b.click('#stage .tab.is-active .ai-res-row.is-report [data-action="ai-open-report"]');
  await waitReport('manual open with auto off');
  const mH = await modalInfo();
  check('with auto-open off the report still opens manually from REPORT READY', mH.open && mH.job === 'forecast' && mH.reports === 1, '');
  await b.key('Escape', 'Escape');
  await waitClosed('manual close');
  await b.click('#stage .tab.is-active [data-b="reportAuto"]');
  await sleep(320);
  const sH2 = await getSave();
  const toggleOn = await b.eval(`document.querySelector('#stage .tab.is-active [data-b="reportAuto"]').classList.contains('is-on')`);
  check('the AI node toggle flips auto-open back on and persists', sH2.settings.aiReportAuto === true && toggleOn, JSON.stringify({ auto: sH2.settings.aiReportAuto }));

  // ── I. reload after a seen report → no replay ────────────────────────────────
  const seenSave = JSON.parse(JSON.stringify(s2)); // forecast report seen + closed at 4× → make it a clean saved state
  await b.goto(BASE.replace(/\?.*$/, '') + 'manifest.webmanifest');
  await b.eval(`(() => { try { const s = ${JSON.stringify(JSON.stringify(seenSave))}; const o = JSON.parse(s); o.settings.speed = 0; o.tutorial.active = false; o.tutorial.mode = 'off'; localStorage.setItem(${JSON.stringify(SAVE_KEY)}, JSON.stringify(o)); localStorage.removeItem(${JSON.stringify(PREFS_KEY)}); } catch { return false; } return true; })()`);
  await b.goto(BASE);
  await b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 15000, 'reload seen');
  await sleep(450);
  await unlockAudio();
  await openTab('ai');
  const hRel = await modalInfo();
  const sRel = await getSave();
  check('reload: the already-seen report does not replay (no card), row exists but is not fresh, reportSeen kept',
    hRel.open === false && hRel.reportRow && !hRel.fresh && sRel.ai.reportSeen === key1,
    JSON.stringify({ open: hRel.open, row: hRel.reportRow, fresh: hRel.fresh, seen: sRel.ai.reportSeen }));

  // ── J. reduce motion → static canvas frame ────────────────────────────────────
  await withSave(jobSave('forecast', {}, { reduceMotion: true }));
  await waitReport('reduce-motion report');
  const rA = await modalInfo();
  await sleep(450);
  const rB = await modalInfo();
  check('reduce motion: canvas is drawn once and stays static (same pixel hash after 450 ms)',
    !!rA.canvas && rA.canvas.opaque > 50 && rA.canvas.hash !== 0 && rA.canvas.hash === rB.canvas.hash,
    JSON.stringify({ a: rA.canvas && rA.canvas.hash, b: rB.canvas && rB.canvas.hash }));
  await b.shot('s17e-1440-forecast-reduce');
  await b.click('#modal-root .ai-report-actions .btn-primary');
  await waitClosed('reduce close');

  // ── K. EN report ──────────────────────────────────────────────────────────────
  await withSave(jobSave('forecast', {}, { lang: 'en' }));
  await waitReport('EN report');
  const mE = await modalInfo();
  const sE = await getSave();
  check('EN: report title, meta, canvas label, analysis lines and CLOSE button are English and match the save',
    mE.title.includes(L('en', 'ai.queue.forecast')) && mE.meta.includes('accuracy') && mE.canvas.label === L('en', 'ai.report.canvas.forecast') && mE.actions.some((a) => a.action === 'ai-report-close' && a.text === 'CLOSE') && sameLines(mE.lines, expectedLines(sE, 'forecast', 'en')),
    JSON.stringify({ title: mE.title, got: mE.lines }));
  await b.click('#modal-root .ai-report-actions .btn-primary');
  await waitClosed('EN close');

  // ── L. viewports 1280×800 and 1920×1080 with the card open ───────────────────
  for (const [w, h] of [[1280, 800], [1920, 1080]]) {
    await b.viewport(w, h);
    await withSave(jobSave('forecast'));
    await waitReport(`report ${w}`);
    const mv = await modalInfo();
    const inView = mv.rect.l >= 0 && mv.rect.t >= 0 && mv.rect.r <= mv.vw && mv.rect.b <= mv.vh;
    check(`${w}×${h}: report card fits the viewport (≤720×520), page does not scroll, canvas still drawn`,
      mv.open && inView && mv.rect.w <= 722 && mv.rect.h <= 522 && fits(mv.doc) && mv.canvas.opaque > 50,
      JSON.stringify({ rect: mv.rect, vw: mv.vw, vh: mv.vh, doc: mv.doc }));
    await b.shot(`s17e-${w}-forecast`);
    await b.click('#modal-root .ai-report-actions .btn-primary');
    await waitClosed(`close ${w}`);
  }

  // ── M. old save without reportSeen / aiReportAuto hydrates to null / on ──────
  await b.viewport(1440, 900);
  await withSave((s) => {
    jobSave('forecast', {}, { speed: 0 })(s);
    delete s.ai.reportSeen;
    delete s.settings.aiReportAuto;
    s.ai.active = null;
    return s;
  });
  await sleep(350);
  await openTab('ai');
  const oldToggleOn = await b.eval(`document.querySelector('#stage .tab.is-active [data-b="reportAuto"]')?.classList.contains('is-on') === true`);
  const oldOpen = (await modalInfo()).open;
  await b.click('#stage .tab.is-active [data-b="reportAuto"]');
  await sleep(320);
  const sOld = await getSave();
  check('old save (no reportSeen / aiReportAuto): hydrates to reportSeen null + auto-open ON (toggle on, no modal); first toggle writes auto=false + reportSeen null',
    oldToggleOn && oldOpen === false && sOld.ai.reportSeen === null && sOld.settings.aiReportAuto === false,
    JSON.stringify({ toggle: oldToggleOn, open: oldOpen, seen: sOld.ai.reportSeen, auto: sOld.settings.aiReportAuto }));
  await b.click('#stage .tab.is-active [data-b="reportAuto"]');
  await sleep(200);

  const errs = b.errors.filter((e) => !/favicon\.ico/.test(String(e)));
  check('no console errors / uncaught exceptions during the whole S17e run', errs.length === 0, JSON.stringify(errs.slice(0, 4)));
} finally {
  await b.close();
}
const passed = results.filter((r) => r.ok).length;
console.log(`\nqa:s17e ${passed}/${results.length} passed`);
if (passed !== results.length) process.exit(1);
