// scripts/qa/run-s22.mjs — S22 browser QA: DECISION MATRIX popup in the real app (1440×900, then 1280×800 / 1920×1080).
// Covers:
//   - injected storm_outage: popup auto-opens from the COMMAND tab in the real loop, single layer in #modal-root,
//     kicker/title/timer/description/3 real choices (shed/override/ride) + decide-later, painted Canvas scene,
//     the situation cue plays, time freezes at 4×; choosing shed closes the popup, resolves the crisis and resumes 4×
//   - injected service_crash with unverified backup: rollback disabled with the real reason; decide-later closes,
//     does NOT pop straight back, event stays active, time resumes, WAR-ROOM crisis card still offers the choices
//   - scheduled home leak: decide popup → attend → locate popup opens automatically (new key) → trace → working
//     (no popup) → isolate popup opens by itself → valve → patch popup with 0 parts (patch disabled + need-parts
//     reason, tape available) → tape → working → leak resolved (taped) and nothing re-opens
//   - scheduled visitor: persona + clues copy, greet/turn_away with sub copy, visitorArrive cue, intent not exposed
//   - injected outpost radio_call: own title/choices/cue + painted scene, choice resolves the event
//   - EN + reduce motion: English copy, static canvas frame (same hash), backdrop closes leaving the event active
//   - layout 1280×800 + 1920×1080: popup fits, page does not scroll, canvas drawn, choices visible; errors: []
// Usage: start `npm run dev` (or set QA_URL), then `node scripts/qa/run-s22.mjs`. Screenshots → .qa/s22-*.png.
import { launch, sleep } from './cdp.mjs';
import { setLang, t } from '../../src/i18n.js';
import { homeSchedule } from '../../src/homeEvents.js';
import { visitorSchedule } from '../../src/visitors.js';
import { outpostSchedule } from '../../src/outpostEvents.js';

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

