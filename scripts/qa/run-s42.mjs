// scripts/qa/run-s42.mjs — S42 browser QA (1440×900 + 1280×800, real app).
//   1) Directive offer toast names the contract + numeric reward + penalty (Day 10 08:00).
//   2) COMMAND directive card shows the next milestone line, unclipped, at 1440×900 and 1280×800.
//   3) backup_corrupt decision popup: 3 choices, no rollback; WIPE resolves, revokes Verified,
//      restores the container and loses dry food.
//   4) Day 20 milestone: success pays XP + dry food and shows the milestone toast.
// Usage: npm run dev (or QA_URL), then `npm run qa:s42`. Screenshots → .qa/s42-*.png.
import { launch, sleep } from './cdp.mjs';
import { loadSeed } from '../../src/seed.js';
import { hydrateState } from '../../src/state.js';
import { startCrisis } from '../../src/events.js';

const ROOT = process.env.QA_URL || 'http://localhost:5173/';
const SAVE = 'sovereign-origin-os.save.v1';
const results = [];
function check(name, cond, detail = '') {
  results.push({ name, ok: !!cond });
  console.log(`${cond ? 'ok  ' : 'FAIL'} ${name}${detail ? ` — ${String(detail).replace(/\s+/g, ' ').slice(0, 320)}` : ''}`);
}

