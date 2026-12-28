// scripts/qa/run-s16c.mjs — S16c browser QA: visitors with intent (traits, hidden intent, arrival clue clips, trust / heat chains).
// Covers (through the real app at 1440×900 unless noted):
//   - a scheduled visitor fires in the real game loop: the WAR-ROOM card shows greet / turn away + VIEW CLIP,
//     the CCTV canvas paints the persona live (camVisitor) and the banner turns WATCH, visitorArrive cue plays
//   - VIEW CLIP plays the arrival clip back on the same canvas (camPlayback=1 + kind=visitor + clue action),
//     marks the clues seen (card clue list + clip description overlay) and persists `viewed`
//   - kind visitor + greet = gift (fresh +700, stress −3, +3 XP, visitorGift cue, trust 1)
//   - the return visit builds on saved trust: chain reward (dry +500) and stats.chains
//   - turn away = zero effects but trust cools (gateLatch cue, alert.visitor_turned)
//   - a visitor left past its deadline times out with zero effects (alert.visitor_timeout, gateLatch)
//   - hostile visitor + greet = robbery; with the CAMERAS relay off the blind spot adds +4 stress
//   - the rare 08:00 courier greets into a big supply drop and is flagged rare on card + canvas
//   - layout 1440×900 / 1280×800 with the visitor card: no page scroll, buttons stay inside the card, errors: []
// Usage: start `npm run dev` (or set QA_URL), then `node scripts/qa/run-s16c.mjs`. Screenshots → .qa/s16c-*.png.
import { launch, sleep } from './cdp.mjs';
import { setLang, t } from '../../src/i18n.js';
import { visitorSchedule, defaultVisitorState } from '../../src/visitors.js';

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

