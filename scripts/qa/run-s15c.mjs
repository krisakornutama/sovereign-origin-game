// scripts/qa/run-s15c.mjs — S15c browser QA: CAM-01 events, floodlights, night eggs, camera ticker, intruder siren.
// Covers (through the real app at 1440×900 unless noted):
//   - passer-by walks the road (event chip, canvas dataset, ticker LIVE chip, TH copy, screenshot)
//   - visitor at the gate, observer at the fence (their windows + copy)
//   - intruder at night: chip is crimson, canvas dataset, intrusionSiren recorded ONCE, camera off → no siren/chip
//   - LIGHTS relay on → floodlight cones really brighten the frame (mean luma up), camLights dataset, screenshot
//   - event progress advances with game time (figure moves) at 4×
//   - camera ticker lists finished events newest first, capped at 4, TH + EN labels, never empty after midnight
//   - night easter eggs (eyes / lamp / figure) appear only at night on their nights; static under reduce-motion
//   - WAR-ROOM layout 1440 / 1280 / 1920 no page scroll, ticker + chip stay inside their containers, errors: []
// Usage: start `npm run dev` (or set QA_URL), then `node scripts/qa/run-s15c.mjs`. Screenshots → .qa/s15c-*.png.
import { launch, sleep } from './cdp.mjs';
import { setLang, t } from '../../src/i18n.js';
import { camSchedule, camEventAt, nightEggAt } from '../../src/camera.js';

const BASE = (process.env.QA_URL || 'http://localhost:5173/') + '?incident=0';
const SAVE_KEY = 'sovereign-origin-os.save.v1';
const PREFS_KEY = 'sovereign-origin-os.prefs.v1';
const results = [];
function check(name, cond, detail = '') {
  results.push({ name, ok: !!cond, detail });
  const text = detail ? String(detail).replace(/\s+/g, ' ') : '';
  console.log(`${cond ? 'ok  ' : 'FAIL'} ${name}${text ? ` — ${text.slice(0, 260)}` : ''}`);
}
const L = (lang, key, params) => { setLang(lang); return t(key, params); };
setLang('th');

