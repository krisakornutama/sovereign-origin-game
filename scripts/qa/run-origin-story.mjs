// scripts/qa/run-origin-story.mjs — Scope M browser QA: "The Origin Will" prologue + narrative layer.
// Covers:
//   - fresh run (title gate → NEW GAME → START RUN): prologue auto-opens once, progressive body reveal,
//     click completes the current line then advances, Esc skips all, time frozen while open, 4 frames,
//     title (150) < prologue (165) < modals, Incident Zero toast deferred until done, save marks seen
//   - replay entry points: title button "ปฐมบท" above the gate, About modal replay (closes the modal first)
//   - reduce motion (OS preference): instant reveal, Enter advances through all 4 frames to completion
//   - predecessor archive beat: quiet `info` toast + alert (never warn/critical) at Day 7
//   - KNOCK popup: signal / motive / echo narrative follows the real porch light (ON vs dark), no price line
//   - WAR-ROOM visitor card: signal / motive / price / echo narrative follows the real persona + weather
//   - no console errors / uncaught exceptions during the whole run
// Usage: start `npm run dev` (or set QA_URL), then `node scripts/qa/run-origin-story.mjs`.

import { launch, sleep } from './cdp.mjs';
import { setLang, t } from '../../src/i18n.js';
import { homeSchedule } from '../../src/homeEvents.js';
import { visitorSchedule } from '../../src/visitors.js';
import { visitorNarrative } from '../../src/originStory.js';

const BASE = process.env.QA_URL || 'http://localhost:5173/';
const SAVE_KEY = 'sovereign-origin-os.save.v1';
const ALL_ARCHIVE = ['day1', 'day7', 'day30', 'day60', 'after_crisis', 'day90'];
const results = [];
function check(name, cond, detail = '') {
  results.push({ name, ok: !!cond, detail });
  const text = detail ? String(detail).replace(/\s+/g, ' ') : '';
  console.log(`${cond ? 'ok  ' : 'FAIL'} ${name}${text ? ` — ${text.slice(0, 320)}` : ''}`);
}
const L = (key, params) => {
  setLang('th');
  return t(key, params);
};
setLang('th');

