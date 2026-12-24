// scripts/qa/run-notify-fx.mjs — S25 browser QA: cinematic notification effects.
// Covers the real app at 1440×900:
//   - real shell toasts via OUTPOST_DEBUG.events (info / warn / critical): computed
//     animation names, tone accent colours, --toast-life matching the dismiss timer,
//     sheen + lifetime bar pseudo animations, icon badge pop, critical shake/breathe,
//     exit animation and timed removal, single-stack layout inside the viewport
//   - generic About modal: backdrop + grid + scan sweep, glass card entry, scan overlay,
//     staggered child rise, no page overflow, screenshots
//   - real KNOCK popup (injected decide event): amber tone vars, knock-nudge entry,
//     canvas push-in + scan, children rise, decide-later closes
//   - real DECISION popup (critical crisis): crimson tone vars, critical entry + glow,
//     backdrop crimson scan, canvas push-in, stagger, close via choice/later
//   - real AI REPORT popup: cyan/violet tone vars, report entry + canvas scan, close
//   - real victory end modal: emerald tone vars + backdrop is-victory
//   - reduced motion: prefers-reduced-motion media AND html[data-reduce-motion='on']
//     stop every toast/modal/backdrop/canvas animation while copy stays visible
//   - screenshots → .qa/notify-*.png; errors: []
// Usage: start `npm run dev` on the port in QA_URL (default http://localhost:5173/),
// then `node scripts/qa/run-notify-fx.mjs` or `npm run qa:notify`.
import { launch, sleep } from './cdp.mjs';
import { homeSchedule } from '../../src/homeEvents.js';

const BASE = (process.env.QA_URL || 'http://localhost:5173/') + '?incident=0';
const SAVE_KEY = 'sovereign-origin-os.save.v1';
const results = [];
function check(name, cond, detail = '') {
  results.push({ name, ok: !!cond, detail });
  const text = detail ? String(detail).replace(/\s+/g, ' ') : '';
  console.log(`${cond ? 'ok  ' : 'FAIL'} ${name}${text ? ` — ${text.slice(0, 340)}` : ''}`);
}

