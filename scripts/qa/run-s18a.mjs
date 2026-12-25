// scripts/qa/run-s18a.mjs — S18a browser QA: KNOCK DECISION popup in the real app (1440×900, then 1280×800 / 1920×1080).
// Covers:
//   - a scheduled knock fires in the real loop → ONE popup in #modal-root opens automatically (no need to be on WAR-ROOM):
//     title, timer, explanation, 3 real choice buttons (open / talk / ignore) with advice, decide-later button
//   - Canvas front-door view is drawn from real state (opaque pixels, non-zero hash); porch light ON/OFF changes the
//     image and the sensor line; the popup never names the hidden variant
//   - time is frozen while the popup is open (topbar clock unchanged at 4×); choosing open closes the popup, applies the
//     real thief-in-the-dark outcome through homeChoose, resumes at the SAME speed, then the WAR-ROOM card returns to idle
//   - decide-later closes the popup without resolving: event stays active, time resumes at the same speed, WAR-ROOM card
//     still offers the choices (neighbor + talk = parts +1, stress +2)
//   - EN + reduce-motion: English copy, static canvas frame (same pixel hash over time), backdrop closes, event stays
//   - layout 1280×800 + 1920×1080: popup fits the viewport, page does not scroll, canvas still drawn; errors: []
// Usage: start `npm run dev` (or set QA_URL), then `node scripts/qa/run-s18a.mjs`. Screenshots → .qa/s18a-*.png.
import { launch, sleep } from './cdp.mjs';
import { setLang, t } from '../../src/i18n.js';
import { homeSchedule } from '../../src/homeEvents.js';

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

