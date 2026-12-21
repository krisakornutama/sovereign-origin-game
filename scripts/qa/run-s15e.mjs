// scripts/qa/run-s15e.mjs — S15e browser QA: Cyber AI monitor (MANUAL default / AUTO opt-in).
// Covers: MANUAL strip default (no AI action, override disabled, empty log), AUTO switch + toasts,
// real breach → PROPOSE review window (is-pending, plain-language status, layer rows still OFF),
// 20 min later → FIX (layers re-enabled, FIXED decision, info alert toast), OVERRIDE (AI stops,
// layers revert, MANUAL restored, toast), AUTO → MANUAL switch, persisted save state, EN labels,
// strip + cards fit without page scroll at 1440×900, 1280×800 and 1920×1080, no console errors.
// Usage: start `npm run dev` (or set QA_URL), then `node scripts/qa/run-s15e.mjs`.
// Screenshots → .qa/s15e-*.png.
import { launch, sleep } from './cdp.mjs';
import { setLang, t } from '../../src/i18n.js';

const BASE = (process.env.QA_URL || 'http://localhost:5173/') + '?incident=0';
const SAVE_KEY = 'sovereign-origin-os.save.v1';
const results = [];
function check(name, cond, detail = '') {
  results.push({ name, ok: !!cond, detail });
  const text = detail ? String(detail).replace(/\s+/g, ' ') : '';
  console.log(`${cond ? 'ok  ' : 'FAIL'} ${name}${text ? ` — ${text.slice(0, 300)}` : ''}`);
}
const L = (lang, key, params) => { setLang(lang); return t(key, params); };
setLang('th');

