// scripts/qa/run-s20.mjs — S20 browser QA: clip scrubber + outpost side events.
// Covers (through the real app at 1440×900 unless noted):
//   - ▶ CLIP playback shows a real range slider over the timeline; its value advances with the clip
//   - clicking / dragging the slider seeks the clip (canvas camPlaybackP jumps to the chosen spot)
//   - while dragging, playback holds still; after release it resumes from the new spot
//   - stopping playback hides the scrubber; before any clip it stays hidden
//   - a scheduled outpost side event starts by itself in the live loop: OUTPOST_START alert + toast + WAR-ROOM card
//   - gate dog card: category + description + feed / water / shoo, banner WATCH; feed applies real effects and logs
//   - a chosen event leaves the card and goes back to standby; an unanswered one times out silently
//   - layout 1440×900 / 1280×800 with the card and the scrubber: no page scroll, controls inside their boxes
//   - reduce motion still shows and scrubs the clip; EN labels switch; errors: []
// Usage: start `npm run dev` (or set QA_URL), then `node scripts/qa/run-s20.mjs`. Screenshots → .qa/s20-*.png.
import { launch, sleep } from './cdp.mjs';
import { setLang, t } from '../../src/i18n.js';
import { camSchedule, camLastClip } from '../../src/camera.js';
import { homeSchedule } from '../../src/homeEvents.js';
import { visitorSchedule } from '../../src/visitors.js';
import { outpostSchedule, defaultOutpostState, OUTPOST_DEADLINE_MIN } from '../../src/outpostEvents.js';

const BASE = (process.env.QA_URL || 'http://localhost:5173/') + '?incident=0';
const SAVE_KEY = 'sovereign-origin-os.save.v1';
const results = [];
function check(name, cond, detail = '') {
  results.push({ name, ok: !!cond, detail });
  const text = detail ? String(detail).replace(/\s+/g, ' ') : '';
  console.log(`${cond ? 'ok  ' : 'FAIL'} ${name}${text ? ` — ${text.slice(0, 340)}` : ''}`);
}
const L = (lang, key, params) => { setLang(lang); return t(key, params); };
setLang('th');