const seed = await loadSeed();
const b = await launch({ port: 9396, profile: 'profile-s42' });
const out = {};
try {
  await b.viewport(1440, 900);
  const boot = () => b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 15000, 'boot');
  const save = () => b.eval(`(() => { try { return JSON.parse(localStorage.getItem(${JSON.stringify(SAVE)}) || 'null'); } catch { return null; } })()`);
  const toasts = () => b.eval(`[...document.querySelectorAll('#toast-root .toast')].map(e => ({ t: (e.querySelector('.toast-text') || e).textContent, c: (e.querySelector('.toast-count') || {}).textContent || '' }))`);
  const pause = async () => { await b.click('[data-action="set-speed"][data-speed="0"]'); await sleep(120); };
  const play = async () => { await b.click('[data-action="set-speed"][data-speed="1"]'); await sleep(120); };
  const dayClock = (day, minOfDay = 0) => (day - 1) * 1440 + minOfDay;
  // S37 keeps only 2 toasts; archive toasts can evict a transient one, so record every toast text that appears.
  const armToasts = () => b.eval(`(() => {
    window.__s42Toasts = [];
    const root = document.getElementById('toast-root');
    if (!root) return false;
    const grab = () => {
      for (const el of root.querySelectorAll('.toast')) {
        const tx = (el.dataset.text || el.textContent || '').trim();
        if (tx && !window.__s42Toasts.includes(tx)) window.__s42Toasts.push(tx);
      }
    };
    window.__s42Obs = new MutationObserver(grab);
    window.__s42Obs.observe(root, { childList: true, subtree: true, characterData: true });
    grab();
    return true;
  })()`);
  const seenToasts = () => b.eval('window.__s42Toasts || []');
  const settleToasts = () => sleep(6800); // let boot/archive toasts (6 s) expire before the test fires its own

  // ── fresh run so a save exists ──
  await b.goto(ROOT + 'manifest.webmanifest');
  await b.eval('localStorage.clear()');
  await b.goto(ROOT);
  await boot();
  await sleep(1200);
  await b.click('[data-action="title-start"]');
  await sleep(250);
  await b.click('[data-action="title-setup-start"]');
  await sleep(900);
  await b.eval(`(() => { const btn = document.querySelector('#prologue [data-action="prologue-skip"]'); if (btn) btn.click(); })()`);
  await sleep(700);
  await b.click('[data-action="set-tab"][data-tab="command"]');
  await pause();
  await sleep(200);
  const fresh = await save();
  check('S42 setup: fresh run saved and paused on COMMAND', !!fresh && fresh.status === 'playing', JSON.stringify({ clock: fresh && fresh.clockMin, status: fresh && fresh.status }).slice(0, 160));

  const inject = async (mut) => {
    const base = JSON.parse(JSON.stringify(await save()));
    const st = hydrateState(base, seed);
    mut(st);
    const n = JSON.stringify(st);
    await b.goto(ROOT + 'manifest.webmanifest');
    await b.eval(`localStorage.setItem(${JSON.stringify(SAVE)}, ${JSON.stringify(n)})`);
    await b.goto(ROOT + '?prologue=0&tutorial=0');
    await boot();
    await sleep(500);
  };
  const clearEvents = (s) => {
    s.crisis.active = null;
    if (s.crisis.queue) s.crisis.queue = [];
    if (s.crisis.log) s.crisis.log = [];
    s.home.event = null;
    s.home.log = [];
    if (s.visitors) s.visitors.event = null;
    if (s.outpost) s.outpost.event = null;
    s.energy.inverter.blackout = false;
    if (s.tutorial) { s.tutorial.active = false; s.tutorial.mode = 'off'; }
    s.alerts = [];
    s.alertState = {};
    return s;
  };
  const msGeo = `(() => {
    const card = document.querySelector('.dir-card');
    const body = card ? card.querySelector('.card-body') : null;
    const ms = card ? card.querySelector('[data-b="dirMilestone"]') : null;
    if (!card || !body || !ms) return { missing: true, hasCard: !!card, hasBody: !!body, hasMs: !!ms };
    const cr = card.getBoundingClientRect(), br = body.getBoundingClientRect(), mr = ms.getBoundingClientRect();
    return {
      text: (ms.textContent || '').replace(/\\s+/g, ' ').trim(),
      msH: Math.round(mr.height), msW: Math.round(mr.width),
      cardBottom: Math.round(cr.bottom), bodyBottom: Math.round(br.bottom), msBottom: Math.round(mr.bottom), msTop: Math.round(mr.top),
      bodyScroll: body.scrollHeight, bodyClient: body.clientHeight,
      clipped: mr.height < 8 || mr.bottom > br.bottom + 1 || mr.bottom > cr.bottom + 1 || ms.scrollWidth > ms.clientWidth + 1,
      overflowY: getComputedStyle(body).overflowY,
      vh: innerHeight, vw: innerWidth,
    };
  })()`;

  // ── 1. directive offer toast (Day 10 08:00) with name + reward + penalty ──
  await inject((s) => {
    clearEvents(s);
    s.clockMin = dayClock(10, 8 * 60 - 1);
    s.directives = { active: null, offer: null, history: [], nextOfferDay: 10, completed: 0, failed: 0, declined: 0, expired: 0 };
    s.milestones = { evaluated: [], history: [], done: 0, missed: 0 };
    s.settings.speed = 0;
    return s;
  });
  await settleToasts();
  await armToasts();
  await b.click('[data-action="set-tab"][data-tab="command"]');
  await play();
  let offerToast = '';
  try {
    await b.waitFor(`(window.__s42Toasts || []).some(x => x.includes('ข้อเสนอสัญญา'))`, 12000, 'offer toast');
    await pause();
    offerToast = (await seenToasts()).filter((x) => x.includes('ข้อเสนอสัญญา')).join(' | ');
  } catch { offerToast = (await seenToasts()).join(' | '); await pause(); }
  if (!offerToast) offerToast = (await toasts()).map((x) => x.t).join(' | ');
  await sleep(250);
  const savOffer = await save();
  out.offer = {
    toast: offerToast,
    offer: savOffer && savOffer.directives && savOffer.directives.offer && { defId: savOffer.directives.offer.defId, deadlineDay: savOffer.directives.offer.deadlineDay },
  };
  await b.shot('s42-offer-toast-1440');
  check('S42 offer toast: names contract + numeric reward + penalty, no raw key/placeholder',
    !!out.offer.offer && typeof offerToast === 'string' && offerToast.includes('ข้อเสนอสัญญา') && /รางวัล/.test(offerToast) && /โทษ/.test(offerToast)
    && !/\{|\btoast\./.test(offerToast) && /XP|kcal|โซล|%|Battery| bateria/.test(offerToast.replace('ข้อเสนอสัญญา', '')),
    JSON.stringify(out.offer).slice(0, 420));
  check('S42 offer: contract is due 3 days after its offer day (Day 10 → Day 13)',
    !!out.offer.offer && out.offer.offer.deadlineDay === 13, JSON.stringify(out.offer.offer));

  // ── 2. directive card layout with milestone line (offer branch) at 1440×900 and 1280×800 ──
  out.card1440 = await b.eval(msGeo);
  await b.shot('s42-dir-card-1440');
  check('S42 directive card 1440×900 (offer): next milestone line visible, shows DAY 20, not clipped',
    !out.card1440.missing && out.card1440.text.includes('DAY 20') && out.card1440.text.includes('คืนปกติ')
    && out.card1440.clipped === false && out.card1440.overflowY !== 'visible' && out.card1440.msH >= 12,
    JSON.stringify(out.card1440));
  await b.viewport(1280, 800);
  await sleep(350);
  out.card1280 = await b.eval(msGeo);
  await b.shot('s42-dir-card-1280');
  check('S42 directive card 1280×800 (offer): next milestone line visible, not clipped',
    !out.card1280.missing && out.card1280.text.includes('DAY 20') && out.card1280.clipped === false && out.card1280.msH >= 12,
    JSON.stringify(out.card1280));
  await b.viewport(1440, 900);
  await sleep(200);

  // active branch: accept the offer so the card renders the active layout + milestone line
  await b.click('[data-b="dirAccept"]').catch(() => {});
  await sleep(450);
  const savActive = await save();
  out.cardActive = await b.eval(msGeo);
  await b.shot('s42-dir-card-active-1440');
  check('S42 directive card (active): contract accepted and milestone line still unclipped',
    !!savActive && !!savActive.directives.active && !out.cardActive.missing && out.cardActive.text.includes('DAY 20') && out.cardActive.clipped === false,
    JSON.stringify({ active: savActive && savActive.directives.active && savActive.directives.active.defId, card: out.cardActive }).slice(0, 420));

  // ── 3. backup_corrupt popup: no rollback, WIPE resolves and revokes Verified ──
  let crashTarget = null;
  await inject((s) => {
    clearEvents(s);
    s.clockMin = dayClock(20, 12 * 60);
    s.settings.speed = 0;
    s.ops.restoreDrill.verified = true;
    s.food.kcalDry = 20000;
    s.milestones = { evaluated: ['day20_routine'], history: [], done: 0, missed: 0 };
    const active = startCrisis(s, seed, 'backup_corrupt', []);
    crashTarget = active && active.meta && active.meta.container;
    return s;
  });
  await b.click('[data-action="set-tab"][data-tab="command"]');
  await pause();
  let popup = null;
  try {
    await b.waitFor(`!!document.querySelector('#modal-root .modal')`, 4000, 'crisis popup');
  } catch { /* handled below */ }
  await sleep(350);
  popup = await b.eval(`(() => {
    const m = document.querySelector('#modal-root .modal');
    if (!m) return { open: false };
    const btns = [...m.querySelectorAll('[data-choice-id]')].map((el) => ({ id: el.dataset.choiceId, label: (el.textContent || '').replace(/\\s+/g, ' ').trim().slice(0, 60) }));
    return { open: true, text: (m.textContent || '').replace(/\\s+/g, ' ').slice(0, 400), btns };
  })()`);
  out.popup = popup;
  await b.shot('s42-backup-corrupt-1440');
  const ids = (popup.btns || []).map((x) => x.id);
  check('S42 backup_corrupt popup: opens with rebuild / wipe / ignore and NO rollback choice',
    popup.open === true && ids.includes('rebuild') && ids.includes('wipe') && ids.includes('ignore') && !ids.includes('rollback')
    && popup.text.includes('ไฟล์สำรองเสียหาย'),
    JSON.stringify(popup).slice(0, 420));
  await b.eval(`(() => { const el = document.querySelector('#modal-root [data-choice-id="wipe"]'); if (el) el.click(); })()`);
  await sleep(700);
  const savWipe = await save();
  out.wipe = savWipe && {
    active: savWipe.crisis.active, verified: savWipe.ops.restoreDrill.verified,
    target: crashTarget, container: crashTarget ? savWipe.ops.containers[crashTarget].status : null, dry: savWipe.food.kcalDry,
    log: (savWipe.crisis.log || []).slice(0, 1).map((e) => ({ event: e.event, choice: e.choice, codes: (e.effects || []).map((x) => x.code) })),
    modalOpen: await b.eval(`!!document.querySelector('#modal-root .modal')`),
  };
  await b.shot('s42-backup-corrupt-resolved-1440');
  check('S42 backup_corrupt WIPE: crisis resolved, container OK, Verified revoked, 2,000 kcal lost, history_lost noted',
    !!out.wipe && !!crashTarget && out.wipe.active === null && out.wipe.container === 'OK' && out.wipe.verified === false && out.wipe.dry === 18000
    && out.wipe.log.length >= 1 && out.wipe.log[0].choice === 'wipe' && out.wipe.log[0].codes.includes('backup_revoked') && out.wipe.log[0].codes.includes('history_lost'),
    JSON.stringify(out.wipe).slice(0, 420));

  // ── 4. Day 20 milestone success: toast + reward ──
  await inject((s) => {
    clearEvents(s);
    s.clockMin = dayClock(20, 6 * 60 - 1);
    s.settings.speed = 1;
    s.stats.harvests = 5;
    s.stats.compostApplied = 1;
    s.operator.stress = 20;
    s.operator.xp = 500;
    s.food.kcalDry = 15000;
    s.milestones = { evaluated: [], history: [], done: 0, missed: 0 };
    s.directives = { active: null, offer: null, history: [], nextOfferDay: 99, completed: 0, failed: 0, declined: 0, expired: 0 };
    s.settings.speed = 0;
    return s;
  });
  await settleToasts();
  await armToasts();
  await b.click('[data-action="set-tab"][data-tab="command"]');
  await play();
  let msToast = '';
  try {
    await b.waitFor(`(window.__s42Toasts || []).some(x => x.includes('ถึงหมุดหมาย'))`, 12000, 'milestone toast');
    await pause();
    msToast = (await seenToasts()).filter((x) => x.includes('ถึงหมุดหมาย')).join(' | ');
  } catch { msToast = (await seenToasts()).join(' | '); await pause(); }
  if (!msToast) msToast = (await toasts()).map((x) => x.t).join(' | ');
  await sleep(250);
  const savMs = await save();
  const msAlert = savMs && (savMs.alerts || []).find((a) => a.titleKey === 'alert.milestone_done');
  out.ms = { toast: msToast, ms: savMs && savMs.milestones, xp: savMs && savMs.operator.xp, dry: savMs && savMs.food.kcalDry, alert: msAlert && { key: msAlert.titleKey, params: msAlert.titleParams } };
  await b.shot('s42-milestone-toast-1440');
  check('S42 milestone Day 20: toast names the milestone + reward; state records done and pays XP + 3,000 dry food',
    msToast.includes('ถึงหมุดหมาย') && msToast.includes('คืนปกติ') && !/\{/.test(msToast)
    && !!out.ms.ms && out.ms.ms.done === 1 && out.ms.ms.evaluated.includes('day20_routine') && out.ms.xp === 620 && out.ms.dry > 15000
    && out.ms.ms.history[0].gains.some((g) => g.k === 'kcalDry' && g.v === 3000)
    && out.ms.alert && out.ms.alert.key === 'alert.milestone_done',
    JSON.stringify(out.ms).slice(0, 420));

  const appErrors = b.errors.filter((e) => !/favicon\.ico/.test(String(e)));
  check('no app console errors during the S42 QA run', appErrors.length === 0, JSON.stringify(appErrors.slice(0, 4)).slice(0, 400));
  console.log(`\nS42 QA: ${results.filter((r) => r.ok).length}/${results.length} passed`);
  if (results.some((r) => !r.ok)) process.exitCode = 1;
} catch (err) {
  console.error('QA S42 crashed:', err && err.stack ? err.stack : err);
  try { console.error('errors:', JSON.stringify(b.errors.slice(0, 8))); } catch { /* ignore */ }
  process.exitCode = 1;
} finally {
  await b.close();
}