const b = await launch({ port: 9363, profile: 'profile-s15c' });
try {
  const saveExpr = `(() => { try { return JSON.parse(localStorage.getItem(${JSON.stringify(SAVE_KEY)}) || 'null'); } catch { return null; } })()`;
  const getSave = () => b.eval(saveExpr);
  const hist = () => b.eval(`(window.OUTPOST_DEBUG ? window.OUTPOST_DEBUG.audio().history.map((h) => h.name) : [])`);

  const camInfo = () => b.eval(`(() => {
    const cv = document.querySelector('[data-b="cctv"]');
    const chip = document.querySelector('[data-b="camEventChip"]');
    const tick = document.querySelector('[data-b="camTicker"]');
    const wrap = document.querySelector('[data-b="cctvWrap"]');
    const left = document.querySelector('.war-left');
    const card = document.querySelector('.cctv-card .card-head');
    const de = document.documentElement;
    let luma = null;
    let lumaRegion = null;
    try {
      const g = cv.getContext('2d');
      const W = cv.width, H = cv.height;
      const d = g.getImageData(0, 0, W, H).data;
      let s = 0, n = 0;
      for (let i = 0; i < d.length; i += 4 * 53) { s += 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]; n++; }
      luma = s / n;
      // S16a: the camera now zooms onto the intruder, so the mast pool sits lower and wider — sample the
      // bottom-left floodlit band (x 2–36 %, y 80–100 %) instead of the old static-camera box.
      const x0 = Math.floor(W * 0.02), x1 = Math.floor(W * 0.36), y0 = Math.floor(H * 0.8), y1 = Math.floor(H * 1.0);
      let s2 = 0, n2 = 0;
      for (let y = y0; y < y1; y += 3) for (let x = x0; x < x1; x += 3) { const i = (y * W + x) * 4; s2 += 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]; n2++; }
      lumaRegion = s2 / n2;
    } catch (e) { luma = 'err:' + e.message; }
    const ticks = [...(tick ? tick.querySelectorAll('.cam-tick') : [])].map((el) => ({
      cls: el.className, kind: el.dataset.kind || '', text: el.textContent.replace(/\\s+/g, ' ').trim(),
      em: el.querySelector('em') ? el.querySelector('em').textContent.trim() : '',
    }));
    const tr = tick ? tick.getBoundingClientRect() : null;
    const lr = left ? left.getBoundingClientRect() : null;
    const cr = chip ? chip.getBoundingClientRect() : null;
    const hr = card ? card.getBoundingClientRect() : null;
    const ctr = cv ? cv.getBoundingClientRect() : null;
    const dot = tick ? tick.querySelector('.cam-tick-dot') : null;
    return {
      event: cv ? cv.dataset.camEvent : null, eventKey: cv ? cv.dataset.camEventKey : null, p: cv ? cv.dataset.camEventP : null,
      lights: cv ? cv.dataset.camLights : null, egg: cv ? cv.dataset.camEgg : null, reduced: cv ? cv.dataset.camReduced : null,
      canvas: ctr ? { w: Math.round(ctr.width), h: Math.round(ctr.height) } : null,
      chip: { cls: chip ? chip.className : '', text: chip ? chip.textContent.trim() : '', kind: chip ? chip.dataset.kind || '' : '', hidden: chip ? chip.classList.contains('hidden') : null,
        disp: chip ? getComputedStyle(chip).display : null, anim: chip ? getComputedStyle(chip).animationName : null,
        inHead: !!(cr && hr && cr.left >= hr.left - 1 && cr.right <= hr.right + 2 && cr.top >= hr.top - 1 && cr.bottom <= hr.bottom + 2) },
      ticker: { label: tick ? (tick.querySelector('.cam-tick-label') || {}).textContent || '' : '', ticks, h: tr ? Math.round(tr.height) : null,
        inLeft: !!(tr && lr && tr.left >= lr.left - 1 && tr.right <= lr.right + 1 && tr.bottom <= lr.bottom + 1),
        dotAnim: dot ? getComputedStyle(dot).animationName : null, overflow: tick ? tick.scrollWidth > tick.clientWidth + 1 : null },
      luma, lumaRegion, tf: de.dataset.reduceMotion, lang: de.dataset.lang,
      doc: { sw: de.scrollWidth, sh: de.scrollHeight, cw: de.clientWidth, ch: de.clientHeight },
    };
  })()`);

  async function unlockAudio() {
    await b.key('Shift', 'ShiftLeft');
    await sleep(160);
  }
  async function openTab(tab) {
    await b.click(`[data-action="set-tab"][data-tab="${tab}"]`);
    await b.waitFor(`!!document.querySelector('#stage .tab.is-active[data-tab="${tab}"]')`, 5000, `tab ${tab}`);
    await sleep(280);
    // S15c: the canvas dataset is written by warroom.frame on the next animation frame after the
    // tab becomes visible; wait for a real painted frame before reading it (first frame can lag).
    if (tab === 'warroom') {
      await b.waitFor(`(() => { const cv = document.querySelector('[data-b="cctv"]'); return !!(cv && cv.dataset.camMode && cv.dataset.camEgg !== undefined && cv.getBoundingClientRect().width > 40); })()`, 6000, 'warroom canvas painted');
    }
  }
  async function withSave(mutator) {
    const save = await getSave();
    const next = mutator(JSON.parse(JSON.stringify(save)));
    // S54 device prefs override save settings on boot (lang + reduce motion): mirror the save
    // values the test stages so a previous reduce-motion stage (or EN toggle) cannot leak in.
    const prefsPatch = JSON.stringify({
      lang: next.settings && next.settings.lang === 'en' ? 'en' : 'th',
      reduceMotion: !!(next.settings && next.settings.reduceMotion),
    });
    await b.goto(BASE.replace(/\?.*$/, '') + 'manifest.webmanifest');
    await b.eval(`(() => { try {
      localStorage.setItem(${JSON.stringify(SAVE_KEY)}, ${JSON.stringify(JSON.stringify(next))});
      const k = ${JSON.stringify(PREFS_KEY)};
      const p = JSON.parse(localStorage.getItem(k) || 'null') || { version: 1 };
      Object.assign(p, ${prefsPatch});
      localStorage.setItem(k, JSON.stringify(p));
    } catch { return false; } return true; })()`);
    await b.goto(BASE);
    await b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 15000, 'boot reload');
    await sleep(260);
    await unlockAudio();
    await sleep(140);
    return next;
  }
  async function setLangUi(lang) {
    await b.click(`[data-action="set-lang"][data-lang="${lang}"]`);
    await b.waitFor(`document.documentElement.dataset.lang === ${JSON.stringify(lang)}`, 5000, `lang ${lang}`);
    await sleep(300);
  }
  // S26: the CAM-01 INTRUDER ALERT popup pops on first detection; acknowledge helper for the QA flow.
  const intruderPopupInfo = () => b.eval(`(() => {
    const m = document.querySelector('#modal-root .intruder-modal');
    const rootKids = document.querySelectorAll('#modal-root > *').length;
    if (!m) return { open: false, rootKids };
    const c = m.querySelector('.intruder-canvas');
    let px = { hash: 0, opaque: 0 };
    if (c) {
      try {
        const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
        let h = 0, op = 0;
        for (let i = 0; i < d.length; i += 4 * 53) { const v = d[i] + d[i + 1] * 3 + d[i + 2] * 7 + d[i + 3] * 11; h = (h * 31 + v) >>> 0; if (d[i + 3] > 0) op++; }
        px = { hash: h, opaque: op };
      } catch (e) { px.error = String(e); }
    }
    const de = document.documentElement;
    return {
      open: true, rootKids,
      key: m.dataset.intruderKey || '',
      title: m.querySelector('.intruder-title') ? m.querySelector('.intruder-title').textContent.replace(/\\s+/g, ' ').trim() : '',
      kicker: m.querySelector('.intruder-kicker') ? m.querySelector('.intruder-kicker').textContent.trim() : '',
      desc: m.querySelector('.intruder-desc') ? m.querySelector('.intruder-desc').textContent.replace(/\\s+/g, ' ').trim() : '',
      ack: m.querySelector('[data-action="intruder-ok"]') ? m.querySelector('[data-action="intruder-ok"]').textContent.trim() : '',
      canvas: c ? { w: c.width, h: c.height, label: c.getAttribute('aria-label') || '', ...px } : null,
      dialogFocused: document.activeElement === m,
      bodyLock: document.body.classList.contains('has-intruder-modal'),
      doc: { sw: de.scrollWidth, sh: de.scrollHeight, cw: de.clientWidth, ch: de.clientHeight },
    };
  })()`);
  async function dismissIntruder(label) {
    const had = await b.eval(`!!document.querySelector('#modal-root .intruder-modal')`);
    if (!had) return false;
    await b.click('#modal-root [data-action="intruder-ok"]');
    await b.waitFor(`!document.querySelector('#modal-root .intruder-modal')`, 4000, label || 'intruder popup acknowledged');
    return true;
  }
  /** New game night/clock + relays helper: keeps the save valid, freezes the clock, clears weather/crisis noise. */
  const atClock = (clock, extra = {}) => (s) => {
    s.clockMin = clock;
    s.settings.speed = 0;
    s.settings.lang = 'th';
    s.settings.reduceMotion = false;
    s.weather.current = 'SUNNY';
    s.operator.stress = 20;
    if (s.crisis) { s.crisis.active = null; s.crisis.queue = []; }
    s.energy.inverter.blackout = false;
    s.energy.relays.CAMERAS.on = true;
    s.energy.relays.LIGHTS.on = false;
    s.energy.relays.LIGHTS.watts = s.energy.relays.LIGHTS.watts || 40;
    return Object.assign(s, extra);
  };

  // ── A. boot → WAR-ROOM OPERATIONS ───────────────────────────────────────────
  await b.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
  await b.viewport(1440, 900);
  await b.goto(BASE);
  await b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 15000, 'boot');
  await sleep(300);
  await unlockAudio();
  await b.click('[data-action="set-speed"][data-speed="0"]');
  await b.waitFor(saveExpr + ' !== null', 5000, 'first save');
  await sleep(200);
  const base = JSON.parse(JSON.stringify(await getSave()));
  const ws = base.meta.worldSeed;
  check('fresh save exposes a numeric worldSeed for the deterministic camera engine', Number.isFinite(ws), `worldSeed=${ws}`);

  // Find deterministic windows from the pure schedule (same module the game uses).
  const dayOf = (d) => (d - 1) * 1440;
  const s3 = camSchedule(ws, 3);
  const pass = s3.find((e) => e.kind === 'passerby' && e.startMin < 500);
  const visit = s3.find((e) => e.kind === 'visitor');
  const obs = s3.find((e) => e.kind === 'observer');
  const intrDay = [4, 8, 12].find((d) => camSchedule(ws, d).some((e) => e.kind === 'intruder'));
  const intr = camSchedule(ws, intrDay).find((e) => e.kind === 'intruder');
  // Night egg (first matching night of each kind).
  const findEgg = (kind) => {
    for (let d = 1; d <= 30; d++) for (let m = 0; m < 240; m += 5) {
      const egg = nightEggAt(ws, dayOf(d) + m);
      // Prefer a quiet minute so the egg is the only thing on screen (an intruder can share the 01:35 night).
      if (egg && egg.kind === kind && !camEventAt(ws, dayOf(d) + m)) return { ...egg, clock: dayOf(d) + m, day: d, minute: m };
    }
    return null;
  };
  const eggs = { eyes: findEgg('eyes'), lamp: findEgg('lamp'), figure: findEgg('figure') };

  // ── B. passerby ─────────────────────────────────────────────────────────────
  await withSave(atClock(dayOf(3) + pass.startMin + Math.floor(pass.durMin / 2)));
  await openTab('warroom');
  const passI = await camInfo();
  const passTxt = L('th', 'war.cam.event.passerby');
  check('PASSERBY (day 3, mid-window): canvas sees the passer-by, chip shows the TH name in amber, ticker shows a LIVE chip, canvas sized',
    passI.event === 'passerby' && passI.p === '0.500' && passI.chip.hidden === false && passI.chip.text === passTxt && passI.chip.kind === 'passerby' && /is-amber/.test(passI.chip.cls) && passI.chip.inHead === true && passI.ticker.ticks[0] && /is-live/.test(passI.ticker.ticks[0].cls) && passI.ticker.ticks[0].text.includes(passTxt) && passI.lights === '0' && passI.canvas && passI.canvas.w > 300 && passI.canvas.h > 200,
    JSON.stringify({ ev: passI.event, p: passI.p, chip: passI.chip, t0: passI.ticker.ticks[0], canvas: passI.canvas }));
  await b.shot('s15c-1440-passerby-th');

  // ── C. visitor + observer ───────────────────────────────────────────────────
  await withSave(atClock(dayOf(3) + visit.startMin + 4));
  await openTab('warroom');
  const visI = await camInfo();
  check('VISITOR (day 3): visitor at the gate window, chip text matches TH/EN copy',
    visI.event === 'visitor' && visI.chip.text === L('th', 'war.cam.event.visitor') && visI.chip.hidden === false && /is-amber/.test(visI.chip.cls),
    JSON.stringify({ ev: visI.event, chip: visI.chip }));
  await withSave(atClock(dayOf(3) + obs.startMin + Math.floor(obs.durMin / 2)));
  await openTab('warroom');
  const obsI = await camInfo();
  check('OBSERVER (day 3, night window): observer stands at the fence, chip + ticker live chip show the observer',
    obsI.event === 'observer' && obsI.chip.text === L('th', 'war.cam.event.observer') && obsI.chip.kind === 'observer' && obsI.ticker.ticks[0] && obsI.ticker.ticks[0].kind === 'observer' && /is-live/.test(obsI.ticker.ticks[0].cls),
    JSON.stringify({ ev: obsI.event, chip: obsI.chip.text, t0: obsI.ticker.ticks[0] }));
  await b.shot('s15c-1440-observer-night-th');

  // ── D. intruder: chip crimson + intrusion siren ONCE + camera-off silence ────
  const intrClock = dayOf(intrDay) + intr.startMin + 3;
  await withSave(atClock(intrClock));
  await openTab('warroom');
  await sleep(350);
  let intrI = await camInfo();
  let h = await hist();
  const sirenCount = h.filter((n) => n === 'intrusionSiren').length;
  const expIntr = L('th', 'war.cam.event.intruder');
  check('INTRUDER at night: canvas + crimson chip show INTRUDER and the intrusion siren fires exactly once',
    intrI.event === 'intruder' && intrI.chip.text === expIntr && intrI.chip.kind === 'intruder' && /is-crimson/.test(intrI.chip.cls) && sirenCount === 1 && intrI.lights === '0',
    JSON.stringify({ ev: intrI.event, chip: intrI.chip, sirenCount, h: h.slice(-6) }));
  await sleep(1200);
  h = await hist();
  check('the intrusion siren does not repeat while the same intruder is on screen', h.filter((n) => n === 'intrusionSiren').length === 1, JSON.stringify(h.slice(-5)));
  await b.shot('s15c-1440-intruder-night-th');
  const offLuma = intrI.luma;
  const offRegion = intrI.lumaRegion;

  // ── D2. S26: the CAM-01 INTRUDER ALERT popup pops immediately (one-shot per event key) ──
  await b.waitFor(`!!document.querySelector('#modal-root .intruder-modal')`, 5000, 'intruder popup');
  await sleep(260);
  const ip1 = await intruderPopupInfo();
  check('S26 intruder popup: ONE card in #modal-root opens by itself with the real CCTV canvas, TH copy, dialog focused, acknowledge button',
    ip1.open && ip1.rootKids === 1 && ip1.bodyLock && ip1.dialogFocused && ip1.title.includes(L('th', 'war.cam.event.intruder')) &&
    ip1.kicker === L('th', 'intruder.kicker') && ip1.desc.includes('CAM-01') && ip1.ack === L('th', 'intruder.ack') &&
    ip1.canvas && ip1.canvas.w >= 400 && ip1.canvas.opaque > 50 && ip1.canvas.hash !== 0 && ip1.canvas.label === L('th', 'intruder.canvasLabel'),
    JSON.stringify({ title: ip1.title, kicker: ip1.kicker, ack: ip1.ack, canvas: ip1.canvas && { opaque: ip1.canvas.opaque, w: ip1.canvas.w } }));
  await b.shot('s15c-1440-intruder-popup');
  await dismissIntruder('intruder popup acknowledged (S26)');
  await sleep(220);
  check('S26: after acknowledge the popup stays closed (one-shot per cam event key — no siren repeat, popup does not return)',
    (await intruderPopupInfo()).open === false && h.filter((n) => n === 'intrusionSiren').length >= 1 && (await hist()).filter((n) => n === 'intrusionSiren').length >= 1,
    JSON.stringify(await hist()));

  // ── E. LIGHTS relay on → real floodlight cones ──────────────────────────────
  await withSave(atClock(intrClock, { energy: { ...JSON.parse(JSON.stringify(base.energy)), relays: { ...JSON.parse(JSON.stringify(base.energy.relays)), CAMERAS: { on: true, watts: 18 }, LIGHTS: { on: true, watts: 40 } }, inverter: { ...JSON.parse(JSON.stringify(base.energy.inverter)), blackout: false } } }));
  await openTab('warroom');
  const litI = await camInfo();
  check('LIGHTS relay ON at night: canvas reports camLights=1, floodlight paints the frame brighter overall and much brighter in the mast pool, intruder still visible + siren once',
    litI.lights === '1' && litI.event === 'intruder' && typeof litI.luma === 'number' && litI.luma > offLuma * 1.025 && litI.lumaRegion > offRegion * 1.18 && (await hist()).filter((n) => n === 'intrusionSiren').length === 1,
    JSON.stringify({ lights: litI.lights, luma: [offLuma, litI.luma], region: [offRegion, litI.lumaRegion], ev: litI.event }));
  await b.shot('s15c-1440-intruder-floodlight-th');

  // ── F. the figure actually moves as game time runs (4×) ─────────────────────
  await withSave(atClock(dayOf(3) + pass.startMin, { settings: { ...JSON.parse(JSON.stringify(base.settings)), speed: 0, lang: 'th', reduceMotion: false, muted: false } }));
  await openTab('warroom');
  await b.click('[data-action="set-speed"][data-speed="2"]');
  await b.waitFor(`(() => { const cv = document.querySelector('[data-b="cctv"]'); return cv && cv.dataset.camEvent === 'passerby' && Number(cv.dataset.camEventP) > 0.04; })()`, 4000, 'passerby progress > 0.04');
  const mvA = await camInfo();
  const imgA = await b.eval(`document.querySelector('[data-b="cctv"]').toDataURL('image/png').length + ':' + (() => { const cv = document.querySelector('[data-b="cctv"]'); const g = cv.getContext('2d'); const d = g.getImageData(0, 0, cv.width, cv.height).data; let s = 0; for (let i = 0; i < d.length; i += 4 * 97) s += d[i] * 3 + d[i + 1] * 5 + d[i + 2]; return s; })()`);
  const mvTarget = Math.min(0.92, Number(mvA.p) + 0.08);
  await b.waitFor(`(() => { const cv = document.querySelector('[data-b="cctv"]'); const p = Number(cv && cv.dataset.camEventP); return cv && cv.dataset.camEvent === 'passerby' && p > ${mvTarget}; })()`, 4000, 'passerby walked further');
  const mvB = await camInfo();
  const imgB = await b.eval(`document.querySelector('[data-b="cctv"]').toDataURL('image/png').length + ':' + (() => { const cv = document.querySelector('[data-b="cctv"]'); const g = cv.getContext('2d'); const d = g.getImageData(0, 0, cv.width, cv.height).data; let s = 0; for (let i = 0; i < d.length; i += 4 * 97) s += d[i] * 3 + d[i + 1] * 5 + d[i + 2]; return s; })()`);
  await b.click('[data-action="set-speed"][data-speed="0"]');
  check('passer-by walks across the road as the game clock runs at 2× (progress advances, canvas pixels change)',
    mvA.event === 'passerby' && mvB.event === 'passerby' && Number(mvB.p) > Number(mvA.p) + 0.05 && imgA !== imgB,
    JSON.stringify({ pA: mvA.p, pB: mvB.p, changed: imgA !== imgB }));
  await b.shot('s15c-1440-passerby-walking');

  // ── G. camera ticker: finished events, newest first, TH + EN, midnight ──────
  await withSave(atClock(dayOf(4) + 23 * 60 + 59));
  await openTab('warroom');
  const tickI = await camInfo();
  const expectTick = camSchedule(ws, 4).filter((e) => e.endMin <= 23 * 60 + 59).sort((a, b2) => b2.endMin - a.endMin).slice(0, 4);
  const tickKinds = tickI.ticker.ticks.map((x) => x.kind);
  check('camera ticker at Day 4 23:59: 4 finished events newest-first (same order as the pure schedule), each with Dn HH:MM, label CAMERA LOG (TH), no LIVE chip, inside war-left, fits height',
    tickI.ticker.ticks.length === 4 && JSON.stringify(tickKinds) === JSON.stringify(expectTick.map((e) => e.kind)) && tickI.ticker.ticks.every((x) => /^D\d+ \d\d:\d\d$/.test(x.em) && !/is-live/.test(x.cls)) && tickI.ticker.label === L('th', 'war.cam.log') && tickI.ticker.inLeft === true && tickI.ticker.h >= 20 && tickI.ticker.h <= 34 && tickI.chip.hidden === true && tickI.event === '',
    JSON.stringify({ kinds: tickKinds, expect: expectTick.map((e) => e.kind), label: tickI.ticker.label, h: tickI.ticker.h, inLeft: tickI.ticker.inLeft, em: tickI.ticker.ticks.map((x) => x.em), live: tickI.ticker.ticks.map((x) => /is-live/.test(x.cls)), event: tickI.event, chipHidden: tickI.chip.hidden }));
  await b.shot('s15c-1440-camera-ticker-th');
  await setLangUi('en');
  await sleep(250);
  const tickEn = await camInfo();
  check('EN: ticker label and event names switch to English (CAMERA LOG / PASSERBY / VISITOR / OBSERVER / INTRUDER)',
    tickEn.ticker.label === L('en', 'war.cam.log') && tickEn.ticker.ticks.length === 4 && tickEn.ticker.ticks.every((x) => [L('en', 'war.cam.event.passerby'), L('en', 'war.cam.event.visitor'), L('en', 'war.cam.event.observer'), L('en', 'war.cam.event.intruder')].some((n) => x.text.includes(n))),
    JSON.stringify({ label: tickEn.ticker.label, ticks: tickEn.ticker.ticks.map((x) => x.text) }));
  // Midnight: ticker is not empty (looks back at yesterday)
  await withSave(atClock(dayOf(4) + 5, { settings: { ...JSON.parse(JSON.stringify(base.settings)), speed: 0, lang: 'th', reduceMotion: false } }));
  await openTab('warroom');
  const midI = await camInfo();
  const midDays = midI.ticker.ticks.map((x) => Number((x.em.match(/^D(\d+)/) || [])[1] || 99));
  check('camera ticker at Day 4 00:05: still lists finished events from the previous day (newest first, nothing from Day 4 yet, and reaches back to Day 2 when Day 3 was quiet)',
    midI.ticker.ticks.length >= 3 && midDays[0] === 3 && midDays.every((d, i) => d <= 3 && (i === 0 || d <= midDays[i - 1])) && midDays.filter((d) => d === 3).length >= 3,
    JSON.stringify(midI.ticker.ticks.map((x) => `${x.em} ${x.kind}`)));

  // ── H. camera relay off → no event, no chip, no siren ───────────────────────
  await withSave(atClock(intrClock, { energy: { ...JSON.parse(JSON.stringify(base.energy)), relays: { ...JSON.parse(JSON.stringify(base.energy.relays)), CAMERAS: { on: false, watts: 18 }, LIGHTS: { on: false, watts: 40 } }, inverter: { ...JSON.parse(JSON.stringify(base.energy.inverter)), blackout: false } } }));
  await openTab('warroom');
  await sleep(300);
  const offI = await camInfo();
  const hOff = await hist();
  check('CAMERAS relay OFF at the intruder window: no event on the canvas, chip hidden, no intrusion siren (the camera has to be on to see anyone)',
    offI.event === '' && offI.chip.hidden === true && hOff.filter((n) => n === 'intrusionSiren').length === 0,
    JSON.stringify({ ev: offI.event, chip: offI.chip, sirens: hOff.filter((n) => n === 'intrusionSiren').length }));

  // ── I. night easter eggs ────────────────────────────────────────────────────
  for (const kind of ['eyes', 'lamp', 'figure']) {
    const egg = eggs[kind];
    if (!egg) { check(`night egg ${kind} exists in the first 30 nights`, false, 'not found'); continue; }
    await withSave(atClock(egg.clock));
    await openTab('warroom');
    const eggI = await camInfo();
    check(`night egg ${kind} (day ${egg.day} ${String(Math.floor(egg.minute / 60)).padStart(2, '0')}:${String(egg.minute % 60).padStart(2, '0')}): canvas reports camEgg=${kind} on its night, no event chip, lights off`,
      eggI.egg === kind && eggI.chip.hidden === true && eggI.lights === '0' && eggI.event === '',
      JSON.stringify({ egg: eggI.egg, event: eggI.event, chipHidden: eggI.chip.hidden, clock: egg.clock }));
    await b.shot(`s15c-1440-night-egg-${kind}`);
  }
  // Night egg is null during the day and at 04:30
  await withSave(atClock(dayOf(eggs.eyes ? eggs.eyes.day : 7) + 12 * 60));
  await openTab('warroom');
  const dayEgg = await camInfo();
  check('night eggs never show in daylight (camEgg empty at 12:00)', dayEgg.egg === '', JSON.stringify({ egg: dayEgg.egg }));

  // ── J. reduce motion: event + egg + floodlights still paint, all motion frozen ──
  await withSave(atClock(eggs.eyes ? eggs.eyes.clock : dayOf(7) + 100, { settings: { ...JSON.parse(JSON.stringify(base.settings)), speed: 0, lang: 'th', reduceMotion: true } }));
  await openTab('warroom');
  const rmI = await camInfo();
  check('REDUCE MOTION: night egg still present, scene flagged camReduced=1, page still no scroll',
    rmI.egg === 'eyes' && rmI.reduced === '1' && rmI.tf === 'on' && rmI.chip.anim === 'none' && rmI.doc.sw <= rmI.doc.cw + 1 && rmI.doc.sh <= rmI.doc.ch + 1,
    JSON.stringify({ egg: rmI.egg, reduced: rmI.reduced, tf: rmI.tf, chipAnim: rmI.chip.anim, doc: rmI.doc }));
  await b.shot('s15c-1280-night-egg-rm');
  // Reduce motion + live event: the intruder chip and ticker dot are painted statically (no pulse animations).
  await withSave(atClock(intrClock, { energy: { ...JSON.parse(JSON.stringify(base.energy)), relays: { ...JSON.parse(JSON.stringify(base.energy.relays)), CAMERAS: { on: true, watts: 18 }, LIGHTS: { on: false, watts: 40 } }, inverter: { ...JSON.parse(JSON.stringify(base.energy.inverter)), blackout: false } }, settings: { ...JSON.parse(JSON.stringify(base.settings)), speed: 0, lang: 'th', reduceMotion: true } }));
  await openTab('warroom');
  const rmEvI = await camInfo();
  check('REDUCE MOTION + live intruder: chip still visible (crimson) but its pulse and the ticker dot animation are off; siren still fires once',
    rmEvI.event === 'intruder' && rmEvI.chip.hidden === false && /is-crimson/.test(rmEvI.chip.cls) && rmEvI.chip.anim === 'none' && rmEvI.ticker.dotAnim === 'none' && rmEvI.ticker.ticks[0] && /is-live/.test(rmEvI.ticker.ticks[0].cls) && (await hist()).filter((n) => n === 'intrusionSiren').length === 1,
    JSON.stringify({ ev: rmEvI.event, chipAnim: rmEvI.chip.anim, dotAnim: rmEvI.ticker.dotAnim, t0: rmEvI.ticker.ticks[0] }));

  // ── K. layout loop: 1440 / 1280 / 1920 with an active event + floodlights + 4 ticker rows ──
  await withSave(atClock(intrClock, { energy: { ...JSON.parse(JSON.stringify(base.energy)), relays: { ...JSON.parse(JSON.stringify(base.energy.relays)), CAMERAS: { on: true, watts: 18 }, LIGHTS: { on: true, watts: 40 } }, inverter: { ...JSON.parse(JSON.stringify(base.energy.inverter)), blackout: false } }, settings: { ...JSON.parse(JSON.stringify(base.settings)), speed: 0, lang: 'th', reduceMotion: false } }));
  for (const [w, hgt] of [[1280, 800], [1920, 1080], [1440, 900]]) {
    await b.viewport(w, hgt);
    await openTab('warroom');
    await sleep(420);
    const lay = await camInfo();
    const extra = await b.eval(`(() => {
      const q = (s) => document.querySelector(s);
      const vr = q('#stage .war-left').getBoundingClientRect();
      const wrap = q('[data-b="cctvWrap"]').getBoundingClientRect();
      const tick = q('[data-b="camTicker"]').getBoundingClientRect();
      const ops = q('[data-b="opsView"]').getBoundingClientRect();
      const stage = q('#stage').getBoundingClientRect();
      return { cctvH: Math.round(wrap.height), cctvW: Math.round(wrap.width), tickBottom: Math.round(tick.bottom), vrBottom: Math.round(vr.bottom), opsBottom: Math.round(ops.bottom), stageBottom: Math.round(stage.bottom), tickTop: Math.round(tick.top), tickScroll: q('[data-b="camTicker"]').scrollWidth, tickClient: q('[data-b="camTicker"]').clientWidth };
    })()`);
    check(`${w}×${hgt}: WAR-ROOM with intruder + floodlights + ticker has no page scroll, canvas ≥ 300×200, ticker + chip inside their containers`,
      lay.doc.sw <= lay.doc.cw + 1 && lay.doc.sh <= lay.doc.ch + 1 && lay.canvas.w >= 300 && lay.canvas.h >= 200 && lay.chip.inHead === true && lay.ticker.inLeft === true && extra.tickBottom <= extra.vrBottom + 1 && extra.opsBottom <= extra.stageBottom + 2 && lay.event === 'intruder' && lay.lights === '1',
      JSON.stringify({ doc: lay.doc, canvas: lay.canvas, ticker: { h: lay.ticker.h, inLeft: lay.ticker.inLeft }, extra }));
    if (w !== 1440) await b.shot(`s15c-${w}-warroom-intruder`);
  }
  await b.viewport(1440, 900);
  await sleep(200);

  // ── L. errors ────────────────────────────────────────────────────────────────
  const appErrors = b.errors.filter((e) => !/favicon\.ico/.test(String(e)));
  check('no console errors / uncaught exceptions during the whole S15c run', appErrors.length === 0, JSON.stringify(appErrors).slice(0, 500));
} finally {
  await b.close();
}

const failed = results.filter((r) => !r.ok);
console.log(`\nS15c QA: ${results.length - failed.length}/${results.length} passed`);
if (failed.length) {
  console.log('FAILED:');
  for (const f of failed) console.log(` - ${f.name}${f.detail ? ` — ${String(f.detail).slice(0, 400)}` : ''}`);
  process.exitCode = 1;
}