const b = await launch({ port: 9388, profile: 'profile-s20' });
try {
  const saveExpr = `(() => { try { return JSON.parse(localStorage.getItem(${JSON.stringify(SAVE_KEY)}) || 'null'); } catch { return null; } })()`;
  const getSave = () => b.eval(saveExpr);

  async function unlockAudio() { await b.key('Shift', 'ShiftLeft'); await sleep(140); }
  const setSpeed = async (n) => { await b.click(`[data-action="set-speed"][data-speed="${n}"]`); await sleep(110); };
  async function openTab(tab) {
    await b.click(`[data-action="set-tab"][data-tab="${tab}"]`);
    await b.waitFor(`!!document.querySelector('#stage .tab.is-active[data-tab="${tab}"]')`, 5000, `tab ${tab}`);
    await sleep(260);
  }
  let base = null;
  async function withSave(mutator, { lang = 'th', reduce = false } = {}) {
    const next = mutator(JSON.parse(JSON.stringify(base)));
    await b.goto(BASE.replace(/\?.*$/, '') + 'manifest.webmanifest');
    await b.eval(`(() => { try { localStorage.setItem(${JSON.stringify(SAVE_KEY)}, ${JSON.stringify(JSON.stringify(next))}); } catch { return false; } return true; })()`);
    await b.goto(BASE);
    await b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 15000, 'boot reload');
    await sleep(240);
    await unlockAudio();
    await sleep(120);
    if (reduce) {
      await b.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    } else {
      await b.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
    }
    return next;
  }
  // S22/S26: loading a save with a pending situation/knock/intruder pops a single-layer modal that
  // pauses time. "Decide later" / acknowledge it (the WAR-ROOM card stays available underneath).
  async function dismissPopups(label = 'auto popup') {
    let n = 0;
    for (let round = 0; round < 5; round += 1) {
      const act = await b.eval(`(() => {
        const m = document.querySelector('#modal-root');
        if (!m) return '';
        if (m.querySelector('.decision-modal')) return 'decision-later';
        if (m.querySelector('.intruder-modal')) return 'intruder-ok';
        if (m.querySelector('.knock-modal')) {
          const ok = m.querySelector('.knock-modal [data-action="knock-result-ok"]');
          return ok ? 'knock-result-ok' : (m.querySelector('.knock-modal [data-action="knock-later"]') ? 'knock-later' : '');
        }
        return '';
      })()`);
      if (!act) break;
      await b.click(`#modal-root [data-action="${act}"]`);
      await b.waitFor(`document.querySelectorAll('#modal-root > *').length === 0`, 4000, `${label} (${act})`);
      await sleep(90);
      n += 1;
    }
    return n;
  }
  const sanitize = (s, clock, extra = {}) => {
    s.clockMin = clock;
    s.settings.speed = 0;
    s.settings.lang = 'th';
    s.settings.reduceMotion = false;
    s.weather.current = 'SUNNY';
    if (s.crisis) { s.crisis.active = null; s.crisis.queue = []; }
    s.energy.inverter.blackout = false;
    s.energy.relays.CAMERAS = { on: true, watts: 18 };
    s.energy.relays.LIGHTS = { on: false, watts: 40 };
    s.home.event = null;
    s.home.pendingLeakClock = 0;
    s.visitors.event = null;
    s.outpost = defaultOutpostState();
    return Object.assign(s, extra);
  };
  const makeOutpostEvent = (sched, clock, startedAt = clock) => ({
    id: sched.id, kind: sched.kind, category: sched.category, variant: sched.variant || null,
    day: Math.floor(startedAt / 1440) + 1, startClock: startedAt, deadlineClock: startedAt + OUTPOST_DEADLINE_MIN,
    step: 'decide', accFx: [], choicesUsed: 0,
  });

  const clipInfo = () => b.eval(`(() => {
    const cv = document.querySelector('[data-b="cctv"]');
    const d = cv ? cv.dataset : {};
    const sl = document.querySelector('[data-b="clipSeek"]');
    const wrap = document.querySelector('[data-b="cctvWrap"]');
    const de = document.documentElement;
    const r = sl ? sl.getBoundingClientRect() : null;
    const wr = wrap ? wrap.getBoundingClientRect() : null;
    return {
      playback: d.camPlayback || '', kind: d.camPlaybackKind || '', p: Number(d.camPlaybackP) || 0,
      slider: sl ? {
        hidden: !!sl.hidden, cls: sl.className, value: Number(sl.value), max: Number(sl.max), min: Number(sl.min),
        tag: sl.tagName, type: sl.type || '', label: sl.getAttribute('aria-label') || '', valuetext: sl.getAttribute('aria-valuetext') || '',
        focused: document.activeElement === sl,
        rect: r ? { l: Math.round(r.left), r: Math.round(r.right), t: Math.round(r.top), b: Math.round(r.bottom), w: Math.round(r.width), h: Math.round(r.height) } : null,
        inWrap: !!(r && wr && r.left >= wr.left - 1 && r.right <= wr.right + 1 && r.top >= wr.top - 1 && r.bottom <= wr.bottom + 1 && r.width > 100 && r.height >= 12),
        doc: { sw: de.scrollWidth, sh: de.scrollHeight, cw: de.clientWidth, ch: de.clientHeight },
      } : null,
      playBtn: (() => { const btn = document.querySelector('[data-b="camPlayBtn"]'); return btn ? { txt: btn.textContent.trim(), on: btn.dataset.playing || '' } : null; })(),
    };
  })()`);
  const setSlider = (p, type = 'both') => b.eval(`(() => {
    const sl = document.querySelector('[data-b="clipSeek"]'); if (!sl) return false;
    sl.value = String(Math.round(${Number(p)} * 1000));
    if (${JSON.stringify(type)} !== 'change') sl.dispatchEvent(new Event('input', { bubbles: true }));
    if (${JSON.stringify(type)} !== 'input') sl.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  })()`);
  const dragSlider = (action, p) => b.eval(`(() => {
    const sl = document.querySelector('[data-b="clipSeek"]'); if (!sl) return false;
    if (${JSON.stringify(action)} === 'down') { sl.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 1 })); return true; }
    if (${JSON.stringify(action)} === 'move') { sl.value = String(Math.round(${Number(p)} * 1000)); sl.dispatchEvent(new Event('input', { bubbles: true })); return true; }
    sl.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 1 })); sl.dispatchEvent(new Event('change', { bubbles: true })); return true;
  })()`);

  const cardInfo = () => b.eval(`(() => {
    const body = document.querySelector('[data-b="dmBody"]');
    const oe = body ? body.querySelector('.dm-outpost') : null;
    const btns = body ? Array.from(body.querySelectorAll('[data-action="outpost-choice"]')).map((el) => ({ id: el.dataset.id || '', text: el.textContent.replace(/\\s+/g, ' ').trim(), disabled: !!el.disabled })) : [];
    const name = oe && oe.querySelector('.dm-event-name') ? oe.querySelector('.dm-event-name').textContent.replace(/\\s+/g, ' ').trim() : '';
    const desc = oe && oe.querySelector('.dm-event-desc') ? oe.querySelector('.dm-event-desc').textContent.replace(/\\s+/g, ' ').trim() : '';
    const chip = document.querySelector('[data-b="dmChip"]');
    const bt = document.querySelector('[data-b="bannerTitle"]');
    const bd = document.querySelector('[data-b="bannerDetail"]');
    const de = document.documentElement;
    const card = body ? body.closest('.card') : null;
    const cr = card ? card.getBoundingClientRect() : null;
    const brs = body ? Array.from(body.querySelectorAll('[data-action="outpost-choice"]')).map((el) => el.getBoundingClientRect()) : [];
    const inCard = !!(cr && brs.length && brs.every((r) => r.left >= cr.left - 1 && r.right <= cr.right + 1 && r.top >= cr.top - 1 && r.bottom <= cr.bottom + 1 && r.width > 20 && r.height > 10));
    const toasts = Array.from(document.querySelectorAll('.toast')).map((el) => el.textContent.replace(/\\s+/g, ' ').trim());
    const alerts = Array.from(document.querySelectorAll('.alert-row .alert-title')).slice(0, 10).map((el) => el.textContent.replace(/\\s+/g, ' ').trim());
    return {
      kind: oe ? oe.dataset.kind || '' : '', cat: oe ? oe.dataset.cat || '' : '', name, desc, btns,
      chip: chip ? chip.textContent.trim() : '', chipCls: chip ? chip.className : '',
      bannerTitle: bt ? bt.textContent.trim() : '', bannerDetail: bd ? bd.textContent.trim() : '',
      idle: !!(body && body.querySelector('.dm-idle')),
      inCard, toasts, alerts,
      doc: { sw: de.scrollWidth, sh: de.scrollHeight, cw: de.clientWidth, ch: de.clientHeight },
    };
  })()`);

  // ── A. boot → base save ────────────────────────────────────────────────────
  await b.viewport(1440, 900);
  await b.goto(BASE);
  await b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 15000, 'boot');
  await sleep(300);
  await unlockAudio();
  await setSpeed(0);
  await b.waitFor(saveExpr + ' !== null', 5000, 'first save');
  await sleep(180);
  base = JSON.parse(JSON.stringify(await getSave()));
  const ws = base.meta.worldSeed;
  check('fresh save has the S20 outpost block and numeric worldSeed (SAVE_VERSION 1)', base && base.outpost && base.outpost.event === null && Number.isFinite(ws), JSON.stringify({ ws, outpost: base && base.outpost }));

  // Pick a deterministic finished camera clip for this world (same approach as qa:s16a).
  let clip = null;
  let clipClock = 0;
  for (let d = 3; d <= 40 && !clip; d++) {
    const c = camLastClip(ws, (d - 1) * 1440 + 23 * 60 + 30);
    if (c) { clip = c; clipClock = c.endAbs + 5; }
  }
  check('deterministic camera schedule yields a finished clip for this world', !!clip, JSON.stringify({ clip: clip && `${clip.kind}@D${clip.day}`, clipClock }));

  // ── B. clip scrubber ────────────────────────────────────────────────────────
  await withSave((s) => sanitize(s, clipClock));
  await openTab('warroom');
  await b.waitFor(`!!document.querySelector('[data-b="cctv"]')`, 4000, 'cctv');
  await sleep(140);
  await dismissPopups('clip section popup');
  const liveBefore = await clipInfo();
  await b.click('[data-action="cam-playback"]');
  await b.waitFor(`(() => { const cv = document.querySelector('[data-b="cctv"]'); return cv && cv.dataset.camPlayback === '1'; })()`, 4000, 'playback on');
  await sleep(180);
  const playA = await clipInfo();
  await sleep(420);
  const playB = await clipInfo();
  check('▶ CLIP shows the scrubber: a visible range input with min 0 / max 1000, label, inside the CCTV frame, value advances with playback',
    liveBefore.slider && liveBefore.slider.hidden === true && liveBefore.playback === '0' &&
    playA.playback === '1' && playA.slider && playA.slider.hidden === false && playA.slider.tag === 'INPUT' && playA.slider.type === 'range' &&
    playA.slider.min === 0 && playA.slider.max === 1000 && playA.slider.label === L('th', 'war.cam.playback.seek') && playA.slider.inWrap &&
    playB.slider.value > playA.slider.value && playB.p > playA.p && /\d+%/.test(playA.slider.valuetext || ''),
    JSON.stringify({ before: liveBefore.slider && liveBefore.slider.hidden, a: playA.slider, b: playB.slider, pa: playA.p, pb: playB.p }));

  // click/track jump: 75 % → canvas progress follows
  await setSlider(0.75);
  await sleep(90);
  const seekA = await clipInfo();
  check('clicking / setting the scrubber seeks the clip (canvas progress jumps to ~75 %)',
    Math.abs(seekA.p - 0.75) < 0.12 && seekA.slider.value >= 700 && seekA.slider.value <= 900,
    JSON.stringify({ p: seekA.p, slider: seekA.slider.value }));

  // mouse drag: 25 % while holding → playback holds still; release → resumes
  await dragSlider('down');
  await dragSlider('move', 0.25);
  await sleep(70);
  const holdA = await clipInfo();
  await sleep(360);
  const holdB = await clipInfo();
  await dragSlider('up');
  await sleep(180);
  const afterDrag = await clipInfo();
  check('dragging the scrubber holds the clip still at the dragged spot (~25 %) and releasing resumes playback from there',
    Math.abs(holdA.p - 0.25) < 0.05 && Math.abs(holdB.p - holdA.p) < 0.02 && afterDrag.p > holdB.p + 0.02 &&
    afterDrag.p < 0.65,
    JSON.stringify({ holdA: holdA.p, holdB: holdB.p, after: afterDrag.p }));

  // keyboard + focus: native range input is focusable and exposes the aria label
  const focusInfo = await b.eval(`(() => { const sl = document.querySelector('[data-b="clipSeek"]'); if (!sl) return null; sl.focus(); return { focused: document.activeElement === sl, label: sl.getAttribute('aria-label') || '', tabbable: sl.tabIndex >= 0 }; })()`);
  check('scrubber is keyboard-focusable (native range input, aria-label, tabbable)',
    !!focusInfo && focusInfo.focused === true && focusInfo.tabbable === true && focusInfo.label === L('th', 'war.cam.playback.seek'), JSON.stringify(focusInfo));

  const shotClip = await b.shot('s20-1440-clip-scrub');
  await b.click('[data-action="cam-playback"]');
  await b.waitFor(`(() => { const cv = document.querySelector('[data-b="cctv"]'); return cv && cv.dataset.camPlayback === '0'; })()`, 3000, 'playback off');
  await sleep(120);
  const stopped = await clipInfo();
  check('stopping ▶ CLIP hides the scrubber and restores the live feed',
    stopped.playback === '0' && stopped.slider && stopped.slider.hidden === true && stopped.slider.cls.includes('hidden'),
    JSON.stringify({ playback: stopped.playback, slider: stopped.slider && { hidden: stopped.slider.hidden, cls: stopped.slider.cls } }));

  // ── C. outpost card (injected deterministic gate_dog) ───────────────────────
  let dogSched = null;
  for (let d = 4; d <= 200 && !dogSched; d++) dogSched = outpostSchedule(ws, d).find((e) => e.kind === 'gate_dog') || null;
  check('deterministic outpost schedule gives a gate_dog event for this world', !!dogSched, JSON.stringify({ dogSched }));
  const dogClock = dogSched.startMin + 20 + (dogSched.day - 1) * 1440;
  await withSave((s) => {
    sanitize(s, dogClock);
    s.outpost = defaultOutpostState();
    s.outpost.event = makeOutpostEvent(dogSched, dogClock, dogSched.startAbs);
    s.outpost.stats.gate_dog = 1;
    s.operator.kcalDry = 0; // ensure kcalDry is not clamped from below
    s.food.kcalDry = 50000;
    s.operator.hp = 84;
    s.operator.stress = 20;
    s.operator.stamina = 80;
    s.operator.xp = 100;
    s.farm.water.tankL = 600;
    s.home.parts = 2;
    return s;
  });
  await openTab('warroom');
  await b.waitFor(`!!document.querySelector('[data-b="dmBody"] .dm-outpost[data-kind="gate_dog"]')`, 4000, 'outpost card');
  await sleep(140);
  await dismissPopups('decision popup (injected gate_dog card)');
  await sleep(140);
  const card0 = await cardInfo();
  const saved0 = await getSave();
  check('WAR-ROOM decision card shows the gate dog side event: category, description with minutes, 3 choices, WATCH banner + countdown chip, no page scroll',
    card0.kind === 'gate_dog' && card0.cat === 'gate' && card0.name.includes(L('th', 'outpost.gate_dog.name')) && card0.name.includes(L('th', 'outpost.cat.gate')) &&
    card0.desc === L('th', 'outpost.gate_dog.desc', { m: 100 }) && card0.btns.map((x) => x.id).join(',') === 'feed,water,shoo' &&
    card0.btns.every((x) => !x.disabled) && card0.inCard && card0.bannerTitle === L('th', 'outpost.gate_dog.name') && /\d+/.test(card0.chip) &&
    card0.doc.sw <= card0.doc.cw + 1 && card0.doc.sh <= card0.doc.ch + 1,
    JSON.stringify({ kind: card0.kind, cat: card0.cat, name: card0.name, chip: card0.chip, btns: card0.btns.map((x) => x.id), inCard: card0.inCard, doc: card0.doc, banner: card0.bannerTitle }));
  const shotCard = await b.shot('s20-1440-outpost-card');

  const beforeFeed = { dry: saved0.food.kcalDry, xp: saved0.operator.xp, stress: saved0.operator.stress, stam: saved0.operator.stamina };
  await b.click('[data-action="outpost-choice"][data-id="feed"]');
  await b.waitFor(`(() => { const s = ${saveExpr}; return !!(s && s.outpost && s.outpost.event === null && s.outpost.log && s.outpost.log[0]); })()`, 4000, 'feed saved');
  await sleep(180);
  const saved1 = await getSave();
  const card1 = await cardInfo();
  const log0 = saved1.outpost.log[0];
  check('choosing feed applies real effects (dry −180 kcal, stamina −1, stress −5, XP +4), logs the event and clears the card',
    saved1.food.kcalDry === beforeFeed.dry - 180 && saved1.operator.stamina === beforeFeed.stam - 1 && saved1.operator.stress === beforeFeed.stress - 5 &&
    saved1.operator.xp === beforeFeed.xp + 4 && log0.kind === 'gate_dog' && log0.choice === 'feed' && log0.timeout === false &&
    saved1.outpost.stats.resolved === 1 && card1.kind === '' && card1.idle === true,
    JSON.stringify({ dry: [beforeFeed.dry, saved1.food.kcalDry], stam: [beforeFeed.stam, saved1.operator.stamina], stress: [beforeFeed.stress, saved1.operator.stress], xp: [beforeFeed.xp, saved1.operator.xp], log: log0, after: { kind: card1.kind, idle: card1.idle } }));

  // ── D. natural start in the live loop ───────────────────────────────────────
  let cand = null;
  for (let d = 4; d <= 120 && !cand; d++) {
    const homes = homeSchedule(ws, d);
    const base0 = (d - 1) * 1440;
    for (const s of outpostSchedule(ws, d)) {
      if (s.kind === 'greenhouse_tarp') continue; // needs bad weather; keep the live-loop check deterministic
      const abs = s.startAbs;
      // Keep a generous quiet window around the event: decision popups (S22) pause time, and while
      // the QA dismisses them a few game-minutes can pass at 4×. No home/visitor/cam-intruder event
      // may overlap, so nothing else can hijack the WAR-ROOM card or pop another modal.
      const winA = abs - 2;
      const winB = abs + 20;
      const conflictHome = homes.some((h) => h.startAbs <= winB && h.startAbs + h.deadlineMin >= winA);
      const conflictVis = visitorSchedule(ws, d).some((v) => v.startAbs <= winB + 60 && v.startAbs + 60 >= winA);
      const conflictCam = camSchedule(ws, d).some((c) => c.kind === 'intruder' && base0 + c.startMin <= winB && base0 + c.endMin >= winA);
      if (!conflictHome && !conflictVis && !conflictCam) { cand = s; break; }
    }
  }
  check('deterministic schedule gives a conflict-free outpost event for the live-loop check', !!cand, JSON.stringify({ cand }));
  let natOk = false;
  let natSave = null;
  let natToast = '';
  let natCard = null;
  for (let attempt = 0; attempt < 4 && !natOk; attempt++) {
    const sched = cand;
    await withSave((s) => {
      sanitize(s, sched.startAbs - 1);
      s.settings.speed = 4;
      s.outpost = defaultOutpostState();
      if (Array.isArray(s.alerts)) s.alerts = s.alerts.filter((a) => !String(a.event_key || '').startsWith('OUTPOST_'));
      return s;
    });
    await openTab('warroom');
    try {
      await b.waitFor(`!!document.querySelector('[data-b="dmBody"] .dm-outpost[data-kind="${sched.kind}"]')`, 2600, 'outpost live start');
      natOk = true;
    } catch { natOk = false; }
    if (natOk) {
      await sleep(140); // let the S22 decision popup for the new situation surface
      await dismissPopups('decision popup (live outpost)');
      await setSpeed(0); // saves immediately so the live state is flushed to localStorage
      natToast = await b.eval(`Array.from(document.querySelectorAll('.toast')).map((el) => el.textContent.replace(/\\s+/g, ' ').trim()).join(' | ')`);
      await sleep(180);
      natSave = await getSave();
      await sleep(120);
      natCard = await cardInfo();
    }
  }
  check('a scheduled side event starts by itself in the live loop, raises OUTPOST_START, shows the toast and the WAR-ROOM card',
    natOk && natSave && natSave.outpost.event.kind === cand.kind && Array.isArray(natSave.alerts) && natSave.alerts.some((a) => String(a.event_key).startsWith(`OUTPOST_START:${cand.kind}:`)) &&
    natToast.includes(L('th', `outpost.${cand.kind}.name`)) &&
    natCard && natCard.kind === cand.kind && natCard.btns.length >= 2,
    JSON.stringify({ cand: cand && `${cand.kind}@D${cand.day}`, event: natSave && natSave.outpost && natSave.outpost.event && natSave.outpost.event.kind, alert: !!(natSave && natSave.alerts.some((a) => String(a.event_key).startsWith(`OUTPOST_START:${cand.kind}:`))), toast: natToast, card: natCard && { kind: natCard.kind, btns: natCard.btns.map((x) => x.id) } }));

  // unanswered event times out quietly with no resource change from the event itself
  const toSched = cand;
  let beforeTO = null;
  await withSave((s) => {
    sanitize(s, toSched.startAbs);
    s.outpost = defaultOutpostState();
    s.outpost.event = makeOutpostEvent(toSched, toSched.startAbs);
    s.outpost.event.deadlineClock = toSched.startAbs + 1;
    s.settings.speed = 4;
    beforeTO = { dry: s.food.kcalDry, stress: s.operator.stress, xp: s.operator.xp, parts: s.home.parts, water: s.farm.water.tankL };
    return s;
  });
  await openTab('warroom');
  await sleep(180); // S22: the loaded pending outpost situation pops its decision card first
  await dismissPopups('outpost decision popup');
  try {
    await b.waitFor(`!!document.querySelector('[data-b="dmBody"] .dm-idle:not(.home-working)')`, 5000, 'outpost timeout');
  } catch (e) {
    const dbg = await b.eval(`(() => {
      const m = document.querySelector('#modal-root');
      const s = ${saveExpr};
      return {
        modal: m ? Array.from(m.children).map((x) => x.className) : [], modalTxt: m ? m.textContent.replace(/\\s+/g, ' ').trim().slice(0, 220) : '',
        dmBody: ((document.querySelector('[data-b="dmBody"]') || {}).innerText || '').replace(/\\s+/g, ' ').trim().slice(0, 220),
        saveClock: s && s.clockMin, speed: s && s.settings && s.settings.speed,
        outpost: s && s.outpost && { ev: s.outpost.event && { kind: s.outpost.event.kind, dl: s.outpost.event.deadlineClock }, log: (s.outpost.log || []).length },
        homeEv: s && s.home && s.home.event && { kind: s.home.event.kind, step: s.home.event.step },
        vis: s && s.visitors && s.visitors.event && { kind: s.visitors.event.kind, step: s.visitors.event.step },
        speedBtn: (document.querySelector('[data-action="set-speed"].is-on') || {}).innerText || '',
      };
    })()`);
    console.log('DEBUG timeout wait:', JSON.stringify(dbg));
    throw e;
  }
  await setSpeed(0); // flushes the save
  await sleep(180);
  const toSave = await getSave();
  check('an unanswered side event times out silently (timeout log with zero effects, no XP/part change, stats.ignored +1)',
    toSave.outpost.log[0].timeout === true && toSave.outpost.log[0].choice === 'timeout' && toSave.outpost.log[0].effects.length === 0 &&
    toSave.outpost.stats.ignored === 1 && Math.abs(toSave.operator.stress - beforeTO.stress) < 1 &&
    toSave.operator.xp === beforeTO.xp && toSave.home.parts === beforeTO.parts,
    JSON.stringify({ log: toSave.outpost.log[0], ignored: toSave.outpost.stats.ignored, dry: [beforeTO.dry, toSave.food.kcalDry], xp: [beforeTO.xp, toSave.operator.xp], parts: [beforeTO.parts, toSave.home.parts] }));

  // ── E. responsive + EN + reduce motion with the card ────────────────────────
  await b.viewport(1280, 800);
  await sleep(200);
  const card1280 = await cardInfo().catch(() => null);
  void card1280;
  // inject the card again at 1280 for the responsive check
  const sched1280 = dogSched;
  const clock1280 = sched1280.startMin + 30 + (sched1280.day - 1) * 1440;
  await withSave((s) => {
    sanitize(s, clock1280);
    s.outpost = defaultOutpostState();
    s.outpost.event = makeOutpostEvent(sched1280, clock1280, sched1280.startAbs);
    return s;
  });
  await openTab('warroom');
  await b.waitFor(`!!document.querySelector('[data-b="dmBody"] .dm-outpost[data-kind="gate_dog"]')`, 4000, 'card 1280');
  await sleep(140);
  await dismissPopups('decision popup (1280 card)');
  await sleep(120);
  const cardB = await cardInfo();
  check('1280×800: outpost card and its 3 buttons stay inside the card/viewport, no page scroll',
    cardB.kind === 'gate_dog' && cardB.btns.length === 3 && cardB.inCard && cardB.doc.sw <= cardB.doc.cw + 1 && cardB.doc.sh <= cardB.doc.ch + 1,
    JSON.stringify({ inCard: cardB.inCard, doc: cardB.doc }));

  // EN + reduce motion: labels switch, the clip shows the scrubber but holds still until scrubbed
  const enSched = dogSched;
  const enClock = enSched.startMin + 25 + (enSched.day - 1) * 1440;
  await withSave((s) => {
    sanitize(s, enClock);
    s.settings.lang = 'en';
    s.settings.reduceMotion = true;
    s.outpost = defaultOutpostState();
    s.outpost.event = makeOutpostEvent(enSched, enClock, enSched.startAbs);
    return s;
  }, { lang: 'en', reduce: true });
  await openTab('warroom');
  await b.waitFor(`!!document.querySelector('[data-b="dmBody"] .dm-outpost[data-kind="gate_dog"]')`, 4000, 'EN card');
  await sleep(140);
  await dismissPopups('decision popup (EN card)');
  await sleep(120);
  const enCard = await cardInfo();
  const thai = /[\u0E00-\u0E7F]/;
  const enText = [enCard.name, enCard.desc, enCard.chip, ...enCard.btns.map((x) => x.text)].join(' ');
  check('EN + reduce motion: outpost card labels and choices are English (no Thai left) and the event stays frozen',
    enCard.kind === 'gate_dog' && enCard.name.includes(L('en', 'outpost.gate_dog.name')) && enCard.btns.map((x) => x.id).join(',') === 'feed,water,shoo' &&
    enCard.btns[0].text === L('en', 'outpost.choice.feed') && !thai.test(enText) && /min left/.test(enCard.desc),
    JSON.stringify({ name: enCard.name, desc: enCard.desc, btns: enCard.btns.map((x) => x.text) }));

  // reduce-motion clip: scrubber visible, value holds still, scrubbing moves the frame
  const clipClock2 = clipClock;
  await withSave((s) => {
    sanitize(s, clipClock2);
    s.settings.reduceMotion = true;
    return s;
  }, { reduce: true });
  await openTab('warroom');
  await b.waitFor(`!!document.querySelector('[data-b="cctv"]')`, 4000, 'cctv rm');
  await sleep(140);
  await dismissPopups('reduce-motion clip popup');
  await b.click('[data-action="cam-playback"]');
  await b.waitFor(`(() => { const cv = document.querySelector('[data-b="cctv"]'); return cv && cv.dataset.camPlayback === '1'; })()`, 4000, 'playback rm');
  await sleep(160);
  const rmA = await clipInfo();
  await sleep(300);
  const rmB = await clipInfo();
  await setSlider(0.85);
  await sleep(120);
  const rmC = await clipInfo();
  check('reduce motion: the clip keeps the scrubber, holds still on its own, and seeking moves it to the chosen spot',
    rmA.slider && rmA.slider.hidden === false && Math.abs(rmB.p - rmA.p) < 0.02 && Math.abs(rmC.p - 0.85) < 0.08 && rmC.p !== rmB.p,
    JSON.stringify({ a: rmA.p, b: rmB.p, c: rmC.p }));
  await b.click('[data-action="cam-playback"]');

  const appErrors = b.errors.filter((e) => !/favicon\.ico/.test(String(e)));
  check('no app console errors / uncaught exceptions during the whole S20 run', appErrors.length === 0, JSON.stringify(appErrors.slice(0, 4)).slice(0, 500));
  console.log(`\nS20 QA: ${results.filter((r) => r.ok).length}/${results.length} passed`);
  console.log(`screenshots: ${shotClip} · ${shotCard}`);
  if (results.some((r) => !r.ok)) process.exitCode = 1;
} catch (err) {
  console.error('QA S20 crashed:', err && err.stack ? err.stack : err);
  try { console.error('errors:', JSON.stringify(b.errors.slice(0, 8))); } catch { /* ignore */ }
  process.exitCode = 1;
} finally {
  await b.close();
}