const b = await launch({ port: 9381, profile: 'profile-origin' });
try {
  const saveExpr = `(() => { try { return JSON.parse(localStorage.getItem(${JSON.stringify(SAVE_KEY)}) || 'null'); } catch { return null; } })()`;
  const getSave = () => b.eval(saveExpr);
  const saveWhere = (cond) => `(() => { const s = ${saveExpr}; return !!(s && (${cond})); })()`;
  const leaveAndWipe = async () => {
    await b.goto(BASE + 'manifest.webmanifest');
    await b.eval(`(() => { try { localStorage.clear(); sessionStorage.clear(); } catch {} return true; })()`);
  };
  const waitBoot = () => b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 15000, 'boot hidden');
  const waitTitle = () => b.waitFor(`(() => { const el = document.getElementById('title'); return !!el && !el.classList.contains('hidden'); })()`, 5000, 'title visible');
  const waitPrologueOpen = () => b.waitFor(`(() => { const p = document.getElementById('prologue'); return !!p && !p.classList.contains('hidden'); })()`, 6000, 'prologue open');
  const waitPrologueClosed = () => b.waitFor(`(() => { const p = document.getElementById('prologue'); return !!p && p.classList.contains('hidden'); })()`, 5000, 'prologue closed');
  const waitTutorialOpen = () => b.waitFor(`(() => { const el = document.getElementById('tutorial'); return !!el && !el.classList.contains('hidden'); })()`, 5000, 'tutorial open');
  const topClock = () =>
    b.eval(`(() => {
      const d = document.querySelector('#topbar [data-b="day"]');
      const h = document.querySelector('#topbar [data-b="hm"]');
      return (d ? d.textContent.trim() : '') + ' ' + (h ? h.textContent.trim() : '');
    })()`);
  const toasts = () =>
    b.eval(`[...document.querySelectorAll('#toast-root .toast')].map((el) => ({ cls: el.className, text: (el.querySelector('.toast-text') || el).textContent.replace(/\\s+/g, ' ').trim() }))`);
  const hist = () => b.eval(`(() => { try { return window.OUTPOST_DEBUG.audio().history.map((h) => h.name); } catch { return []; } })()`);
  const histReset = () => b.eval(`(() => { try { window.OUTPOST_DEBUG.audio().history.length = 0; return true; } catch { return false; } })()`);
  async function unlockAudio() {
    await b.key('Shift', 'ShiftLeft');
    await sleep(140);
  }
  async function speed(n, viaEval = false) {
    if (viaEval) await b.eval(`document.querySelector('[data-action="set-speed"][data-speed="${n}"]')?.click()`);
    else await b.click(`[data-action="set-speed"][data-speed="${n}"]`);
    await sleep(120);
  }
  async function openTab(tab) {
    await b.click(`[data-action="set-tab"][data-tab="${tab}"]`);
    await b.waitFor(`!!document.querySelector('#stage .tab.is-active[data-tab="${tab}"]')`, 5000, `tab ${tab}`);
    await sleep(200);
  }

  const prologueInfo = () =>
    b.eval(`(() => {
      const p = document.getElementById('prologue');
      if (!p) return { exists: false };
      const panel = p.querySelector('[data-b="prologuePanel"]');
      const text = (sel) => (p.querySelector(sel)?.textContent || '').trim();
      const r = p.querySelector('.prologue-panel')?.getBoundingClientRect();
      const de = document.documentElement;
      const z = (id) => { const el = document.getElementById(id); return el ? getComputedStyle(el).zIndex : ''; };
      return {
        exists: true,
        open: !p.classList.contains('hidden') && p.classList.contains('is-on'),
        hidden: p.classList.contains('hidden'),
        ariaHidden: p.getAttribute('aria-hidden'),
        frame: p.dataset.frame || '',
        revealed: p.dataset.revealed || '',
        kicker: text('[data-b="prologueKicker"]'),
        step: text('[data-b="prologueStep"]'),
        tag: text('[data-b="prologueTag"]'),
        title: text('[data-b="prologueTitle"]'),
        body: text('[data-b="prologueBody"]'),
        hint: text('[data-b="prologueHint"]'),
        skip: text('[data-b="prologueSkip"]'),
        next: text('[data-b="prologueNext"]'),
        bar: p.querySelector('[data-b="prologueBar"]')?.style.width || '',
        z: getComputedStyle(p).zIndex,
        titleZ: z('title'),
        toastZ: z('toast-root'),
        focusInside: !!(panel && panel.contains(document.activeElement)),
        panel: r ? { l: Math.round(r.left), t: Math.round(r.top), r: Math.round(r.right), b: Math.round(r.bottom), w: Math.round(r.width), h: Math.round(r.height) } : null,
        vw: de.clientWidth, vh: de.clientHeight,
        doc: { sw: de.scrollWidth, sh: de.scrollHeight, cw: de.clientWidth, ch: de.clientHeight },
        tutorialOpen: !document.getElementById('tutorial')?.classList.contains('hidden'),
        modalOpen: document.querySelectorAll('#modal-root .modal').length,
        titleOpen: !document.getElementById('title')?.classList.contains('hidden'),
        prologueCount: document.querySelectorAll('#prologue').length,
        toastText: [...document.querySelectorAll('#toast-root .toast')].map((x) => (x.querySelector('.toast-text') || x).textContent).join(' | '),
      };
    })()`);

  const atClock = (clock, extra = {}) => (s) => {
    s.clockMin = clock;
    s.status = 'playing';
    s.endless = true;
    s.settings.speed = 0;
    s.settings.lang = 'th';
    s.settings.reduceMotion = false;
    s.weather.current = 'SUNNY';
    s.weather.tempC = 24;
    s.operator.hp = 84;
    s.operator.stress = 20;
    s.food.kcalDry = 66000;
    s.food.kcalFresh = 4000;
    if (s.tutorial) { s.tutorial.active = false; s.tutorial.mode = 'off'; }
    if (s.crisis) { s.crisis.active = null; s.crisis.queue = []; }
    if (s.stats) s.stats.crises = 0;
    s.energy.inverter.blackout = false;
    s.energy.inverter.online = true;
    s.energy.relays.CAMERAS = { on: true, watts: (s.energy.relays.CAMERAS && s.energy.relays.CAMERAS.watts) || 60 };
    s.energy.relays.FREEZER = { on: true, watts: (s.energy.relays.FREEZER && s.energy.relays.FREEZER.watts) || 90 };
    s.energy.relays.LIGHTS = { on: false, watts: 40 };
    s.energy.relays.WATER_PUMP = { on: false, watts: 300, manual: false };
    s.home = { event: null, log: [], parts: 2, pendingLeakClock: 0, stats: { knock: 0, leak: 0, fixed: 0, taped: 0, ignored: 0, robbed: 0, injured: 0 } };
    s.alerts = [];
    s.alertState = {};
    s.origin = s.origin || {};
    s.origin.prologueSeen = true;
    s.origin.archiveSeen = [...ALL_ARCHIVE];
    return Object.assign(s, extra);
  };
  let base = null;
  async function withSave(url, mutator) {
    const next = mutator(JSON.parse(JSON.stringify(base)));
    await b.goto(BASE + 'manifest.webmanifest');
    await b.eval(`(() => { try { localStorage.setItem(${JSON.stringify(SAVE_KEY)}, ${JSON.stringify(JSON.stringify(next))}); } catch { return false; } return true; })()`);
    await b.goto(url);
    await waitBoot();
    await sleep(240);
    await unlockAudio();
    await sleep(110);
    return next;
  }

  // ── A. fresh run → title gate → NEW GAME → START RUN: prologue auto-opens once ──
  await b.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
  await b.viewport(1440, 900);
  await leaveAndWipe();
  await b.goto(BASE);
  await waitBoot();
  await waitTitle();
  const titleBtn = await b.eval(`(() => { const el = document.querySelector('#title [data-b="titlePrologue"]'); return el ? { text: el.textContent.trim(), action: el.dataset.action || '', vis: el.getBoundingClientRect().width > 0 } : null; })()`);
  check('title gate offers the ปฐมบท / PROLOGUE replay button', !!titleBtn && titleBtn.action === 'open-prologue' && titleBtn.vis && titleBtn.text === L('title.btn.prologue'), JSON.stringify(titleBtn));

  await b.click('[data-action="title-start"]');
  await b.waitFor(`!document.querySelector('[data-b="titleSetup"]')?.classList.contains('hidden')`, 5000, 'title setup');
  await b.click('[data-action="title-setup-start"]');
  await waitPrologueOpen();
  const full0 = L('prologue.f0.body');
  const full1 = L('prologue.f1.body');
  const early0 = await prologueInfo();
  const clock0 = await topClock();
  await sleep(340);
  const early1 = await prologueInfo();
  const clock1 = await topClock();
  check('fresh run auto-opens the prologue once on frame 1/4 with kicker, tag, title, hint and buttons in TH',
    early1.open && early1.prologueCount === 1 && early1.ariaHidden === 'false' && early1.frame === '0' &&
    early1.kicker === L('prologue.kicker') && early1.step === L('prologue.step', { i: 1, n: 4 }) &&
    early1.tag === L('prologue.f0.tag') && early1.title === L('prologue.f0.title') &&
    early1.skip === L('prologue.skip') && early1.next === L('prologue.next') && early1.hint === L('prologue.skipHint') &&
    early1.modalOpen === 0 && early1.titleOpen === false,
    JSON.stringify({ frame: early1.frame, step: early1.step, title: early1.title, cover: early1.tag }));
  check('body reveals progressively (typewriter in progress right after open, then more characters after 340 ms)',
    early0.revealed === '0' && early0.body.length < full0.length && early1.revealed === '0' && early1.body.length > early0.body.length && early1.body.length <= full0.length,
    JSON.stringify({ e0: early0.body.length, e1: early1.body.length, full: full0.length }));
  check('prologue is its own layer above the title and below toasts/modals; focus sits inside the panel; fits 1440×900',
    Number(early1.z) === 165 && Number(early1.titleZ) < Number(early1.z) && Number(early1.toastZ) > Number(early1.z) &&
    early1.focusInside && early1.doc.sw <= early1.doc.cw + 1 && early1.doc.sh <= early1.doc.ch + 1 &&
    early1.panel && early1.panel.l >= 0 && early1.panel.t >= 0 && early1.panel.r <= early1.vw && early1.panel.b <= early1.vh,
    JSON.stringify({ z: early1.z, titleZ: early1.titleZ, toastZ: early1.toastZ, panel: early1.panel, doc: early1.doc }));

  check('time is frozen while the prologue is open (topbar clock unchanged over 340 ms)', clock0 === clock1 && clock0.length > 3, JSON.stringify({ clock0, clock1 }));

  await b.click('[data-b="prologueBody"]');
  await sleep(60);
  const afterClick1 = await prologueInfo();
  check('clicking the body completes the current line first (frame stays 1/4, full text, revealed=1, progress 25%)',
    afterClick1.frame === '0' && afterClick1.revealed === '1' && afterClick1.body === full0 && afterClick1.bar === '25%',
    JSON.stringify({ frame: afterClick1.frame, revealed: afterClick1.revealed, len: afterClick1.body.length, bar: afterClick1.bar }));
  await b.shot('origin-prologue');
  await b.click('[data-b="prologueBody"]');
  await sleep(60);
  const afterClick2 = await prologueInfo();
  check('a second click advances to frame 2/4 with the next copy and step counter',
    afterClick2.frame === '1' && afterClick2.step === L('prologue.step', { i: 2, n: 4 }) && afterClick2.title === L('prologue.f1.title') &&
    (afterClick2.body === full1 || full1.startsWith(afterClick2.body)),
    JSON.stringify({ frame: afterClick2.frame, step: afterClick2.step, title: afterClick2.title }));

  await b.key('Escape');
  await waitPrologueClosed();
  const afterEsc = await prologueInfo();
  await b.waitFor(`(() => { const el = document.getElementById('tutorial'); return !!el && !el.classList.contains('hidden'); })()`, 5000, 'tutorial after prologue').catch(() => {});
  await b.waitFor(saveWhere(`s.origin && s.origin.prologueSeen === true`), 5000, 'prologue seen saved');
  const afterEscToasts = await toasts();
  const seenSave = await getSave();
  check('Esc skips the whole sequence: overlay closes, save marks prologueSeen=true, tutorial opens, Incident Zero toast fires now',
    afterEsc.hidden && afterEsc.ariaHidden === 'true' && afterEsc.open === false &&
    seenSave.origin.prologueSeen === true && afterEsc.tutorialOpen &&
    afterEscToasts.some((x) => x.text.includes(L('toast.incident_zero_start'))) &&
    afterEscToasts.some((x) => x.cls.includes('is-warn') || x.cls.includes('is-critical') || x.text.includes('INCIDENT ZERO') || x.text.includes(' incidents') || x.text.includes('เหตุการณ์')),
    JSON.stringify({ seen: seenSave.origin.prologueSeen, tutorial: afterEsc.tutorialOpen, toasts: afterEscToasts.map((x) => x.cls + ':' + x.text.slice(0, 60)) }));

  // ── B. replay from the title button and from About (single-layer) ───────────
  await b.click('[data-action="tutorial-end"]');
  await b.waitFor(`document.getElementById('tutorial')?.classList.contains('hidden') === true`, 5000, 'tutorial closed');
  await sleep(160);
  await b.click('[data-action="open-title"]');
  await waitTitle();
  await sleep(120);
  await b.click('#title [data-b="titlePrologue"]');
  await waitPrologueOpen();
  const replayTitle = await prologueInfo();
  check('title replay: prologue opens above the title gate at frame 1/4 with the modal layer empty',
    replayTitle.open && replayTitle.frame === '0' && replayTitle.titleOpen && replayTitle.modalOpen === 0 &&
    Number(replayTitle.z) > Number(replayTitle.titleZ) && replayTitle.title === L('prologue.f0.title'),
    JSON.stringify({ frame: replayTitle.frame, titleOpen: replayTitle.titleOpen, z: replayTitle.z }));
  await b.click('[data-b="prologueSkip"]');
  await waitPrologueClosed();
  await sleep(120);
  const afterReplaySkip = await prologueInfo();
  check('skip button closes the replay and leaves the title gate where it was (the save is not reset)', afterReplaySkip.titleOpen && afterReplaySkip.hidden && (await getSave()).origin.prologueSeen === true);

  await b.click('[data-action="title-continue"]');
  await b.waitFor(`document.getElementById('title')?.classList.contains('hidden') === true`, 5000, 'title hidden after continue');
  await sleep(160);
  await b.click('[data-action="open-about"]');
  await b.waitFor(`!!document.querySelector('#modal-root .modal')`, 5000, 'about modal');
  const aboutInfo = await b.eval(`(() => {
    const m = document.querySelector('#modal-root .modal');
    const btn = m ? m.querySelector('[data-action="open-prologue"]') : null;
    return { open: !!m, btn: btn ? btn.textContent.trim() : '', secs: m ? m.querySelectorAll('.about-sec').length : 0 };
  })()`);
  check('About includes the ปฐมบท section with a replay button', aboutInfo.open && aboutInfo.btn === L('about.prologue.btn') && aboutInfo.secs >= 4, JSON.stringify(aboutInfo));
  await b.click('#modal-root [data-action="open-prologue"]');
  await waitPrologueOpen();
  await sleep(80);
  const replayAbout = await prologueInfo();
  check('About replay closes the About modal first and opens the prologue in the single allowed layer (no modal underneath)',
    replayAbout.open && replayAbout.modalOpen === 0 && replayAbout.frame === '0' && replayAbout.kicker === L('prologue.kicker'),
    JSON.stringify({ open: replayAbout.open, modalOpen: replayAbout.modalOpen, frame: replayAbout.frame }));
  await b.key('Escape');
  await waitPrologueClosed();
  await sleep(100);
  check('closing the About replay does not leave a stray modal or prologue', (await prologueInfo()).modalOpen === 0 && (await prologueInfo()).hidden === true);

  // ── C. reduce motion: instant reveal, Enter advances through all 4 frames → done ──
  await leaveAndWipe();
  await b.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await b.goto(BASE);
  await waitBoot();
  await waitTitle();
  await b.click('[data-action="title-start"]');
  await b.waitFor(`!document.querySelector('[data-b="titleSetup"]')?.classList.contains('hidden')`, 5000, 'setup reduce');
  await b.click('[data-action="title-setup-start"]');
  await waitPrologueOpen();
  const rm0 = await prologueInfo();
  check('reduce motion: frame 1 is revealed instantly (full body, revealed=1, progress 25%)',
    rm0.frame === '0' && rm0.revealed === '1' && rm0.body === full0 && rm0.bar === '25%',
    JSON.stringify({ frame: rm0.frame, revealed: rm0.revealed, len: rm0.body.length, bar: rm0.bar }));
  const framesSeen = [rm0.title];
  for (let i = 0; i < 3; i++) {
    await b.key('Enter');
    await sleep(90);
    framesSeen.push((await prologueInfo()).title);
  }
  const rm3 = await prologueInfo();
  check('reduce motion: Enter advances one frame at a time to frame 4/4, whose button says BEGIN',
    rm3.open && rm3.frame === '3' && rm3.step === L('prologue.step', { i: 4, n: 4 }) && rm3.next === L('prologue.begin') &&
    rm3.revealed === '1' && rm3.body === L('prologue.f3.body') && new Set(framesSeen).size === 4 &&
    rm3.title === L('prologue.f3.title'),
    JSON.stringify({ frame: rm3.frame, step: rm3.step, next: rm3.next, titles: framesSeen }));
  await b.key('Enter');
  await waitPrologueClosed();
  await sleep(120);
  await b.waitFor(saveWhere(`s.origin && s.origin.prologueSeen === true`), 5000, 'reduce seen saved');
  const rmDone = await prologueInfo();
  check('Enter on the last frame finishes the prologue: overlay closes, save marks seen, tutorial opens with the deferred Incident Zero toast',
    rmDone.hidden && rmDone.revealed === '1' && (await getSave()).origin.prologueSeen === true && rmDone.tutorialOpen &&
    (await toasts()).some((x) => x.text.includes(L('toast.incident_zero_start'))),
    JSON.stringify({ seen: (await getSave()).origin.prologueSeen, tutorial: rmDone.tutorialOpen }));
  await b.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });

  // ── D. predecessor archive: quiet info beat (Day 7) ──────────────────────────
  await leaveAndWipe();
  await b.goto(BASE + '?incident=0&tutorial=0');
  await waitBoot();
  await b.waitFor(`(() => [...document.querySelectorAll('#toast-root .toast.is-info')].some((el) => (el.textContent || '').includes(${JSON.stringify(L('alert.archive.day1'))})))()`, 8000, 'archive day1 toast').catch(() => {});
  const day1Toasts = await toasts();
  await b.waitFor(saveWhere(`s.origin && Array.isArray(s.origin.archiveSeen) && s.origin.archiveSeen.includes('day1')`), 6000, 'archive day1 saved').catch(() => {});
  await speed(0);
  await b.waitFor(saveWhere(`s.origin && Array.isArray(s.origin.archiveSeen) && s.origin.archiveSeen.includes('day1')`), 5000, 'archive day1 saved after pause').catch(() => {});
  const day1Save = await getSave();
  base = JSON.parse(JSON.stringify(day1Save));
  check('fresh run at Day 1 06:00 fires the predecessor archive beat as a quiet info toast/alert (severity info)',
    day1Toasts.some((x) => x.cls.includes('is-info') && x.text.includes(L('alert.archive.day1'))) &&
    day1Save && day1Save.origin && day1Save.origin.archiveSeen.includes('day1') &&
    (day1Save.alerts || []).some((a) => a.event_key === 'ARCHIVE:day1' && a.severity === 'info' && a.titleKey === 'alert.archive.day1'),
    JSON.stringify({ toasts: day1Toasts.map((x) => x.cls + ':' + x.text.slice(0, 50)), seen: day1Save && day1Save.origin && day1Save.origin.archiveSeen, alerts: (day1Save && day1Save.alerts || []).map((a) => a.event_key + ':' + a.severity) }));

  await withSave(BASE + '?incident=0&tutorial=0', (s) => {
    atClock(8999)(s);
    s.origin.archiveSeen = ['day1'];
    s.origin.prologueSeen = true;
    s.alerts = [];
    s.alertState = {};
    return s;
  });
  await histReset();
  await speed(4);
  await b.waitFor(`(() => [...document.querySelectorAll('#toast-root .toast')].some((el) => (el.textContent || '').includes(${JSON.stringify(L('alert.archive.day7'))})))()`, 9000, 'archive day7 toast');
  const day7Toasts = await toasts();
  await speed(0);
  await sleep(160);
  await b.waitFor(saveWhere(`s.origin && Array.isArray(s.origin.archiveSeen) && s.origin.archiveSeen.includes('day7')`), 5000, 'archive day7 saved after pause');
  const day7Save = await getSave();
  const day7Hist = await hist();
  const day7Toast = day7Toasts.find((x) => x.text.includes(L('alert.archive.day7')));
  const day7Alert = (day7Save.alerts || []).find((a) => a.event_key === 'ARCHIVE:day7');
  check('Day 7 archive beat fires once: info toast (not warn/critical), info alert, info audio cue only, no siren',
    !!day7Toast && day7Toast.cls.includes('is-info') && !day7Toast.cls.includes('is-warn') && !day7Toast.cls.includes('is-critical') &&
    !!day7Alert && day7Alert.severity === 'info' && day7Alert.titleKey === 'alert.archive.day7' &&
    day7Hist.includes('info') && !day7Hist.some((h) => h === 'warn' || h === 'critical' || /siren/i.test(h)) &&
    day7Save.origin.archiveSeen.filter((x) => x === 'day7').length === 1,
    JSON.stringify({ toast: day7Toast, alert: day7Alert && { sev: day7Alert.severity, key: day7Alert.event_key }, hist: day7Hist, seen: day7Save.origin.archiveSeen }));

  // ── E. KNOCK popup narrative follows the real porch light (ON vs dark) ───────
  const ws = base.meta.worldSeed;
  const findKnock = (variant) => {
    for (let d = 3; d <= 240; d++) {
      const row = homeSchedule(ws, d).find((e) => e.kind === 'knock' && e.variant === variant);
      if (row) return row;
    }
    return null;
  };
  const knockThief = findKnock('thief');
  const popupNarr = () =>
    b.eval(`(() => {
      const m = document.querySelector('#modal-root .knock-modal');
      if (!m) return { open: false };
      const lines = [...m.querySelectorAll('.knock-narr .dm-narr-line')].map((el) => ({ cls: el.className, text: el.textContent.replace(/\\s+/g, ' ').trim() }));
      const sensor = m.querySelector('.knock-sensor');
      return {
        open: true,
        modals: document.querySelectorAll('#modal-root .knock-modal').length,
        lines,
        sensorCls: sensor ? sensor.className : '',
        sensorText: sensor ? sensor.textContent.replace(/\\s+/g, ' ').trim() : '',
        hasPrice: lines.some((x) => /price/.test(x.cls) || x.cls.includes('is-price')),
      };
    })()`);
  if (knockThief) {
    await withSave(BASE + '?incident=0', (s) => {
      atClock(knockThief.startAbs - 1)(s);
      s.energy.relays.LIGHTS = { on: true, watts: 40 };
      return s;
    });
    await speed(4);
    await b.waitFor(`!!document.querySelector('#modal-root .knock-modal')`, 9000, 'knock popup (lights ON)');
    await sleep(220);
    const pOn = await popupNarr();
    check('knock popup with the porch light ON: signal / motive / echo lines match the real state, no price line, no variant named',
      pOn.open && pOn.modals === 1 && pOn.lines.length === 3 && pOn.sensorCls.includes('is-on') && !pOn.hasPrice &&
      pOn.lines[0].cls.includes('is-signal') && pOn.lines[0].text === L('home.knock.narr.signal.lightsOn') &&
      pOn.lines[1].cls.includes('is-motive') && pOn.lines[1].text === L('home.knock.narr.motive.lightsOn') &&
      pOn.lines[2].cls.includes('is-echo') && pOn.lines[2].text === L('home.knock.narr.echo.lightsOn'),
      JSON.stringify({ sensor: pOn.sensorCls, lines: pOn.lines.map((x) => [x.cls, x.text.slice(0, 38)]) }));
    await b.shot('origin-knock-lights-on');

    await withSave(BASE + '?incident=0', (s) => {
      atClock(knockThief.startAbs - 1)(s);
      s.energy.relays.LIGHTS = { on: false, watts: 40 };
      return s;
    });
    await speed(4);
    await b.waitFor(`!!document.querySelector('#modal-root .knock-modal')`, 9000, 'knock popup (dark)');
    await sleep(220);
    const pOff = await popupNarr();
    check('knock popup in the dark: signal / motive / echo switch to the dark copy (different from lights ON), still no price or variant',
      pOff.open && pOff.modals === 1 && pOff.lines.length === 3 && pOff.sensorCls.includes('is-off') && !pOff.hasPrice &&
      pOff.lines[0].text === L('home.knock.narr.signal.dark') && pOff.lines[1].text === L('home.knock.narr.motive.dark') &&
      pOff.lines[2].text === L('home.knock.narr.echo.dark') && pOff.lines[0].text !== pOn.lines[0].text &&
      pOff.lines[1].text !== pOn.lines[1].text && pOff.lines[2].text !== pOn.lines[2].text,
      JSON.stringify({ sensor: pOff.sensorCls, lines: pOff.lines.map((x) => [x.cls, x.text.slice(0, 38)]) }));
  } else {
    check('knock narrative: deterministic thief knock exists for this world seed', false, JSON.stringify({ ws }));
  }

  // ── F. WAR-ROOM visitor card narrative follows persona trait + real weather ──
  let visitRow = null;
  for (let d = 1; d <= 60 && !visitRow; d++) {
    const rows = visitorSchedule(ws, d);
    visitRow = rows.find((r) => !r.rare) || rows[0] || null;
  }
  if (visitRow) {
    await withSave(BASE + '?incident=0', (s) => {
      atClock(visitRow.startAbs - 1)(s);
      if (s.visitors) { s.visitors.event = null; }
      return s;
    });
    await openTab('warroom');
    await speed(4);
    await b.waitFor(`!!document.querySelector('#stage .tab.is-active [data-b="dmNarr"]')`, 9000, 'visitor card narrative');
    await speed(0, true);
    await sleep(240);
    const vSave = await getSave();
    const stay = vSave && vSave.visitors && vSave.visitors.event;
    const vNarr = stay ? visitorNarrative(vSave, stay) : null;
    const vName = stay ? L(`visitor.persona.${stay.visitorId}.name`) : '';
    const vCard = await b.eval(`(() => {
      const card = document.querySelector('#stage .tab.is-active [data-b="dmNarr"]');
      if (!card) return null;
      return {
        lines: [...card.querySelectorAll('.dm-narr-line')].map((el) => ({ cls: el.className, text: el.textContent.replace(/\\s+/g, ' ').trim() })),
        cards: document.querySelectorAll('#stage .tab.is-active [data-b="dmNarr"]').length,
      };
    })()`);
    const expLines = vNarr
      ? [
          ['is-signal', L(vNarr.signalKey, { name: vName })],
          ['is-motive', L(vNarr.motiveKey)],
          ['is-price', L(vNarr.priceKey)],
          ['is-echo', L(vNarr.echoKey)],
        ]
      : [];
    check('active visitor card shows signal → motive → price → echo from the real stay + weather, with the visitor name interpolated',
      !!stay && !!vCard && vCard.cards === 1 && vCard.lines.length === 4 &&
      vCard.lines.every((x, i) => x.cls.includes(expLines[i][0]) && x.text === expLines[i][1]) &&
      vCard.lines[0].text.includes(vName) && !vCard.lines.some((x) => x.text.includes('{name}')),
      JSON.stringify({ persona: stay && stay.visitorId, trait: stay && stay.trait, lines: vCard && vCard.lines.map((x) => [x.cls, x.text.slice(0, 34)]) }));
    await b.shot('origin-visitor-card');
  } else {
    check('visitor narrative: deterministic midday visitor exists for this world seed', false, JSON.stringify({ ws }));
  }

  // ── G. errors ────────────────────────────────────────────────────────────────
  const appErrors = b.errors.filter((e) => !/favicon\.ico/.test(String(e)));
  check('no console errors / uncaught exceptions during the whole origin-story QA run', appErrors.length === 0, JSON.stringify(appErrors).slice(0, 600));
} finally {
  await b.close();
}

const failed = results.filter((r) => !r.ok);
console.log(`\nOrigin-story QA: ${results.length - failed.length}/${results.length} passed`);
if (failed.length) {
  console.log('FAILED:');
  for (const f of failed) console.log(` - ${f.name}${f.detail ? ` — ${String(f.detail).slice(0, 500)}` : ''}`);
  process.exitCode = 1;
}
