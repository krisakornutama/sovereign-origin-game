// scripts/qa/run-s16b.mjs — S16b browser QA: home events (knock at the door in the dark + water leak with a repair mini-flow).
// Covers (through the real app at 1440×900 unless noted):
//   - a scheduled knock fires in the real game loop: the WAR-ROOM decision card shows open / talk / ignore, banner turns WATCH, knock cue plays
//   - thief + open in the dark = heavy outcome (HP −18, stress +24, dry food −8 %, parts −2), HOME_DONE alert + toast + warn cue
//   - neighbor + open = gift (parts +2, dry food +800, stress −4, + info cue)
//   - a knock left past its deadline times out as ignore (thief pries the shed) with alert.home_timeout
//   - a leak fires in the loop, drains the tank and drips; the full mini-flow (attend → trace → valve → patch → test) runs through the real card
//     and ends fixed: part used, +12 XP, pump relay restored, repairDone cue, tank loss in the log
//   - layout 1440×900 / 1280×800 with the leak card: no page scroll, card + buttons fit, errors: []
// Usage: start `npm run dev` (or set QA_URL), then `node scripts/qa/run-s16b.mjs`. Screenshots → .qa/s16b-*.png.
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

const b = await launch({ port: 9376, profile: 'profile-s16b' });
try {
  const saveExpr = `(() => { try { return JSON.parse(localStorage.getItem(${JSON.stringify(SAVE_KEY)}) || 'null'); } catch { return null; } })()`;
  const getSave = () => b.eval(saveExpr);
  const saveWhere = (cond) => `(() => { const s = ${saveExpr}; return !!(s && (${cond})); })()`;

  const info = () => b.eval(`(() => {
    const body = document.querySelector('[data-b="dmBody"]');
    const bn = document.querySelector('.crisis-banner');
    const bt = document.querySelector('[data-b="bannerTitle"]');
    const bd = document.querySelector('[data-b="bannerDetail"]');
    const bc = document.querySelector('[data-b="bannerClock"]');
    const chip = document.querySelector('[data-b="dmChip"]');
    const btns = body ? Array.from(body.querySelectorAll('[data-action="home-choice"]')).map((el) => ({ id: el.dataset.id, disabled: !!el.disabled, text: el.textContent.replace(/\\s+/g, ' ').trim() })) : [];
    const name = body && body.querySelector('.dm-event-name') ? body.querySelector('.dm-event-name').textContent.replace(/\\s+/g, ' ').trim() : '';
    const desc = body && body.querySelector('.dm-event-desc') ? body.querySelector('.dm-event-desc').textContent.replace(/\\s+/g, ' ').trim() : '';
    const idle = !!(body && body.querySelector('.dm-idle:not(.home-working)'));
    const working = !!(body && body.querySelector('.dm-idle.home-working'));
    const de = document.documentElement;
    const card = body ? body.closest('.card') : null;
    const cr = card ? card.getBoundingClientRect() : null;
    const brs = body ? Array.from(body.querySelectorAll('[data-action="home-choice"]')).map((el) => el.getBoundingClientRect()) : [];
    const inCard = !!(cr && brs.length && brs.every((r) => r.left >= cr.left - 1 && r.right <= cr.right + 1 && r.top >= cr.top - 1 && r.bottom <= cr.bottom + 1 && r.width > 20 && r.height > 10));
    const toasts = Array.from(document.querySelectorAll('.toast')).map((el) => el.textContent.replace(/\\s+/g, ' ').trim());
    return {
      name, desc, btns, idle, working, toasts,
      chip: chip ? chip.textContent.trim() : '', chipCls: chip ? chip.className : '',
      banner: { cls: bn ? bn.className : '', title: bt ? bt.textContent.trim() : '', detail: bd ? bd.textContent.trim() : '', clock: bc ? bc.textContent.trim() : '' },
      doc: { sw: de.scrollWidth, sh: de.scrollHeight, cw: de.clientWidth, ch: de.clientHeight },
      bodyOverflow: body ? body.scrollWidth > body.clientWidth + 1 : null,
      inCard, cardH: cr ? Math.round(cr.height) : 0,
      active: body ? body.dataset.active || '' : '',
    };
  })()`);
  const hist = () => b.eval(`(() => { try { return window.OUTPOST_DEBUG.audio().history.map((h) => h.name); } catch { return []; } })()`);
  const histReset = () => b.eval(`(() => { try { window.OUTPOST_DEBUG.audio().history.length = 0; return true; } catch { return false; } })()`);

  async function unlockAudio() {
    await b.key('Shift', 'ShiftLeft');
    await sleep(150);
  }
  async function openTab(tab) {
    await b.click(`[data-action="set-tab"][data-tab="${tab}"]`);
    await b.waitFor(`!!document.querySelector('#stage .tab.is-active[data-tab="${tab}"]')`, 5000, `tab ${tab}`);
    await sleep(280);
  }
  const setSpeed = async (n) => { await b.click(`[data-action="set-speed"][data-speed="${n}"]`); await sleep(120); };
  let base = null;
  async function withSave(mutator) {
    const next = mutator(JSON.parse(JSON.stringify(base)));
    await b.goto(BASE.replace(/\?.*$/, '') + 'manifest.webmanifest');
    await b.eval(`(() => { try { localStorage.setItem(${JSON.stringify(SAVE_KEY)}, ${JSON.stringify(JSON.stringify(next))}); } catch { return false; } return true; })()`);
    await b.goto(BASE);
    await b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 15000, 'boot reload');
    await sleep(240);
    await unlockAudio();
    await sleep(120);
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
    if (s.crisis) { s.crisis.active = null; s.crisis.queue = []; }
    s.energy.inverter.blackout = false;
    s.energy.relays.LIGHTS = { on: false, watts: 40 };
    s.energy.relays.WATER_PUMP = { on: false, watts: 300, manual: false };
    s.home = { event: null, log: [], parts: 2, pendingLeakClock: 0, stats: { knock: 0, leak: 0, fixed: 0, taped: 0, ignored: 0, robbed: 0, injured: 0 } };
    return Object.assign(s, extra);
  };
  const dayOf = (d) => (d - 1) * 1440;
  const injectKnock = (clock, variant) => (s) => {
    atClock(clock)(s);
    s.home.event = {
      id: `knock:${Math.floor(clock / 1440) + 1}:${clock % 1440}`, kind: 'knock', variant, day: Math.floor(clock / 1440) + 1,
      startClock: clock - 27, deadlineClock: clock + 3, step: 'decide', task: null, nextStep: null, stepDoneClock: 0,
      valveClosed: false, pumpPrevOn: false, leakL: 0, accFx: [], choicesUsed: 0,
    };
    s.home.stats.knock = 1;
    return s;
  };
  const injectLeak = (clock, step) => (s) => {
    atClock(clock)(s);
    s.home.event = {
      id: `leak:${Math.floor(clock / 1440) + 1}:${clock % 1440 - 25}`, kind: 'leak', variant: 'pipe', day: Math.floor(clock / 1440) + 1,
      startClock: clock - 25, deadlineClock: clock + 395, step, task: null, nextStep: null, stepDoneClock: 0,
      valveClosed: step === 'patch', pumpPrevOn: false, leakL: 3.2, accFx: [], choicesUsed: 3,
    };
    s.home.stats.leak = 1;
    return s;
  };

  // ── A. boot → WAR-ROOM ─────────────────────────────────────────────────────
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
  const ws = base.meta.worldSeed;
  check('fresh save has worldSeed and S16b home state hydrated (parts 2, idle)', Number.isFinite(ws) && base.home && base.home.parts === 2 && base.home.event === null, JSON.stringify({ ws, home: base.home && { parts: base.home.parts, event: base.home.event } }));

  const findSched = (kind, variant = null) => {
    for (let d = 3; d <= 200; d++) {
      const s = homeSchedule(ws, d).find((e) => e.kind === kind && (!variant || e.variant === variant));
      if (s) return s;
    }
    return null;
  };
  const knockThief = findSched('knock', 'thief');
  const knockNeighbor = findSched('knock', 'neighbor');
  const leakSched = findSched('leak');
  check('deterministic schedule provides a thief knock, a neighbor knock and a leak for this world', !!(knockThief && knockNeighbor && leakSched), JSON.stringify({ thief: knockThief && knockThief.id, neighbor: knockNeighbor && knockNeighbor.id, leak: leakSched && leakSched.id }));

  const KN = L('th', 'home.knock.name');
  const LK = L('th', 'home.leak.name');

  // ── B. scheduled knock fires in the real loop: thief + open in the dark = heavy ──
  // Save is paused one minute before the scheduled minute; run the clock only after the card
  // is being watched so the cue + alert are recorded and no game minutes are lost while booting.
  await withSave((s) => { atClock(knockThief.startAbs - 1)(s); return s; });
  await openTab('warroom');
  await histReset();
  await b.click('[data-action="set-speed"][data-speed="4"]');
  // S18a: the scheduled knock now opens the KNOCK DECISION popup first; dismiss it (decide later) to test the WAR-ROOM card fallback.
  await b.waitFor(`!!document.querySelector('#modal-root .knock-modal')`, 8000, 'knock popup');
  await b.eval(`document.querySelector('[data-action="set-speed"][data-speed="0"]')?.click()`);
  await sleep(140);
  await b.click('#modal-root [data-action="knock-later"]');
  await b.waitFor(`!document.querySelector('#modal-root .knock-modal')`, 4000, 'knock popup closed');
  await sleep(140);
  await b.waitFor(`!!document.querySelector('[data-action="home-choice"][data-id="open"]')`, 4000, 'knock card');
  await sleep(200);
  const k1 = await info();
  const kSave = await getSave();
  check('a scheduled knock fires: WAR-ROOM card shows the knock with open / talk / ignore, banner WATCH + name, chip is a pulsing timer',
    kSave.home.event && kSave.home.event.kind === 'knock' && kSave.home.event.variant === 'thief' &&
    k1.name.startsWith(KN) && k1.desc.length > 20 && JSON.stringify(k1.btns.map((x) => x.id)) === JSON.stringify(['open', 'talk', 'ignore']) && k1.btns.every((x) => !x.disabled && x.text.length > 4) &&
    k1.banner.cls.includes('is-watch') && k1.banner.title === KN && k1.chipCls.includes('is-crimson') && k1.chipCls.includes('is-pulse'),
    JSON.stringify({ name: k1.name, btns: k1.btns.map((x) => x.id), banner: k1.banner.title, chip: k1.chip }));
  const h1 = await hist();
  check('knock cue played (wood knocks) + HOME_START alert logged and the toast points to WAR-ROOM',
    (h1.includes('knock') || h1.includes('knockWet')) && kSave.alerts.some((a) => String(a.event_key).startsWith('HOME_START:knock')) &&
    await getSave().then((s2) => s2.alerts.some((a) => a.titleKey === 'alert.home_start')),
    JSON.stringify({ hist: h1, top: kSave.alerts[0] && kSave.alerts[0].event_key }));
  await b.shot('s16b-1440-knock-card');

  await b.click('[data-action="home-choice"][data-id="open"]');
  // S26: the choice ends on the RESULT popup (even from the WAR-ROOM card) — acknowledge it.
  await b.waitFor(`(() => { const m = document.querySelector('#modal-root .knock-modal'); return !!(m && m.dataset.knock === 'result'); })()`, 6000, 'knock result phase');
  await b.waitFor(saveWhere(`s.home.event === null && s.home.log.length >= 1`), 5000, 'knock resolved');
  const rpB = await b.eval(`(() => { const m = document.querySelector('#modal-root [data-b="knockOutcome"]'); return m ? m.textContent.replace(/\\s+/g, ' ').trim() : ''; })()`);
  check('S26: the WAR-ROOM card choice also ends on the RESULT phase with the named outcome (robbed_injured)',
    rpB === L('th', 'home.outcome.robbed_injured'),
    JSON.stringify({ outcome: rpB }));
  await b.click('#modal-root [data-action="knock-result-ok"]');
  await b.waitFor(`!document.querySelector('#modal-root .knock-modal')`, 4000, 'result popup acknowledged');
  await sleep(260);
  const k2Save = await getSave();
  const k2 = await info();
  const h2 = await hist();
  const kLog = k2Save.home.log[0] || {};
  const kDone = k2Save.alerts[0] || {};
  // (hp / stress drift a little with every real game minute that ticks, so the absolute
  //  values are checked with a small tolerance and the exact deltas via the log effects)
  const near = (v, want, tol) => Math.abs(v - want) <= tol;
  check('thief + open in the dark = heavy outcome: HP −18, stress +24, dry food −8 %, parts −2 (log + HOME_DONE alert, named outcome)',
    near(k2Save.operator.hp, 66, 2) && near(k2Save.operator.stress, 44, 2.5) && k2Save.home.parts === 0 && near(k2Save.food.kcalDry, 66000 - 5280, 260) &&
    kLog.choice === 'open' && kLog.variant === 'thief' && kLog.timeout === false && kLog.outcome === 'robbed_injured' &&
    kDone.titleParams && kDone.titleParams.outcome === 'robbed_injured' &&
    kLog.effects.some((e) => e.k === 'hp' && e.v === -18) && kLog.effects.some((e) => e.k === 'stress' && e.v === 24) &&
    kLog.effects.some((e) => e.k === 'kcalDry' && e.v === -5280) && kLog.effects.some((e) => e.k === 'parts' && e.v === -2) &&
    String(kDone.event_key).startsWith('HOME_DONE:') && kDone.titleKey === 'alert.home_done' && kDropHas(kDone),
    JSON.stringify({ hp: k2Save.operator.hp, stress: k2Save.operator.stress, parts: k2Save.home.parts, kcalDry: k2Save.food.kcalDry, effects: kLog.effects, alert: kDone.event_key }));
  check('after the choice the card returns to standby, the warn cue follows the knock, and the toast spells out the effects',
    k2.idle === true && k2.btns.length === 0 && h2.includes('knock') && h2.includes('warn') && k2.toasts.some((x) => x.includes('−18') || x.includes('18')),
    JSON.stringify({ idle: k2.idle, hist: h2.slice(-6), toast: k2.toasts.slice(-2) }));
  await b.shot('s16b-1440-knock-result');

  // ── C. neighbor + open = gift ───────────────────────────────────────────────
  await withSave((s) => { atClock(knockNeighbor.startAbs - 1)(s); return s; });
  await openTab('warroom');
  await histReset();
  await b.click('[data-action="set-speed"][data-speed="4"]');
  // S18a: dismiss the knock popup first, then use the WAR-ROOM card.
  await b.waitFor(`!!document.querySelector('#modal-root .knock-modal')`, 8000, 'neighbor knock popup');
  await b.eval(`document.querySelector('[data-action="set-speed"][data-speed="0"]')?.click()`);
  await sleep(140);
  await b.click('#modal-root [data-action="knock-later"]');
  await b.waitFor(`!document.querySelector('#modal-root .knock-modal')`, 4000, 'neighbor popup closed');
  await sleep(140);
  await b.waitFor(`!!document.querySelector('[data-action="home-choice"][data-id="open"]')`, 4000, 'neighbor knock card');
  await sleep(160);
  await b.click('[data-action="home-choice"][data-id="open"]');
  await b.waitFor(saveWhere(`s.home.event === null && s.home.log.length >= 1`), 5000, 'neighbor resolved');
  // S26: acknowledge the RESULT popup that the card choice opened.
  await b.waitFor(`(() => { const m = document.querySelector('#modal-root .knock-modal'); return !!(m && m.dataset.knock === 'result'); })()`, 6000, 'neighbor result phase');
  const rpC = await b.eval(`(() => { const m = document.querySelector('#modal-root [data-b="knockOutcome"]'); return m ? m.textContent.replace(/\\s+/g, ' ').trim() : ''; })()`);
  check('S26: neighbor + open resolves to the gift outcome on the RESULT phase',
    rpC === L('th', 'home.outcome.gift'), JSON.stringify({ outcome: rpC }));
  await b.click('#modal-root [data-action="knock-result-ok"]');
  await b.waitFor(`!document.querySelector('#modal-root .knock-modal')`, 4000, 'neighbor result acknowledged');
  await sleep(200);
  const nSave = await getSave();
  const hN = await hist();
  const nLog = nSave.home.log[0] || {};
  check('neighbor + open = gift: parts +2 (2 → 4), dry food +800, stress −4, info cue, log variant neighbor',
    near(nSave.operator.hp, 84, 2) && near(nSave.operator.stress, 16, 2) && nSave.home.parts === 4 && near(nSave.food.kcalDry, 66800, 260) &&
    nLog.variant === 'neighbor' && nLog.choice === 'open' && nLog.outcome === 'gift' &&
    nLog.effects.some((e) => e.k === 'parts' && e.v === 2) && nLog.effects.some((e) => e.k === 'kcalDry' && e.v === 800) && nLog.effects.some((e) => e.k === 'stress' && e.v === -4) &&
    hN.includes('knock') && hN.includes('info'),
    JSON.stringify({ parts: nSave.home.parts, kcalDry: nSave.food.kcalDry, stress: nSave.operator.stress, effects: nLog.effects, hist: hN.slice(-4) }));

  // ── D. knock timeout: 3 minutes left, nobody answers → ignore (thief pries the shed) ──
  const toClock = dayOf(12) + 1 * 60 + 40;
  await withSave(injectKnock(toClock, 'thief'));
  await openTab('warroom');
  await histReset();
  await b.click('[data-action="set-speed"][data-speed="4"]');
  // S26: the injected knock pops the decision card immediately (deferred auto-open in the loop);
  // send it back with "decide later" so time resumes and the deadline can run out.
  await b.waitFor(`!!document.querySelector('#modal-root .knock-modal')`, 6000, 'injected knock popup');
  await b.click('#modal-root [data-action="knock-later"]');
  await b.waitFor(`!document.querySelector('#modal-root .knock-modal')`, 4000, 'injected knock popup dismissed');
  await b.waitFor(`(() => { const el = document.querySelector('[data-b="dmBody"]'); return !!(el && el.querySelector('.dm-idle') && !el.querySelector('[data-action="home-choice"]')); })()`, 8000, 'knock timeout');
  await b.eval(`document.querySelector('[data-action="set-speed"][data-speed="0"]')?.click()`);
  await sleep(220);
  const tSave = await getSave();
  const tLog = tSave.home.log[0] || {};
  const tAlert = tSave.alerts[0] || {};
  check('knock timeout — no answer counts as ignore: parts −2, dry food −400, stress +8, alert.home_timeout, warn cue, card back to standby',
    tLog.choice === 'ignore' && tLog.timeout === true && tLog.variant === 'thief' && tSave.home.parts === 0 && near(tSave.food.kcalDry, 65600, 300) && near(tSave.operator.stress, 28, 2.5) &&
    tLog.effects.some((e) => e.k === 'parts' && e.v === -2) && tLog.effects.some((e) => e.k === 'kcalDry' && e.v === -400) && tLog.effects.some((e) => e.k === 'stress' && e.v === 8) &&
    tAlert.titleKey === 'alert.home_timeout' && String(tAlert.event_key).startsWith('HOME_DONE:') && (await hist()).includes('warn'),
    JSON.stringify({ log: tLog, alert: tAlert.event_key, parts: tSave.home.parts, stress: tSave.operator.stress, effects: tLog.effects }));

  // ── E. leak fires in the loop and the full repair mini-flow runs through the real card ──
  // start from a known 620 L tank so "already draining" is measured against a fixed baseline
  await withSave((s) => { atClock(leakSched.startAbs - 1)(s); s.farm.water.tankL = 620; s.energy.relays.WATER_PUMP.on = true; return s; });
  await openTab('warroom');
  await histReset();
  await b.click('[data-action="set-speed"][data-speed="4"]');
  await b.waitFor(`!!document.querySelector('[data-action="home-choice"][data-id="attend"]')`, 8000, 'leak card');
  await b.eval(`document.querySelector('[data-action="set-speed"][data-speed="0"]')?.click()`);
  await sleep(200);
  const l1 = await info();
  const lSave = await getSave();
  const lTank0 = lSave.farm.water.tankL;
  check('a scheduled leak fires: WAR-ROOM card shows the leak with attend / shutoff / ignore_leak, banner WATCH + chip amber, tank already draining',
    lSave.home.event && lSave.home.event.kind === 'leak' && l1.name.startsWith(LK) && l1.desc.length > 20 &&
    JSON.stringify(l1.btns.map((x) => x.id)) === JSON.stringify(['attend', 'shutoff', 'ignore_leak']) &&
    l1.banner.cls.includes('is-watch') && l1.banner.title === LK && l1.chipCls.includes('is-amber') && lTank0 < 620,
    JSON.stringify({ name: l1.name, btns: l1.btns.map((x) => x.id), tank: lTank0, banner: l1.banner.title, chip: l1.chip }));
  await b.shot('s16b-1440-leak-card');

  await b.click('[data-action="home-choice"][data-id="attend"]');
  await b.waitFor(`!!document.querySelector('[data-action="home-choice"][data-id="trace"]')`, 4000, 'locate choices');
  const lx = await info();
  check('attend → locate step: choices switch to trace / rush with the locate description',
    JSON.stringify(lx.btns.map((x) => x.id)) === JSON.stringify(['trace', 'rush']) && lx.name.includes(L('th', 'home.step.locate')),
    JSON.stringify({ name: lx.name, btns: lx.btns.map((x) => x.id) }));

  await b.click('[data-action="home-choice"][data-id="trace"]');
  await b.waitFor(`(() => { const el = document.querySelector('[data-b="dmBody"]'); return !!(el && el.querySelector('.dm-idle.home-working')); })()`, 4000, 'working card');
  const lw = await info();
  check('trace starts the 15-minute working phase: card shows the working state with countdown chip, no choice buttons, leak still draining',
    lw.working === true && lw.btns.length === 0 && lw.chip.includes(L('th', 'home.leak.workingChip').split('·')[0].trim()) && lw.chipCls.includes('is-pulse'),
    JSON.stringify({ chip: lw.chip, desc: lw.desc, working: lw.working }));
  await b.shot('s16b-1440-leak-working');

  // run the clock and click each next step as the card offers it
  await setSpeed(4);
  const clickWhen = async (id, label, ms = 9000) => {
    await b.waitFor(`!!document.querySelector('[data-action="home-choice"][data-id="${id}"]:not([disabled])')`, ms, label);
    await b.click(`[data-action="home-choice"][data-id="${id}"]`);
    await sleep(90);
  };
  await clickWhen('valve', 'isolate choices');
  await clickWhen('patch', 'patch choices');
  await clickWhen('test', 'test choices');
  await b.waitFor(`(() => { const el = document.querySelector('[data-b="dmBody"]'); return !!(el && el.querySelector('.dm-idle:not(.home-working)')) && !el.querySelector('[data-action="home-choice"]'); })()`, 9000, 'leak resolved card');
  await setSpeed(0);
  await sleep(220);
  const lSave2 = await getSave();
  const l2 = await info();
  const hL = await hist();
  const lLog = lSave2.home.log[0] || {};
  check('repair mini-flow completes: fixed after test, part used (2 → 1), +12 XP, stress −4, pump relay restored, log carries the tank loss',
    lSave2.home.event === null && lLog.choice === 'fixed' && lLog.timeout === false && lSave2.home.parts === 1 && lSave2.home.stats.fixed === 1 &&
    near(lSave2.operator.xp - lSave.operator.xp, 12, 1) && near(lSave2.operator.stress - lSave.operator.stress, -4, 3) &&
    lSave2.energy.relays.WATER_PUMP.on === true && lLog.effects.some((e) => e.k === 'parts' && e.v === -1) && lLog.effects.some((e) => e.k === 'xp' && e.v === 12) && lLog.effects.some((e) => e.k === 'stress' && e.v === -4) &&
    lLog.effects.some((e) => e.k === 'waterL' && e.v <= -3),
    JSON.stringify({ log: { choice: lLog.choice, fx: lLog.effects }, parts: lSave2.home.parts, xp: [lSave.operator.xp, lSave2.operator.xp], stress: [lSave.operator.stress, lSave2.operator.stress], pump: lSave2.energy.relays.WATER_PUMP.on, tank: [lTank0, lSave2.farm.water.tankL] }));
  check('leak audio: drip loop played while leaking, valve + wrench during the repair, repairDone on success; HOME_DONE alert + idle card after',
    hL.filter((x) => x === 'drip').length >= 3 && hL.includes('valve') && hL.includes('wrench') && hL.includes('repairDone') &&
    lSave2.alerts.some((a) => String(a.event_key).startsWith('HOME_DONE:') && a.titleKey === 'alert.home_done') && l2.idle === true,
    JSON.stringify({ hist: hL, top: lSave2.alerts[0] && lSave2.alerts[0].event_key }));
  await b.shot('s16b-1440-leak-done');

  // ── F. layout: 1440×900 and 1280×800 with a leak card on the patch step ────
  const layClock = dayOf(10) + 13 * 60;
  await withSave(injectLeak(layClock, 'patch'));
  for (const [w, hgt] of [[1440, 900], [1280, 800]]) {
    await b.viewport(w, hgt);
    await openTab('warroom');
    await sleep(380);
    const lay = await info();
    check(`${w}×${hgt}: WAR-ROOM with the leak card (patch / tape + disabled hint) has no page scroll, no card overflow, buttons stay inside the card`,
      lay.doc.sw <= lay.doc.cw + 1 && lay.doc.sh <= lay.doc.ch + 1 && lay.bodyOverflow === false && lay.inCard === true &&
      JSON.stringify(lay.btns.map((x) => x.id)) === JSON.stringify(['patch', 'tape']) && lay.btns.every((x) => !x.disabled) &&
      lay.banner.cls.includes('is-watch') && lay.banner.title === LK,
      JSON.stringify({ doc: lay.doc, bodyOverflow: lay.bodyOverflow, inCard: lay.inCard, btns: lay.btns.map((x) => x.id), banner: lay.banner.title }));
    if (w !== 1440) await b.shot('s16b-1280-leak-card');
  }
  await b.viewport(1440, 900);
  await sleep(200);

  // ── G. errors ───────────────────────────────────────────────────────────────
  const appErrors = b.errors.filter((e) => !/favicon\.ico/.test(String(e)));
  check('no console errors / uncaught exceptions during the whole S16b run', appErrors.length === 0, JSON.stringify(appErrors).slice(0, 500));
} finally {
  await b.close();
}

function kDropHas(al) {
  const p = al && al.titleParams ? al.titleParams : {};
  return Array.isArray(p.effects) && p.effects.length >= 2 && p.event === 'knock' && p.choice === 'open';
}

const failed = results.filter((r) => !r.ok);
console.log(`\nS16b QA: ${results.length - failed.length}/${results.length} passed`);
if (failed.length) {
  console.log('FAILED:');
  for (const f of failed) console.log(` - ${f.name}${f.detail ? ` — ${String(f.detail).slice(0, 450)}` : ''}`);
  process.exitCode = 1;
}