const b = await launch({ port: 9365, profile: 'profile-s15e' });
try {
  const saveExpr = `(() => { try { return JSON.parse(localStorage.getItem(${JSON.stringify(SAVE_KEY)}) || 'null'); } catch { return null; } })()`;
  const getSave = () => b.eval(saveExpr);
  const hist = () => b.eval(`(window.OUTPOST_DEBUG ? window.OUTPOST_DEBUG.audio().history.map((h) => h.name) : [])`);
  const armToasts = () => b.eval(`(() => {
    window.__toasts = [];
    const r = document.getElementById('toast-root');
    window.__toastMo && window.__toastMo.disconnect();
    const scan = () => { for (const n of r.querySelectorAll('.toast .toast-text')) { const x = n.textContent; if (!window.__toasts.includes(x)) window.__toasts.push(x); } };
    window.__toastMo = new MutationObserver(scan);
    window.__toastMo.observe(r, { childList: true, subtree: true });
    scan();
  })()`);
  const toasts = () => b.eval(`window.__toasts || []`);

  const aiInfo = () => b.eval(`(() => {
    const view = document.querySelector('.war-view-cyber');
    const strip = view ? view.querySelector('[data-b="aiStrip"]') : null;
    const q = (s) => (strip ? strip.querySelector(s) : null);
    const r = strip ? strip.getBoundingClientRect() : null;
    const vr = view ? view.getBoundingClientRect() : null;
    const doc = document.documentElement;
    const items = strip ? Array.from(strip.querySelectorAll('.ai-log-item')) : [];
    const btns = strip ? Array.from(strip.querySelectorAll('.ai-seg-btn, .ai-override')) : [];
    const cards = view ? Array.from(view.querySelectorAll('.card')) : [];
    const crs = cards.map((c) => c.getBoundingClientRect());
    const defStates = {};
    if (view) view.querySelectorAll('[data-b^="defState-"]').forEach((el) => { defStates[el.dataset.b.replace('defState-', '')] = { text: el.textContent.trim(), off: el.classList.contains('is-off') }; });
    const lg = q('[data-b="aiLog"]');
    const txt = (el) => (el ? el.textContent.trim() : null);
    const card = strip ? strip.closest('.card') : null;
    const cardRect = card ? card.getBoundingClientRect() : null;
    const prevSec = strip ? strip.previousElementSibling : null;
    const prevRect = prevSec ? prevSec.getBoundingClientRect() : null;
    const lgr = lg ? lg.getBoundingClientRect() : null;
    return {
      viewVisible: !!(view && getComputedStyle(view).display !== 'none' && vr && vr.width > 10 && vr.height > 10),
      hasStrip: !!strip,
      visible: !!(strip && r && r.width > 10 && r.height > 10),
      inView: !!(r && vr && r.top >= vr.top - 1 && r.bottom <= vr.bottom + 1 && r.left >= vr.left - 1 && r.right <= vr.right + 1),
      inVp: !!(r && r.top >= 0 && r.bottom <= innerHeight + 1 && r.left >= 0 && r.right <= innerWidth + 1),
      modeChip: txt(q('[data-b="aiModeChip"]')),
      modeChipCls: q('[data-b="aiModeChip"]') ? q('[data-b="aiModeChip"]').className : null,
      manualLabel: txt(q('[data-b="aiManual"]')),
      autoLabel: txt(q('[data-b="aiAuto"]')),
      manualPressed: q('[data-b="aiManual"]') ? q('[data-b="aiManual"]').getAttribute('aria-pressed') : null,
      autoPressed: q('[data-b="aiAuto"]') ? q('[data-b="aiAuto"]').getAttribute('aria-pressed') : null,
      status: txt(q('[data-b="aiStatus"]')),
      overrideLabel: txt(q('[data-b="aiOverride"]')),
      overrideDisabled: q('[data-b="aiOverride"]') ? q('[data-b="aiOverride"]').disabled : null,
      overrideTitle: q('[data-b="aiOverride"]') ? q('[data-b="aiOverride"]').title : null,
      overrideCls: q('[data-b="aiOverride"]') ? q('[data-b="aiOverride"]').className : null,
      logEmpty: txt(q('.ai-log-empty')),
      logCount: items.length,
      logItems: items.map((el) => ({
        cls: el.className,
        time: txt(el.querySelector('i')),
        tag: txt(el.querySelector('b')),
        attack: txt(el.querySelector('em')) || '',
        text: txt(el.querySelector('span')),
      })),
      stripCls: strip ? strip.className : null,
      clipped: btns.filter((x) => x.scrollWidth > x.clientWidth + 1).length,
      stripScroll: strip ? { sw: strip.scrollWidth, cw: strip.clientWidth, sh: strip.scrollHeight, ch: strip.clientHeight } : null,
      logScroll: lg ? { sw: lg.scrollWidth, cw: lg.clientWidth, sh: lg.scrollHeight, ch: lg.clientHeight } : null,
      logItemsVisible: lg ? items.filter((el) => { const ir = el.getBoundingClientRect(); return ir.top >= lgr.top - 1 && ir.bottom <= lgr.bottom + 1 && ir.width > 10 && ir.height > 8; }).length : 0,
      cardCount: cards.length,
      cardsFit: !!(vr && crs.length === 5 && crs.every((c) => c.top >= vr.top - 1 && c.bottom <= vr.bottom + 1 && c.left >= vr.left - 1 && c.right <= vr.right + 1 && c.width > 10 && c.height > 10)),
      inCard: !!(r && cardRect && card.classList.contains('crypto-card') && r.top >= cardRect.top - 1 && r.bottom <= cardRect.bottom + 1 && r.left >= cardRect.left - 1 && r.right <= cardRect.right + 1),
      stripsClear: !!(r && cardRect && card.classList.contains('crypto-card') && (!prevRect || prevRect.bottom <= r.top + 0.5) && r.bottom <= cardRect.bottom - 1 && r.top >= cardRect.top - 1),
      defStates,
      doc: { sw: doc.scrollWidth, cw: doc.clientWidth, sh: doc.scrollHeight, ch: doc.clientHeight, iw: innerWidth, ih: innerHeight },
      viewRect: vr ? { t: Math.round(vr.top), b: Math.round(vr.bottom), h: Math.round(vr.height), w: Math.round(vr.width) } : null,
      stripRect: r ? { t: Math.round(r.top), b: Math.round(r.bottom), h: Math.round(r.height), w: Math.round(r.width) } : null,
    };
  })()`);

  const noScroll = (i) => i.doc.sw <= i.doc.cw + 1 && i.doc.sh <= i.doc.ch + 1;

  async function unlockAudio() {
    await b.key('Shift', 'ShiftLeft');
    await sleep(200);
  }
  async function withSave(mutator) {
    const save = await getSave();
    const next = mutator(JSON.parse(JSON.stringify(save)));
    await b.goto(BASE.replace(/\?.*$/, '') + 'manifest.webmanifest');
    await b.eval(`(() => { try { localStorage.setItem(${JSON.stringify(SAVE_KEY)}, ${JSON.stringify(JSON.stringify(next))}); } catch { return false; } return true; })()`);
    await b.goto(BASE);
    await b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 15000, 'boot reload');
    await sleep(260);
    await unlockAudio();
    await sleep(100);
    return next;
  }
  async function openTab(tab) {
    await b.click(`[data-action="set-tab"][data-tab="${tab}"]`);
    await b.waitFor(`!!document.querySelector('#stage .tab.is-active[data-tab="${tab}"]')`, 5000, `tab ${tab}`);
    await sleep(280);
  }
  async function setLangUi(lang) {
    await b.click(`[data-action="set-lang"][data-lang="${lang}"]`);
    await b.waitFor(`document.documentElement.dataset.lang === ${JSON.stringify(lang)}`, 5000, `lang ${lang}`);
    await sleep(320);
  }
  const waitSave = (expr, label, timeout = 6000) => b.waitFor(`(() => { const s = ${saveExpr}; return !!(s && (${expr})); })()`, timeout, label);

  // Labels (TH)
  const TH = {
    manual: L('th', 'cyber.ai.manual'), auto: L('th', 'cyber.ai.auto'),
    chipManual: L('th', 'cyber.ai.chipManual'), chipAuto: L('th', 'cyber.ai.chipAuto'),
    statusManual: L('th', 'cyber.ai.statusManual'), statusAuto: L('th', 'cyber.ai.statusAuto', { min: 20 }),
    logEmpty: L('th', 'cyber.ai.logEmpty'), override: L('th', 'cyber.ai.override'), hint: L('th', 'cyber.ai.overrideHint'),
    tagPropose: L('th', 'cyber.ai.tag.propose'), tagFix: L('th', 'cyber.ai.tag.fix'), tagOverride: L('th', 'cyber.ai.tag.override'),
    sqli: L('th', 'cyber.kind.sqli'),
    waf: L('th', 'cyber.layer.waf'), param: L('th', 'cyber.layer.param'),
    on: L('th', 'cyber.state.on'), off: L('th', 'cyber.state.off'),
    toastOn: L('th', 'toast.cyber_ai_on'), toastOff: L('th', 'toast.cyber_ai_off'),
  };
  TH.layers = `${TH.waf} + ${TH.param}`;
  TH.toastOverride = L('th', 'toast.cyber_ai_override', { layers: TH.layers });
  TH.alertFix = L('th', 'alert.cyber_ai_fix', { attack: TH.sqli, layers: TH.layers, minutes: 20, source: 'auto' });
  TH.rowFix = L('th', 'cyber.ai.row.fix', { layers: TH.layers, min: 20 });
  TH.rowOverride = L('th', 'cyber.ai.row.override', { layers: TH.layers, min: 20 });
  TH.statusFix = L('th', 'cyber.ai.statusFixed', { layers: TH.layers });

  // ── A. fresh boot → base save (speed 0, MANUAL) ─────────────────────────────────────────
  await b.viewport(1440, 900);
  await b.goto(BASE);
  await b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 15000, 'boot');
  await sleep(320);
  await unlockAudio();
  await b.click('[data-action="set-speed"][data-speed="0"]');
  await waitSave('s.settings.speed === 0', 'speed 0');
  await b.waitFor(saveExpr + ' !== null', 8000, 'first save');
  const base = JSON.parse(JSON.stringify(await getSave()));
  const baseAi = base.cyber && base.cyber.ai ? base.cyber.ai : null;
  check('fresh save ships the Cyber AI monitor in MANUAL with an empty decision log',
    !!baseAi && baseAi.mode === 'manual' && Array.isArray(baseAi.decisions) && baseAi.decisions.length === 0 && baseAi.pending === null && baseAi.lastFix === null,
    JSON.stringify(baseAi));

  const prep = (s, extra) => {
    Object.assign(s, JSON.parse(JSON.stringify(base)));
    s.clockMin = 600;
    s.settings.speed = 0;
    s.settings.warView = 'cyber';
    s.settings.lang = 'th';
    s.settings.muted = false;
    s.settings.reduceMotion = false;
    s.cyber.defenses = { waf: true, canonical: true, param: true, rateLimit: true, hmac: true };
    s.cyber.ai = { mode: 'manual', pending: null, seenBreaches: 0, lastFix: null, decisions: [] };
    if (extra) extra(s);
    return s;
  };

  // ── B. MANUAL default strip (1440×900, TH) ──────────────────────────────────────────────
  await withSave((s) => prep(s));
  await openTab('warroom');
  await b.waitFor(`(() => { const v = document.querySelector('.war-view-cyber'); return !!(v && getComputedStyle(v).display !== 'none' && v.querySelector('[data-b="aiStrip"]')); })()`, 5000, 'cyber view');
  await sleep(300);
  const man = await aiInfo();
  check('MANUAL default (TH, 1440×900): strip is visible inside the cyber view, 5 bento cards kept, no page scroll',
    man.viewVisible && man.hasStrip && man.visible && man.inView && man.inVp && man.inCard && man.cardCount === 5 && man.cardsFit && man.stripsClear && man.clipped === 0 && noScroll(man),
    JSON.stringify({ view: man.viewVisible, inView: man.inView, cards: man.cardCount, cardsFit: man.cardsFit, clear: man.stripsClear, clipped: man.clipped, doc: man.doc, rects: [man.viewRect, man.stripRect] }));
  check('MANUAL default: segmented control shows MANUAL pressed / AUTO unpressed, MANUAL chip + watch-only status, OVERRIDE disabled, empty log hint',
    man.manualLabel === TH.manual && man.autoLabel === TH.auto && man.manualPressed === 'true' && man.autoPressed === 'false' &&
      man.modeChip === TH.chipManual && /is-manual/.test(man.modeChipCls) && man.status === TH.statusManual &&
      man.overrideLabel === TH.override && man.overrideTitle === TH.hint && man.overrideDisabled === true &&
      man.logEmpty === TH.logEmpty && man.logCount === 0 && !/is-auto|is-pending/.test(man.stripCls),
    JSON.stringify({ chip: man.modeChip, status: man.status, overrideDisabled: man.overrideDisabled, logEmpty: man.logEmpty }));
  await b.shot('s15e-1440-manual-th');

  // ── C. switch to AUTO (idle) → toast + saved mode ───────────────────────────────────────
  await armToasts();
  await b.click('[data-action="cyber-ai-mode"][data-mode="auto"]');
  await waitSave("s.cyber.ai.mode === 'auto'", 'save auto mode');
  await sleep(360);
  const autoIdle = await aiInfo();
  const toastsOn = await toasts();
  check('AUTO switch: control flips, AUTO chip + watching status (TH), OVERRIDE still disabled with no pending/fix, MANUAL→AUTO toast shown, mode persisted',
    autoIdle.manualPressed === 'false' && autoIdle.autoPressed === 'true' && /is-auto/.test(autoIdle.modeChipCls) && !/is-pending/.test(autoIdle.modeChipCls) &&
      autoIdle.modeChip === TH.chipAuto && autoIdle.status === TH.statusAuto && autoIdle.overrideDisabled === true && /is-auto/.test(autoIdle.stripCls) &&
      autoIdle.logCount === 0 && autoIdle.logEmpty === TH.logEmpty && toastsOn.includes(TH.toastOn) && noScroll(autoIdle),
    JSON.stringify({ chip: autoIdle.modeChip, status: autoIdle.status, disabled: autoIdle.overrideDisabled, toasts: toastsOn }));
  await b.shot('s15e-1440-auto-idle-th');

  // ── D. real breach while AUTO → PROPOSE review window → FIX after 20 game minutes ───────
  await withSave((s) => prep(s, (x) => {
    x.clockMin = 660;
    x.settings.speed = 1;
    x.cyber.defenses = { waf: false, canonical: true, param: false, rateLimit: true, hmac: true };
    x.cyber.ai = { mode: 'auto', pending: null, seenBreaches: 0, lastFix: null, decisions: [] };
    x.cyber.threat.breaches = 1;
    x.cyber.threat.lastBreachClock = 659;
    x.cyber.threat.lastAttackClock = 659;
    x.cyber.threat.log = [{ atClock: 659, attackId: 'sqli', kind: 'sqli', breached: true, layer: 'origin', code: 'ok', source: 'auto', effect: { type: 'tamper', value: 0, extra: 0, detail: 'qa-breach' } }];
  }));
  await armToasts();
  await openTab('warroom');
  let sawPending = false;
  try {
    await b.waitFor(`!!document.querySelector('.war-view-cyber .cyber-ai.is-pending')`, 7000, 'auto pending');
    sawPending = true;
  } catch { /* reported below */ }
  const pend = await aiInfo();
  const pendingChipOk = [20, 19, 18, 17, 16].some((m) => pend.modeChip === L('th', 'cyber.ai.chipPending', { min: m }));
  const pendLog = pend.logItems[0] || {};
  check('AUTO + real breach: strip turns pending (amber), PROPOSE decision logged, status names the attack + both OFF layers, OVERRIDE armed',
    sawPending && /is-pending/.test(pend.stripCls) && pendingChipOk && /is-pending/.test(pend.modeChipCls) && pend.autoPressed === 'true' &&
      pend.overrideDisabled === false && /is-armed/.test(pend.overrideCls) &&
      pend.status.includes(TH.sqli) && pend.status.includes(TH.waf) && pend.status.includes(TH.param) && pend.status !== TH.statusAuto &&
      pend.logCount === 1 && pend.logItems[0].tag === TH.tagPropose && pend.logItems[0].cls.includes('is-propose') && pend.logItems[0].attack === TH.sqli && pend.logItems[0].text.includes(TH.waf) &&
      pend.inCard && pend.stripsClear && pend.logItemsVisible === 1,
    JSON.stringify({ sawPending, stripCls: pend.stripCls, chip: pend.modeChip, status: pend.status, log: pend.logItems }));
  check('PROPOSE leaves the real defense switches untouched: WAF + PARAM rows still OFF, CANONICAL/RATE/HMAC still ON',
    pend.defStates.waf && pend.defStates.waf.off === true && pend.defStates.waf.text === TH.off &&
      pend.defStates.param && pend.defStates.param.off === true && pend.defStates.param.text === TH.off &&
      ['canonical', 'rateLimit', 'hmac'].every((id) => pend.defStates[id] && pend.defStates[id].off === false && pend.defStates[id].text === TH.on) && pendLog.tag === TH.tagPropose,
    JSON.stringify(pend.defStates));
  if (sawPending) await b.shot('s15e-1440-auto-pending-th');

  let sawFix = false;
  try {
    await b.waitFor(`(() => {
      const s = document.querySelector('.war-view-cyber .cyber-ai[data-b="aiStrip"]');
      const items = s ? Array.from(s.querySelectorAll('.ai-log-item')) : [];
      return !!(s && !s.classList.contains('is-pending') && items[0] && items[0].querySelector('b') && items[0].querySelector('b').textContent.trim() === ${JSON.stringify(TH.tagFix)});
    })()`, 11000, 'auto fix');
    sawFix = true;
  } catch { /* reported below */ }
  await sleep(220);
  const fixed = await aiInfo();
  const toastsFix = await toasts();
  const histFix = await hist();
  const fixLog = fixed.logItems[0] || {};
  check('20 game minutes later: FIX decision logged, WAF + PARAM switched back ON, status says the layers were re-enabled',
    sawFix && fixed.logCount === 2 && fixLog.tag === TH.tagFix && fixLog.cls.includes('is-fix') && fixLog.attack === TH.sqli && fixLog.text === TH.rowFix &&
      fixed.defStates.waf && fixed.defStates.waf.off === false && fixed.defStates.waf.text === TH.on &&
      fixed.defStates.param && fixed.defStates.param.off === false && fixed.defStates.param.text === TH.on &&
      ['canonical', 'rateLimit', 'hmac'].every((id) => fixed.defStates[id].off === false) &&
      fixed.status === TH.statusFix && /is-auto/.test(fixed.stripCls) && !/is-pending/.test(fixed.modeChipCls) && fixed.modeChip === TH.chipAuto &&
      fixed.logItems[1].tag === TH.tagPropose && fixed.inCard && fixed.stripsClear && fixed.logItemsVisible === 2,
    JSON.stringify({ sawFix, status: fixed.status, log: fixed.logItems, defs: fixed.defStates }));
  check('FIX announces itself: plain-language info alert toast appears and the info cue plays',
    toastsFix.includes(TH.alertFix) && histFix.filter((n) => n === 'info').length >= 2,
    JSON.stringify({ toasts: toastsFix, infoCues: histFix.filter((n) => n === 'info').length }));
  check('after FIX, OVERRIDE is enabled so the player can still take control back', fixed.overrideDisabled === false && /is-armed/.test(fixed.overrideCls), JSON.stringify({ disabled: fixed.overrideDisabled, cls: fixed.overrideCls }));
  await b.shot('s15e-1440-auto-fixed-th');

  // ── E. OVERRIDE → AI stops, layers revert, MANUAL restored, persisted ──────────────────
  await b.click('[data-action="cyber-ai-override"]');
  await waitSave("s.cyber.ai.mode === 'manual' && s.cyber.ai.lastFix === null", 'override save');
  await sleep(360);
  const over = await aiInfo();
  const toastsOver = await toasts();
  const saveOver = await getSave();
  const overLog = over.logItems[0] || {};
  check('OVERRIDE: back to MANUAL, AI-re-enabled layers reverted (WAF/PARAM OFF again), untouched layers stay ON, decision log shows OVERRIDE',
    over.manualPressed === 'true' && over.autoPressed === 'false' && /is-manual/.test(over.modeChipCls) && over.modeChip === TH.chipManual && over.status === TH.statusManual &&
      over.overrideDisabled === true && !/is-auto|is-pending|is-armed/.test(over.stripCls + ' ' + over.overrideCls) &&
      over.defStates.waf.off === true && over.defStates.param.off === true && over.defStates.canonical.off === false && over.defStates.rateLimit.off === false && over.defStates.hmac.off === false &&
      over.logCount === 3 && overLog.tag === TH.tagOverride && overLog.cls.includes('is-override') && overLog.text === TH.rowOverride,
    JSON.stringify({ chip: over.modeChip, status: over.status, defs: over.defStates, log: over.logItems }));
  check('OVERRIDE toast names the reverted layers; save stores MANUAL, cleared lastFix and the 3-step decision trail (newest first)',
    toastsOver.includes(TH.toastOverride) &&
      saveOver.cyber.ai.mode === 'manual' && saveOver.cyber.ai.lastFix === null && saveOver.cyber.ai.pending === null &&
      saveOver.cyber.ai.decisions.map((d) => d.kind).join(',') === 'override,fix,propose' &&
      JSON.stringify(saveOver.cyber.defenses) === JSON.stringify({ waf: false, canonical: true, param: false, rateLimit: true, hmac: true }),
    JSON.stringify({ toasts: toastsOver, saveAi: saveOver.cyber.ai, defs: saveOver.cyber.defenses }));
  check('after OVERRIDE no pending review remains and the AI panel fits inside the crypto card without page scroll', noScroll(over) && over.inView && over.inCard && over.stripsClear && over.logCount === 3 && over.logItemsVisible >= 1, JSON.stringify({ scroll: over.doc, logScroll: over.logScroll, visible: over.logItemsVisible }));
  await b.shot('s15e-1440-override-th');

  // ── F. MANUAL run is a true no-op + mode switch back and forth ─────────────────────────
  await withSave((s) => prep(s, (x) => {
    x.clockMin = 660;
    x.settings.speed = 4;
    x.cyber.defenses = { waf: false, canonical: true, param: false, rateLimit: true, hmac: true };
    x.cyber.ai = { mode: 'manual', pending: null, seenBreaches: 0, lastFix: null, decisions: [] };
    x.cyber.threat.breaches = 1;
    x.cyber.threat.lastBreachClock = 659;
    x.cyber.threat.log = [{ atClock: 659, attackId: 'sqli', kind: 'sqli', breached: true, layer: 'origin', code: 'ok', source: 'auto', effect: { type: 'tamper', value: 0, extra: 0, detail: 'qa-breach' } }];
  }));
  await armToasts();
  await openTab('warroom');
  await sleep(4200); // > 20 game minutes at 4× (280 ms per game min → 1.4 s); wait extra in case of drift
  const man2 = await aiInfo();
  const man2Toasts = await toasts();
  check('MANUAL with the same breach + 20+ game minutes elapsed: WAF/PARAM stay OFF, no decision logged, no AI pending/proposal, no AI toast',
    man2.manualPressed === 'true' && man2.modeChip === TH.chipManual && man2.status === TH.statusManual && man2.overrideDisabled === true &&
      man2.logCount === 0 && man2.logEmpty === TH.logEmpty &&
      man2.defStates.waf.off === true && man2.defStates.param.off === true &&
      !man2Toasts.some((x) => x === TH.toastOn || x === TH.toastOverride || x.startsWith(L('th', 'alert.cyber_ai_propose').slice(0, 12))),
    JSON.stringify({ chip: man2.modeChip, log: man2.logItems, defs: man2.defStates, toasts: man2Toasts }));

  // Switch MANUAL → AUTO → MANUAL with speed 0 (saved mode + toasts, no decisions added).
  await withSave((s) => prep(s));
  await armToasts();
  await openTab('warroom');
  await b.click('[data-action="cyber-ai-mode"][data-mode="auto"]');
  await waitSave("s.cyber.ai.mode === 'auto'", 'save auto');
  await sleep(300);
  await b.click('[data-action="cyber-ai-mode"][data-mode="manual"]');
  await waitSave("s.cyber.ai.mode === 'manual'", 'save manual');
  await sleep(340);
  const back = await aiInfo();
  const toastsBack = await toasts();
  check('AUTO → MANUAL via the segmented control: labels/status return to MANUAL, both toasts shown, no AI decisions or defense changes',
    back.manualPressed === 'true' && back.autoPressed === 'false' && back.modeChip === TH.chipManual && back.status === TH.statusManual && back.overrideDisabled === true &&
      back.logCount === 0 && Object.values(back.defStates).every((d) => d.off === false) &&
      toastsBack.includes(TH.toastOn) && toastsBack.includes(TH.toastOff),
    JSON.stringify({ chip: back.modeChip, toasts: toastsBack, defs: back.defStates }));

  // ── G. EN labels + 1280×800 / 1920×1080 layouts with AUTO idle ─────────────────────────
  await b.click('[data-action="cyber-ai-mode"][data-mode="auto"]');
  await waitSave("s.cyber.ai.mode === 'auto'", 'save auto en');
  await sleep(6000); // let the mode-switch toasts expire so the layout screenshots are clean
  await setLangUi('en');
  await sleep(340);
  const en = await aiInfo();
  const EN = {
    manual: L('en', 'cyber.ai.manual'), auto: L('en', 'cyber.ai.auto'),
    chipAuto: L('en', 'cyber.ai.chipAuto'), statusAuto: L('en', 'cyber.ai.statusAuto', { min: 20 }),
    override: L('en', 'cyber.ai.override'), hint: L('en', 'cyber.ai.overrideHint'), logEmpty: L('en', 'cyber.ai.logEmpty'),
  };
  check('EN (1440×900): segmented labels, chip, watching status and OVERRIDE hint switch to English, strip still fits with no clipping or scroll',
    en.manualLabel === EN.manual && en.autoLabel === EN.auto && en.modeChip === EN.chipAuto && en.status === EN.statusAuto &&
      en.overrideLabel === EN.override && en.overrideTitle === EN.hint && en.logEmpty === EN.logEmpty &&
      en.overrideDisabled === true && en.clipped === 0 && en.inView && en.inVp && en.inCard && en.cardsFit && en.stripsClear && noScroll(en) &&
      en.stripScroll.sw <= en.stripScroll.cw + 1 && en.stripScroll.sh <= en.stripScroll.ch + 1,
    JSON.stringify({ labels: [en.manualLabel, en.autoLabel, en.overrideLabel], chip: en.modeChip, status: en.status, rects: [en.viewRect, en.stripRect], stripScroll: en.stripScroll, doc: en.doc }));
  await b.shot('s15e-1440-auto-en');

  await b.viewport(1280, 800);
  await sleep(460);
  const en1280 = await aiInfo();
  check('1280×800 (EN, AUTO): AI strip + 5 cards fit inside the cyber view and viewport, buttons unclipped, no page scroll',
    en1280.viewVisible && en1280.inView && en1280.inVp && en1280.inCard && en1280.cardCount === 5 && en1280.cardsFit && en1280.stripsClear && en1280.clipped === 0 &&
      en1280.doc.sh <= en1280.doc.ch + 1 && en1280.doc.sw <= en1280.doc.cw + 1 && en1280.doc.ih === 800 &&
      en1280.stripScroll.sw <= en1280.stripScroll.cw + 1 && en1280.stripScroll.sh <= en1280.stripScroll.ch + 1,
    JSON.stringify({ rects: [en1280.viewRect, en1280.stripRect], cardsFit: en1280.cardsFit, clear: en1280.stripsClear, clipped: en1280.clipped, stripScroll: en1280.stripScroll, doc: en1280.doc }));
  await b.shot('s15e-1280-auto-en');

  await b.viewport(1920, 1080);
  await sleep(460);
  const en1920 = await aiInfo();
  check('1920×1080 (EN, AUTO): AI strip + 5 cards fit inside the cyber view and viewport, buttons unclipped, no page scroll',
    en1920.viewVisible && en1920.inView && en1920.inVp && en1920.inCard && en1920.cardCount === 5 && en1920.cardsFit && en1920.stripsClear && en1920.clipped === 0 &&
      en1920.doc.sh <= en1920.doc.ch + 1 && en1920.doc.sw <= en1920.doc.cw + 1 && en1920.doc.ih === 1080 &&
      en1920.stripScroll.sw <= en1920.stripScroll.cw + 1 && en1920.stripScroll.sh <= en1920.stripScroll.ch + 1,
    JSON.stringify({ rects: [en1920.viewRect, en1920.stripRect], cardsFit: en1920.cardsFit, clear: en1920.stripsClear, clipped: en1920.clipped, stripScroll: en1920.stripScroll, doc: en1920.doc }));
  await b.shot('s15e-1920-auto-en');
  await b.viewport(1440, 900);
  await setLangUi('th');

  // ── H. errors ──────────────────────────────────────────────────────────────────────────
  const appErrors = b.errors.filter((e) => !/favicon\.ico/.test(String(e)));
  check('no console errors / uncaught exceptions during the whole S15e run', appErrors.length === 0, JSON.stringify(appErrors).slice(0, 500));
} finally {
  await b.close();
}

const failed = results.filter((r) => !r.ok);
console.log(`\nS15e QA: ${results.length - failed.length}/${results.length} passed`);
if (failed.length) {
  console.log('FAILED:');
  for (const f of failed) console.log(` - ${f.name}${f.detail ? ` — ${String(f.detail).slice(0, 450)}` : ''}`);
  process.exitCode = 1;
}
