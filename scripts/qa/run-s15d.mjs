// scripts/qa/run-s15d.mjs â€” S15d browser QA: opt-in Base Directives + crisis-choice effect summaries.
// Covers (through the real app at 1440Ã—900 unless noted):
//   - fresh run: COMMAND shows the directive card idle ("next offer Day 10"), nothing accepted/active
//   - no offer before Day 10 08:00; offer appears at Day 10 08:00 as the game clock runs (deterministic def)
//   - offer UI: NEW chip, TH name/goal, reward + penalty lines, ACCEPT / DECLINE buttons, countdown, screenshot
//   - ACCEPT click â†’ active contract with deadline + baseline, accepted alert in the feed, progress bar at 0%
//   - progress reads the real state (adding 2,000 kcal to a 5,000 kcal stockpile goal shows 40% + "+2,000 / 5,000 kcal")
//   - deadline completion at 1Ã— â†’ real reward paid (XP +120, fresh food +2,000), alert + toast + idle "last result"
//   - deadline failure at 1Ã— â†’ real penalty applied (dry stores âˆ’3,000, stress +8), alert + toast
//   - DECLINE click â†’ history 'declined', nothing else changes, idle shows the last result, next slot Day 13
//   - expiry after 24h â†’ silent (no directive alerts), history 'expired'
//   - after Day 20 the cadence tightens (Day 21 â†’ 23)
//   - EN labels (BASE DIRECTIVES / ACCEPT / DECLINE / Reward / Penalty)
//   - crisis choice: decision matrix stays real, clicking "forage" applies real numbers and the crisis log + alert
//     show "+3,600 kcal dry Â· stress +8 Â· Stamina âˆ’18 Â· Focus âˆ’4"; toast shows the effect line; screenshot
//   - crisis timeout fallback also records consequences
//   - reduce-motion: offer card still renders with no running animation
//   - COMMAND layout 1280 / 1920 / 1440 with an offer and with an active contract: no page scroll, card fits, feed still visible
// Usage: start `npm run dev` (or set QA_URL), then `node scripts/qa/run-s15d.mjs`. Screenshots â†’ .qa/s15d-*.png.
import { launch, sleep } from './cdp.mjs';
import { setLang, t } from '../../src/i18n.js';
import { DIRECTIVE_DEFS, directiveDefFor, getDirectiveDef } from '../../src/directives.js';

const BASE = (process.env.QA_URL || 'http://localhost:5173/') + '?incident=0&tutorial=0';
const SAVE_KEY = 'sovereign-origin-os.save.v1';
const results = [];
function check(name, cond, detail = '') {
  results.push({ name, ok: !!cond, detail });
  const text = detail ? String(detail).replace(/\s+/g, ' ') : '';
  console.log(`${cond ? 'ok  ' : 'FAIL'} ${name}${text ? ` â€” ${text.slice(0, 280)}` : ''}`);
}
const L = (lang, key, params) => { setLang(lang); return t(key, params); };
setLang('th');

