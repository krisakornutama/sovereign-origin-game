// scripts/qa/run-s23.mjs — S23 browser QA: Cyber Signal Budget (AI observer, feed-only).
// Covers: signal block in fresh save + legacy hydration, AI SIGNAL line inside the OVERRIDE
// row (5 bento cards kept, strip/card/viewport fit, no page scroll at 1440×900 / 1280×800 /
// 1920×1080), signal values roll up from the real threat log, bench breaches still alert
// every time while the budget keeps the feed-only digest silent (no toast / no sound cue),
// TH + EN labels, no console errors.
// Usage: start `npm run dev` (or set QA_URL), then `node scripts/qa/run-s23.mjs`.
// Screenshots → .qa/s23-*.png.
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

const b = await launch({ port: 9372, profile: 'profile-s23' });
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
    const sig = strip ? strip.querySelector('[data-b="aiSignal"]') : null;
    const q = (s) => (strip ? strip.querySelector(s) : null);
    const r = strip ? strip.getBoundingClientRect() : null;
    const vr = view ? view.getBoundingClientRect() : null;
    const doc = document.documentElement;
    const items = strip ? Array.from(strip.querySelectorAll('.ai-log-item')) : [];
    const btns = strip ? Array.from(strip.querySelectorAll('.ai-seg-btn, .ai-override')) : [];
    const cards = view ? Array.from(view.querySelectorAll('.card')) : [];
    const crs = cards.map((c) => c.getBoundingClientRect());
    const card = strip ? strip.closest('.card') : null;
    const cardRect = card ? card.getBoundingClientRect() : null;
    const prevSec = strip ? strip.previousElementSibling : null;
    const prevRect = prevSec ? prevSec.getBoundingClientRect() : null;
    const act = strip ? strip.querySelector('.ai-actions') : null;
    const actR = act ? act.getBoundingClientRect() : null;
    const sigR = sig ? sig.getBoundingClientRect() : null;
    const ovR = q('[data-b="aiOverride"]') ? q('[data-b="aiOverride"]').getBoundingClientRect() : null;
    const txt = (el) => (el ? el.textContent.trim() : null);
    const lg = q('[data-b="aiLog"]');
    const lgr = lg ? lg.getBoundingClientRect() : null;
    return {
      viewVisible: !!(view && getComputedStyle(view).display !== 'none' && vr && vr.width > 10),
      hasSignal: !!sig,
      signalText: txt(sig),
      signalTitle: sig ? sig.title : null,
      signalCls: sig ? sig.className : null,
      sameRow: !!(sigR && ovR && Math.abs((sigR.top + sigR.bottom) / 2 - (ovR.top + ovR.bottom) / 2) < 4 && sigR.height <= ovR.height + 1),
      signalLeftOfOverride: !!(sigR && ovR && sigR.right <= ovR.left + 1),
      overrideLabel: txt(q('[data-b="aiOverride"]')),
      logCount: items.length,
      cardCount: cards.length,
      cardsFit: !!(vr && crs.length === 5 && crs.every((c) => c.top >= vr.top - 1 && c.bottom <= vr.bottom + 1 && c.left >= vr.left - 1 && c.right <= vr.right + 1 && c.width > 10 && c.height > 10)),
      inCard: !!(r && cardRect && card.classList.contains('crypto-card') && r.top >= cardRect.top - 1 && r.bottom <= cardRect.bottom + 1),
      stripsClear: !!(r && cardRect && (!prevRect || prevRect.bottom <= r.top + 0.5) && r.bottom <= cardRect.bottom - 1),
      clipped: btns.filter((x) => x.scrollWidth > x.clientWidth + 1).length,
      signalClipped: sig ? sig.scrollWidth > sig.clientWidth + 1 : null,
      stripScroll: strip ? { sw: strip.scrollWidth, cw: strip.clientWidth, sh: strip.scrollHeight, ch: strip.clientHeight } : null,
      actionsFit: !!(actR && ovR && ovR.top >= actR.top - 1 && ovR.bottom <= actR.bottom + 1),
      logItemsVisible: lg ? items.filter((el) => { const ir = el.getBoundingClientRect(); return ir.top >= lgr.top - 1 && ir.bottom <= lgr.bottom + 1 && ir.width > 10 && ir.height > 8; }).length : 0,
      doc: { sw: doc.scrollWidth, cw: doc.clientWidth, sh: doc.scrollHeight, ch: doc.clientHeight, iw: innerWidth, ih: innerHeight },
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
  async function openCyber() {
    await openTab('warroom');
    await b.click('.war-view-btn[data-view="cyber"]');
    await b.waitFor(`document.querySelector('#stage .tab.is-active')?.dataset.warView === 'cyber'`, 5000, 'cyber view');
    await sleep(280);
  }
  async function setLangUi(lang) {
    await b.click(`[data-action="set-lang"][data-lang="${lang}"]`);
    await b.waitFor(`document.documentElement.dataset.lang === ${JSON.stringify(lang)}`, 5000, `lang ${lang}`);
    await sleep(320);
  }
  const waitSave = (expr, label, timeout = 6000) => b.waitFor(`(() => { const s = ${saveExpr}; return !!(s && (${expr})); })()`, timeout, label);

  const TH = {
    line: (blocked, breaches, near) => L('th', 'cyber.signal.line', { blocked, breaches, near }),
    tip: (blocked, breaches, near, cause) => L('th', 'cyber.signal.tip', { blocked, breaches, near, cause }),
    digest: (blocked, breaches, near, cause) => L('th', 'alert.cyber_signal_digest', { blocked, breaches, near, cause }),
    label: L('th', 'cyber.signal.label'),
  };
  const thAttack = (id) => { setLang('th'); return t(`cyber.kind.${id}`); };

  // ── A. fresh boot → base save ships the default signal block ────────────────
  await b.viewport(1440, 900);
  await b.goto(BASE);
  await b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 15000, 'boot');
  await sleep(320);
  await unlockAudio();
  await b.click('[data-action="set-speed"][data-speed="0"]');
  await waitSave('s.settings.speed === 0', 'speed 0');
  await b.waitFor(saveExpr + ' !== null', 8000, 'first save');
  const base = JSON.parse(JSON.stringify(await getSave()));
  const sig0 = base.cyber && base.cyber.signal ? base.cyber.signal : null;
  check('fresh save ships the S23 signal block (digest/exposure/propose all inert)',
    !!sig0 && sig0.lastDigestClock === null && sig0.lastExposureClock === null && sig0.lastPropose === null && sig0.exposureCause === null &&
      sig0.lastDigestBlocked === 0 && sig0.lastDigestBreaches === 0 && sig0.lastDigestNear === 0,
    JSON.stringify(sig0));

  const prep = (s, extra) => {
    Object.assign(s, JSON.parse(JSON.stringify(base)));
    s.clockMin = 600;
    s.settings.speed = 0;
    s.settings.warView = 'cyber';
    s.settings.lang = 'th';
    s.settings.muted = false;
    s.settings.reduceMotion = false;
    s.cyber.defenses = { waf: true, canonical: true, param: true, rateLimit: true, hmac: true };
    s.cyber.threat = {
      blocked: 0, breaches: 1, lastAttackClock: 590, lastBreachClock: 590,
      loss: { kcal: 0, waterL: 0, socPct: 0 },
      log: [
        { atClock: 580, attackId: 'sqli', kind: 'sqli', breached: false, layer: 'waf', code: 'waf_sqli', source: 'auto', effect: null },
        { atClock: 570, attackId: 'traversal', kind: 'traversal', breached: false, layer: 'canonical', code: 'canonical_traversal', source: 'auto', effect: null },
        { atClock: 560, attackId: 'xss', kind: 'xss', breached: false, layer: 'waf', code: 'waf_xss', source: 'auto', effect: null },
        { atClock: 550, attackId: 'sqli', kind: 'sqli', breached: false, layer: 'param', code: 'param_bound', source: 'auto', effect: null },
        { atClock: 540, attackId: 'forged', kind: 'forged', breached: false, layer: 'hmac', code: 'auth_bad_signature', source: 'auto', effect: null },
        { atClock: 590, attackId: 'sqli', kind: 'sqli', breached: true, layer: 'origin', code: 'ok', source: 'auto', effect: { type: 'tamper', value: 0, extra: 0, detail: 'qa' } },
      ],
    };
    if (extra) extra(s);
    return s;
  };

  // ── B. AI SIGNAL line rolls the log up (TH, 1440×900) ────────────────────────
  await withSave((s) => prep(s));
  await openCyber();
  const th1 = await aiInfo();
  const cause = L('th', 'cyber.signal.tipCause', { attack: thAttack('sqli') });
  check('AI SIGNAL line renders inside the OVERRIDE row (TH): 24h roll-up from the real log — กัน 5 · ทะลุ 1 · เกือบโดน 5 — with a plain-language tooltip',
    th1.hasSignal && th1.signalText === TH.line(5, 1, 5) && th1.signalTitle === TH.tip(5, 1, 5, cause) &&
      th1.signalCls.includes('is-alarm') && th1.sameRow && th1.signalLeftOfOverride && th1.actionsFit && th1.overrideLabel === L('th', 'cyber.ai.override'),
    JSON.stringify({ text: th1.signalText, title: th1.signalTitle, cls: th1.signalCls }));
  check('S23 keeps the S15e layout intact: 5 cards, strip clear of the previous section, no clipping / page scroll',
    th1.viewVisible && th1.cardCount === 5 && th1.cardsFit && th1.inCard && th1.stripsClear && th1.clipped === 0 && th1.signalClipped === false &&
      th1.stripScroll.sw <= th1.stripScroll.cw + 1 && th1.stripScroll.sh <= th1.stripScroll.ch + 1 && noScroll(th1),
    JSON.stringify({ cards: th1.cardCount, clear: th1.stripsClear, clip: th1.clipped, sigClip: th1.signalClipped, doc: th1.doc }));
  await b.shot('s23-1440-signal-th');

  // ── C. bench breach still alerts every time; the signal line follows the log ─
  await b.click('[data-action="cyber-toggle"][data-id="waf"]');
  await waitSave('s.cyber.defenses.waf === false', 'waf off');
  await b.click('[data-action="cyber-toggle"][data-id="param"]');
  await waitSave('s.cyber.defenses.param === false', 'param off');
  await armToasts();
  await b.click('[data-action="cyber-reset-rate"]');
  await sleep(80);
  await b.click('[data-action="cyber-preset"][data-id="sqli"]');
  await sleep(60);
  const req0 = (await getSave()).cyber.counters.requests;
  await b.click('[data-action="cyber-send"]');
  await waitSave(`s.cyber.counters.requests > ${req0}`, 'bench request');
  await sleep(200);
  const sBench = await getSave();
  const toastsBench = await toasts();
  check('bench breach still raises its critical alert + toast every time (budget never touches bench source)',
    sBench.cyber.threat.breaches === 2 && (sBench.alerts[0] || {}).titleKey === 'alert.cyber_breach' && (sBench.alerts[0] || {}).titleParams?.source === 'bench' &&
      toastsBench.some((x) => x.includes('คำขอทะลุถึงระบบหลังบ้าน')),
    JSON.stringify({ breaches: sBench.cyber.threat.breaches, alert: sBench.alerts[0] && sBench.alerts[0].titleKey, toasts: toastsBench.length }));
  const th2 = await aiInfo();
  check('AI SIGNAL line follows the real log after the bench breach (ทะลุ 2) without growing the strip',
    th2.signalText === TH.line(5, 2, 5) && th2.sameRow && th2.stripsClear && noScroll(th2),
    JSON.stringify({ text: th2.signalText, sameRow: th2.sameRow, doc: th2.doc }));
  await b.shot('s23-1440-bench-breach');

  // ── D. the daily digest is feed-only: appears in the feed, never toasts/asks sound ──
  await withSave((s) => prep(s, (x) => {
    x.clockMin = 1740; // 05:00 day 2 — digest fires at 06:00 (clock 1800)
    x.settings.speed = 4;
  }));
  await armToasts();
  const histBefore = await hist();
  await waitSave('s.clockMin >= 1800', 'clock reaches 06:00', 12000);
  await sleep(400);
  const sDigest = await getSave();
  const toastsDigest = await toasts();
  const histAfter = await hist();
  const digestAlert = (sDigest.alerts || []).find((a) => a.titleKey === 'alert.cyber_signal_digest');
  check('06:00 daily digest lands in the alert feed (info, AI source, DISCORD) exactly once',
    !!digestAlert && digestAlert.source === 'cyber_ai' && digestAlert.severity === 'info' && digestAlert.channel === 'DISCORD' &&
      digestAlert.titleParams.blocked === 5 && digestAlert.titleParams.breaches === 1 && digestAlert.titleParams.near === 5,
    JSON.stringify(digestAlert));
  check('the digest is read, not heard: no toast for the daily digest (dawn/ambient cues may play at 06:00)',
    !toastsDigest.some((x) => x.includes(L('th', 'alert.cyber_signal_digest', { blocked: 5, breaches: 1, near: 5, cause }).slice(0, 14))) &&
      histAfter.filter((n) => n === 'critical' || n === 'warn').length === histBefore.filter((n) => n === 'critical' || n === 'warn').length,
    JSON.stringify({ toasts: toastsDigest, cues: histAfter.length - histBefore }));
  const sDigest2 = await getSave();
  check('digest bookkeeping is saved: lastDigestClock pinned to the 06:00 tick + counts stored',
    sDigest2.cyber.signal.lastDigestClock >= 1800 && sDigest2.cyber.signal.lastDigestBlocked === 5 && sDigest2.cyber.signal.lastDigestBreaches === 1,
    JSON.stringify(sDigest2.cyber.signal));
  await b.shot('s23-1440-digest');

  // ── E. EN labels + 1280×800 / 1920×1080 ─────────────────────────────────────
  await withSave((s) => prep(s));
  await openCyber();
  await setLangUi('en');
  const en1 = await aiInfo();
  setLang('en');
  const enLine = t('cyber.signal.line', { blocked: 5, breaches: 1, near: 5 });
  const enCause = t('cyber.signal.tipCause', { attack: t('cyber.kind.sqli') });
  const enTip = t('cyber.signal.tip', { blocked: 5, breaches: 1, near: 5, cause: enCause });
  check('EN (1440×900): signal line + tooltip switch to English, layout still intact',
    en1.signalText === enLine && en1.signalTitle === enTip && en1.hasSignal && en1.sameRow && en1.cardsFit && en1.stripsClear &&
      en1.clipped === 0 && en1.signalClipped === false && noScroll(en1),
    JSON.stringify({ text: en1.signalText, title: en1.signalTitle }));
  await b.shot('s23-1440-signal-en');
  await b.viewport(1280, 800);
  await sleep(460);
  const en1280 = await aiInfo();
  check('1280×800 (EN): AI SIGNAL row + 5 cards fit, no page scroll',
    en1280.viewVisible && en1280.cardCount === 5 && en1280.cardsFit && en1280.stripsClear && en1280.sameRow && en1280.clipped === 0 &&
      en1280.stripScroll.sh <= en1280.stripScroll.ch + 1 && en1280.doc.sh <= en1280.doc.ch + 1 && en1280.doc.sw <= en1280.doc.cw + 1,
    JSON.stringify({ doc: en1280.doc, stripScroll: en1280.stripScroll }));
  await b.shot('s23-1280-signal-en');
  await b.viewport(1920, 1080);
  await sleep(460);
  const en1920 = await aiInfo();
  check('1920×1080 (EN): AI SIGNAL row + 5 cards fit, no page scroll',
    en1920.viewVisible && en1920.cardCount === 5 && en1920.cardsFit && en1920.stripsClear && en1920.sameRow && en1920.clipped === 0 &&
      en1920.stripScroll.sh <= en1920.stripScroll.ch + 1 && en1920.doc.sh <= en1920.doc.ch + 1 && en1920.doc.sw <= en1920.doc.cw + 1,
    JSON.stringify({ doc: en1920.doc }));
  await b.shot('s23-1920-signal-en');
  await b.viewport(1440, 900);
  await setLangUi('th');

  // ── F. errors ────────────────────────────────────────────────────────────────
  const appErrors = b.errors.filter((e) => !/favicon\.ico/.test(String(e)));
  check('no console errors / uncaught exceptions during the whole S23 run', appErrors.length === 0, JSON.stringify(appErrors).slice(0, 500));
} finally {
  await b.close();
}

const failed = results.filter((r) => !r.ok);
console.log(`\nS23 QA: ${results.length - failed.length}/${results.length} passed`);
if (failed.length) {
  console.log('FAILED:');
  for (const f of failed) console.log(` - ${f.name}${f.detail ? ` — ${String(f.detail).slice(0, 450)}` : ''}`);
  process.exitCode = 1;
}