const b = await launch({ port: 9391, profile: 'profile-notify-fx' });
try {
  const saveExpr = `(() => { try { return JSON.parse(localStorage.getItem(${JSON.stringify(SAVE_KEY)}) || 'null'); } catch { return null; } })()`;
  const getSave = () => b.eval(saveExpr);
  async function unlockAudio() { await b.key('Shift', 'ShiftLeft'); await sleep(140); }
  const setSpeed = async (n) => { await b.click(`[data-action="set-speed"][data-speed="${n}"]`); await sleep(110); };
  async function openTab(tab) {
    await b.click(`[data-action="set-tab"][data-tab="${tab}"]`);
    await b.waitFor(`!!document.querySelector('#stage .tab.is-active[data-tab="${tab}"]')`, 5000, `tab ${tab}`);
    await sleep(240);
  }
  let base = null;
  const clearToasts = () => b.eval(`document.querySelectorAll('#toast-root .toast').forEach((el) => el.remove())`);
  async function withSave(mutator, { media = 'no-preference' } = {}) {
    const next = mutator(JSON.parse(JSON.stringify(base)));
    await b.goto(BASE.replace(/\?.*$/, '') + 'manifest.webmanifest');
    await b.eval(`(() => { try { localStorage.setItem(${JSON.stringify(SAVE_KEY)}, ${JSON.stringify(JSON.stringify(next))}); } catch { return false; } return true; })()`);
    await b.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: media }] });
    await b.goto(BASE);
    await b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 15000, 'boot reload');
    await sleep(260);
    await unlockAudio();
    await sleep(100);
    return next;
  }
  const atClock = (clock, extra = {}) => (s) => {
    s.clockMin = clock;
    s.status = 'playing';
    s.settings.speed = 0;
    s.settings.lang = 'th';
    s.settings.reduceMotion = false;
    s.weather.current = 'SUNNY';
    s.weather.tempC = 27;
    if (s.tutorial) { s.tutorial.active = false; s.tutorial.mode = 'off'; }
    if (s.crisis) { s.crisis.active = null; s.crisis.queue = []; s.crisis.cooldowns = {}; }
    if (s.home) { s.home.event = null; s.home.pendingLeakClock = 0; }
    if (s.visitors) s.visitors.event = null;
    if (s.outpost) s.outpost.event = null;
    s.energy.inverter.blackout = false;
    s.energy.relays.CAMERAS = { on: true, watts: 18 };
    s.energy.relays.LIGHTS = { on: false, watts: 40 };
    s.energy.relays.AI_NODE.on = true;
    if (s.operator) { s.operator.hp = 84; s.operator.stress = 20; s.operator.stamina = 90; }
    return Object.assign(s, extra);
  };

  // ── read helpers ─────────────────────────────────────────────────────────────
  const toastFx = () => b.eval(`(() => {
    const el = document.querySelector('#toast-root .toast:last-child');
    if (!el) return null;
    const cs = getComputedStyle(el);
    const before = getComputedStyle(el, '::before');
    const after = getComputedStyle(el, '::after');
    const ico = el.querySelector('svg');
    const r = el.getBoundingClientRect();
    return {
      cls: el.className, text: (el.querySelector('.toast-text') || el).textContent.trim(),
      anim: cs.animationName, dur: cs.animationDuration, borderLeft: cs.borderLeftColor, borderTop: cs.borderTopColor,
      bg: cs.backgroundImage, shadow: cs.boxShadow, radius: cs.borderRadius, backdrop: cs.backdropFilter,
      life: el.style.getPropertyValue('--toast-life').trim(),
      beforeAnim: before.animationName, beforeBg: before.backgroundImage,
      afterAnim: after.animationName, afterDur: parseFloat(after.animationDuration), afterBg: after.backgroundImage, afterShadow: after.boxShadow,
      icoAnim: ico ? getComputedStyle(ico).animationName : '', icoColor: ico ? getComputedStyle(ico).color : '',
      rect: { l: Math.round(r.left), t: Math.round(r.top), r: Math.round(r.right), b: Math.round(r.bottom), w: Math.round(r.width), h: Math.round(r.height) },
      count: document.querySelectorAll('#toast-root .toast').length,
      doc: { sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, cw: document.documentElement.clientWidth, ch: document.documentElement.clientHeight },
      vw: innerWidth, vh: innerHeight,
    };
  })()`);

  const modalFx = (sel = '.modal') => b.eval(`(() => {
    const modal = document.querySelector('#modal-root ' + ${JSON.stringify(sel)});
    const bd = document.querySelector('#modal-root .modal-backdrop');
    if (!modal || !bd) return { open: false, rootKids: document.querySelectorAll('#modal-root > *').length };
    const mcs = getComputedStyle(modal);
    const bcs = getComputedStyle(bd);
    const before = getComputedStyle(modal, '::before');
    const bBefore = getComputedStyle(bd, '::before');
    const bAfter = getComputedStyle(bd, '::after');
    const art = modal.querySelector('.decision-canvas-wrap, .knock-canvas-wrap, .ai-report-canvas-wrap');
    const cv = modal.querySelector('canvas');
    const r = modal.getBoundingClientRect();
    const kids = Array.from(modal.children).map((c) => ({
      cls: (c.className || c.tagName).toString().split(' ')[0],
      anim: getComputedStyle(c).animationName,
      delay: getComputedStyle(c).animationDelay,
      opacity: getComputedStyle(c).opacity,
    }));
    const doc = document.documentElement;
    return {
      open: true, rootKids: document.querySelectorAll('#modal-root > *').length,
      bdCls: bd.className, bdAnim: bcs.animationName, bdBg: bcs.backgroundImage, bdShadow: bcs.boxShadow,
      bdBeforeAnim: bBefore.animationName, bdBeforeBg: bBefore.backgroundImage,
      bdAfterAnim: bAfter.animationName, bdAfterBg: bAfter.backgroundImage,
      cls: modal.className, anim: mcs.animationName, dur: mcs.animationDuration,
      borderTop: mcs.borderTopColor, borderLeft: mcs.borderLeftColor, shadow: mcs.boxShadow, bg: mcs.backgroundImage, radius: mcs.borderRadius,
      beforeAnim: before.animationName, beforeBg: before.backgroundImage,
      kids,
      art: art ? {
        cls: art.className,
        beforeAnim: getComputedStyle(art, '::before').animationName,
        beforeBg: getComputedStyle(art, '::before').backgroundImage,
        afterAnim: getComputedStyle(art, '::after').animationName,
        afterBg: getComputedStyle(art, '::after').backgroundImage,
        borderColor: getComputedStyle(art).borderTopColor,
        cvAnim: cv ? getComputedStyle(cv).animationName : '', cvDur: cv ? getComputedStyle(cv).animationDuration : '',
        cvTransform: cv ? getComputedStyle(cv).transform : '',
      } : null,
      rect: { l: Math.round(r.left), t: Math.round(r.top), r: Math.round(r.right), b: Math.round(r.bottom), w: Math.round(r.width), h: Math.round(r.height) },
      vw: doc.clientWidth, vh: doc.clientHeight,
      doc: { sw: doc.scrollWidth, sh: doc.scrollHeight, cw: doc.clientWidth, ch: doc.clientHeight },
      opacity: mcs.opacity, transform: mcs.transform,
    };
  })()`);

  const bannerFx = () => b.eval(`(() => {
    const el = document.querySelector('.crisis-banner');
    if (!el) return null;
    const cs = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    return {
      cls: el.className, borderLeft: cs.borderLeftColor, shadow: cs.boxShadow,
      beforeAnim: getComputedStyle(el, '::before').animationName,
      afterAnim: getComputedStyle(el, '::after').animationName,
      text: el.textContent.replace(/\\s+/g, ' ').trim(),
      rect: { l: Math.round(r.left), t: Math.round(r.top), r: Math.round(r.right), b: Math.round(r.bottom) },
      vw: innerWidth, vh: innerHeight,
    };
  })()`);

  // ── A. boot → base save ──────────────────────────────────────────────────────
  await b.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
  await b.viewport(1440, 900);
  await b.goto(BASE);
  await b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 15000, 'boot');
  await sleep(320);
  await unlockAudio();
  await setSpeed(0);
  await b.waitFor(saveExpr + ' !== null', 5000, 'first save');
  await sleep(200);
  base = JSON.parse(JSON.stringify(await getSave()));
  check('base save is ready for notification checks', !!(base && base.meta && Number.isFinite(base.meta.worldSeed) && base.crisis), JSON.stringify({ ws: base && base.meta && base.meta.worldSeed }));

  // ── B. Real toasts through the event bridge ─────────────────────────────────
  const fireToast = async (tone, code = 'water_full') => {
    await b.eval(`window.OUTPOST_DEBUG.events([{ type: 'toast', code: ${JSON.stringify(code)}, tone: ${JSON.stringify(tone)} }])`);
    await sleep(90);
    return toastFx();
  };
  await clearToasts();
  const tInfo = await fireToast('info');
  check('toast info: real event-bridge toast rendered', !!tInfo && /is-info/.test(tInfo.cls) && tInfo.text.length > 0, JSON.stringify({ cls: tInfo && tInfo.cls, text: tInfo && tInfo.text }));
  check('toast info: glass card + entrance nt-toast-in', tInfo.anim === 'nt-toast-in' && /blur/.test(tInfo.backdrop) && /gradient/.test(tInfo.bg) && /10px/.test(tInfo.radius), JSON.stringify({ anim: tInfo.anim, backdrop: tInfo.backdrop, radius: tInfo.radius }));
  check('toast: sheen scanline pseudo runs', tInfo.beforeAnim === 'nt-toast-sheen' && /gradient/.test(tInfo.beforeBg), tInfo.beforeAnim);
  check('toast: lifetime bar uses nt-toast-life and --toast-life', tInfo.afterAnim === 'nt-toast-life' && tInfo.life === '4200ms' && Math.abs(tInfo.afterDur * 1000 - 4200) < 60, JSON.stringify({ anim: tInfo.afterAnim, life: tInfo.life, dur: tInfo.afterDur }));
  check('toast: icon badge pop + accent colour', tInfo.icoAnim === 'nt-icon-in' && tInfo.icoColor !== tInfo.borderTop, JSON.stringify({ anim: tInfo.icoAnim, ico: tInfo.icoColor, edge: tInfo.borderTop }));
  check('toast info: inside viewport, no page overflow', tInfo.rect.l >= 0 && tInfo.rect.t >= 0 && tInfo.rect.r <= tInfo.vw && tInfo.doc.sw <= tInfo.doc.cw + 1, JSON.stringify(tInfo.rect));
  await b.shot('notify-toast-info-1440-mid');
  await sleep(700);
  const tInfoSettled = await toastFx();
  await b.shot('notify-toast-info-1440');

  await clearToasts();
  const tWarn = await fireToast('warn');
  check('toast warn: amber edge + nt-toast-in', /is-warn/.test(tWarn.cls) && tWarn.anim === 'nt-toast-in' && tWarn.borderTop !== tInfoSettled.borderTop, JSON.stringify({ cls: tWarn.cls, anim: tWarn.anim, edge: tWarn.borderTop }));
  await b.shot('notify-toast-warn-1440-mid');
  await sleep(700);
  await b.shot('notify-toast-warn-1440');

  await clearToasts();
  const tCrit = await fireToast('critical');
  check('toast critical: crimson edge + shake/breathe entry', /is-critical/.test(tCrit.cls) && /nt-toast-in-crit/.test(tCrit.anim) && /nt-toast-breathe/.test(tCrit.anim) && tCrit.borderTop !== tWarn.borderTop && /255, 77, 109/.test(tCrit.shadow), JSON.stringify({ anim: tCrit.anim, edge: tCrit.borderTop }));
  await b.shot('notify-toast-critical-1440-mid');
  await sleep(700);
  await b.shot('notify-toast-critical-1440');

  // Single-stack cap (4) + exit/removal driven by the same ms.
  await clearToasts();
  await b.eval(`(() => { for (let i = 0; i < 5; i++) window.OUTPOST_DEBUG.events([{ type: 'toast', code: 'water_full', tone: 'info' }]); })()`);
  await sleep(120);
  const stacked = await toastFx();
  check('toast stack caps at 4 and keeps all cards inside the viewport', stacked.count === 4 && stacked.rect.l >= 0 && stacked.rect.r <= stacked.vw && stacked.rect.b <= stacked.vh, JSON.stringify({ count: stacked.count, rect: stacked.rect }));
  await b.eval(`document.querySelector('#toast-root .toast:last-child')?.classList.add('is-out')`);
  await sleep(40);
  const exiting = await toastFx();
  check('toast exit: nt-toast-out animation on .is-out', exiting.anim === 'nt-toast-out' && /is-out/.test(exiting.cls), JSON.stringify({ cls: exiting.cls, anim: exiting.anim }));
  // Real timer proof: trigger one toast and wait for its 4.2 s lifetime to expire.
  await b.eval('window.clearToasts?.()');
  await clearToasts();
  await fireToast('info');
  await sleep(4550);
  const expired = await toastFx();
  check('toast: real 4200 ms timer removes the toast (same ms as the lifetime bar)', expired === null, expired && expired.cls);
  await clearToasts();

  // ── C. Generic About modal (default cyan) ────────────────────────────────────
  await b.click('[data-action="open-about"]');
  await b.waitFor(`!!document.querySelector('#modal-root .modal')`, 4000, 'about modal');
  await sleep(90);
  const about = await modalFx('.modal');
  check('about modal: one layer + cyan default tone + rounded glass', about.open && about.rootKids === 1 && /cyan|34, 211, 238/.test(about.borderTop) && /14px/.test(about.radius) && /gradient/.test(about.bg), JSON.stringify({ cls: about.cls, border: about.borderTop, radius: about.radius }));
  check('about backdrop: fade + grid vignette + scan sweep', about.bdAnim === 'nt-backdrop-in' && /gradient/.test(about.bdBg) && about.bdBeforeAnim === 'none' && /gradient/.test(about.bdBeforeBg) && about.bdAfterAnim === 'nt-backdrop-scan', JSON.stringify({ anim: about.bdAnim, after: about.bdAfterAnim }));
  check('about modal: card entry nt-modal-in + scan overlay + stagger rise', about.anim === 'nt-modal-in' && about.beforeAnim === 'nt-modal-scan' && about.kids.length >= 3 && about.kids.every((k) => k.anim === 'nt-rise') && parseFloat(about.kids[0].delay) < parseFloat(about.kids[1].delay) && parseFloat(about.kids[1].delay) < parseFloat(about.kids[2].delay), JSON.stringify({ anim: about.anim, kids: about.kids.map((k) => [k.anim, k.delay]) }));
  check('about modal: fits 1440×900 without page scroll', about.rect.l >= 0 && about.rect.t >= 0 && about.rect.r <= about.vw && about.rect.b <= about.vh && about.doc.sw <= about.doc.cw + 1 && about.doc.sh <= about.doc.ch + 1, JSON.stringify({ rect: about.rect, doc: about.doc }));
  await b.shot('notify-about-1440-mid');
  await sleep(900);
  await b.shot('notify-about-1440');
  const aboutSettled = await modalFx('.modal');
  check('about modal: settled opacity 1 / identity transform + children visible', aboutSettled.opacity === '1' && (aboutSettled.transform === 'none' || /^matrix\(1, 0, 0, 1, 0, 0\)$/.test(aboutSettled.transform)) && aboutSettled.kids.every((k) => k.opacity === '1'), JSON.stringify({ opacity: aboutSettled.opacity, transform: aboutSettled.transform }));
  await b.click('#modal-root [data-action="close-modal"]');
  await b.waitFor(`!document.querySelector('#modal-root .modal')`, 4000, 'about closed');

  // ── D. KNOCK popup (amber) via the real schedule at 4× ───────────────────────
  const ws = base.meta.worldSeed;
  let knockStop = null;
  for (let d = 3; d <= 240 && !knockStop; d++) {
    knockStop = homeSchedule(ws, d).find((e) => e.kind === 'knock' && e.variant === 'thief') || null;
  }
  check('deterministic schedule provides a thief knock for this world', !!knockStop, knockStop && knockStop.id);
  await withSave((s) => atClock(knockStop.startAbs - 1, { settings: { ...s.settings, speed: 4 } })(s));
  await b.waitFor(`!!document.querySelector('#modal-root .knock-modal')`, 9000, 'knock modal');
  await sleep(90);
  const knockFx = await modalFx('.knock-modal');
  check('knock modal: backdrop carries knock-backdrop (amber) + scan', /knock-backdrop/.test(knockFx.bdCls) && knockFx.bdAfterAnim === 'nt-backdrop-scan' && /255, 176, 32/.test(knockFx.borderTop), JSON.stringify({ bd: knockFx.bdCls, border: knockFx.borderTop }));
  check('knock modal: nt-knock-in entry + children stagger', knockFx.anim === 'nt-knock-in' && knockFx.kids.length >= 5 && knockFx.kids.every((k) => k.anim === 'nt-rise'), JSON.stringify({ anim: knockFx.anim, kids: knockFx.kids.length }));
  check('knock canvas: push-in zoom + scan sweep + readout lines', knockFx.art && knockFx.art.cvAnim === 'nt-art-in' && knockFx.art.beforeAnim === 'nt-art-scan' && knockFx.art.afterAnim === 'none' && /gradient/.test(knockFx.art.afterBg), JSON.stringify(knockFx.art && { cv: knockFx.art.cvAnim, before: knockFx.art.beforeAnim, afterBg: !!knockFx.art.afterBg }));
  check('knock modal: fits viewport without overflow', knockFx.rect.l >= 0 && knockFx.rect.t >= 0 && knockFx.rect.r <= knockFx.vw && knockFx.rect.b <= knockFx.vh && knockFx.doc.sw <= knockFx.doc.cw + 1, JSON.stringify({ rect: knockFx.rect, doc: knockFx.doc }));
  await b.shot('notify-knock-1440-mid');
  await sleep(900);
  await b.shot('notify-knock-1440');
  await b.click('#modal-root [data-action="knock-later"]');
  await b.waitFor(`!document.querySelector('#modal-root .knock-modal')`, 4000, 'knock closed');
  await setSpeed(0);
  await sleep(150);

  // ── E. DECISION popup (critical crisis) + WAR-ROOM crisis banner ─────────────
  const crisisClock = 4 * 1440 + 630;
  await withSave((s) => {
    atClock(crisisClock, {
      crisis: { ...s.crisis, active: { id: 'storm_outage', startedClock: crisisClock, deadlineClock: crisisClock + 90, defaultChoice: 'ride', severity: 'critical', meta: {} }, queue: [] },
    })(s);
    return s;
  });
  await openTab('command');
  await setSpeed(4);
  await b.waitFor(`!!document.querySelector('#modal-root .decision-modal')`, 9000, 'decision modal');
  await sleep(100);
  const decFx = await modalFx('.decision-modal');
  check('decision critical: backdrop is-critical crimson + scan sweep', /decision-backdrop/.test(decFx.bdCls) && /is-critical/.test(decFx.bdCls) && decFx.bdAfterAnim === 'nt-backdrop-scan' && /255, 77, 109/.test(decFx.bdShadow), JSON.stringify({ bd: decFx.bdCls, shadow: decFx.bdShadow.slice(0, 80) }));
  check('decision critical: nt-modal-in-crit + crimson border/glow + scan overlay', decFx.anim === 'nt-modal-in-crit' && /255, 77, 109/.test(decFx.borderTop) && /255, 77, 109/.test(decFx.shadow) && decFx.beforeAnim === 'nt-modal-scan', JSON.stringify({ anim: decFx.anim, border: decFx.borderTop }));
  check('decision critical: children stagger with nt-rise', decFx.kids.length >= 5 && decFx.kids.every((k) => k.anim === 'nt-rise') && parseFloat(decFx.kids[4].delay) > parseFloat(decFx.kids[0].delay), JSON.stringify(decFx.kids.map((k) => [k.anim, k.delay])));
  check('decision art: canvas push-in + scan sweep on wrap', decFx.art && decFx.art.cvAnim === 'nt-art-in' && decFx.art.beforeAnim === 'nt-art-scan' && /gradient/.test(decFx.art.beforeBg) && /gradient/.test(decFx.art.afterBg), JSON.stringify(decFx.art && { cv: decFx.art.cvAnim, before: decFx.art.beforeAnim }));
  check('decision popup: fits 1440×900 without page scroll', decFx.rect.l >= 0 && decFx.rect.t >= 0 && decFx.rect.r <= decFx.vw && decFx.rect.b <= decFx.vh && decFx.doc.sw <= decFx.doc.cw + 1 && decFx.doc.sh <= decFx.doc.ch + 1, JSON.stringify({ rect: decFx.rect, doc: decFx.doc }));
  await b.shot('notify-decision-critical-1440-mid');
  await sleep(1000);
  await b.shot('notify-decision-critical-1440');
  // Banner behind the modal: WAR-ROOM renders the same crisis state as critical.
  const ban1 = await bannerFx();
  check('crisis banner: critical state drives crimson edge + sweep/pulse rules', !!ban1 && /is-critical/.test(ban1.cls) && /255, 77, 109/.test(ban1.borderLeft), JSON.stringify(ban1 && { cls: ban1.cls, border: ban1.borderLeft, before: ban1.beforeAnim, after: ban1.afterAnim }));
  if (ban1) check('crisis banner: sweep + danger pulse animations active', ban1.beforeAnim === 'nt-banner-sweep' && ban1.afterAnim === 'nt-banner-pulse' && ban1.rect.l >= 0 && ban1.rect.r <= ban1.vw, JSON.stringify({ before: ban1.beforeAnim, after: ban1.afterAnim }));
  await b.click('#modal-root [data-action="decision-later"]');
  await b.waitFor(`!document.querySelector('#modal-root .decision-modal')`, 4000, 'decision closed');
  await setSpeed(0);
  await sleep(150);

  // ── F. AI REPORT popup (cyan/violet) via active job ──────────────────────────
  await withSave((s) => {
    atClock((5 - 1) * 1440 + 8 * 60, { settings: { ...s.settings, speed: 4, aiReportAuto: true } })(s);
    s.energy.relays.AI_NODE.on = true;
    s.ai.reportSeen = null;
    s.ai.lastJob = null;
    s.ai.queue = [];
    s.ai.active = { jobId: 'forecast', remainingMin: 2, totalMin: 60, startedClock: s.clockMin };
    return s;
  });
  await b.waitFor(`!!document.querySelector('#modal-root .ai-report')`, 8000, 'ai report modal');
  await sleep(90);
  const aiFx = await modalFx('.ai-report');
  check('AI report: backdrop ai-report-backdrop + cyan/violet tone + scan', /ai-report-backdrop/.test(aiFx.bdCls) && aiFx.bdAfterAnim === 'nt-backdrop-scan' && /34, 211, 238|103, 232, 249/.test(aiFx.borderTop) && /167, 139, 250/.test(aiFx.shadow), JSON.stringify({ bd: aiFx.bdCls, border: aiFx.borderTop }));
  check('AI report: nt-modal-in entry + stagger + canvas scan/push', aiFx.anim === 'nt-modal-in' && aiFx.kids.length >= 4 && aiFx.kids.every((k) => k.anim === 'nt-rise') && aiFx.art && aiFx.art.cvAnim === 'nt-art-in' && aiFx.art.beforeAnim === 'nt-art-scan', JSON.stringify({ anim: aiFx.anim, kids: aiFx.kids.length, art: aiFx.art && aiFx.art.cvAnim }));
  check('AI report: fits viewport without page overflow', aiFx.rect.l >= 0 && aiFx.rect.t >= 0 && aiFx.rect.r <= aiFx.vw && aiFx.rect.b <= aiFx.vh && aiFx.doc.sw <= aiFx.doc.cw + 1, JSON.stringify({ rect: aiFx.rect }));
  await b.shot('notify-ai-report-1440-mid');
  await sleep(950);
  await b.shot('notify-ai-report-1440');
  await b.click('#modal-root .ai-report-actions .btn-primary');
  await b.waitFor(`!document.querySelector('#modal-root .ai-report')`, 4000, 'ai report closed');
  await sleep(150);

  // ── G. Victory end modal (emerald) ───────────────────────────────────────────
  await withSave((s) => {
    atClock((90 - 1) * 1440 + 12 * 60)(s);
    s.status = 'victory';
    s.endless = false;
    s.clockMin = 90 * 1440;
    return s;
  });
  await b.waitFor(`!!document.querySelector('#modal-root .modal.is-victory')`, 6000, 'victory modal');
  await sleep(90);
  const vicFx = await modalFx('.modal.is-victory');
  check('victory modal: emerald tone on backdrop + card, entry + stagger', /is-victory/.test(vicFx.bdCls) && /is-victory/.test(vicFx.cls) && /25, 227, 160|108, 247, 200/.test(vicFx.borderTop) && vicFx.anim === 'nt-modal-in-victory' && vicFx.kids.every((k) => k.anim === 'nt-rise'), JSON.stringify({ bd: vicFx.bdCls, border: vicFx.borderTop, anim: vicFx.anim }));
  check('victory modal: fits viewport', vicFx.rect.l >= 0 && vicFx.rect.t >= 0 && vicFx.rect.r <= vicFx.vw && vicFx.rect.b <= vicFx.vh && vicFx.doc.sw <= vicFx.doc.cw + 1, JSON.stringify(vicFx.rect));
  await b.shot('notify-victory-1440-mid');
  await sleep(900);
  await b.shot('notify-victory-1440');

  // ── H. Reduced motion: OS media query (real about modal + real toast) ────────
  await withSave((s) => atClock((5 - 1) * 1440 + 8 * 60)(s), { media: 'reduce' });
  await b.eval(`window.OUTPOST_DEBUG.events([{ type: 'toast', code: 'water_full', tone: 'critical' }])`);
  await b.click('[data-action="open-about"]');
  await b.waitFor(`!!document.querySelector('#modal-root .modal')`, 4000, 'reduced about modal');
  await sleep(80);
  const rmToast = await toastFx();
  const rmModal = await modalFx('.modal');
  const rmBanner = await bannerFx();
  check('reduced (OS): toast keeps tone styling but animation none on card/pseudos/icon', !!rmToast && rmToast.anim === 'none' && rmToast.beforeAnim === 'none' && rmToast.afterAnim === 'none' && rmToast.icoAnim === 'none' && /is-critical/.test(rmToast.cls) && /255, 77, 109/.test(rmToast.borderTop), JSON.stringify(rmToast && { anim: rmToast.anim, before: rmToast.beforeAnim, after: rmToast.afterAnim, ico: rmToast.icoAnim }));
  check('reduced (OS): modal/backdrop/child/canvas animations all none', rmModal.open && rmModal.anim === 'none' && rmModal.bdAnim === 'none' && rmModal.bdAfterAnim === 'none' && rmModal.beforeAnim === 'none' && rmModal.kids.every((k) => k.anim === 'none' && k.opacity === '1') && rmModal.opacity === '1' && (rmModal.transform === 'none' || /^matrix\(1, 0, 0, 1, 0, 0\)$/.test(rmModal.transform)), JSON.stringify({ anim: rmModal.anim, bd: rmModal.bdAnim, before: rmModal.beforeAnim, kids: rmModal.kids.map((k) => [k.anim, k.opacity]) }));
  check('reduced (OS): crisis banner sweep/pulse off', !rmBanner || (rmBanner.beforeAnim === 'none' && rmBanner.afterAnim === 'none'), rmBanner && { before: rmBanner.beforeAnim, after: rmBanner.afterAnim });
  await b.shot('notify-reduced-about-1440');
  await b.click('#modal-root [data-action="close-modal"]');
  await b.waitFor(`!document.querySelector('#modal-root .modal')`, 4000, 'reduced about closed');

  // ── I. Reduced motion: in-game setting attribute path ────────────────────────
  await b.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
  await b.eval(`document.documentElement.dataset.reduceMotion = 'on'`);
  await clearToasts();
  await b.eval(`window.OUTPOST_DEBUG.events([{ type: 'toast', code: 'water_full', tone: 'warn' }])`);
  await b.click('[data-action="open-about"]');
  await b.waitFor(`!!document.querySelector('#modal-root .modal')`, 4000, 'attr about modal');
  await sleep(80);
  const igToast = await toastFx();
  const igModal = await modalFx('.modal');
  check('reduced (in-game attr): html[data-reduce-motion=on] stops toast effects', !!igToast && igToast.anim === 'none' && igToast.beforeAnim === 'none' && igToast.afterAnim === 'none' && igToast.icoAnim === 'none' && /is-warn/.test(igToast.cls), JSON.stringify(igToast && { anim: igToast.anim, before: igToast.beforeAnim, after: igToast.afterAnim }));
  check('reduced (in-game attr): stops modal/backdrop/child effects, copy remains visible', igModal.open && igModal.anim === 'none' && igModal.bdAnim === 'none' && igModal.bdAfterAnim === 'none' && igModal.beforeAnim === 'none' && igModal.kids.every((k) => k.anim === 'none' && k.opacity === '1'), JSON.stringify({ anim: igModal.anim, bd: igModal.bdAnim, kids: igModal.kids.map((k) => [k.anim, k.opacity]) }));
  await b.shot('notify-reduced-attr-1440');
  await b.eval(`document.documentElement.dataset.reduceMotion = ''`);
  await b.click('#modal-root [data-action="close-modal"]');
  await b.waitFor(`!document.querySelector('#modal-root .modal')`, 4000, 'attr about closed');
  await clearToasts();

  // ── J. Layout: 1280×800 remains inside the viewport with a modal + toast ────
  await b.viewport(1280, 800);
  await b.eval(`window.OUTPOST_DEBUG.events([{ type: 'toast', code: 'water_full', tone: 'warn' }])`);
  await b.click('[data-action="open-about"]');
  await b.waitFor(`!!document.querySelector('#modal-root .modal')`, 4000, '1280 about modal');
  await sleep(900);
  const narrowToast = await toastFx();
  const narrowModal = await modalFx('.modal');
  check('1280×800: toast + about modal stay on screen with no page scroll', !!narrowToast && narrowToast.rect.l >= 0 && narrowToast.rect.r <= narrowToast.vw && narrowModal.rect.l >= 0 && narrowModal.rect.t >= 0 && narrowModal.rect.r <= narrowModal.vw && narrowModal.doc.sw <= narrowModal.doc.cw + 1 && narrowModal.doc.sh <= narrowModal.doc.ch + 1, JSON.stringify({ toast: narrowToast && narrowToast.rect, modal: narrowModal.rect, doc: narrowModal.doc }));
  await b.shot('notify-1440x800-collapsed-1280');
  await b.click('#modal-root [data-action="close-modal"]');
  await b.waitFor(`!document.querySelector('#modal-root .modal')`, 4000, 'narrow about closed');
  await clearToasts();

  // ── K. errors ────────────────────────────────────────────────────────────────
  const appErrors = b.errors.filter((e) => !/favicon\.ico/.test(String(e)));
  check('no console errors / uncaught exceptions during the whole S25 run', appErrors.length === 0, JSON.stringify(appErrors).slice(0, 500));
} finally {
  await b.close();
}

const failed = results.filter((r) => !r.ok);
console.log(`\nS25 notify FX QA: ${results.length - failed.length}/${results.length} passed`);
if (failed.length) {
  console.log('FAILED:');
  for (const f of failed) console.log(` - ${f.name}${f.detail ? ` — ${String(f.detail).slice(0, 450)}` : ''}`);
  process.exitCode = 1;
}