const b = await launch({ port: 9364, profile: 'profile-s15d' });
try {
  const saveExpr = `(() => { try { return JSON.parse(localStorage.getItem(${JSON.stringify(SAVE_KEY)}) || 'null'); } catch { return null; } })()`;
  const getSave = () => b.eval(saveExpr);
  const hist = () => b.eval(`(window.OUTPOST_DEBUG ? window.OUTPOST_DEBUG.audio().history.map((h) => h.name) : [])`);

  const dirInfo = () => b.eval(`(() => {
    const card = document.querySelector('[data-b="dirCard"]');
    const body = document.querySelector('[data-b="dirBody"]');
    const chip = document.querySelector('[data-b="dirChip"]');
    const feed = document.querySelector('[data-b="feedBody"]');
    const know = document.querySelector('.know-card');
    const stage = document.querySelector('#stage');
    const de = document.documentElement;
    const accept = body ? body.querySelector('[data-action="directive-accept"]') : null;
    const decline = body ? body.querySelector('[data-action="directive-decline"]') : null;
    const bar = body ? body.querySelector('.dir-bar i') : null;
    const r = body ? body.getBoundingClientRect() : null;
    const cr = card ? card.getBoundingClientRect() : null;
    const fr = feed ? feed.getBoundingClientRect() : null;
    const kr = know ? know.getBoundingClientRect() : null;
    const sr = stage ? stage.getBoundingClientRect() : null;
    return {
      chip: chip ? chip.textContent.trim() : '', chipCls: chip ? chip.className : '',
      chipAnim: chip ? getComputedStyle(chip).animationName : '',
      name: body && body.querySelector('.dir-name') ? body.querySelector('.dir-name').textContent.trim() : '',
      goal: body && body.querySelector('.dir-goal') ? body.querySelector('.dir-goal').textContent.trim() : '',
      meta: body ? [...body.querySelectorAll('.dir-fx')].map((e) => e.textContent.replace(/\\s+/g, ' ').trim()) : [],
      time: body && body.querySelector('[data-b="dirTime"]') ? body.querySelector('[data-b="dirTime"]').textContent.trim() : '',
      prog: body && body.querySelector('.dir-prog') ? [...body.querySelector('.dir-prog').children].map((c) => c.textContent.trim()).join(' ') : '',
      idle: body && body.querySelector('.dir-idle') ? body.querySelector('.dir-idle').textContent.trim() : '',
      last: body && body.querySelector('.dir-last') ? body.querySelector('.dir-last').textContent.trim() : '',
      lastCls: body && body.querySelector('.dir-last') ? body.querySelector('.dir-last').className : '',
      barW: bar ? bar.style.width : null,
      barCls: body && body.querySelector('.dir-bar') ? body.querySelector('.dir-bar').className : '',
      hasAccept: !!accept, hasDecline: !!decline,
      acceptLabel: accept ? accept.textContent.trim() : '', declineLabel: decline ? decline.textContent.trim() : '',
      text: body ? body.innerText.replace(/\\s+/g, ' ').trim() : '',
      title: card && card.querySelector('.card-title') ? card.querySelector('.card-title').textContent.trim() : '',
      h: r ? Math.round(r.height) : 0, cardH: cr ? Math.round(cr.height) : 0,
      inCard: !!(r && cr && r.bottom <= cr.bottom + 1 && r.right <= cr.right + 1 && r.top >= cr.top - 1),
      inStage: !!(cr && sr && cr.bottom <= sr.bottom + 1 && cr.right <= sr.right + 1),
      feedH: fr ? Math.round(fr.height) : 0, knowBottom: kr ? Math.round(kr.bottom) : 0, stageBottom: sr ? Math.round(sr.bottom) : 0,
      doc: { sw: de.scrollWidth, sh: de.scrollHeight, cw: de.clientWidth, ch: de.clientHeight }, lang: de.dataset.lang,
    };
  })()`);

  const feedRows = () => b.eval(`[...document.querySelectorAll('.tab.is-active [data-b="feedList"] .alert-row')].map((el) => el.innerText.replace(/\\s+/g, ' ').trim())`);
  // Toasts are short-lived and the save lags ~10 s behind the sim, so record every toast
  // with a MutationObserver and assert from the union of seen + currently visible toasts.
  const armToastLog = () => b.eval(`(() => { if (window.__toastLog) return true; window.__toastLog = []; new MutationObserver(() => { for (const el of document.querySelectorAll('.toast')) { const txt = el.innerText.replace(/\\s+/g, ' ').trim(); if (txt && !window.__toastLog.includes(txt)) window.__toastLog.push(txt); } }).observe(document.body, { childList: true, subtree: true, characterData: true }); return true; })()`);
  const toastText = () => b.eval(`(() => { const cur = [...document.querySelectorAll('.toast')].map((el) => el.innerText.replace(/\\s+/g, ' ').trim()); return [...new Set([...(window.__toastLog || []), ...cur])].join(' || '); })()`);

  async function unlockAudio() {
    await b.key('Shift', 'ShiftLeft');
    await sleep(160);
  }
  async function openTab(tab) {
    await b.click(`[data-action="set-tab"][data-tab="${tab}"]`);
    await b.waitFor(`!!document.querySelector('#stage .tab.is-active[data-tab="${tab}"]')`, 5000, `tab ${tab}`);
    await sleep(280);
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
    await sleep(140);
    return next;
  }
  async function setLangUi(lang) {
    await b.click(`[data-action="set-lang"][data-lang="${lang}"]`);
    await b.waitFor(`document.documentElement.dataset.lang === ${JSON.stringify(lang)}`, 5000, `lang ${lang}`);
    await sleep(300);
  }

  const dayClock = (day, min = 0) => (day - 1) * 1440 + min;
  const mkOffer = (s, day, defId, offeredClock, ttl = 1440) => ({
    id: `dir:${day}:${defId}`,
    defId,
    offeredDay: day,
    offeredClock,
    expiresClock: offeredClock + ttl,
    deadlineDay: day + getDirectiveDef(defId).days,
  });
  /** Reset to a quiet COMMAND-friendly save: frozen clock (unless speed set), SUNNY, no crisis, clean directives. */
  const atClock = (clock, extra = {}, speed = 0) => (s) => {
    s.clockMin = clock;
    s.settings.speed = speed;
    s.settings.lang = 'th';
    s.settings.reduceMotion = false;
    s.weather.current = 'SUNNY';
    s.operator.stress = 20;
    if (s.crisis) { s.crisis.active = null; s.crisis.queue = []; s.crisis.log = []; }
    s.energy.inverter.blackout = false;
    s.directives = { active: null, offer: null, history: [], nextOfferDay: 10, completed: 0, failed: 0, declined: 0, expired: 0 };
    return Object.assign(s, extra);
  };
  const saved = () => getSave();

  // â”€â”€ A. boot â†’ COMMAND: fresh run is idle with nothing accepted â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  await b.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
  await b.viewport(1440, 900);
  await b.goto(BASE);
  await b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 15000, 'boot');
  await sleep(300);
  await unlockAudio();
  await armToastLog();
  await b.click('[data-action="set-speed"][data-speed="0"]');
  await b.waitFor(saveExpr + ' !== null', 5000, 'first save');
  await sleep(200);
  const base = JSON.parse(JSON.stringify(await getSave()));
  const ws = base.meta.worldSeed;
  check('fresh save carries an idle directives state (offer null, active null, next offer Day 10)',
    base.directives && base.directives.offer === null && base.directives.active === null && base.directives.nextOfferDay === 10 && base.directives.history.length === 0,
    JSON.stringify(base.directives));
  await openTab('command');
  const idleI = await dirInfo();
  check('COMMAND (Day 1): BASE DIRECTIVES card is idle â€” TH title, IDLE chip, "next offer Day 10", no accept/decline buttons, content inside the card',
    idleI.title === L('th', 'directive.title') && idleI.chip === L('th', 'directive.chip.idle') && idleI.idle === L('th', 'directive.idle', { day: 10 }) && idleI.hasAccept === false && idleI.inCard === true && idleI.inStage === true && idleI.feedH > 120,
    JSON.stringify({ title: idleI.title, chip: idleI.chip, idle: idleI.idle, cardH: idleI.cardH, feedH: idleI.feedH }));
  await b.shot('s15d-1440-command-idle-th');

  // â”€â”€ B. no offer before Day 10 08:00 â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  await withSave(atClock(dayClock(10, 7 * 60 + 59)));
  await openTab('command');
  const preI = await dirInfo();
  const preS = await saved();
  check('Day 10 07:59 (speed 0): still no offer and no buttons â€” the card is idle waiting for Day 10',
    preS.directives.offer === null && preI.chip === L('th', 'directive.chip.idle') && preI.hasAccept === false && preI.idle.includes('10'),
    JSON.stringify({ offer: preS.directives.offer, chip: preI.chip, idle: preI.idle }));

  // â”€â”€ C. offer appears at Day 10 08:00 while the real clock runs (1Ã—) â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const offerAtDay10 = directiveDefFor(ws, 10, null);
  await withSave(atClock(dayClock(10, 7 * 60 + 59), {}, 1));
  await openTab('command');
  await b.waitFor(`(() => { const s = JSON.parse(localStorage.getItem(${JSON.stringify(SAVE_KEY)}) || 'null'); return !!(s && s.directives && s.directives.offer); })()`, 16000, 'offer at Day 10 08:00');
  await b.click('[data-action="set-speed"][data-speed="0"]');
  await sleep(320);
  const offS = await saved();
  const offI = await dirInfo();
  const offDef = getDirectiveDef(offS.directives.offer.defId);
  const offGoal = L('th', `directive.${offDef.id}.goal`, { target: offDef.goal.kind === 'food_delta' ? offDef.goal.target.toLocaleString('en-US') : offDef.goal.target, days: offDef.days });
  check('Day 10 08:00 (1Ã— clock): offer created for the deterministic contract, NEW chip + TH name + goal + Reward/Penalty lines + ACCEPT/DECLINE labels, countdown ticking',
    offS.directives.offer.defId === offerAtDay10.id && offS.directives.offer.offeredDay === 10 && offS.directives.offer.id === `dir:10:${offerAtDay10.id}` && offS.directives.nextOfferDay === 13 &&
      offI.chip === L('th', 'directive.chip.offer') && /is-amber/.test(offI.chipCls) && offI.name === L('th', `directive.${offDef.id}.name`) && offI.goal === offGoal &&
      offI.meta.length === 2 && offI.meta[0].includes(L('th', 'directive.reward')) && offI.meta[1].includes(L('th', 'directive.penalty')) &&
      offI.hasAccept && offI.hasDecline && offI.acceptLabel === L('th', 'directive.accept') && offI.declineLabel === L('th', 'directive.decline') &&
      /\d+/.test(offI.time) && offI.inCard === true && offI.feedH > 100,
    JSON.stringify({ offer: offS.directives.offer, expectDef: offerAtDay10.id, chip: offI.chip, name: offI.name, goal: offI.goal, meta: offI.meta, time: offI.time, cardH: offI.cardH, feedH: offI.feedH }));
  await b.shot('s15d-1440-command-offer-th');
  // Reward/penalty lines actually list numbers (e.g. "+120 XP", "âˆ’2,500 kcal").
  check('offer reward and penalty lines show real numbers from the contract definition',
    /[+âˆ’]\d/.test(offI.meta[0]) && /[+âˆ’]\d/.test(offI.meta[1]),
    JSON.stringify(offI.meta));

  // â”€â”€ D. ACCEPT click â†’ active contract + alert in the feed â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const offerId = offS.directives.offer.id;
  await b.click('[data-action="directive-accept"]');
  await b.waitFor(`(() => { const s = JSON.parse(localStorage.getItem(${JSON.stringify(SAVE_KEY)}) || 'null'); return !!(s && s.directives && s.directives.active); })()`, 5000, 'active after accept');
  await sleep(360);
  const accS = await saved();
  const accI = await dirInfo();
  const accRows = await feedRows();
  const accActive = accS.directives.active;
  const accDueDay = accActive.offeredDay + offDef.days;
  check('ACCEPT click â†’ active contract with deadline = accepted + N days, baseline captured, offer cleared, accepted alert in the feed with the TH name and due day',
    accActive && accActive.id === offerId && accActive.defId === offDef.id && accActive.deadlineClock === accActive.acceptedClock + offDef.days * 1440 &&
      accActive.baseline && Number.isFinite(accActive.baseline.foodTotal) && accS.directives.offer === null &&
      accRows.some((r) => r.includes(L('th', `directive.${offDef.id}.name`)) && r.includes(String(accDueDay))),
    JSON.stringify({ active: accActive, dueDay: accDueDay, rows: accRows.slice(0, 2) }));
  check('ACTIVE UI: ACTIVE chip, TH name, progress bar + progress text, remaining time, Reward/Penalty lines, no offer buttons, inside the card',
    accI.chip === L('th', 'directive.chip.active') && /is-(emerald|crimson)/.test(accI.chipCls) && accI.name === L('th', `directive.${offDef.id}.name`) &&
      accI.hasAccept === false && accI.hasDecline === false && accI.barW !== null && /%/.test(accI.prog) && accI.time.includes('Day') === false && /\d/.test(accI.time) &&
      accI.meta.length === 2 && accI.inCard === true,
    JSON.stringify({ chip: accI.chip, name: accI.name, barW: accI.barW, prog: accI.prog, time: accI.time, meta: accI.meta }));
  await b.shot('s15d-1440-command-active-th');

  // â”€â”€ E. progress reflects real state â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  // Stockpile contract: baseline = current âˆ’ 2,000 kcal â†’ 40% of the 5,000 kcal goal.
  await withSave((s) => {
    const day = 12;
    const clock = dayClock(day, 9 * 60);
    atClock(clock)(s);
    const total = Math.round(s.food.kcalDry + s.food.kcalFresh);
    s.directives.active = {
      id: 'dir:10:stockpile', defId: 'stockpile', offeredDay: 10, acceptedClock: clock - 2 * 1440,
      deadlineClock: clock + 2 * 1440,
      baseline: { foodTotal: total - 2000, blackouts: s.stats.blackouts || 0, cyberBreaches: s.stats.cyberBreaches || 0, drills: s.stats.drills || 0, acceptedClock: clock - 2 * 1440 },
    };
    s.directives.nextOfferDay = 99;
    return s;
  });
  await openTab('command');
  const progI = await dirInfo();
  check('progress is bound to the real food stock: +2,000 of a +5,000 kcal stockpile goal shows 40% bar and "+2,000 / 5,000 kcal" text',
    progI.barW === '40%' && progI.prog === `+2,000 / 5,000 kcal 40%` && progI.chip === L('th', 'directive.chip.active') && /is-emerald/.test(progI.chipCls),
    JSON.stringify({ barW: progI.barW, prog: progI.prog, chip: progI.chip }));
  // A breached "zero blackouts" contract turns the bar + chip crimson with a breach counter.
  await withSave((s) => {
    const clock = dayClock(12, 9 * 60);
    atClock(clock)(s);
    s.stats.blackouts = 3;
    s.directives.active = {
      id: 'dir:10:blackout_free', defId: 'blackout_free', offeredDay: 10, acceptedClock: clock - 1440, deadlineClock: clock + 3 * 1440,
      baseline: { foodTotal: 0, blackouts: 2, cyberBreaches: 0, drills: 0, acceptedClock: clock - 1440 },
    };
    s.directives.nextOfferDay = 99;
    return s;
  });
  await openTab('command');
  const brI = await dirInfo();
  check('breached zero-blackout contract: crimson chip, 0% bar, "Breached: 1 time(s)" progress text',
    /is-crimson/.test(brI.chipCls) && brI.barW === '0%' && brI.barCls.includes('is-bad') && brI.prog.includes(L('th', 'directive.prog.breached', { cur: 1 })),
    JSON.stringify({ chip: brI.chip, chipCls: brI.chipCls, barW: brI.barW, prog: brI.prog }));

  // â”€â”€ F. deadline completion at 1Ã— â†’ real reward paid â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  let fExpectedBase = 0; // fresh stock right after the save grew by the +6,000 kcal head start
  await withSave((s) => {
    const clock = dayClock(12, 9 * 60);
    atClock(clock, {}, 1)(s);
    const fresh0 = s.food.kcalFresh;
    void fresh0;
    s.food.kcalFresh = fresh0 + 6000; // goal met (stores grew +6,000 â‰¥ +5,000)
    fExpectedBase = s.food.kcalFresh;
    s.operator.xp = 500;
    s.operator.level = 5;
    const baseFresh = s.food.kcalFresh;
    s.directives.active = {
      id: 'dir:10:stockpile', defId: 'stockpile', offeredDay: 10, acceptedClock: clock - 4 * 1440 + 1,
      deadlineClock: clock + 1,
      baseline: { foodTotal: Math.round(s.food.kcalDry + baseFresh) - 6000, blackouts: s.stats.blackouts || 0, cyberBreaches: 0, drills: 0, acceptedClock: clock - 4 * 1440 + 1 },
    };
    s.directives.nextOfferDay = 99;
    return s;
  }, 1);
  await openTab('command');
  await armToastLog();
  // Autosave flushes at most every ~10 s, so at 1× give the wait 16 s before concluding failure.
  await b.waitFor(`(() => { const s = JSON.parse(localStorage.getItem(${JSON.stringify(SAVE_KEY)}) || 'null'); return !!(s && s.directives && s.directives.active === null && s.directives.completed === 1); })()`, 16000, 'contract completed at deadline');
  await b.click('[data-action="set-speed"][data-speed="0"]');
  await sleep(380);
  const doneS = await saved();
  const doneI = await dirInfo();
  const doneRows = await feedRows();
  const doneToast = await toastText();
  const doneHist = doneS.directives.history[0];
  const stockDef = getDirectiveDef('stockpile');
  check('deadline completion (1Ã— clock): real reward paid â€” XP +120 (500 â†’ 620), fresh food +2,000, history gains recorded, completed = 1',
    doneS.operator.xp === 500 + stockDef.reward.xp && doneS.food.kcalFresh >= fExpectedBase + stockDef.reward.kcalFresh - 400 && doneS.food.kcalFresh <= fExpectedBase + stockDef.reward.kcalFresh + 400 &&
      doneS.directives.completed === 1 && doneHist.result === 'completed' && doneHist.gains.some((e) => e.k === 'xp' && e.v === 120) && doneHist.gains.some((e) => e.k === 'kcalFresh' && e.v === stockDef.reward.kcalFresh) && doneS.directives.active === null,
    JSON.stringify({ xp: doneS.operator.xp, fresh: doneS.food.kcalFresh, expectedBase: fExpectedBase, completed: doneS.directives.completed, hist: doneHist }));
  check('completion is visible everywhere: feed alert with "+120 XP", toast, and the idle card shows "Last result: â€¦ â€” COMPLETED"',
    doneRows.some((r) => r.includes(L('th', 'directive.stockpile.name')) && r.includes('+120 XP')) && doneToast.includes('+120 XP') &&
      doneI.chip === L('th', 'directive.chip.idle') && doneI.last === L('th', 'directive.lastResult', { name: L('th', 'directive.stockpile.name'), result: L('th', 'directive.result.completed') }) && /is-good/.test(doneI.lastCls),
    JSON.stringify({ row: doneRows[0], toast: doneToast, idle: doneI.idle, last: doneI.last, lastCls: doneI.lastCls }));
  await b.shot('s15d-1440-command-completed-th');

  // â”€â”€ G. deadline failure at 1Ã— â†’ real penalty applied â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  let failDryBefore = 0;
  await withSave((s) => {
    const clock = dayClock(12, 9 * 60);
    atClock(clock, {}, 1)(s);
    s.food.kcalDry = 9000;
    s.stats.blackouts = 5; // one blackout after acceptance (baseline 4) → breached → fails at the deadline
    failDryBefore = s.food.kcalDry;
    s.directives.active = {
      id: 'dir:10:blackout_free', defId: 'blackout_free', offeredDay: 10, acceptedClock: clock - 4 * 1440 + 1,
      deadlineClock: clock + 1,
      baseline: { foodTotal: 0, blackouts: 4, cyberBreaches: 0, drills: 0, acceptedClock: clock - 4 * 1440 + 1 },
    };
    s.directives.nextOfferDay = 99;
    return s;
  }, 1);
  await openTab('command');
  await armToastLog();
  await b.waitFor(`(() => { const s = JSON.parse(localStorage.getItem(${JSON.stringify(SAVE_KEY)}) || 'null'); return !!(s && s.directives && s.directives.active === null && s.directives.failed === 1); })()`, 16000, 'contract failed at deadline');
  await b.click('[data-action="set-speed"][data-speed="0"]');
  await sleep(380);
  const failS = await saved();
  const failI = await dirInfo();
  const failRows = await feedRows();
  const failToast = await toastText();
  const failHist = failS.directives.history[0];
  const boDef = getDirectiveDef('blackout_free');
  const dryPenalty = boDef.penalty.kcalDry;
  check('deadline failure (1Ã— clock): real penalty paid â€” dry stores âˆ’3,000, stress +8, history losses signed, failed = 1',
    failS.food.kcalDry <= failDryBefore - dryPenalty && failS.food.kcalDry >= failDryBefore - dryPenalty - 400 &&
      Math.abs(failS.operator.stress - 28) <= 8 && failS.directives.failed === 1 && failHist.result === 'failed' &&
      failHist.losses.some((e) => e.k === 'kcalDry' && e.v === -dryPenalty) && failHist.losses.some((e) => e.k === 'stress' && e.v === boDef.penalty.stress),
    JSON.stringify({ dry: failS.food.kcalDry, stress: failS.operator.stress, failed: failS.directives.failed, losses: failHist.losses }));
  check('failure is visible everywhere: feed alert + toast show "âˆ’3,000 kcal" and the idle card shows "Last result: â€¦ â€” FAILED" in crimson',
    failRows.some((r) => r.includes(L('th', 'directive.blackout_free.name')) && r.includes('\u22123,000')) && failToast.includes('\u22123,000') &&
      failI.last === L('th', 'directive.lastResult', { name: L('th', 'directive.blackout_free.name'), result: L('th', 'directive.result.failed') }) && /is-bad/.test(failI.lastCls),
    JSON.stringify({ row: failRows[0], toast: failToast, last: failI.last }));
  await b.shot('s15d-1440-command-failed-th');

  // â”€â”€ H. DECLINE click â†’ nothing changes except the directive bookkeeping â”€â”€â”€â”€â”€
  await withSave((s) => {
    const clock = dayClock(10, 9 * 60);
    atClock(clock)(s);
    s.directives.offer = mkOffer(s, 10, 'steady_hands', clock - 60);
    s.directives.nextOfferDay = 13;
    return s;
  });
  await openTab('command');
  const decBefore = await saved();
  await b.click('[data-action="directive-decline"]');
  await b.waitFor(`(() => { const s = JSON.parse(localStorage.getItem(${JSON.stringify(SAVE_KEY)}) || 'null'); return !!(s && s.directives && s.directives.offer === null && s.directives.declined === 1); })()`, 5000, 'declined');
  await sleep(300);
  const decS = await saved();
  const decI = await dirInfo();
  check('DECLINE click â†’ offer cleared, declined = 1, history "declined", food/operator unchanged, idle card shows "Last result: â€¦ â€” DECLINED" and next offer Day 13',
    decS.directives.declined === 1 && decS.directives.history[0].result === 'declined' &&
      decS.food.kcalDry === decBefore.food.kcalDry && decS.food.kcalFresh === decBefore.food.kcalFresh && decS.operator.xp === decBefore.operator.xp && decS.operator.stress === decBefore.operator.stress &&
      decS.directives.nextOfferDay === 13 && decI.idle === L('th', 'directive.idle', { day: 13 }) &&
      decI.last === L('th', 'directive.lastResult', { name: L('th', 'directive.steady_hands.name'), result: L('th', 'directive.result.declined') }),
    JSON.stringify({ declined: decS.directives.declined, hist: decS.directives.history[0], idle: decI.idle, last: decI.last }));

  // â”€â”€ I. expiry after TTL is silent â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  await withSave((s) => {
    const clock = dayClock(10, 9 * 60);
    atClock(clock, {}, 1)(s);
    s.directives.offer = mkOffer(s, 10, 'field_drill', clock - 1439, 1440); // expires in 1 game-minute
    s.directives.nextOfferDay = 13;
    // Earlier sections paid completed/failed alerts; drop them so this run can prove expiry adds none.
    s.alerts = (s.alerts || []).filter((a) => !String(a.titleKey || '').startsWith('alert.directive_'));
    return s;
  }, 1);
  await openTab('command');
  await b.waitFor(`(() => { const s = JSON.parse(localStorage.getItem(${JSON.stringify(SAVE_KEY)}) || 'null'); return !!(s && s.directives && s.directives.offer === null && s.directives.expired === 1); })()`, 16000, 'offer expired');
  await b.click('[data-action="set-speed"][data-speed="0"]');
  await sleep(320);
  const expS = await saved();
  check('unanswered offer expires after 24h: expired = 1, history "expired", NO directive alert pushed, next slot still Day 13',
    expS.directives.expired === 1 && expS.directives.history[0].result === 'expired' && expS.directives.nextOfferDay === 13 &&
      !expS.alerts.some((a) => String(a.titleKey || '').startsWith('alert.directive_')),
    JSON.stringify({ expired: expS.directives.expired, next: expS.directives.nextOfferDay, alerts: expS.alerts.filter((a) => String(a.titleKey || '').startsWith('alert.directive_')).length }));

  // â”€â”€ J. cadence after Day 20: next offer Day 21 08:00 â†’ next slot Day 23 â”€â”€â”€â”€â”€â”€
  await withSave((s) => {
    const clock = dayClock(21, 7 * 60 + 59);
    atClock(clock, {}, 1)(s);
    s.directives.nextOfferDay = 21;
    return s;
  }, 1);
  await openTab('command');
  await b.waitFor(`(() => { const s = JSON.parse(localStorage.getItem(${JSON.stringify(SAVE_KEY)}) || 'null'); return !!(s && s.directives && s.directives.offer); })()`, 16000, 'offer at Day 21 08:00');
  await b.click('[data-action="set-speed"][data-speed="0"]');
  await sleep(320);
  const d21S = await saved();
  check('after Day 20 the cadence is every 2 days: offer appears at Day 21 08:00 (id dir:21:*), next offer scheduled Day 23',
    d21S.directives.offer && d21S.directives.offer.offeredDay === 21 && d21S.directives.offer.id.startsWith('dir:21:') && d21S.directives.nextOfferDay === 23,
    JSON.stringify({ offer: d21S.directives.offer, next: d21S.directives.nextOfferDay }));

  // â”€â”€ K. EN labels â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  await withSave((s) => {
    const clock = dayClock(12, 9 * 60);
    atClock(clock)(s); // frozen clock: the offer countdown must read exactly 1320 min for the EN check
    s.directives.offer = mkOffer(s, 12, 'cyber_shield', clock - 120);
    s.directives.nextOfferDay = 13;
    return s;
  });
  await openTab('command');
  await setLangUi('en');
  const enI = await dirInfo();
  const enDef = getDirectiveDef('cyber_shield');
  check('EN: title BASE DIRECTIVES, NEW chip, English contract name + goal, Reward / Penalty labels, ACCEPT / DECLINE buttons',
    enI.title === L('en', 'directive.title') && enI.chip === L('en', 'directive.chip.offer') && enI.name === L('en', 'directive.cyber_shield.name') &&
      enI.goal === L('en', 'directive.cyber_shield.goal', { target: enDef.goal.target, days: enDef.days }) &&
      enI.meta[0].startsWith(L('en', 'directive.reward')) && enI.meta[1].startsWith(L('en', 'directive.penalty')) &&
      enI.acceptLabel === 'ACCEPT' && enI.declineLabel === 'DECLINE' && enI.time === L('en', 'directive.offerLeft', { m: 1320 }) && enI.inCard === true,
    JSON.stringify({ title: enI.title, chip: enI.chip, name: enI.name, goal: enI.goal, meta: enI.meta, time: enI.time, accept: enI.acceptLabel, decline: enI.declineLabel }));
  await b.shot('s15d-1440-command-offer-en');
  await setLangUi('th');

  // â”€â”€ L. crisis choice consequences: real numbers in log + alert + toast â”€â”€â”€â”€â”€â”€
  const crisisClock = dayClock(30, 10 * 60);
  await withSave((s) => {
    atClock(crisisClock)(s);
    s.operator.stamina = 80;
    s.operator.stress = 20;
    s.operator.focus = 60;
    s.food.kcalDry = 5000;
    s.crisis.log = [];
    s.crisis.active = {
      id: 'supply_freeze', startedClock: crisisClock, deadlineClock: crisisClock + 120,
      defaultChoice: 'forage', severity: 'warn', meta: {},
    };
    return s;
  });
  await openTab('warroom');
  await armToastLog();
  const crisisBtn = await b.eval(`(() => { const el = document.querySelector('[data-action="crisis-choice"][data-id="forage"]'); return el ? el.textContent.replace(/\\s+/g, ' ').trim() : ''; })()`);
  await b.click('[data-action="crisis-choice"][data-id="forage"]');
  await b.waitFor(`(() => { const s = JSON.parse(localStorage.getItem(${JSON.stringify(SAVE_KEY)}) || 'null'); return !!(s && s.crisis && s.crisis.active === null && s.crisis.log && s.crisis.log.length === 1); })()`, 5000, 'crisis resolved');
  await sleep(420);
  const crS = await saved();
  const crLog = await b.eval(`(() => { const el = document.querySelector('[data-b="crisisLog"] .log-row'); return el ? el.innerText.replace(/\\s+/g, ' ').trim() : ''; })()`);
  const crToast = await toastText();
  const crEntry = crS.crisis.log[0];
  const crByK = Object.fromEntries((crEntry.effects || []).filter((e) => e.k).map((e) => [e.k, e.v]));
  check('crisis choice "forage" applies and records real numbers: +3,600 dry kcal, âˆ’18 stamina, +8 stress, âˆ’4 focus on the state, log entry and alert',
    crisisClock === crEntry.resolvedClock && crByK.kcalDry === 3600 && crByK.stamina === -18 && crByK.stress === 8 && crByK.focus === -4 &&
      crS.food.kcalDry === 5000 + 3600 && crS.operator.stamina === 62 && crS.operator.stress === 28 && Math.round(crS.operator.focus) === 56 &&
      crS.alerts.some((a) => a.titleKey === 'alert.crisis_resolved' && Array.isArray(a.titleParams.effects) && a.titleParams.effects.length === 4),
    JSON.stringify({ btn: crisisBtn, effects: crEntry.effects, dry: crS.food.kcalDry, stamina: crS.operator.stamina, stress: crS.operator.stress, focus: crS.operator.focus }));
  check('crisis consequences are visible immediately: WAR-ROOM log row shows the effect numbers, the alert text carries them and a toast pops the effects',
    crLog.includes('+3,600') && crLog.includes('\u221218') && crLog.includes('+8') && crToast.includes('+3,600') && crToast.includes('\u221218'),
    JSON.stringify({ log: crLog, toast: crToast }));
  await b.shot('s15d-1440-crisis-effects-th');

  // â”€â”€ M. crisis timeout fallback also records consequences â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  await withSave((s) => {
    const clock = dayClock(31, 10 * 60);
    atClock(clock, {}, 1)(s);
    s.operator.stamina = 80;
    s.operator.stress = 20;
    s.operator.focus = 60;
    s.food.kcalDry = 5000;
    s.crisis.log = [];
    s.crisis.active = {
      id: 'supply_freeze', startedClock: clock, deadlineClock: clock + 1,
      defaultChoice: 'forage', severity: 'warn', meta: {},
    };
    return s;
  }, 1);
  await openTab('warroom');
  await b.waitFor(`(() => { const s = JSON.parse(localStorage.getItem(${JSON.stringify(SAVE_KEY)}) || 'null'); return !!(s && s.crisis && s.crisis.active === null && s.crisis.log && s.crisis.log.length === 1); })()`, 16000, 'crisis timed out');
  await b.click('[data-action="set-speed"][data-speed="0"]');
  await sleep(320);
  const toS = await saved();
  const toEntry = toS.crisis.log[0];
  const toAlert = toS.alerts.find((a) => a.titleKey === 'alert.crisis_timeout');
  check('crisis timeout: fallback choice is applied, log entry flagged timeout with the same effect list, timeout alert carries the effects',
    toEntry.timeout === true && toEntry.choice === 'forage' && Array.isArray(toEntry.effects) && toEntry.effects.some((e) => e.k === 'kcalDry' && e.v === 3600) &&
      toAlert && Array.isArray(toAlert.titleParams.effects) && toAlert.titleParams.effects.length === toEntry.effects.length,
    JSON.stringify({ entry: toEntry, alert: toAlert && toAlert.titleParams }));

  // â”€â”€ N. reduce motion: offer still renders, no animation runs on the card â”€â”€â”€â”€
  await withSave((s) => {
    const clock = dayClock(12, 9 * 60);
    atClock(clock)(s);
    s.settings.reduceMotion = true;
    s.directives.offer = mkOffer(s, 12, 'field_drill', clock - 30);
    s.directives.nextOfferDay = 13;
    return s;
  });
  await openTab('command');
  const rmI = await dirInfo();
  check('REDUCE MOTION: offer card renders normally (name, goal, accept/decline) with no running animation on its chip, no page scroll',
    rmI.chipAnim === 'none' && rmI.hasAccept && rmI.hasDecline && rmI.name === L('th', 'directive.field_drill.name') && rmI.doc.sw <= rmI.doc.cw + 1 && rmI.doc.sh <= rmI.doc.ch + 1,
    JSON.stringify({ chipAnim: rmI.chipAnim, name: rmI.name, doc: rmI.doc }));

  // â”€â”€ O. layout loop: 1280 / 1920 / 1440 with an offer and with an active contract â”€â”€
  for (const [w, hgt] of [[1280, 800], [1920, 1080], [1440, 900]]) {
    await withSave((s) => {
      const clock = dayClock(12, 9 * 60);
      atClock(clock)(s);
      s.directives.offer = mkOffer(s, 12, 'cyber_shield', clock - 30);
      s.directives.nextOfferDay = 13;
      return s;
    });
    await b.viewport(w, hgt);
    await openTab('command');
    await sleep(420);
    const lay = await dirInfo();
    check(`${w}Ã—${hgt} COMMAND with an offer: no page scroll, directive card inside the stage above the field manual, content inside the card, feed still visible`,
      lay.doc.sw <= lay.doc.cw + 1 && lay.doc.sh <= lay.doc.ch + 1 && lay.inStage === true && lay.inCard === true && lay.knowBottom <= lay.stageBottom + 1 &&
        lay.feedH >= 90 && lay.hasAccept && lay.hasDecline && lay.meta.length === 2 && lay.name === L('th', 'directive.cyber_shield.name'),
      JSON.stringify({ doc: lay.doc, cardH: lay.cardH, feedH: lay.feedH, knowBottom: lay.knowBottom, stageBottom: lay.stageBottom }));
    if (w !== 1440) await b.shot(`s15d-${w}-command-offer`);
  }
  for (const [w, hgt] of [[1280, 800], [1920, 1080]]) {
    await withSave((s) => {
      const clock = dayClock(12, 9 * 60);
      atClock(clock)(s); // frozen clock for a stable layout shot
      s.directives.active = {
        id: 'dir:10:stockpile', defId: 'stockpile', offeredDay: 10, acceptedClock: clock - 2 * 1440, deadlineClock: clock + 2 * 1440,
        baseline: { foodTotal: Math.round(s.food.kcalDry + s.food.kcalFresh) - 3000, blackouts: 0, cyberBreaches: 0, drills: 0, acceptedClock: clock - 2 * 1440 },
      };
      s.directives.nextOfferDay = 99;
      return s;
    });
    await b.viewport(w, hgt);
    await openTab('command');
    await sleep(420);
    const lay = await dirInfo();
    check(`${w}Ã—${hgt} COMMAND with an active contract: no page scroll, progress bar 60%, card inside the stage, feed still visible`,
      lay.doc.sw <= lay.doc.cw + 1 && lay.doc.sh <= lay.doc.ch + 1 && lay.barW === '60%' && lay.inStage === true && lay.inCard === true &&
        lay.feedH >= 90 && lay.hasAccept === false && lay.knowBottom <= lay.stageBottom + 1,
      JSON.stringify({ doc: lay.doc, barW: lay.barW, prog: lay.prog, cardH: lay.cardH, feedH: lay.feedH }));
    await b.shot(`s15d-${w}-command-active`);
  }
  await b.viewport(1440, 900);
  await sleep(200);

  // â”€â”€ P. errors â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const appErrors = b.errors.filter((e) => !/favicon\.ico/.test(String(e)));
  check('no console errors / uncaught exceptions during the whole S15d run', appErrors.length === 0, JSON.stringify(appErrors).slice(0, 500));
} finally {
  await b.close();
}

const failed = results.filter((r) => !r.ok);
console.log(`\nS15d QA: ${results.length - failed.length}/${results.length} passed`);
if (failed.length) {
  console.log('FAILED:');
  for (const f of failed) console.log(` - ${f.name}${f.detail ? ` â€” ${String(f.detail).slice(0, 400)}` : ''}`);
  process.exitCode = 1;
}
