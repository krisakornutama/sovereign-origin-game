// scripts/qa/run-s16d.mjs — S16d closing QA: bilingual (TH/EN) Living Outpost cards, live language
// switching on the alert feed, reload persistence, reduce-motion and the full responsive set.
// Covers (through the real app):
//   - EN visitor card: persona / trait / buttons / hint / banner are all English (no Thai script left)
//   - EN arrival clip: VIEW CLIP playback + clip description overlay in English
//   - EN visitor greet: gift effects in the save, alert feed + toast in English; switching TH ↔ EN
//     re-renders the same alert in the other language (no reload needed)
//   - reload keeps `settings.lang = en` and the visitor state (trust) intact
//   - EN home leak card at 1920×1080: translated name / choices / description, no page scroll, buttons inside the card
//   - TH home leak card at 1280×800: fits, attend advances to the locate step
//   - reduce-motion: the visitor card, banner and buttons still render and work (no animation needed)
//   - errors: []
// Usage: start `npm run dev` (or set QA_URL), then `node scripts/qa/run-s16d.mjs`. Screenshots → .qa/s16d-*.png.
import { launch, sleep } from './cdp.mjs';
import { setLang, t } from '../../src/i18n.js';
import { visitorSchedule, defaultVisitorState } from '../../src/visitors.js';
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
setLang('en');
const THAI = /[\u0E00-\u0E7F]/;