const b = await launch({ port: 9391, profile: 'profile-s22' });
try {
  const saveExpr = `(() => { try { return JSON.parse(localStorage.getItem(${JSON.stringify(SAVE_KEY)}) || 'null'); } catch { return null; } })()`;
  const getSave = () => b.eval(saveExpr);
  const saveWhere = (cond) => `(() => { const s = ${saveExpr}; return !!(s && (${cond})); })()`;
  const topClock = () => b.eval(`(() => { const d = document.querySelector('#topbar [data-b="day"]'); const h = document.querySelector('#topbar [data-b="hm"]'); return (d ? d.textContent.trim() : '') + ' ' + (h ? h.textContent.trim() : ''); })()`);
  const hist = () => b.eval(`(() => { try { return window.OUTPOST_DEBUG.audio().history.map((h) => h.name); } catch { return []; } })()`);
  const histReset = () => b.eval(`(() => { try { window.OUTPOST_DEBUG.audio().history.length = 0; return true; } catch { return false; } })()`);

  async function unlockAudio() {
    await b.key('Shift', 'ShiftLeft');
    await sleep(140);
  }
  async function openTab(tab) {
    await b.click(`[data-action="set-tab"][data-tab="${tab}"]`);
    await b.waitFor(`!!document.querySelector('#stage .tab.is-active[data-tab="${tab}"]')`, 5000, `tab ${tab}`);
    await sleep(240);
  }
  async function speed(n, viaEval = false) {
    if (viaEval) await b.eval(`document.querySelector('[data-action="set-speed"][data-speed="${n}"]')?.click()`);
    else await b.click(`[data-action="set-speed"][data-speed="${n}"]`);
    await sleep(110);
  }
  let base = null;
  async function withSave(mutator) {
    const next = mutator(JSON.parse(JSON.stringify(base)));
    await b.goto(BASE.replace(/\?.*$/, '') + 'manifest.webmanifest');
    await b.eval(`(() => { try { localStorage.setItem(${JSON.stringify(SAVE_KEY)}, ${JSON.stringify(JSON.stringify(next))}); } catch { return false; } return true; })()`);
    await b.goto(BASE);
    await b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 15000, 'boot reload');
    await sleep(220);
    await unlockAudio();
    await sleep(110);
    return next;
  }
  const atClock = (clock, extra = {}) => (s) => {
    s.clockMin = clock;
    s.settings.speed = 0;
    s.settings.lang = 'th';
    s.settings.reduceMotion = false;
    s.weather.current = 'SUNNY';
    s.operator.hp = 84;
    s.operator.stress = 20;
    s.food.kcalDry = 66000;
    if (s.tutorial) { s.tutorial.active = false; s.tutorial.mode = 'off'; }
    if (s.crisis) { s.crisis.active = null; s.crisis.queue = []; }
    if (s.home) s.home.event = null;
    if (s.visitors) s.visitors.event = null;
    if (s.outpost) s.outpost.event = null;
    s.energy.inverter.blackout = false;
    s.energy.relays.LIGHTS = { on: false, watts: 40 };
    s.energy.relays.WATER_PUMP = { on: false, watts: 300, manual: false };
    return Object.assign(s, extra);
  };

  const popupInfo = () => b.eval(`(() => {
    const m = document.querySelector('#modal-root .decision-modal');
    const de = document.documentElement;
    const rootKids = document.querySelectorAll('#modal-root > *').length;
    const backdrops = document.querySelectorAll('#modal-root .modal-backdrop').length;
    const foot = {
      rootKids, backdrops,
      bodyClass: document.body.classList.contains('has-decision-modal'),
      doc: { sw: de.scrollWidth, sh: de.scrollHeight, cw: de.clientWidth, ch: de.clientHeight },
      vw: de.clientWidth, vh: de.clientHeight,
    };
    if (!m) return { open: false, ...foot };
    const r = m.getBoundingClientRect();
    const c = m.querySelector('.decision-canvas');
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
      key: m.dataset.decisionKey || '',
      kind: m.dataset.decisionKind || '',
      situation: m.dataset.decisionSituation || '',
      sev: m.className,
      title: m.querySelector('.decision-title') ? m.querySelector('.decision-title').textContent.replace(/\\s+/g, ' ').trim() : '',
      kicker: m.querySelector('.decision-kicker') ? m.querySelector('.decision-kicker').textContent.replace(/\\s+/g, ' ').trim() : '',
      clock: m.querySelector('.decision-clock') ? m.querySelector('.decision-clock').textContent.replace(/\\s+/g, ' ').trim() : '',
      desc: m.querySelector('.decision-desc') ? m.querySelector('.decision-desc').textContent.replace(/\\s+/g, ' ').trim() : '',
      choices: [...m.querySelectorAll('.decision-choice')].map((x) => ({
        id: x.dataset.id || '', action: x.dataset.action || '', disabled: x.disabled === true,
        label: (x.querySelector('.decision-choice-t') || x).textContent.replace(/\\s+/g, ' ').trim(),
        subs: [...x.querySelectorAll('.decision-choice-s')].map((e) => e.textContent.replace(/\\s+/g, ' ').trim()).join(' | '),
      })),
      later: m.querySelector('[data-action="decision-later"]') ? m.querySelector('[data-action="decision-later"]').textContent.replace(/\\s+/g, ' ').trim() : '',
      canvas: c ? { w: c.width, h: c.height, cssW: Math.round(c.getBoundingClientRect().width), cssH: Math.round(c.getBoundingClientRect().height), label: c.getAttribute('aria-label') || '', ...px } : null,
      rect: { l: Math.round(r.left), t: Math.round(r.top), r: Math.round(r.right), b: Math.round(r.bottom), w: Math.round(r.width), h: Math.round(r.height) },
      focusInModal: m.contains(document.activeElement),
      dialogFocused: document.activeElement === m,
      htmlHasIntent: /data-intent|intent=/i.test(m.innerHTML),
      allText: m.innerText.replace(/\\s+/g, ' ').trim(),
      ...foot,
    };
  })()`);
  const waitPopup = (label) => b.waitFor(`!!document.querySelector('#modal-root .decision-modal')`, 9000, label || 'decision popup');
  const waitClosed = (label) => b.waitFor(`!document.querySelector('#modal-root .decision-modal')`, 5000, label || 'popup closed');
  const near = (v, want, tol) => Math.abs(v - want) <= tol;

  // ── A. boot → base save ──────────────────────────────────────────────────────
  await b.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
  await b.viewport(1440, 900);
  await b.goto(BASE);
  await b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 15000, 'boot');
  await sleep(300);
  await unlockAudio();
  await speed(0);
  await b.waitFor(saveExpr + ' !== null', 5000, 'first save');
  await sleep(190);
  base = JSON.parse(JSON.stringify(await getSave()));
  check('fresh save is ready for the decision checks (no extra persisted popup state)', base && base.meta && Number.isFinite(base.meta.worldSeed) && base.crisis && base.home && base.visitors && base.outpost, JSON.stringify({ ws: base && base.meta && base.meta.worldSeed }));

  const ws = base.meta.worldSeed;
  const containerId = Object.keys((base.ops && base.ops.containers) || {})[0] || 'core';
  const injectCrisis = (id, extraMeta = {}) => (clock) => (s) => {
    atClock(clock, {
      crisis: { ...s.crisis, active: { id, startedClock: clock, deadlineClock: clock + 90, defaultChoice: 'ride', severity: 'critical', meta: extraMeta }, queue: [] },
    })(s);
    s.crisis.cooldowns = {};
    return s;
  };

  // scheduled rows for this world
  let leakRow = null;
  for (let d = 3; d <= 240 && !leakRow; d++) leakRow = homeSchedule(ws, d).find((e) => e.kind === 'leak') || null;
  let visitorRow = null;
  for (let d = 1; d <= 240 && !visitorRow; d++) {
    for (const r of visitorSchedule(ws, d)) {
      const clashH = homeSchedule(ws, Math.floor(r.startAbs / 1440) + 1).some((h) => h.startAbs === r.startAbs);
      const clashO = outpostSchedule(ws, Math.floor(r.startAbs / 1440) + 1).some((o) => o.startAbs === r.startAbs);
      if (!clashH && !clashO) { visitorRow = r; break; }
    }
  }
  check('deterministic schedules give a home leak and a visitor row for this world', !!(leakRow && visitorRow), JSON.stringify({ leak: leakRow && leakRow.startAbs, visitor: visitorRow && visitorRow.startAbs }));

  // ── B. storm_outage injected at 4× on COMMAND tab → popup auto-opens, frozen, shed applies the real outcome ──
  const clockB = 4 * 1440 + 630;
  await withSave(injectCrisis('storm_outage')(clockB));
  await openTab('command');
  await speed(4);
  await waitPopup('storm_outage popup');
  const tp0 = await topClock();
  await sleep(1150);
  const tp1 = await topClock();
  const p1 = await popupInfo();
  const h1 = await hist();
  check('storm_outage: ONE popup opens automatically from the COMMAND tab, dialog focused, body lock, kicker + title + timer + desc + 3 real choices + later',
    p1.open && p1.rootKids === 1 && p1.backdrops === 1 && p1.bodyClass && p1.focusInModal && p1.dialogFocused &&
    p1.kind === 'crisis' && p1.situation === 'crisis:storm_outage' &&
    p1.title.includes(L('th', 'crisis.storm_outage.name')) && p1.kicker === L('th', 'decision.kicker') && p1.clock.includes('90') &&
    p1.desc.length > 8 && !p1.desc.includes('{') && p1.choices.length === 3 &&
    JSON.stringify(p1.choices.map((c) => c.id)) === JSON.stringify(['shed', 'override', 'ride']) &&
    p1.choices.every((c) => c.action === 'crisis-choice' && c.label === L('th', `crisis.storm_outage.choice.${c.id}`) && !c.disabled) &&
    p1.later === L('th', 'decision.later') && p1.sev.includes('is-critical'),
    JSON.stringify({ title: p1.title, clock: p1.clock, choices: p1.choices.map((c) => c.id), later: p1.later, sev: p1.sev }));
  check('storm_outage: Canvas situation scene is drawn from real state (opaque pixels, non-zero hash, caption aria label, 640×228 backing)',
    !!p1.canvas && p1.canvas.w >= 640 && p1.canvas.h >= 228 && p1.canvas.cssW >= 620 && p1.canvas.cssH >= 220 && p1.canvas.opaque > 50 && p1.canvas.hash !== 0 && p1.canvas.label === L('th', 'decision.art.storm_outage'),
    JSON.stringify(p1.canvas));
  check('storm_outage: situation cue plays while the popup is open and time is frozen at 4× (topbar clock unchanged over 1.15 s)',
    h1.includes('thunderNear') && tp0 === tp1 && tp0.length > 3,
    JSON.stringify({ hist: h1.slice(-5), before: tp0, after: tp1 }));
  await b.shot('s22-1440-crisis-storm');

  await b.click('#modal-root [data-action="crisis-choice"][data-id="shed"]');
  await waitClosed('popup closed after shed');
  const pClosed = await popupInfo();
  await b.waitFor(saveWhere(`s.crisis.active === null && s.crisis.log.length >= 1`), 6000, 'crisis resolved via popup');
  const tc0 = await topClock();
  await sleep(520);
  const tc1 = await topClock();
  const sB = await getSave();
  await speed(0, true);
  await sleep(220);
  const logB = (sB.crisis && sB.crisis.log && sB.crisis.log[0]) || {};
  check('shed inside the popup closes it, resolves the crisis through resolveCrisis and resumes time at the SAME 4× (clock advances again)',
    tc0 !== tc1 && pClosed.open === false && sB.settings.speed === 4 && sB.crisis.active === null && String(logB.id || '').startsWith('storm_outage') && logB.choice === 'shed',
    JSON.stringify({ closed: tc0, later: tc1, speed: sB.settings.speed, log: { id: logB.id, choice: logB.choice }, pClosed: pClosed.open }));

  // ── C. service_crash with unverified backup: disabled rollback + decide-later (no instant re-open) + WAR-ROOM fallback ──
  const clockC = 4 * 1440 + 700;
  await withSave((s) => {
    injectCrisis('service_crash', { container: containerId, prevStatus: 'RUNNING' })(clockC)(s);
    s.ops.restoreDrill = { ...(s.ops.restoreDrill || {}), verified: false };
    return s;
  });
  await openTab('warroom');
  await speed(4);
  await waitPopup('service_crash popup');
  await sleep(320);
  const p2 = await popupInfo();
  const rb = p2.choices.find((c) => c.id === 'rollback');
  const fb = p2.choices.find((c) => c.id === 'manual');
  check('service_crash (unverified backup): rollback is disabled with the real reason, manual stays enabled, 3 choices still shown',
    p2.kind === 'crisis' && p2.choices.length === 3 && !!rb && rb.disabled === true && rb.subs.includes(L('th', 'war.matrix.needVerified')) &&
    !!fb && fb.disabled === false && p2.title.includes(L('th', 'crisis.service_crash.name')) && p2.desc.length > 8,
    JSON.stringify({ choices: p2.choices.map((c) => [c.id, c.disabled, c.subs]) }));
  check('service_crash: canvas painted and the serverDown cue plays', !!p2.canvas && p2.canvas.opaque > 50 && p2.canvas.hash !== 0 && (await hist()).includes('serverDown') && p2.canvas.label === L('th', 'decision.art.service_crash'), JSON.stringify({ canvas: p2.canvas, hist: (await hist()).slice(-4) }));
  await b.shot('s22-1440-crisis-service-crash');
  await b.click('#modal-root [data-action="decision-later"]');
  await waitClosed('popup closed via decide-later');
  const tl0 = await topClock();
  await sleep(620);
  const tl1 = await topClock();
  const pLater = await popupInfo();
  const sL = await getSave();
  check('decide-later closes the popup without resolving: crisis stays active, does NOT pop straight back, time resumes at the same 4×, body lock removed',
    pLater.open === false && pLater.bodyClass === false && !!(sL.crisis.active && sL.crisis.active.id === 'service_crash') && (sL.crisis.log || []).length === 0 && tl0 !== tl1 && sL.settings.speed === 4,
    JSON.stringify({ active: sL.crisis.active && sL.crisis.active.id, speed: sL.settings.speed, before: tl0, after: tl1 }));
  await speed(0, true);
  await sleep(260);
  const cardChoices = await b.eval(`[...document.querySelectorAll('#stage [data-action="crisis-choice"]')].map((e) => e.dataset.id)`);
  check('after decide-later the WAR-ROOM card still offers the crisis choices (shed/restart/rollback/manual family)', cardChoices.includes('manual') && cardChoices.includes('restart'), JSON.stringify(cardChoices));
  await b.click('#stage [data-action="crisis-choice"][data-id="manual"]');
  await b.waitFor(saveWhere(`s.crisis.active === null && s.crisis.log.length >= 1`), 6000, 'crisis resolved via WAR-ROOM card');
  const sC = await getSave();
  check('WAR-ROOM fallback choice still resolves the crisis after the popup was dismissed', sC.crisis.active === null && sC.crisis.log[0].choice === 'manual', JSON.stringify({ log: sC.crisis.log && sC.crisis.log[0] && sC.crisis.log[0].choice }));

  // ── D. scheduled home leak: decide → locate → working → isolate → patch (0 parts) → tape → resolved ──
  // zero spare parts from the start so the patch step exercises the disabled "need parts" reason
  await withSave((s) => { atClock(leakRow.startAbs - 1)(s); s.home.parts = 0; return s; });
  await openTab('command');
  await histReset();
  await speed(4);
  await waitPopup('leak decide popup');
  await sleep(260);
  const lp0 = await popupInfo();
  check('home leak starts at decide: popup shows leak title, 3 choices attend/shutoff/ignore_leak, drip cue, leak caption scene',
    lp0.kind === 'home' && lp0.situation === 'home:leak' && lp0.title.includes(L('th', 'home.leak.name')) &&
    JSON.stringify(lp0.choices.map((c) => c.id)) === JSON.stringify(['attend', 'shutoff', 'ignore_leak']) &&
    lp0.choices.every((c) => c.action === 'home-choice' && c.label === L('th', `home.choice.${c.id}`) && !c.disabled) &&
    lp0.canvas && lp0.canvas.opaque > 50 && lp0.canvas.label === L('th', 'decision.art.leak') && (await hist()).includes('drip'),
    JSON.stringify({ title: lp0.title, choices: lp0.choices.map((c) => c.id), canvas: lp0.canvas && lp0.canvas.label }));
  await b.shot('s22-1440-home-leak-decide');
  await b.click('#modal-root [data-action="home-choice"][data-id="attend"]');
  await b.waitFor(`!!document.querySelector('#modal-root .decision-modal [data-id="trace"]')`, 5000, 'locate step re-opens');
  const lp1 = await popupInfo();
  check('after attend the popup closes and the NEXT leak step (locate) auto-opens with its own key + trace/rush choices',
    lp1.open && lp1.key !== lp0.key && lp1.key.endsWith(':locate') && JSON.stringify(lp1.choices.map((c) => c.id)) === JSON.stringify(['trace', 'rush']) && lp1.title.includes(L('th', 'home.leak.name')),
    JSON.stringify({ key: lp1.key, choices: lp1.choices.map((c) => c.id) }));

  await b.click('#modal-root [data-action="home-choice"][data-id="trace"]');
  await waitClosed('popup closed while working');
  await sleep(450);
  const duringWork = await popupInfo();
  check('while the locate task is running (step=working) no popup is shown', duringWork.open === false, JSON.stringify({ open: duringWork.open }));
  await b.waitFor(`!!document.querySelector('#modal-root .decision-modal [data-id="valve"]')`, 8000, 'isolate step auto-opens after working');
  const lp2 = await popupInfo();
  check('when the working task completes the isolate step opens by itself (new key, valve/plug_wet) and pauses time again',
    lp2.open && lp2.key.endsWith(':isolate') && lp2.key !== lp1.key && JSON.stringify(lp2.choices.map((c) => c.id)) === JSON.stringify(['valve', 'plug_wet']),
    JSON.stringify({ key: lp2.key, choices: lp2.choices.map((c) => c.id) }));
  await b.click('#modal-root [data-action="home-choice"][data-id="valve"]');
  await b.waitFor(`!!document.querySelector('#modal-root .decision-modal [data-id="patch"]')`, 8000, 'patch step auto-opens');
  const lp3 = await popupInfo();
  const patchCh = lp3.choices.find((c) => c.id === 'patch');
  const tapeCh = lp3.choices.find((c) => c.id === 'tape');
  check('patch step with 0 spare parts: patch is disabled with the real need-parts reason, tape stays enabled, step key advances',
    lp3.open && lp3.key.endsWith(':patch') && lp3.key !== lp2.key && !!patchCh && patchCh.disabled === true && patchCh.subs.includes(L('th', 'home.needParts')) && !!tapeCh && tapeCh.disabled === false && lp3.desc.includes('เทป'),
    JSON.stringify({ key: lp3.key, choices: lp3.choices.map((c) => [c.id, c.disabled, c.subs]), desc: lp3.desc.slice(0, 90) }));
  await b.shot('s22-1440-home-leak-patch');
  await b.click('#modal-root [data-action="home-choice"][data-id="tape"]');
  await waitClosed('popup closed while taping');
  await b.waitFor(saveWhere(`s.home.event === null && s.home.log.length >= 1`), 8000, 'leak resolved via tape');
  await speed(0, true);
  await sleep(420);
  const afterLeak = await popupInfo();
  const sD = await getSave();
  check('choosing tape finishes the leak through homeChoose: event cleared, log choice taped, no leak popup re-opens',
    !(afterLeak.open && afterLeak.kind === 'home') && sD.home.event === null && sD.home.log[0].choice === 'taped' && sD.home.log[0].kind === 'leak',
    JSON.stringify({ open: afterLeak.open, kind: afterLeak.kind, event: sD.home.event, log: sD.home.log && sD.home.log[0] && { choice: sD.home.log[0].choice, kind: sD.home.log[0].kind } }));

  // ── E. scheduled visitor: persona + clues copy, greet / turn_away + sub, cue, intent not exposed ──
  await withSave(atClock(visitorRow.startAbs - 1));
  await openTab('command');
  await histReset();
  await speed(4);
  await waitPopup('visitor popup');
  await sleep(280);
  const vp = await popupInfo();
  const personaName = visitorRow.visitorId;
  check('visitor at the gate: popup shows persona title, greet / turn_away with sub copy, visitorArrive cue, painted visitor scene, no intent exposed',
    vp.open && vp.kind === 'visitor' && vp.situation === 'visitor:visitor' && vp.key.startsWith('visitor:') &&
    vp.title.includes(L('th', 'visitor.banner.title', { name: L('th', `visitor.persona.${personaName}.name`) })) &&
    JSON.stringify(vp.choices.map((c) => c.id)) === JSON.stringify(['greet', 'turn_away']) &&
    vp.choices.every((c) => c.action === 'visitor-choice' && c.label === L('th', `visitor.choice.${c.id}`) && c.subs.includes(L('th', `visitor.choice.${c.id}Sub`))) &&
    vp.canvas && vp.canvas.opaque > 50 && vp.canvas.label === L('th', 'decision.art.visitor') && (await hist()).includes('visitorArrive') && vp.htmlHasIntent === false,
    JSON.stringify({ title: vp.title, personaName, choices: vp.choices.map((c) => [c.id, c.subs.slice(0, 30)]), htmlHasIntent: vp.htmlHasIntent }));
  await b.shot('s22-1440-visitor');
  await b.click('#modal-root [data-action="visitor-choice"][data-id="turn_away"]');
  await waitClosed('visitor popup closed after turn_away');
  await b.waitFor(saveWhere(`s.visitors.event === null && s.visitors.log.length >= 1`), 6000, 'visitor resolved via popup');
  const sE = await getSave();
  check('turn_away inside the popup resolves the visitor through visitorChoose', sE.visitors.event === null && sE.visitors.log[0].choice === 'turn_away', JSON.stringify({ log: sE.visitors.log && sE.visitors.log[0] && sE.visitors.log[0].choice }));

  // ── F. injected outpost radio_call: own title, choices, cue, painted scene; choice resolves it ──
  const clockF = 4 * 1440 + 800;
  await withSave((s) => {
    atClock(clockF)(s);
    s.outpost = { ...s.outpost, event: { id: 'oe-radio', kind: 'radio_call', category: 'comms', day: Math.floor(clockF / 1440) + 1, startClock: clockF, deadlineClock: clockF + 120, step: 'decide', choicesUsed: 0, accFx: [] } };
    return s;
  });
  await openTab('command');
  await speed(4);
  await waitPopup('radio_call popup');
  await sleep(280);
  const op = await popupInfo();
  check('outpost radio_call: popup shows its own title/desc, 3 real choices answer/listen/off, radioStatic cue and painted radio scene',
    op.open && op.kind === 'outpost' && op.situation === 'outpost:radio_call' && op.key.startsWith('outpost:radio_call:') &&
    op.title.includes(L('th', 'outpost.radio_call.name')) && op.desc.length > 8 && !op.desc.includes('{') &&
    JSON.stringify(op.choices.map((c) => c.id)) === JSON.stringify(['answer', 'listen', 'off']) &&
    op.choices.every((c) => c.action === 'outpost-choice' && c.label === L('th', `outpost.choice.${c.id}`)) &&
    op.canvas && op.canvas.opaque > 50 && op.canvas.hash !== 0 && op.canvas.label === L('th', 'decision.art.radio_call') && (await hist()).includes('radioStatic'),
    JSON.stringify({ title: op.title, choices: op.choices.map((c) => c.id), canvas: op.canvas && op.canvas.label, hist: (await hist()).slice(-4) }));
  await b.shot('s22-1440-outpost-radio');
  await b.click('#modal-root [data-action="outpost-choice"][data-id="off"]');
  await waitClosed('outpost popup closed');
  await b.waitFor(saveWhere(`s.outpost.event === null && s.outpost.log.length >= 1`), 6000, 'outpost resolved via popup');
  const sF = await getSave();
  check('choice inside the popup resolves the outpost event through outpostChoose', sF.outpost.event === null && sF.outpost.log[0].kind === 'radio_call', JSON.stringify({ kind: sF.outpost.log && sF.outpost.log[0] && sF.outpost.log[0].kind }));

  // ── G. EN + reduce motion: static canvas, English copy, backdrop closes leaving the event active ──
  const clockG = 4 * 1440 + 12 * 60; // 12:00 — thermal_spike window
  await withSave((s) => {
    injectCrisis('thermal_spike')(clockG)(s);
    s.settings.lang = 'en';
    s.settings.reduceMotion = true;
    return s;
  });
  await openTab('command');
  await histReset();
  await speed(4);
  await waitPopup('EN reduced-motion popup');
  const eA = await popupInfo();
  await sleep(480);
  const eB = await popupInfo();
  check('EN + reduce motion: English title / kicker / desc / choices / later / canvas caption, no Thai characters in the DOM, static canvas frame (same hash), time frozen',
    eA.kind === 'crisis' && eA.title.includes(L('en', 'crisis.thermal_spike.name')) && eA.kicker === L('en', 'decision.kicker') && eA.clock.includes('min left') &&
    eA.desc.length > 8 && !/[\u0e00-\u0e7f]/.test(eA.allText) && eA.later === L('en', 'decision.later') &&
    eA.choices.length === 3 && eA.choices.every((c) => !/[\u0e00-\u0e7f]/.test(c.label)) &&
    !!eA.canvas && eA.canvas.opaque > 50 && eA.canvas.hash !== 0 && eA.canvas.hash === eB.canvas.hash && eA.canvas.label === L('en', 'decision.art.thermal_spike'),
    JSON.stringify({ title: eA.title, kicker: eA.kicker, later: eA.later, hash: eA.canvas && eA.canvas.hash, hash2: eB.canvas && eB.canvas.hash }));
  await b.shot('s22-1440-en-reduce');
  await b.click('#modal-root .modal-backdrop');
  await waitClosed('backdrop close');
  await sleep(180);
  const sG = await getSave();
  await speed(0, true);
  check('backdrop click closes the popup, leaves the crisis unresolved in the save and keeps speed untouched (4×)', (await popupInfo()).open === false && sG.settings.speed === 4 && !!(sG.crisis.active && sG.crisis.active.id === 'thermal_spike'), JSON.stringify({ speed: sG.settings.speed, active: sG.crisis.active && sG.crisis.active.id }));

  // ── H. viewports 1280×800 and 1920×1080 with the popup open ───────────────────
  for (const [w, h] of [[1280, 800], [1920, 1080]]) {
    await b.viewport(w, h);
    await withSave(injectCrisis('storm_outage')(clockB));
    await openTab('command');
    await speed(4);
    await waitPopup(`popup ${w}`);
    await sleep(280);
    const pv = await popupInfo();
    const inView = pv.rect.l >= 0 && pv.rect.t >= 0 && pv.rect.r <= pv.vw && pv.rect.b <= pv.vh;
    const fits = pv.doc.sw <= pv.doc.cw + 1 && pv.doc.sh <= pv.doc.ch + 1;
    check(`${w}×${h}: decision popup fits the viewport, page does not scroll, canvas drawn, all 3 choices visible`,
      pv.open && inView && pv.rect.w <= 702 && fits && !!pv.canvas && pv.canvas.opaque > 50 && pv.canvas.hash !== 0 && pv.choices.length === 3 && pv.choices.every((c) => c.label.length > 2) && pv.desc.length > 8,
      JSON.stringify({ rect: pv.rect, vw: pv.vw, vh: pv.vh, doc: pv.doc, canvas: pv.canvas && { opaque: pv.canvas.opaque, w: pv.canvas.cssW } }));
    await b.shot(`s22-${w}-decision-popup`);
    await b.click('#modal-root [data-action="decision-later"]');
    await waitClosed(`close ${w}`);
    await speed(0, true);
  }
  await b.viewport(1440, 900);

  // ── I. errors ────────────────────────────────────────────────────────────────
  const appErrors = b.errors.filter((e) => !/favicon\.ico/.test(String(e)));
  check('no console errors / uncaught exceptions during the whole S22 run', appErrors.length === 0, JSON.stringify(appErrors).slice(0, 500));
} finally {
  await b.close();
}

const failed = results.filter((r) => !r.ok);
console.log(`\nS22 QA: ${results.length - failed.length}/${results.length} passed`);
if (failed.length) {
  console.log('FAILED:');
  for (const f of failed) console.log(` - ${f.name}${f.detail ? ` — ${String(f.detail).slice(0, 450)}` : ''}`);
  process.exitCode = 1;
}