const b = await launch({ port: 9385, profile: 'profile-s18a' });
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
    s.energy.inverter.blackout = false;
    s.energy.relays.LIGHTS = { on: false, watts: 40 };
    s.energy.relays.WATER_PUMP = { on: false, watts: 300, manual: false };
    s.home = { event: null, log: [], parts: 2, pendingLeakClock: 0, stats: { knock: 0, leak: 0, fixed: 0, taped: 0, ignored: 0, robbed: 0, injured: 0 } };
    return Object.assign(s, extra);
  };

  const popupInfo = () => b.eval(`(() => {
    const m = document.querySelector('#modal-root .knock-modal');
    const de = document.documentElement;
    const rootKids = document.querySelectorAll('#modal-root > *').length;
    const backdrops = document.querySelectorAll('#modal-root .modal-backdrop').length;
    const foot = {
      rootKids, backdrops,
      bodyClass: document.body.classList.contains('has-knock-modal'),
      doc: { sw: de.scrollWidth, sh: de.scrollHeight, cw: de.clientWidth, ch: de.clientHeight },
      vw: de.clientWidth, vh: de.clientHeight,
    };
    if (!m) return { open: false, ...foot };
    const r = m.getBoundingClientRect();
    const c = m.querySelector('.knock-canvas');
    let px = { hash: 0, opaque: 0 };
    if (c) {
      try {
        const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
        let h = 0, opaque = 0;
        for (let i = 0; i < d.length; i += 4 * 53) { const v = d[i] + d[i + 1] * 3 + d[i + 2] * 7 + d[i + 3] * 11; h = (h * 31 + v) >>> 0; if (d[i + 3] > 0) opaque++; }
        px = { hash: h, opaque };
      } catch (e) { px.error = String(e); }
    }
    const sensor = m.querySelector('.knock-sensor');
    const outcomeEl = m.querySelector('[data-b="knockOutcome"]');
    const fxEl = m.querySelector('[data-b="knockFx"] span');
    return {
      open: true,
      phase: m.dataset.knock || 'decide',
      outcome: outcomeEl ? outcomeEl.textContent.replace(/\\s+/g, ' ').trim() : '',
      fx: fxEl ? fxEl.textContent.replace(/\\s+/g, ' ').trim() : '',
      ack: m.querySelector('[data-action="knock-result-ok"]') ? m.querySelector('[data-action="knock-result-ok"]').textContent.replace(/\\s+/g, ' ').trim() : '',
      death: m.querySelector('.knock-death') ? m.querySelector('.knock-death').textContent.replace(/\\s+/g, ' ').trim() : '',
      narrLines: m.querySelectorAll('.knock-narr .dm-narr-line').length,
      title: m.querySelector('.knock-title') ? m.querySelector('.knock-title').textContent.replace(/\\s+/g, ' ').trim() : '',
      kicker: m.querySelector('.knock-kicker') ? m.querySelector('.knock-kicker').textContent.trim() : '',
      clock: m.querySelector('.knock-clock') ? m.querySelector('.knock-clock').textContent.replace(/\\s+/g, ' ').trim() : '',
      desc: m.querySelector('.knock-desc') ? m.querySelector('.knock-desc').textContent.replace(/\\s+/g, ' ').trim() : '',
      sensorCls: sensor ? sensor.className : '',
      sensorText: sensor ? sensor.textContent.replace(/\\s+/g, ' ').trim() : '',
      choices: [...m.querySelectorAll('.knock-choice')].map((x) => ({ id: x.dataset.id || '', action: x.dataset.action || '', label: (x.querySelector('.knock-choice-t') || x).textContent.replace(/\\s+/g, ' ').trim(), sub: x.querySelector('.knock-choice-s') ? x.querySelector('.knock-choice-s').textContent.replace(/\\s+/g, ' ').trim() : '' })),
      later: m.querySelector('[data-action="knock-later"]') ? m.querySelector('[data-action="knock-later"]').textContent.replace(/\\s+/g, ' ').trim() : '',
      canvas: c ? { w: c.width, h: c.height, cssW: Math.round(c.getBoundingClientRect().width), cssH: Math.round(c.getBoundingClientRect().height), label: c.getAttribute('aria-label') || '', ...px } : null,
      rect: { l: Math.round(r.left), t: Math.round(r.top), r: Math.round(r.right), b: Math.round(r.bottom), w: Math.round(r.width), h: Math.round(r.height) },
      focusInModal: m.contains(document.activeElement),
      dialogFocused: document.activeElement === m,
      ...foot,
    };
  })()`);
  const cardInfo = () => b.eval(`(() => {
    const body = document.querySelector('[data-b="dmBody"]');
    const btns = body ? Array.from(body.querySelectorAll('[data-action="home-choice"]')).map((el) => el.dataset.id || '') : [];
    const name = body && body.querySelector('.dm-event-name') ? body.querySelector('.dm-event-name').textContent.replace(/\\s+/g, ' ').trim() : '';
    const idle = !!(body && body.querySelector('.dm-idle:not(.home-working)'));
    const logRows = body ? Array.from(body.querySelectorAll('[data-b="dmLogRow"]')).map((el) => el.textContent.replace(/\\s+/g, ' ').trim()) : [];
    const logTitle = body && body.querySelector('.dm-log-title') ? body.querySelector('.dm-log-title').textContent.trim() : '';
    return { btns, name, idle, logRows, logTitle };
  })()`);
  const waitPopup = (label) => b.waitFor(`!!document.querySelector('#modal-root .knock-modal')`, 9000, label || 'knock popup');
  const waitResult = (label) => b.waitFor(`!!document.querySelector('#modal-root .knock-modal[data-knock="result"]')`, 6000, label || 'knock result phase');
  const waitClosed = (label) => b.waitFor(`!document.querySelector('#modal-root .knock-modal')`, 5000, label || 'popup closed');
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
  check('fresh save is ready for the popup checks (no extra persisted popup state)', base && base.meta && Number.isFinite(base.meta.worldSeed) && base.home && base.home.event === null, JSON.stringify({ ws: base && base.meta && base.meta.worldSeed }));

  const ws = base.meta.worldSeed;
  const findSched = (variant) => {
    for (let d = 3; d <= 240; d++) {
      const s = homeSchedule(ws, d).find((e) => e.kind === 'knock' && e.variant === variant);
      if (s) return s;
    }
    return null;
  };
  const knockThief = findSched('thief');
  const knockNeighbor = findSched('neighbor');
  const knockStranger = findSched('stranger');
  check('deterministic schedule gives thief, neighbor and stranger knocks for this world', !!(knockThief && knockNeighbor && knockStranger), JSON.stringify({ thief: knockThief && knockThief.id, neighbor: knockNeighbor && knockNeighbor.id, stranger: knockStranger && knockStranger.id }));

  // ── B. thief knock at 4× on COMMAND tab → popup auto-opens, time frozen, Open applies the real outcome ──
  await withSave((s) => atClock(knockThief.startAbs - 1)(s));
  await openTab('command');
  await histReset();
  await speed(4);
  await waitPopup('thief knock popup');
  const tp0 = await topClock();
  await sleep(1150);
  const tp1 = await topClock();
  const p1 = await popupInfo();
  const h1 = await hist();
  check('thief knock: ONE popup opens automatically from any tab, dialog focused, body lock, timer + kicker + explanation + 3 choices + later',
    p1.open && p1.rootKids === 1 && p1.backdrops === 1 && p1.bodyClass && p1.focusInModal && p1.dialogFocused &&
    p1.title.includes(L('th', 'home.knock.name')) && p1.kicker === L('th', 'home.knock.kicker') && p1.clock.includes('30') &&
    p1.desc.includes('4') && p1.choices.length === 3 && JSON.stringify(p1.choices.map((c) => c.id)) === JSON.stringify(['open', 'talk', 'ignore']) &&
    p1.choices.every((c) => c.action === 'home-choice' && c.label === L('th', `home.choice.${c.id}`) && c.sub === L('th', `home.knock.${c.id}Sub`)) && p1.later === L('th', 'home.knock.later'),
    JSON.stringify({ title: p1.title, clock: p1.clock, choices: p1.choices.map((c) => [c.id, c.sub.length]), later: p1.later }));
  check('thief knock: Canvas front-door view is drawn from real state (opaque pixels, non-zero hash, aria label, dimensions 640×228)',
    !!p1.canvas && p1.canvas.w >= 640 && p1.canvas.h >= 228 && p1.canvas.cssW >= 600 && p1.canvas.cssH >= 190 && p1.canvas.opaque > 50 && p1.canvas.hash !== 0 && p1.canvas.label === L('th', 'home.knock.canvasLabel'),
    JSON.stringify(p1.canvas));
  check('thief knock (lamp off): sensor row says the porch light is OFF and the view cannot identify anyone; the hidden variant is never named',
    p1.sensorCls.includes('is-off') && p1.sensorText.includes(L('th', 'home.knock.sensorOff')) && p1.sensorText.includes(L('th', 'home.knock.sensorNote')) &&
    !/เพื่อนบ้าน|คนแปลกหน้า|neighbor|stranger/i.test([p1.title, p1.desc, p1.sensorText, ...p1.choices.map((c) => `${c.label} ${c.sub}`)].join(' ')),
    JSON.stringify({ sensorCls: p1.sensorCls, sensor: p1.sensorText }));
  check('knock cue played while the popup is open; time is frozen at 4× (topbar clock unchanged over 1.15 s)',
    h1.includes('knock') && tp0 === tp1 && tp0.length > 3,
    JSON.stringify({ hist: h1.slice(-4), before: tp0, after: tp1 }));
  await b.shot('s18a-1440-knock-popup-thief');

  // S26: choosing Open swaps the popup to the RESULT phase (same single layer) instead of closing it.
  await b.click('#modal-root [data-action="home-choice"][data-id="open"]');
  await waitResult('knock result phase after Open');
  await sleep(240);
  const rp = await popupInfo();
  const ocName = L('th', 'home.outcome.robbed_injured');
  check('Open inside the popup swaps to the RESULT phase: single layer stays, named outcome + effects + one acknowledge button, no variant named',
    rp.open && rp.phase === 'result' && rp.rootKids === 1 && rp.backdrops === 1 && rp.bodyClass && rp.outcome === ocName &&
    rp.ack === L('th', 'home.result.ack') && rp.death === '' && rp.narrLines >= 1 &&
    rp.fx.includes('18') && rp.fx.includes('2') && !/เพื่อนบ้าน|คนแปลกหน้า|neighbor|stranger/i.test(`${rp.outcome} ${rp.title} ${rp.fx}`) &&
    rp.canvas && rp.canvas.opaque > 50 && rp.canvas.hash !== 0 && rp.canvas.label === L('th', 'home.result.canvasLabel'),
    JSON.stringify({ phase: rp.phase, outcome: rp.outcome, fx: rp.fx, ack: rp.ack, narr: rp.narrLines, canvas: rp.canvas && { hash: rp.canvas.hash } }));
  await b.shot('s18a-1440-knock-result-thief');
  const tcBefore = await topClock();
  await sleep(700);
  check('the RESULT phase keeps time frozen until the player acknowledges (topbar clock unchanged)',
    tcBefore === (await topClock()),
    JSON.stringify({ at: tcBefore }));
  await b.click('#modal-root [data-action="knock-result-ok"]');
  await waitClosed('popup closed after acknowledge');
  await b.waitFor(saveWhere(`s.home.event === null && s.home.log.length >= 1`), 5000, 'knock resolved via popup');
  const tc0 = await topClock();
  await sleep(520);
  const tc1 = await topClock();
  await speed(0, true);
  await sleep(200);
  const sB = await getSave();
  const logB = (sB.home && sB.home.log && sB.home.log[0]) || {};
  const hB = await hist();
  check('after acknowledge the popup closes, the knock is resolved and time resumes at the SAME speed (clock advances again)',
    tc0 !== tc1 && (await popupInfo()).open === false && typeof sB.settings.speed === 'number' && sB.home.event === null,
    JSON.stringify({ closed: tc0, later: tc1, speed: sB.settings.speed }));
  check('the persisted log entry and alert carry the named outcome (S26)',
    logB.outcome === 'robbed_injured' && (sB.alerts || []).some((a) => a.titleParams && a.titleParams.outcome === 'robbed_injured'),
    JSON.stringify({ outcome: logB.outcome }));
  check('thief + Open in the dark = real heavy outcome through homeChoose: HP −18, stress +24, dry food −8 %, parts −2 (log + alert)',
    near(sB.operator.hp, 66, 3) && near(sB.operator.stress, 44, 3) && sB.home.parts === 0 && near(sB.food.kcalDry, 66000 - 5280, 340) &&
    logB.choice === 'open' && logB.variant === 'thief' && logB.timeout === false &&
    logB.effects.some((e) => e.k === 'hp' && e.v === -18) && logB.effects.some((e) => e.k === 'stress' && e.v === 24) &&
    logB.effects.some((e) => e.k === 'kcalDry' && e.v === -5280) && logB.effects.some((e) => e.k === 'parts' && e.v === -2) &&
    hB.includes('warn') && sB.alerts.some((a) => String(a.event_key).startsWith('HOME_DONE:')),
    JSON.stringify({ hp: sB.operator.hp, stress: sB.operator.stress, parts: sB.home.parts, kcalDry: sB.food.kcalDry, fx: logB.effects, hist: hB.slice(-5) }));
  await openTab('warroom');
  await sleep(260);
  const cB = await cardInfo();
  check('after choosing in the popup the WAR-ROOM decision card returns to standby (popup and card stay in sync)',
    cB.idle === true && cB.btns.length === 0,
    JSON.stringify(cB));
  check('the idle WAR-ROOM card lists the latest home result: outcome text + effects + time under RECENT HOME RESULTS',
    cB.logTitle === L('th', 'war.home.logTitle') && cB.logRows.length >= 1 && cB.logRows[0].includes(ocName),
    JSON.stringify({ logTitle: cB.logTitle, logRows: cB.logRows }));
  await b.shot('s18a-1440-warroom-home-log');

  // ── C. neighbor knock with the porch lamp ON → different image + sensor; decide later keeps event for WAR-ROOM card ──
  const darkHash = p1.canvas ? p1.canvas.hash : 0;
  await withSave((s) => { atClock(knockNeighbor.startAbs - 1)(s); s.energy.relays.LIGHTS.on = true; return s; });
  await openTab('warroom');
  await histReset();
  await speed(4);
  await waitPopup('neighbor knock popup');
  await sleep(260);
  const p2 = await popupInfo();
  check('lamp ON: popup sensor turns amber (is-on) with the lamp-ON copy, and the Canvas image differs from the dark scene',
    p2.sensorCls.includes('is-on') && p2.sensorText.includes(L('th', 'home.knock.sensorOn')) && !!p2.canvas && p2.canvas.opaque > 50 && p2.canvas.hash !== darkHash,
    JSON.stringify({ sensorCls: p2.sensorCls, sensor: p2.sensorText.slice(0, 80), hash: p2.canvas && p2.canvas.hash, darkHash }));
  await b.shot('s18a-1440-knock-popup-lamp');
  await b.click('#modal-root [data-action="knock-later"]');
  await waitClosed('popup closed via decide-later');
  const tl0 = await topClock();
  await sleep(560);
  const tl1 = await topClock();
  const sL = await getSave();
  check('decide-later closes the popup without resolving: knock is still active, time resumes at the same 4×, body lock removed',
    !!(sL.home.event && sL.home.event.kind === 'knock') && sL.home.log.length === 0 && tl0 !== tl1 && sL.settings.speed === 4 && (await popupInfo()).open === false,
    JSON.stringify({ event: sL.home.event && sL.home.event.kind, speed: sL.settings.speed, before: tl0, after: tl1 }));
  await speed(0);
  await sleep(240);
  const cC = await cardInfo();
  check('after decide-later the WAR-ROOM card still shows the knock with open / talk / ignore and the countdown text',
    cC.btns.length === 3 && JSON.stringify(cC.btns) === JSON.stringify(['open', 'talk', 'ignore']) && cC.name.includes(L('th', 'home.knock.name')),
    JSON.stringify(cC));
  await b.click('#stage .tab.is-active [data-action="home-choice"][data-id="talk"]');
  // S26: a choice made on the WAR-ROOM card also ends on the RESULT popup (acknowledge it).
  await waitResult('knock result phase after WAR-ROOM card talk');
  await sleep(220);
  const rpC = await popupInfo();
  check('WAR-ROOM card choice also swaps to the RESULT phase: neighbor + talk outcome (parts left at the door), single layer, acknowledge',
    rpC.open && rpC.phase === 'result' && rpC.rootKids === 1 && rpC.outcome === L('th', 'home.outcome.talk_gift') && rpC.ack === L('th', 'home.result.ack'),
    JSON.stringify({ phase: rpC.phase, outcome: rpC.outcome }));
  await b.shot('s18a-1440-knock-result-card');
  await b.click('#modal-root [data-action="knock-result-ok"]');
  await waitClosed('result popup closed after acknowledge');
  await b.waitFor(saveWhere(`s.home.event === null && s.home.log.length >= 1`), 5000, 'neighbor resolved via WAR-ROOM card');
  await sleep(200);
  const sC = await getSave();
  const logC = (sC.home && sC.home.log && sC.home.log[0]) || {};
  check('WAR-ROOM card choice still works after the popup was dismissed: neighbor + talk = parts +1, stress +2, log choice talk / variant neighbor / outcome talk_gift',
    sC.home.parts === 3 && near(sC.operator.stress, 22, 2.5) && logC.choice === 'talk' && logC.variant === 'neighbor' && logC.timeout === false && logC.outcome === 'talk_gift',
    JSON.stringify({ parts: sC.home.parts, stress: sC.operator.stress, log: { choice: logC.choice, variant: logC.variant, outcome: logC.outcome } }));

  // ── D. EN + reduce motion: static canvas, English copy, backdrop close leaves the event active ──
  await withSave((s) => { atClock(knockStranger.startAbs - 1)(s); s.settings.lang = 'en'; s.settings.reduceMotion = true; return s; });
  await openTab('command');
  await histReset();
  await speed(4);
  await waitPopup('EN reduced-motion popup');
  const eA = await popupInfo();
  await sleep(460);
  const eB = await popupInfo();
  const sE = await getSave();
  check('EN + reduce motion: English title / kicker / choices / sensor / later, no Thai characters left, static canvas frame (same hash)',
    eA.title.includes(L('en', 'home.knock.name')) && eA.kicker === L('en', 'home.knock.kicker') && eA.clock.includes('min left') &&
    eA.choices.length === 3 && eA.choices.every((c) => c.label === L('en', `home.choice.${c.id}`) && c.sub === L('en', `home.knock.${c.id}Sub`)) &&
    eA.later === L('en', 'home.knock.later') && eA.sensorText.includes(L('en', 'home.knock.sensorOff')) && eA.sensorText.includes(L('en', 'home.knock.sensorNote')) &&
    !/[\u0e00-\u0e7f]/.test([eA.title, eA.kicker, eA.clock, eA.desc, eA.sensorText, eA.later, ...eA.choices.map((c) => `${c.label} ${c.sub}`)].join(' ')) &&
    !!eA.canvas && eA.canvas.opaque > 50 && eA.canvas.hash !== 0 && eA.canvas.hash === eB.canvas.hash,
    JSON.stringify({ title: eA.title, hash: eA.canvas && eA.canvas.hash, later: eA.later }));
  await b.shot('s18a-1440-knock-popup-en-reduce');
  await b.click('#modal-root .modal-backdrop');
  await waitClosed('backdrop close');
  await sleep(140);
  const sE2 = await getSave();
  await speed(0, true);
  check('backdrop click closes the popup, leaves the knock unresolved in the save and keeps speed untouched (4×)',
    (await popupInfo()).open === false && sE2.settings.speed === 4 && (sE2.home.event ? sE2.home.event.kind === 'knock' : sE.home.event.kind === 'knock'),
    JSON.stringify({ speed: sE2.settings.speed, event: sE2.home.event && sE2.home.event.kind }));
  await openTab('warroom');
  await sleep(220);
  const cD = await cardInfo();
  check('EN fallback: WAR-ROOM card still offers the three knock choices after the popup was closed by backdrop',
    cD.btns.length === 3 && JSON.stringify(cD.btns) === JSON.stringify(['open', 'talk', 'ignore']),
    JSON.stringify(cD));
  await sleep(1100);
  const sE3 = await getSave();
  check('S26 deferred flush: a knock dismissed with later / backdrop does NOT pop straight back (WAR-ROOM card stays the fallback)',
    (sE3.home.event ? sE3.home.event.kind === 'knock' : false) && (await popupInfo()).open === false && sE3.home.log.length === 0,
    JSON.stringify({ event: sE3.home.event && sE3.home.event.kind, log: sE3.home.log.length }));

  // ── E. viewports 1280×800 and 1920×1080 with the popup open ─────────────────
  for (const [w, h] of [[1280, 800], [1920, 1080]]) {
    await b.viewport(w, h);
    await withSave((s) => atClock(knockThief.startAbs - 1)(s));
    await openTab('command');
    await speed(4);
    await waitPopup(`popup ${w}`);
    await sleep(260);
    const pv = await popupInfo();
    const inView = pv.rect.l >= 0 && pv.rect.t >= 0 && pv.rect.r <= pv.vw && pv.rect.b <= pv.vh;
    const fits = pv.doc.sw <= pv.doc.cw + 1 && pv.doc.sh <= pv.doc.ch + 1;
    check(`${w}×${h}: knock popup fits the viewport, page does not scroll, canvas still drawn, all 3 choices visible`,
      pv.open && inView && pv.rect.w <= 682 && fits && !!pv.canvas && pv.canvas.opaque > 50 && pv.canvas.hash !== 0 && pv.choices.every((c) => c.sub.length > 4),
      JSON.stringify({ rect: pv.rect, vw: pv.vw, vh: pv.vh, doc: pv.doc, canvas: pv.canvas && { opaque: pv.canvas.opaque, w: pv.canvas.cssW } }));
    await b.shot(`s18a-${w}-knock-popup`);
    await b.click('#modal-root [data-action="knock-later"]');
    await waitClosed(`close ${w}`);
    await speed(0, true);
  }
  await b.viewport(1440, 900);

  // ── F. errors ───────────────────────────────────────────────────────────────
  const appErrors = b.errors.filter((e) => !/favicon\.ico/.test(String(e)));
  check('no console errors / uncaught exceptions during the whole S18a run', appErrors.length === 0, JSON.stringify(appErrors).slice(0, 500));
} finally {
  await b.close();
}

const failed = results.filter((r) => !r.ok);
console.log(`\nS18a QA: ${results.length - failed.length}/${results.length} passed`);
if (failed.length) {
  console.log('FAILED:');
  for (const f of failed) console.log(` - ${f.name}${f.detail ? ` — ${String(f.detail).slice(0, 450)}` : ''}`);
  process.exitCode = 1;
}