const b = await launch({ port: 9377, profile: 'profile-s16c' });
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
    const card = body && body.querySelector('.dm-visitor');
    const btns = body ? Array.from(body.querySelectorAll('[data-action="visitor-choice"]')).map((el) => ({ id: el.dataset.id, disabled: !!el.disabled, text: el.textContent.replace(/\\s+/g, ' ').trim() })) : [];
    const clipBtn = body ? body.querySelector('[data-action="visitor-clip"]') : null;
    const clues = body ? Array.from(body.querySelectorAll('.dm-clue')).map((el) => el.dataset.clue || '') : [];
    const hintEl = body ? body.querySelector('.dm-clue-hint') : null;
    const hint = !!hintEl;
    const hintText = hintEl ? hintEl.textContent.replace(/\\s+/g, ' ').trim() : '';
    const cv = document.querySelector('[data-b="cctv"]');
    const ds = cv ? Object.assign({}, cv.dataset) : {};
    const cd = document.querySelector('[data-b="clipDesc"]');
    const de = document.documentElement;
    const wrap = card ? card.closest('.card') : null;
    const cr = wrap ? wrap.getBoundingClientRect() : null;
    const brs = body ? Array.from(body.querySelectorAll('.dm-btn')).map((el) => el.getBoundingClientRect()) : [];
    const inCard = !!(cr && brs.length && brs.every((r) => r.left >= cr.left - 1 && r.right <= cr.right + 1 && r.top >= cr.top - 1 && r.bottom <= cr.bottom + 1 && r.width > 20 && r.height > 10));
    const toasts = Array.from(document.querySelectorAll('.toast')).map((el) => el.textContent.replace(/\\s+/g, ' ').trim());
    return {
      visitor: card ? card.dataset.visitor || '' : '', trait: card ? card.dataset.trait || '' : '',
      viewed: card ? card.dataset.viewed === '1' : false, returning: card ? card.dataset.return === '1' : false, rare: card ? card.dataset.rare === '1' : false,
      name: card && card.querySelector('.dm-event-name') ? card.querySelector('.dm-event-name').textContent.replace(/\\s+/g, ' ').trim() : '',
      desc: card && card.querySelector('.dm-event-desc') ? card.querySelector('.dm-event-desc').textContent.replace(/\\s+/g, ' ').trim() : '',
      btns, clues, hint, hintText, toasts,
      clipBtn: clipBtn ? { disabled: !!clipBtn.disabled, playing: clipBtn.className.includes('is-playing'), text: clipBtn.textContent.replace(/\\s+/g, ' ').trim() } : null,
      idle: !!(body && body.querySelector('.dm-idle')),
      ds,
      clipDesc: cd ? { hidden: cd.classList.contains('hidden'), visitor: cd.dataset.visitor || '', clues: cd.dataset.clues || '', spans: Array.from(cd.querySelectorAll('span[data-clue]')).map((el) => el.dataset.clue), text: cd.textContent.replace(/\\s+/g, ' ').trim() } : null,
      banner: { cls: bn ? bn.className : '', title: bt ? bt.textContent.trim() : '', detail: bd ? bd.textContent.trim() : '', clock: bc ? bc.textContent.trim() : '' },
      chip: chip ? chip.textContent.trim() : '', chipCls: chip ? chip.className : '',
      doc: { sw: de.scrollWidth, sh: de.scrollHeight, cw: de.clientWidth, ch: de.clientHeight },
      bodyOverflow: body ? body.scrollWidth > body.clientWidth + 1 : null,
      inCard,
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
  // S22/S26: a newly arrived visitor/knock/intruder pops a single-layer auto modal that pauses time.
  // Dismiss it via "decide later" / acknowledge so the WAR-ROOM card stays usable (real player flow).
  async function dismissAutoPopups(label = 'auto popup') {
    let n = 0;
    for (let i = 0; i < 5; i += 1) {
      const act = await b.eval(`(() => {
        const m = document.querySelector('#modal-root');
        if (!m) return '';
        const btn = m.querySelector('.decision-modal [data-action="decision-later"]')
          || m.querySelector('.intruder-modal [data-action="intruder-ok"]')
          || m.querySelector('.knock-modal [data-action="knock-later"]')
          || m.querySelector('.knock-modal [data-action="knock-result-ok"]');
        if (!btn) return '';
        const a = btn.dataset.action;
        btn.click();
        return a;
      })()`);
      if (!act) break;
      await b.waitFor(`document.querySelectorAll('#modal-root > *').length === 0`, 4000, `${label} (${act})`);
      await sleep(70);
      n += 1;
    }
    return n;
  }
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
  // environment only — keeps `visitors` (trust / heat / stats) so the chain visit can build on a saved trust level
  const envClock = (clock, extra = {}) => (s) => {
    s.clockMin = clock;
    s.endless = true; // QA lever: long clock jumps to a rare visitor must not trip the Day-90 victory gate
    s.status = 'playing';
    s.settings.speed = 0;
    s.settings.lang = 'th';
    s.settings.reduceMotion = false;
    s.weather.current = 'SUNNY';
    s.operator.hp = 84;
    s.operator.stress = 20;
    s.operator.stamina = 80;
    s.food.kcalDry = 66000;
    s.food.kcalFresh = 4000;
    if (s.crisis) { s.crisis.active = null; s.crisis.queue = []; }
    s.energy.inverter.blackout = false;
    s.energy.inverter.online = true;
    s.energy.relays.CAMERAS = { on: true, watts: (s.energy.relays.CAMERAS && s.energy.relays.CAMERAS.watts) || 60 };
    s.energy.relays.LIGHTS = { on: false, watts: 40 };
    s.energy.relays.WATER_PUMP = { on: false, watts: 300, manual: false };
    s.home = { event: null, log: [], parts: 3, pendingLeakClock: 0, stats: { knock: 0, leak: 0, fixed: 0, taped: 0, ignored: 0, robbed: 0, injured: 0 } };
    return Object.assign(s, extra);
  };
  const camerasOff = (s) => { s.energy.relays.CAMERAS = { on: false, watts: 0 }; return s; };
  const withAlert = (prefix) => (s) => (s.alerts || []).find((a) => String(a.event_key).startsWith(prefix)) || null;
  const freshVisitors = () => JSON.parse(JSON.stringify(defaultVisitorState()));
  const fxMap = (effects) => Object.fromEntries((effects || []).map((e) => [e.k, e.v]));
  const near = (v, want, tol) => Math.abs(v - want) <= tol;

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
  check('fresh save has worldSeed and S16c visitor state hydrated (idle, no trust/heat, zeroed stats)',
    Number.isFinite(ws) && base.visitors && base.visitors.event === null && base.visitors.trust && base.visitors.heat &&
    Object.keys(base.visitors.trust).length === 0 && base.visitors.stats.visits === 0,
    JSON.stringify({ ws, visitors: base.visitors && { event: base.visitors.event, stats: base.visitors.stats } }));

  const findRows = (visitorId, n = 2, fromDay = 1) => {
    const rows = [];
    for (let d = fromDay; d <= 260 && rows.length < n; d++) {
      const r = visitorSchedule(ws, d).find((e) => !e.rare && (!visitorId || e.visitorId === visitorId));
      if (r) rows.push(r);
    }
    return rows;
  };
  const findRare = () => {
    for (let d = 1; d <= 260; d++) {
      const r = visitorSchedule(ws, d).find((e) => e.rare);
      if (r) return r;
    }
    return null;
  };
  const [mae1, mae2, mae3] = findRows('mae', 3);
  const [somsak1, somsak2] = findRows('somsak', 2);
  const [hood1, hood2] = findRows('hood', 2);
  const rare = findRare();
  check('deterministic schedule provides two+ Mae visits, Somsak, Hood and a rare courier for this world',
    !!(mae1 && mae2 && mae3 && somsak1 && somsak2 && hood1 && hood2 && rare),
    JSON.stringify({ mae1: mae1 && mae1.id, mae2: mae2 && mae2.id, somsak1: somsak1 && somsak1.id, hood1: hood1 && hood1.id, rare: rare && rare.id }));

  const MAE = L('th', 'visitor.persona.mae.name');
  const MAE_KIND = L('th', 'visitor.trait.kind');
  const SOMSAK = L('th', 'visitor.persona.somsak.name');
  const HOOD = L('th', 'visitor.persona.hood.name');
  const COURIER = L('th', 'visitor.persona.courier.name');
  const CAM_OFF_HINT = L('th', 'visitor.card.camOff');

  // ── B. scheduled visitor fires in the real loop: card + live CCTV persona ──
  await withSave(envClock(mae1.startAbs - 1));
  await openTab('warroom');
  await histReset();
  await b.click('[data-action="set-speed"][data-speed="4"]');
  await b.waitFor(`!!document.querySelector('[data-action="visitor-choice"]')`, 8000, 'visitor card');
  await b.eval(`document.querySelector('[data-action="set-speed"][data-speed="0"]')?.click()`);
  await sleep(160);
  await dismissAutoPopups('visitor-card popup');
  await sleep(120);
  const v1 = await info();
  const vSave = await getSave();
  check('a scheduled visitor fires: WAR-ROOM card shows Mae (kind trait) with greet / turn_away + an enabled VIEW CLIP, banner WATCH, chip is a pulsing timer',
    vSave.visitors.event && vSave.visitors.event.visitorId === 'mae' && v1.visitor === 'mae' && v1.trait === 'kind' &&
    v1.name.startsWith(MAE) && v1.name.includes(MAE_KIND) && v1.desc.length > 20 &&
    JSON.stringify(v1.btns.map((x) => x.id)) === JSON.stringify(['greet', 'turn_away']) && v1.btns.every((x) => !x.disabled && x.text.length > 4) &&
    v1.clipBtn && !v1.clipBtn.disabled && v1.hint && !v1.viewed &&
    v1.banner.cls.includes('is-watch') && v1.banner.title.includes(MAE) && v1.chipCls.includes('is-pulse'),
    JSON.stringify({ name: v1.name, btns: v1.btns.map((x) => x.id), clip: v1.clipBtn, banner: v1.banner.title, chip: v1.chip }));
  check('CCTV paints the persona live (camVisitor=mae, clue list on the dataset, not yet a return visit, no playback)',
    v1.ds.camVisitor === 'mae' && v1.ds.camVisitorRare === '0' && v1.ds.camVisitorReturn === '0' &&
    (v1.ds.camVisitorClues || '').length > 0 && v1.ds.camPlayback === '0',
    JSON.stringify({ ds: v1.ds }));
  let h1 = await hist();
  for (let _i = 0; _i < 20 && !h1.includes('visitorArrive'); _i++) { await sleep(100); h1 = await hist(); }
  const startAlert = withAlert('VISITOR_START')(vSave);
  check('visitorArrive cue played + VISITOR_START alert logged and the toast points to WAR-ROOM',
    h1.includes('visitorArrive') && startAlert && startAlert.titleKey === 'alert.visitor_start' && v1.toasts.some((x) => x.includes(MAE)),
    JSON.stringify({ hist: h1, alert: startAlert && startAlert.event_key, toast: v1.toasts.slice(-2) }));
  await b.shot('s16c-1440-visitor-card');

  // ── C. VIEW CLIP: playback on the canvas + clues marked seen ───────────────
  await b.click('[data-action="visitor-clip"]');
  // the primary clue shows at 22 % of the ~3.6 s loop — wait until the playback is mid-clip
  await b.waitFor(`(() => { const cv = document.querySelector('[data-b="cctv"]'); const cd = document.querySelector('[data-b="clipDesc"]'); return !!(cv && cv.dataset.camPlayback === '1' && cv.dataset.camPlaybackKind === 'visitor' && cv.dataset.camVisitor === 'mae' && (cv.dataset.camVisitorClue || '') !== '' && cd && !cd.classList.contains('hidden')); })()`, 4500, 'visitor clip playing with a clue visible');
  await sleep(120);
  let v2 = await info();
  check('VIEW CLIP plays the arrival clip back on the same canvas: camPlayback=1, kind=visitor, persona + a clue action visible, clip description overlay opens',
    v2.ds.camPlayback === '1' && v2.ds.camPlaybackKind === 'visitor' && v2.ds.camVisitor === 'mae' && (v2.ds.camVisitorClue || '') !== '' &&
    v2.ds.camPlaybackP && Number(v2.ds.camPlaybackP) > 0 && Number(v2.ds.camPlaybackP) < 1 &&
    v2.clipDesc && !v2.clipDesc.hidden && v2.clipDesc.visitor === 'mae' && v2.clipDesc.clues === v2.ds.camVisitorClues && v2.clipDesc.spans.length >= 1,
    JSON.stringify({ ds: v2.ds, clipDesc: v2.clipDesc }));
  check('after viewing, the card lists the seen clues (no more hint) and the save persists viewed=true',
    v2.viewed === true && v2.clues.length >= 1 && v2.clues.length === (v2.ds.camVisitorClues || '').split(',').length && !v2.hint &&
    (await getSave()).visitors.event.viewed === true,
    JSON.stringify({ clues: v2.clues, dsClues: v2.ds.camVisitorClues, viewed: (await getSave()).visitors.event.viewed }));
  const h2 = await hist();
  check('visitorClip tape-start cue played', h2.includes('visitorClip'), JSON.stringify({ hist: h2 }));
  await b.shot('s16c-1440-visitor-clip');
  await b.click('[data-action="visitor-clip"]'); // stop
  await sleep(260);
  v2 = await info();
  check('clicking VIEW CLIP again stops the playback and the overlay label flips to VIEW CLIP AGAIN',
    v2.ds.camPlayback === '0' && v2.clipBtn && v2.clipBtn.text.includes(L('th', 'visitor.clip.again').replace('↻ ', '').trim()),
    JSON.stringify({ ds: v2.ds, clipBtn: v2.clipBtn }));

  // ── D. kind visitor + greet = gift + trust 1 ───────────────────────────────
  await b.click('[data-action="visitor-choice"][data-id="greet"]');
  await b.waitFor(saveWhere(`s.visitors.event === null && s.visitors.log.length >= 1`), 5000, 'visitor resolved');
  await sleep(240);
  const gSave = await getSave();
  const g2 = await info();
  const gLog = gSave.visitors.log[0] || {};
  const gAlert = gSave.alerts[0] || {};
  check('Mae + greet = gift: fresh food +700, stress −3, +3 XP (log effects), trust.mae = 1, stats greet/gifts tick',
    gLog.choice === 'greet' && gLog.timeout === false && gLog.visitorId === 'mae' && gLog.intent === 'benign' &&
    gLog.effects.some((e) => e.k === 'kcalFresh' && e.v === 700) && gLog.effects.some((e) => e.k === 'stress' && e.v === -3) && gLog.effects.some((e) => e.k === 'xp' && e.v === 3) &&
    gSave.visitors.trust.mae === 1 && gSave.visitors.stats.greeted === 1 && gSave.visitors.stats.gifts === 1 && gSave.visitors.stats.visits === 1,
    JSON.stringify({ log: gLog, trust: gSave.visitors.trust, stats: gSave.visitors.stats }));
  check('gift lands with visitorGift cue, VISITOR_DONE alert + toast, and the card returns to standby',
    (await hist()).includes('visitorGift') && String(gAlert.event_key).startsWith('VISITOR_DONE:') && gAlert.titleKey === 'alert.visitor_done' &&
    gAlert.titleParams && gAlert.titleParams.visitor === 'mae' && gAlert.titleParams.effects.length >= 3 &&
    g2.toasts.some((x) => x.includes(MAE)) && g2.idle === true,
    JSON.stringify({ alert: gAlert.event_key, toasts: g2.toasts.slice(-2), idle: g2.idle }));
  await b.shot('s16c-1440-visitor-gift');
  base = JSON.parse(JSON.stringify(gSave)); // the return visit must build on the saved trust

  // ── E. return visit builds on saved trust (chain reward) ───────────────────
  await withSave((s) => envClock(mae2.startAbs - 1)(s));
  await openTab('warroom');
  await b.click('[data-action="set-speed"][data-speed="4"]');
  await b.waitFor(`!!document.querySelector('[data-action="visitor-choice"]')`, 8000, 'return visit card');
  await b.eval(`document.querySelector('[data-action="set-speed"][data-speed="0"]')?.click()`);
  await sleep(160);
  await dismissAutoPopups('return-visit popup');
  await sleep(120);
  const r1 = await info();
  check('the return visit is flagged on card + canvas (data-return=1, camVisitorReturn=1) because trust was persisted',
    r1.returning === true && r1.ds.camVisitorReturn === '1' && r1.visitor === 'mae' &&
    (await getSave()).visitors.event.return === true && (await getSave()).visitors.event.stage === 1,
    JSON.stringify({ returning: r1.returning, ds: r1.ds }));
  await b.click('[data-action="visitor-choice"][data-id="greet"]');
  await b.waitFor(saveWhere(`s.visitors.event === null && s.visitors.log.length >= 2`), 5000, 'return resolved');
  await sleep(220);
  const rSave = await getSave();
  const rLog = rSave.visitors.log[0] || {};
  check('greeting a friend again grows the gift into a chain reward: dry +400 + fresh +850, trust 2, stats.chains = 1, log flags the chain',
    rLog.choice === 'greet' && rLog.chain === true && rLog.returning === true &&
    rLog.effects.some((e) => e.k === 'kcalFresh' && e.v === 850) && rLog.effects.some((e) => e.k === 'kcalDry' && e.v === 400) &&
    rSave.visitors.trust.mae === 2 && rSave.visitors.stats.chains === 1,
    JSON.stringify({ log: rLog, trust: rSave.visitors.trust, chains: rSave.visitors.stats.chains }));

  // ── F. turn away = zero effects, trust cools ──────────────────────────────
  await withSave((s) => { envClock(somsak1.startAbs - 1)(s); s.visitors = freshVisitors(); return s; });
  await openTab('warroom');
  await histReset();
  await b.click('[data-action="set-speed"][data-speed="4"]');
  await b.waitFor(`!!document.querySelector('[data-action="visitor-choice"]')`, 8000, 'somsak card');
  await b.eval(`document.querySelector('[data-action="set-speed"][data-speed="0"]')?.click()`);
  await sleep(160);
  await dismissAutoPopups('somsak popup');
  await sleep(120);
  const sBefore = await getSave();
  await b.click('[data-action="visitor-choice"][data-id="turn_away"]');
  await b.waitFor(saveWhere(`s.visitors.event === null && s.visitors.log.length >= 1`), 5000, 'somsak resolved');
  await sleep(220);
  const sSave = await getSave();
  const sLog = sSave.visitors.log[0] || {};
  const sAlert = sSave.alerts[0] || {};
  check('turn away is always safe: zero effects on HP / stress / food / parts, no trust for a stranger, stats.turned ticks',
    sLog.choice === 'turn_away' && sLog.timeout === false && sLog.visitorId === 'somsak' && (sLog.effects || []).length === 0 &&
    near(sSave.operator.hp, sBefore.operator.hp, 2) && near(sSave.operator.stress, sBefore.operator.stress, 2) &&
    near(sSave.food.kcalDry, sBefore.food.kcalDry, 260) && sSave.home.parts === sBefore.home.parts &&
    !sSave.visitors.trust.somsak && sSave.visitors.refused.somsak === 1 && sSave.visitors.stats.turned === 1 && sSave.visitors.stats.greeted === 0,
    JSON.stringify({ log: sLog, hp: [sBefore.operator.hp, sSave.operator.hp], stress: [sBefore.operator.stress, sSave.operator.stress], parts: sSave.home.parts, refused: sSave.visitors.refused }));
  check('turning somebody away plays the gate latch and logs alert.visitor_turned',
    (await hist()).includes('gateLatch') && sAlert.titleKey === 'alert.visitor_turned' && String(sAlert.event_key).startsWith('VISITOR_DONE:'),
    JSON.stringify({ alert: sAlert.event_key, hist: (await hist()).slice(-4) }));

  // ── G. timeout: the visitor leaves with zero effects ───────────────────────
  await withSave((s) => { envClock(mae3.startAbs - 1)(s); s.visitors = freshVisitors(); return s; });
  await openTab('warroom');
  await histReset();
  await b.click('[data-action="set-speed"][data-speed="4"]');
  await b.waitFor(`!!document.querySelector('[data-action="visitor-choice"]')`, 8000, 'timeout card');
  // S22: the decision popup surfaces for the new visitor and pauses time. Dismiss it ("decide later"
  // = the player leaves the visitor unanswered) and keep clearing any other auto modal (home knock /
  // CAM-01 intruder) while the clock runs to the visitor deadline.
  await sleep(160);
  let tOut = null;
  {
    const t0 = Date.now();
    while (Date.now() - t0 < 35000) {
      try { await b.eval('document.querySelector(\'[data-action="set-speed"][data-speed="4"]\')?.click()'); } catch {}
      await dismissAutoPopups('timeout-wait popup');
      const s = await getSave();
      if (s && s.visitors.event === null && s.visitors.log.length >= 1 && s.visitors.log[0].timeout === true) { tOut = s; break; }
      await sleep(140);
    }
  }
  if (!tOut) throw new Error('waitFor timeout (visitor timed out)');
  await b.eval(`document.querySelector('[data-action="set-speed"][data-speed="0"]')?.click()`);
  await sleep(240);
  const tSave = await getSave();
  const tLog = tSave.visitors.log[0] || {};
  const tAlert = tSave.alerts[0] || {};
  check('timeout — nobody answers: the visitor leaves with zero effects (choice ignore, stats.ignored), alert.visitor_timeout, gateLatch cue',
    tLog.choice === 'ignore' && tLog.timeout === true && tLog.visitorId === 'mae' && (tLog.effects || []).length === 0 &&
    tSave.visitors.stats.ignored === 1 && tSave.visitors.stats.greeted === 0 && tSave.visitors.stats.turned === 0 && !tSave.visitors.trust.mae &&
    near(tSave.operator.hp, 84, 2) && near(tSave.operator.stress, 20, 3) &&
    tAlert.titleKey === 'alert.visitor_timeout' && String(tAlert.event_key).startsWith('VISITOR_DONE:') && (await hist()).includes('gateLatch'),
    JSON.stringify({ log: tLog, alert: tAlert.event_key, hp: tSave.operator.hp, stress: tSave.operator.stress }));

  // ── H. hostile greet = robbery; blind spot (cameras off) is worse ──────────
  await withSave((s) => { envClock(hood1.startAbs - 1)(s); s.visitors = freshVisitors(); return camerasOff(s); });
  await openTab('warroom');
  await b.click('[data-action="set-speed"][data-speed="4"]');
  await b.waitFor(`!!document.querySelector('[data-action="visitor-choice"]')`, 8000, 'hood card (cameras off)');
  await b.eval(`document.querySelector('[data-action="set-speed"][data-speed="0"]')?.click()`);
  await sleep(160);
  await dismissAutoPopups('hood1 popup');
  await sleep(120);
  const hv1 = await info();
  check('with the CAMERAS relay off the clip is unavailable: VIEW CLIP disabled, camVisitor empty, card explains the blind spot',
    hv1.clipBtn && hv1.clipBtn.disabled === true && hv1.ds.camVisitor === '' && hv1.hint === true && hv1.hintText.includes(CAM_OFF_HINT) &&
    hv1.banner.title.includes(HOOD),
    JSON.stringify({ clip: hv1.clipBtn, camVisitor: hv1.ds.camVisitor, hint: hv1.hintText }));
  const hb = await getSave();
  await b.click('[data-action="visitor-choice"][data-id="greet"]');
  await b.waitFor(saveWhere(`s.visitors.event === null && s.visitors.log.length >= 1`), 5000, 'hood resolved (blind)');
  await sleep(220);
  const hSave = await getSave();
  const hLog = hSave.visitors.log[0] || {};
  const hFx = fxMap(hLog.effects);
  check('greeting the hooded figure in a camera blind spot = robbery: dry −11 % −1,000, parts −2, HP −5, stress +16 (12 + 4 blind-spot penalty), heat rises',
    hLog.choice === 'greet' && hLog.intent === 'hostile' && hFx.hp === -5 && hFx.parts === -2 && hFx.stress === 16 && hFx.kcalDry < 0 &&
    near(hSave.operator.stress, 36, 3) && hSave.visitors.heat.hood === 1 && hSave.visitors.stats.robbed === 1,
    JSON.stringify({ fx: hFx, stress: hSave.operator.stress, heat: hSave.visitors.heat, dryBefore: hb.food.kcalDry }));

  await withSave((s) => { envClock(hood2.startAbs - 1)(s); s.visitors = freshVisitors(); return s; });
  await openTab('warroom');
  await b.click('[data-action="set-speed"][data-speed="4"]');
  {
    const _t0 = Date.now();
    while (Date.now() - _t0 < 8000 && !(await b.eval(`!!document.querySelector('[data-action="visitor-choice"]')`))) {
      await dismissAutoPopups('hood2 popup');
      await sleep(120);
    }
  }
  await b.waitFor(`!!document.querySelector('[data-action="visitor-choice"]')`, 8000, 'hood card (lit)');
  await b.eval(`document.querySelector('[data-action="set-speed"][data-speed="0"]')?.click()`);
  await sleep(160);
  await dismissAutoPopups('hood2 popup');
  await sleep(120);
  const hb2 = await getSave();
  await b.click('[data-action="visitor-choice"][data-id="greet"]');
  await b.waitFor(saveWhere(`s.visitors.event === null && s.visitors.log.length >= 1`), 5000, 'hood resolved (lit)');
  await sleep(220);
  const hSave2 = await getSave();
  const hFx2 = fxMap((hSave2.visitors.log[0] || {}).effects);
  check('same robbery with cameras ON is milder: stress +12 (no blind-spot penalty), dry −11 % −1,000, parts −2, HP −5',
    hFx2.hp === -5 && hFx2.stress === 12 && hFx2.parts === -2 && hFx2.kcalDry < 0 && near(hSave2.operator.stress, 32, 3),
    JSON.stringify({ fx: hFx2, stress: hSave2.operator.stress, dryBefore: hb2.food.kcalDry }));

  // ── I. rare 08:00 courier = big supply drop, flagged rare ──────────────────
  await withSave((s) => { envClock(rare.startAbs - 1)(s); s.visitors = freshVisitors(); return s; });
  await openTab('warroom');
  await histReset();
  await b.click('[data-action="set-speed"][data-speed="4"]');
  await b.waitFor(`!!document.querySelector('[data-action="visitor-choice"]')`, 8000, 'courier card');
  await b.eval(`document.querySelector('[data-action="set-speed"][data-speed="0"]')?.click()`);
  await sleep(160);
  await dismissAutoPopups('courier popup');
  await sleep(120);
  const rc = await info();
  check('the rare courier arrives at an unusual hour: card + canvas flag rare, persona is the courier',
    rc.rare === true && rc.visitor === 'courier' && rc.ds.camVisitor === 'courier' && rc.ds.camVisitorRare === '1' &&
    rc.name.startsWith(COURIER) && (await getSave()).visitors.stats.rare === 1,
    JSON.stringify({ name: rc.name, rare: rc.rare, ds: rc.ds }));
  await b.click('[data-action="visitor-choice"][data-id="greet"]');
  await b.waitFor(saveWhere(`s.visitors.event === null && s.visitors.log.length >= 1`), 5000, 'courier resolved');
  await sleep(220);
  const cSave = await getSave();
  const cLog = cSave.visitors.log[0] || {};
  const cFx = fxMap(cLog.effects);
  check('greeting the courier = big supply drop: dry +1200, fresh +500, parts +2, stress −4, +10 XP; log flags rare',
    cLog.choice === 'greet' && cLog.rare === true && cFx.kcalDry === 1200 && cFx.kcalFresh === 500 && cFx.parts === 2 && cFx.stress === -4 && cFx.xp === 10,
    JSON.stringify({ fx: cFx, log: cLog }));

  // ── J. layout: 1440×900 and 1280×800 with a visitor card ───────────────────
  await withSave((s) => { envClock(somsak2.startAbs - 1)(s); s.visitors = freshVisitors(); return s; });
  for (const [w, hgt] of [[1440, 900], [1280, 800]]) {
    await b.viewport(w, hgt);
    await openTab('warroom');
    await b.click('[data-action="set-speed"][data-speed="4"]');
    await b.waitFor(`!!document.querySelector('[data-action="visitor-choice"]')`, 8000, 'layout visitor card');
    await b.eval(`document.querySelector('[data-action="set-speed"][data-speed="0"]')?.click()`);
    await sleep(160);
    await dismissAutoPopups('layout visitor popup');
    await sleep(150);
    const lay = await info();
    check(`${w}×${hgt}: WAR-ROOM with the visitor card has no page scroll, no card overflow, all buttons stay inside the card`,
      lay.doc.sw <= lay.doc.cw + 1 && lay.doc.sh <= lay.doc.ch + 1 && lay.bodyOverflow === false && lay.inCard === true &&
      lay.btns.length === 2 && lay.btns.every((x) => !x.disabled) && lay.clipBtn && !lay.clipBtn.disabled &&
      lay.banner.cls.includes('is-watch') && lay.banner.title.includes(SOMSAK),
      JSON.stringify({ doc: lay.doc, bodyOverflow: lay.bodyOverflow, inCard: lay.inCard, btns: lay.btns.map((x) => x.id), banner: lay.banner.title }));
    if (w !== 1440) await b.shot('s16c-1280-visitor-card');
  }
  await b.viewport(1440, 900);
  await sleep(200);

  // ── K. errors ───────────────────────────────────────────────────────────────
  const appErrors = b.errors.filter((e) => !/favicon\.ico/.test(String(e)));
  check('no console errors / uncaught exceptions during the whole S16c run', appErrors.length === 0, JSON.stringify(appErrors).slice(0, 500));
} finally {
  await b.close();
}

const failed = results.filter((r) => !r.ok);
console.log(`\nS16c QA: ${results.length - failed.length}/${results.length} passed`);
if (failed.length) {
  console.log('FAILED:');
  for (const f of failed) console.log(` - ${f.name}${f.detail ? ` — ${String(f.detail).slice(0, 450)}` : ''}`);
  process.exitCode = 1;
}