const b = await launch({ port: 9378, profile: 'profile-s16d' });
try {
  const saveExpr = `(() => { try { return JSON.parse(localStorage.getItem(${JSON.stringify(SAVE_KEY)}) || 'null'); } catch { return null; } })()`;
  const getSave = () => b.eval(saveExpr);
  const saveWhere = (cond) => `(() => { const s = ${saveExpr}; return !!(s && (${cond})); })()`;

  const info = () => b.eval(`(() => {
    const body = document.querySelector('[data-b="dmBody"]');
    const bn = document.querySelector('.crisis-banner');
    const bt = document.querySelector('[data-b="bannerTitle"]');
    const bd = document.querySelector('[data-b="bannerDetail"]');
    const chip = document.querySelector('[data-b="dmChip"]');
    const visCard = body && body.querySelector('.dm-visitor');
    const evCard = body && !visCard ? body.querySelector('.dm-event') : null;
    const card = visCard || evCard;
    const btns = body ? Array.from(body.querySelectorAll('[data-action="visitor-choice"], [data-action="home-choice"]')).map((el) => ({ id: el.dataset.id, act: el.dataset.action, disabled: !!el.disabled, text: el.textContent.replace(/\\s+/g, ' ').trim() })) : [];
    const clipBtn = body ? body.querySelector('[data-action="visitor-clip"]') : null;
    const hintEl = body ? body.querySelector('.dm-clue-hint') : null;
    const clues = body ? Array.from(body.querySelectorAll('.dm-clue')).map((el) => el.textContent.replace(/\\s+/g, ' ').trim()) : [];
    const cv = document.querySelector('[data-b="cctv"]');
    const cd = document.querySelector('[data-b="clipDesc"]');
    const de = document.documentElement;
    const wrap = card ? card.closest('.card') : null;
    const cr = wrap ? wrap.getBoundingClientRect() : null;
    const brs = body ? Array.from(body.querySelectorAll('.dm-btn')).map((el) => el.getBoundingClientRect()) : [];
    const inCard = !!(cr && brs.length && brs.every((r) => r.left >= cr.left - 1 && r.right <= cr.right + 1 && r.top >= cr.top - 1 && r.bottom <= cr.bottom + 1 && r.width > 20 && r.height > 10));
    const toasts = Array.from(document.querySelectorAll('.toast')).map((el) => el.textContent.replace(/\\s+/g, ' ').trim());
    const alerts = Array.from(document.querySelectorAll('.alert-row .alert-title')).slice(0, 8).map((el) => el.textContent.replace(/\\s+/g, ' ').trim());
    const test = (txt) => txt.replace(/\\s+/g, ' ').trim();
    return {
      kind: visCard ? 'visitor' : evCard ? 'home' : 'idle',
      visitor: visCard && visCard.dataset ? visCard.dataset.visitor || '' : '',
      trait: card && card.dataset ? card.dataset.trait || '' : '',
      name: card && card.querySelector('.dm-event-name') ? test(card.querySelector('.dm-event-name').textContent) : '',
      desc: card && card.querySelector('.dm-event-desc') ? test(card.querySelector('.dm-event-desc').textContent) : '',
      cardText: card ? test(card.textContent) : '',
      btns,
      clipBtn: clipBtn ? { disabled: !!clipBtn.disabled, text: test(clipBtn.textContent) } : null,
      hint: hintEl ? test(hintEl.textContent) : '',
      clues,
      cv: cv ? Object.assign({}, cv.dataset) : {},
      cctvSub: (document.querySelector('[data-b="cctvSub"]') || {}).textContent || '',
      cctvMode: (document.querySelector('[data-b="cctvMode"]') || {}).textContent || '',
      clipDesc: cd ? { hidden: cd.classList.contains('hidden'), text: test(cd.textContent) } : null,
      banner: { cls: bn ? bn.className : '', title: bt ? bt.textContent.trim() : '', detail: bd ? bd.textContent.trim() : '' },
      chip: chip ? chip.textContent.trim() : '',
      alerts, toasts,
      doc: { sw: de.scrollWidth, sh: de.scrollHeight, cw: de.clientWidth, ch: de.clientHeight },
      bodyOverflow: body ? body.scrollWidth > body.clientWidth + 1 : null,
      inCard,
      activeTab: (document.querySelector('#stage .tab.is-active') || {}).dataset ? document.querySelector('#stage .tab.is-active').dataset.tab : '',
    };
  })()`);

  async function unlockAudio() {
    await b.key('Shift', 'ShiftLeft');
    await sleep(150);
  }
  async function openTab(tab) {
    await b.click(`[data-action="set-tab"][data-tab="${tab}"]`);
    await b.waitFor(`!!document.querySelector('#stage .tab.is-active[data-tab="${tab}"]')`, 5000, `tab ${tab}`);
    await sleep(280);
  }
  let base = null;
  async function withSave(mutator) {
    const next = mutator(JSON.parse(JSON.stringify(base)));
    await b.goto(BASE.replace(/\?.*$/, '') + 'manifest.webmanifest');
    await b.eval(`(() => { try { localStorage.setItem(${JSON.stringify(SAVE_KEY)}, ${JSON.stringify(JSON.stringify(next))}); const cur = JSON.parse(localStorage.getItem('sovereign-origin-os.prefs.v1') || '{}') || {}; cur.version = 1; cur.lang = ${JSON.stringify((next.settings && next.settings.lang) || 'th')}; cur.reduceMotion = ${JSON.stringify(!!(next.settings && next.settings.reduceMotion))}; localStorage.setItem('sovereign-origin-os.prefs.v1', JSON.stringify(cur)); } catch { return false; } return true; })()`);
    await b.goto(BASE);
    await b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 15000, 'boot reload');
    await sleep(240);
    await unlockAudio();
    await sleep(120);
    return next;
  }
  // environment only — clears the decision cards so the scenario starts clean
  const envClock = (clock, extra = {}) => (s) => {
    s.clockMin = clock;
    s.endless = true; // QA lever: long clock jumps must not trip the Day-90 victory gate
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
    s.visitors = JSON.parse(JSON.stringify(defaultVisitorState()));
    return Object.assign(s, extra);
  };
  const trigger = async (sel) => {
    await openTab('warroom');
    await b.click('[data-action="set-speed"][data-speed="4"]');
    await b.waitFor(`!!document.querySelector('${sel}')`, 8000, `card ${sel}`);
    await b.eval(`document.querySelector('[data-action="set-speed"][data-speed="0"]')?.click()`);
    await sleep(240);
  };

  // ── A. fresh boot → base save ──────────────────────────────────────────────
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

  const findVisitor = (pred) => {
    for (let d = 1; d <= 260; d++) {
      const r = visitorSchedule(ws, d).find((e) => !e.rare && pred(e));
      if (r) return r;
    }
    return null;
  };
  const mae1 = findVisitor((e) => e.visitorId === 'mae');
  const somsak1 = findVisitor((e) => e.visitorId === 'somsak');
  const findLeak = () => {
    for (let d = 3; d <= 200; d++) {
      const s = homeSchedule(ws, d).find((e) => e.kind === 'leak');
      if (s) return s;
    }
    return null;
  };
  const leak = findLeak();
  check('schedule supplies a Mae visit, a Somsak visit and a leak event for this world', !!(mae1 && somsak1 && leak), JSON.stringify({ mae: mae1 && mae1.id, somsak: somsak1 && somsak1.id, leak: leak && leak.id }));

  const EN_NAMES = { mae: L('en', 'visitor.persona.mae.name'), somsak: L('en', 'visitor.persona.somsak.name') };
  const EN_GREET = L('en', 'visitor.choice.greet');
  const EN_TURN = L('en', 'visitor.choice.turn_away');
  const EN_LEAK = L('en', 'home.leak.name');
  const EN_ATTEND = L('en', 'home.choice.attend');
  const EN_TRACE = L('en', 'home.choice.trace');

  // ── B. EN visitor card ─────────────────────────────────────────────────────
  await withSave((s) => envClock(mae1.startAbs - 1, { settings: { ...s.settings, lang: 'en' } })(s));
  await trigger('[data-action="visitor-choice"]');
  const ev = await info();
  check('EN visitor card: persona, trait, description, both choices, clip button, hint and banner are all English — no Thai script left',
    ev.kind === 'visitor' && ev.visitor === 'mae' &&
    ev.name.startsWith(EN_NAMES.mae) && ev.name.includes(L('en', 'visitor.trait.kind')) &&
    ev.desc.includes('farm gate') && !THAI.test(ev.cardText) &&
    ev.btns.length === 2 && ev.btns[0].id === 'greet' && ev.btns[0].text.startsWith(EN_GREET) && ev.btns[1].text.startsWith(EN_TURN) && ev.btns.every((x) => !x.disabled) &&
    ev.clipBtn && !ev.clipBtn.disabled && ev.clipBtn.text.startsWith(L('en', 'visitor.clip.btn')) &&
    ev.hint === L('en', 'visitor.card.unseen') &&
    ev.banner.title === L('en', 'visitor.banner.title', { name: EN_NAMES.mae }) && !THAI.test(ev.banner.title + ' ' + ev.banner.detail),
    JSON.stringify({ name: ev.name, btns: ev.btns.map((x) => x.text), hint: ev.hint, clip: ev.clipBtn && ev.clipBtn.text, banner: ev.banner.title }));
  await b.shot('s16d-1440-en-visitor');

  // ── C. EN arrival clip + description overlay ───────────────────────────────
  await b.click('[data-action="visitor-clip"]');
  await b.waitFor(`(() => { const cv = document.querySelector('[data-b="cctv"]'); const cd = document.querySelector('[data-b="clipDesc"]'); return !!(cv && cv.dataset.camPlayback === '1' && cv.dataset.camPlaybackKind === 'visitor' && (cv.dataset.camVisitorClue || '') !== '' && cd && !cd.classList.contains('hidden')); })()`, 4500, 'EN clip playing with clue');
  await sleep(140);
  const cl = await info();
  check('EN arrival clip: the description overlay, clue lines and HUD read in English (no Thai script), overlay visible while playing',
    cl.cv.camPlayback === '1' && cl.cv.camPlaybackKind === 'visitor' &&
    cl.clipDesc && !cl.clipDesc.hidden && cl.clipDesc.text.includes(L('en', 'war.cctv.clipDesc')) &&
    cl.clipDesc.text.includes(L('en', 'visitor.clue.' + (cl.cv.camVisitorClue || 'feed'))) &&
    !THAI.test(cl.clipDesc.text) &&
    cl.cctvSub.includes(L('en', 'war.cctv.subVisitorClip')) && cl.cctvMode.includes('ARRIVAL CLIP') && !THAI.test(cl.cctvMode),
    JSON.stringify({ cv: { p: cl.cv.camPlayback, clue: cl.cv.camVisitorClue }, sub: cl.cctvSub, mode: cl.cctvMode, desc: cl.clipDesc && cl.clipDesc.text }));
  await b.shot('s16d-1440-en-clip');
  await b.click('[data-action="visitor-clip"]');
  await sleep(220);

  // ── D. EN greet + alert feed re-renders when switching TH ↔ EN ─────────────
  await b.click('[data-action="visitor-choice"][data-id="greet"]');
  await b.waitFor(saveWhere(`s.visitors.event === null && s.visitors.log.length >= 1`), 5000, 'EN visitor resolved');
  await sleep(280);
  const gs = await getSave();
  const gEn = await info();
  const gLog = gs.visitors.log[0] || {};
  const enAlert = gEn.alerts.find((x) => x.includes(EN_NAMES.mae) && x.includes(EN_GREET)) || '';
  check('EN greet lands the S16d gift (+700 fresh, −3 stress, +3 XP), trust 1, and the alert feed + toast read in English',
    gLog.choice === 'greet' && gLog.effects.some((e) => e.k === 'kcalFresh' && e.v === 700) && gs.visitors.trust.mae === 1 &&
    enAlert.includes(EN_GREET) && enAlert.includes('+700') && !THAI.test(enAlert) &&
    gEn.toasts.some((x) => x.includes(EN_NAMES.mae)) && !THAI.test(gEn.toasts.filter((x) => x.includes(EN_NAMES.mae)).join(' ')),
    JSON.stringify({ log: gLog.effects, trust: gs.visitors.trust, alert: enAlert }));

  await b.click('[data-action="set-lang"][data-lang="th"]');
  await sleep(320);
  const gTh = await info();
  const thAlert = gTh.alerts.find((x) => x.includes(L('th', 'visitor.persona.mae.name'))) || '';
  check('switching to TH re-renders the same visitor alert in Thai without a reload',
    thAlert.includes(L('th', 'visitor.choice.greet')) && THAI.test(thAlert) && /700/.test(thAlert),
    JSON.stringify({ alert: thAlert }));
  await b.click('[data-action="set-lang"][data-lang="en"]');
  await sleep(320);
  const gEn2 = await info();
  check('switching back to EN restores the English alert and persists settings.lang = en',
    gEn2.alerts.some((x) => x.includes(EN_NAMES.mae) && x.includes(EN_GREET) && !THAI.test(x)) &&
    (await getSave()).settings.lang === 'en',
    JSON.stringify({ alert: gEn2.alerts.find((x) => x.includes(EN_NAMES.mae)) || '', lang: (await getSave()).settings.lang }));

  // ── E. reload keeps EN + trust, card is back to standby ────────────────────
  await b.goto(BASE);
  await b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 15000, 'boot after reload');
  await sleep(300);
  await openTab('warroom');
  const rl = await info();
  const rlSave = await getSave();
  check('after reload in EN: language + trust.mae stay, WAR-ROOM shows standby (no visitor card, no Thai in the banner strip)',
    rlSave.settings.lang === 'en' && rlSave.visitors.trust.mae === 1 && rl.kind === 'idle' && !THAI.test(rl.banner.title + ' ' + rl.banner.detail),
    JSON.stringify({ lang: rlSave.settings.lang, trust: rlSave.visitors.trust, kind: rl.kind, banner: rl.banner.title }));

  // ── F. EN home leak card at 1920×1080 ──────────────────────────────────────
  await b.viewport(1920, 1080);
  await withSave((s) => envClock(leak.startAbs - 1, { settings: { ...s.settings, lang: 'en' } })(s));
  await trigger('[data-action="home-choice"][data-id="attend"]');
  const hl = await info();
  check('1920×1080 EN leak card: translated name + choices + banner, no Thai script, no page scroll, all buttons inside the card',
    hl.kind === 'home' && hl.name.startsWith(EN_LEAK) && !THAI.test(hl.cardText) &&
    hl.btns.map((x) => x.id).join(',') === 'attend,shutoff,ignore_leak' && hl.btns[0].text.startsWith(EN_ATTEND) &&
    hl.banner.title.includes(EN_LEAK) && !THAI.test(hl.banner.title) &&
    hl.doc.sw <= hl.doc.cw + 1 && hl.doc.sh <= hl.doc.ch + 1 && hl.bodyOverflow === false && hl.inCard === true,
    JSON.stringify({ name: hl.name, btns: hl.btns.map((x) => x.text), banner: hl.banner.title, doc: hl.doc, inCard: hl.inCard }));
  await b.shot('s16d-1920-en-leak');
  await b.click('[data-action="home-choice"][data-id="attend"]');
  await b.waitFor(`!!document.querySelector('[data-action="home-choice"][data-id="trace"]')`, 4000, 'EN locate step');
  await sleep(200);
  const hl2 = await info();
  check('EN leak: ATTEND advances to the locate step with translated trace / rush choices',
    hl2.btns.map((x) => x.id).join(',') === 'trace,rush' && hl2.btns[0].text.startsWith(EN_TRACE) && !THAI.test(hl2.cardText),
    JSON.stringify({ btns: hl2.btns.map((x) => x.text) }));

  // ── G. TH leak card at 1280×800 ────────────────────────────────────────────
  await b.viewport(1280, 800);
  await withSave((s) => envClock(leak.startAbs - 1)(s));
  await trigger('[data-action="home-choice"][data-id="attend"]');
  const tl = await info();
  check('1280×800 TH leak card: Thai name + choices, banner WATCH, no page scroll, buttons inside the card',
    tl.kind === 'home' && tl.name.startsWith(L('th', 'home.leak.name')) && THAI.test(tl.cardText) &&
    tl.btns.map((x) => x.id).join(',') === 'attend,shutoff,ignore_leak' &&
    tl.banner.cls.includes('is-watch') && tl.doc.sw <= tl.doc.cw + 1 && tl.doc.sh <= tl.doc.ch + 1 && tl.bodyOverflow === false && tl.inCard === true,
    JSON.stringify({ name: tl.name, doc: tl.doc, inCard: tl.inCard }));
  await b.shot('s16d-1280-th-leak');
  await b.click('[data-action="home-choice"][data-id="attend"]');
  await b.waitFor(`!!document.querySelector('[data-action="home-choice"][data-id="trace"]')`, 4000, 'TH locate step');
  await sleep(160);
  const tl2 = await info();
  check('TH leak: ATTEND advances to the Thai locate step (trace / rush)',
    tl2.btns.map((x) => x.id).join(',') === 'trace,rush' && THAI.test(tl2.cardText),
    JSON.stringify({ btns: tl2.btns.map((x) => x.id) }));

  // ── H. reduce-motion visitor card still renders and works ──────────────────
  await b.viewport(1440, 900);
  await b.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await withSave((s) => envClock(somsak1.startAbs - 1, { settings: { ...s.settings, reduceMotion: true } })(s));
  await trigger('[data-action="visitor-choice"]');
  const rm = await info();
  check('reduce-motion: the visitor card, Thai name, clues hint, banner and both choices render normally (no animation dependency)',
    rm.kind === 'visitor' && rm.visitor === 'somsak' && rm.name.startsWith(L('th', 'visitor.persona.somsak.name')) &&
    rm.btns.length === 2 && rm.btns.every((x) => !x.disabled) && rm.hint.length > 0 && rm.clipBtn && !rm.clipBtn.disabled &&
    rm.banner.cls.includes('is-watch') && rm.banner.title.includes(L('th', 'visitor.persona.somsak.name')) &&
    rm.doc.sw <= rm.doc.cw + 1 && rm.doc.sh <= rm.doc.ch + 1 && rm.bodyOverflow === false && rm.inCard === true,
    JSON.stringify({ name: rm.name, banner: rm.banner.title, chip: rm.chip, doc: rm.doc }));
  await b.click('[data-action="visitor-choice"][data-id="turn_away"]');
  await b.waitFor(saveWhere(`s.visitors.event === null && s.visitors.log.length >= 1`), 5000, 'reduce-motion turn away');
  await sleep(200);
  const rmSave = await getSave();
  check('reduce-motion: TURN AWAY still resolves cleanly (zero effects, refused recorded, card back to standby)',
    rmSave.visitors.log[0].choice === 'turn_away' && (rmSave.visitors.log[0].effects || []).length === 0 && rmSave.visitors.refused.somsak === 1 &&
    (await info()).kind === 'idle',
    JSON.stringify({ log: rmSave.visitors.log[0], refused: rmSave.visitors.refused }));
  await b.shot('s16d-1440-reduced-standby');
  await b.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });

  // ── I. errors ───────────────────────────────────────────────────────────────
  const appErrors = b.errors.filter((e) => !/favicon\.ico/.test(String(e)));
  check('no console errors / uncaught exceptions during the whole S16d run', appErrors.length === 0, JSON.stringify(appErrors).slice(0, 500));
} finally {
  await b.close();
}

const failed = results.filter((r) => !r.ok);
console.log(`\nS16d QA: ${results.length - failed.length}/${results.length} passed`);
if (failed.length) {
  console.log('FAILED:');
  for (const f of failed) console.log(` - ${f.name}${f.detail ? ` — ${String(f.detail).slice(0, 450)}` : ''}`);
  process.exitCode = 1;
}
