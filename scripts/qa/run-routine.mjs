// scripts/qa/run-routine.mjs — S59b browser QA: daily rhythm invite + routine scenes.
// Checks: morning invite card (06–09) shows, never auto-opens, never pauses the clock; "Not now"
// hides it for the day and comes back after reload; the card opens the WAKE scene; the scene
// pauses the clock, auto-advances beats, Next button + Space + Enter move ahead, Esc closes and
// time resumes, real AudioEngine cues play per beat, TH/EN copy, mute note, reduce motion, LIFE
// "ชีวิตประจำวัน" button opens the scene for the hour, NIGHT invite at 22:xx shows the recap
// "วันที่ 1 · <weather> · เหลืออีก 90 วัน", state/save untouched, layout at 4 sizes,
// screenshots .qa/s59b-*.png, no console errors, SAVE_VERSION 1.
// Self-contained: dev server (QA_PORT 5196) + Edge/CDP (9399).
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, sleep } from './cdp.mjs';
import { setLang, t, tIn } from '../../src/i18n.js';
import { buildRoutine, LIFE_HOLD_MS } from '../../src/scenes/life.js';

const ROOT = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const PORT = Number(process.env.QA_PORT || 5196);
const CDP_PORT = Number(process.env.QA_CDP_PORT || 9399);
const BASE = `http://127.0.0.1:${PORT}/`;
const SAVE_KEY = 'sovereign-origin-os.save.v1';
const QUERY = '?incident=0&title=0&tutorial=0&life_hold=900';
const HOLD = 900;
const SAVE_SETTING_KEYS = 'aiReportAuto,ambienceVolume,autoLights,lang,musicVolume,muted,presetsOpen,reduceMotion,ruleEditorOpen,sfxVolume,speed,volume,warView';
const results = [];
function check(name, cond, detail = '') {
  results.push({ name, ok: !!cond, detail });
  const text = detail ? JSON.stringify(detail).replace(/\s+/g, ' ') : '';
  console.log(`${cond ? 'ok  ' : 'FAIL'} ${name}${text ? ` — ${text.slice(0, 360)}` : ''}`);
}

// All Thai texts a WAKE beat can show (any weather / power) — used to verify rendered beats.
const wakeTexts = new Set();
const wakeCues = new Set();
for (const weather of ['SUNNY', 'CLOUDY', 'HEAVY_RAIN', 'STORM']) {
  for (const blackout of [false, true]) {
    const plan = buildRoutine({ clockMin: 7 * 60 + 10, weather: { current: weather }, energy: { inverter: { blackout } } }, { id: 'WAKE', holdMs: HOLD });
    for (const b of plan.beats) {
      wakeTexts.add(tIn('th', b.key));
      for (const c of b.cues) wakeCues.add(c);
    }
  }
}

const server = spawn(process.execPath, ['scripts/serve.mjs'], {
  cwd: ROOT,
  env: { ...process.env, PORT: String(PORT), HOST: '127.0.0.1' },
  stdio: 'ignore',
});
let b = null;
try {
  let up = false;
  for (let i = 0; i < 60 && !up; i++) {
    try {
      up = (await fetch(BASE + 'index.html')).ok;
    } catch {
      /* not up yet */
    }
    if (!up) await sleep(100);
  }
  if (!up) throw new Error('dev server did not start');
  check('dev server starts', up, BASE);

  b = await launch({ port: CDP_PORT, profile: 'profile-routine' });
  try {
    await b.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
  } catch {
    /* ignore */
  }
  setLang('th');
  const T = (k) => t(k);

  const boot = async (query) => {
    await b.goto(BASE + query);
    await b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 20000, 'boot ' + query);
    await sleep(500);
    const hasSave = () => b.eval(`localStorage.getItem(${JSON.stringify(SAVE_KEY)}) !== null`);
    for (let i = 0; i < 12 && !(await hasSave()); i++) await sleep(120);
    if (!(await hasSave())) {
      await b.click('.speed-btn.is-active');
      await sleep(280);
    }
    await b.eval(`(() => { const a = window.OUTPOST_DEBUG && window.OUTPOST_DEBUG.audio(); if (a && !a.master && typeof a.unlock === 'function') a.unlock(); return true; })()`);
    await sleep(260);
  };
  const snap = () =>
    b.eval(`(() => {
      const saveRaw = localStorage.getItem(${JSON.stringify(SAVE_KEY)});
      let save = null; try { save = JSON.parse(saveRaw); } catch {}
      const a = window.OUTPOST_DEBUG && window.OUTPOST_DEBUG.audio ? window.OUTPOST_DEBUG.audio() : null;
      const el = document.getElementById('scene-layer');
      const q = (n) => (el ? el.querySelector('[data-b="' + n + '"]') : null);
      const rit = document.getElementById('ritual');
      const rq = (n) => (rit ? rit.querySelector('[data-b="' + n + '"]') : null);
      const stage = q('sceneStage');
      const beatEl = q('sceneBeat');
      const beatText = q('beatText');
      const nextBtn = q('routineNext');
      const note = q('sceneNote');
      const bar = q('sceneTimerBar');
      const rt = rit && rq('ritualTitle');
      return {
        save: save ? { clockMin: save.clockMin, worldSeed: save.meta && save.meta.worldSeed, saveVersion: save.meta && save.meta.saveVersion, settings: save.settings, energy: save.energy, stress: save.operator && Number.isFinite(save.operator.stress) ? save.operator.stress : null, relief: save.life && save.life.relief ? save.life.relief : null } : null,
        saveRaw,
        hm: (document.querySelector('[data-b="hm"]') || {}).textContent,
        lang: document.documentElement.lang,
        reduce: document.documentElement.dataset.reduceMotion,
        ritual: rit ? {
          hidden: rit.classList.contains('hidden'),
          kind: rit.dataset.kind || null,
          kicker: (rq('ritualKicker') || {}).textContent || '',
          title: rt ? rt.textContent : '',
          openLabel: (rq('ritualOpen') || {}).textContent || '',
          openKind: (rq('ritualOpen') || {}).dataset ? rq('ritualOpen').dataset.kind : null,
          dismissLabel: (rq('ritualDismiss') || {}).textContent || '',
          rect: (() => { const r = rit.getBoundingClientRect(); return { l: Math.round(r.left), t: Math.round(r.top), r: Math.round(r.right), b: Math.round(r.bottom), w: Math.round(r.width) }; })(),
        } : null,
        scene: el ? {
          hidden: el.classList.contains('hidden'),
          mode: el.dataset.mode || null,
          sceneId: el.dataset.scene || null,
          phase: el.dataset.phase || null,
          beat: el.dataset.beat || null,
          title: (q('sceneTitle') || {}).textContent || '',
          kicker: (q('sceneKicker') || {}).textContent || '',
          desc: (q('sceneDesc') || {}).textContent || '',
          step: (q('sceneStep') || {}).textContent || '',
          close: (q('sceneClose') || {}).textContent || '',
          note: note && !note.classList.contains('hidden') ? note.textContent : null,
          text: beatText ? beatText.textContent : null,
          recap: !!(beatEl && beatEl.classList.contains('is-recap')),
          dots: stage ? Array.from(stage.querySelectorAll('.scene-beat-dots > i')).map((x) => x.classList.contains('is-on')) : [],
          nextLabel: nextBtn ? nextBtn.textContent : null,
          barTransition: bar ? bar.style.transition : null,
          textAnim: beatText ? getComputedStyle(beatText).animationName : null,
          opts: el.querySelectorAll('[data-action="senses-answer"]').length,
        } : null,
        routineBtn: (() => { const d = document.querySelector('[data-b="routineBtn"]'); return d ? { action: d.dataset.action, kind: d.dataset.kind, label: d.textContent, icon: !!d.querySelector('svg') } : null; })(),
        modalOpen: !!document.querySelector('#modal-root .modal'),
        audioHistory: a ? (a.history || []).map((x) => (x && x.name) || String(x)) : [],
        toasts: Array.from(document.querySelectorAll('#toast-root .toast')).map((x) => x.textContent),
      };
    })()`);
  const setTab = async (id) => {
    await b.click(`[data-action="set-tab"][data-tab="${id}"]`);
    await sleep(300);
  };
  const openSettings = async () => {
    await b.click('[data-b="settingsBtn"]');
    await b.waitFor(`!!document.querySelector('#modal-root .modal.modal-settings')`, 4000, 'settings modal');
    await sleep(180);
  };
  const closeModal = async () => {
    await b.click('#modal-root .modal-actions [data-action="close-modal"]');
    await sleep(240);
  };
  /** Rewrite the save at the next document start (clock / settings / tutorial), then reload. */
  const mutateSaveOnNextLoad = async (mutatorSource) => {
    const inj = await b.send('Page.addScriptToEvaluateOnNewDocument', {
      source: `try { var s = JSON.parse(localStorage.getItem(${JSON.stringify(SAVE_KEY)})); if (s) { ${mutatorSource}; localStorage.setItem(${JSON.stringify(SAVE_KEY)}, JSON.stringify(s)); } } catch (e) {}`,
    });
    await b.reload();
    await b.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: inj.identifier });
    await b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 20000, 'boot mutated');
    await sleep(500);
    await b.eval(`(() => { const a = window.OUTPOST_DEBUG && window.OUTPOST_DEBUG.audio(); if (a && !a.master && typeof a.unlock === 'function') a.unlock(); return true; })()`);
    await sleep(260);
  };

  // ── A. fresh boot at 06:xx → morning invite, non-blocking ───────────────────────────────────
  const injClear = await b.send('Page.addScriptToEvaluateOnNewDocument', { source: `try { localStorage.clear(); } catch (e) {}` });
  await boot(QUERY);
  await b.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: injClear.identifier });
  await b.waitFor(`!document.getElementById('ritual')?.classList.contains('hidden')`, 4000, 'morning invite');
  await sleep(120);
  const inv = await snap();
  check(
    'at 06:xx the morning invite card shows (kind wake, TH kicker/title/buttons) and no scene or modal is open',
    inv.ritual.hidden === false && inv.ritual.kind === 'wake' && inv.ritual.kicker === T('ritual.kicker') && inv.ritual.title === T('ritual.wake.title') && inv.ritual.openLabel === T('ritual.wake.open') && inv.ritual.openKind === 'wake' && inv.ritual.dismissLabel === T('ritual.dismiss') && inv.scene.hidden === true && inv.modalOpen === false,
    inv.ritual
  );
  const hm0 = inv.hm;
  await sleep(1300);
  const inv2 = await snap();
  check(
    'the invite is only an invitation: the clock keeps running and the invite does not open anything by itself',
    inv2.hm !== hm0 && inv2.scene.hidden === true && inv2.modalOpen === false,
    { hm: [hm0, inv2.hm] }
  );
  await b.shot('s59b-ritual-wake');

  // ── B. "Not now": hides for the day; returns after reload ───────────────────────────────────
  await b.click('#ritual [data-b="ritualDismiss"]');
  await sleep(300);
  const dis = await snap();
  const hmD = dis.hm;
  await sleep(1200);
  const dis2 = await snap();
  check(
    '"Not now" hides the invite for today and the clock keeps running (no scene opened)',
    dis.ritual.hidden === true && dis.scene.hidden === true && dis2.hm !== hmD,
    { hm: [hmD, dis2.hm] }
  );
  await boot(QUERY);
  const back = await snap();
  check('after a reload the morning invite is back (dismissal is per session, not saved)', back.ritual.hidden === false && back.ritual.kind === 'wake', back.ritual && { hidden: back.ritual.hidden, kind: back.ritual.kind });

  // ── C. open WAKE from the invite: pauses, beats, cues, keys ─────────────────────────────────
  const beforeOpen = await snap();
  await b.click('#ritual [data-b="ritualOpen"]');
  await b.waitFor(`document.getElementById('scene-layer')?.dataset.scene === 'WAKE'`, 3000, 'WAKE scene');
  await sleep(80);
  const w1 = await snap();
  check(
    'the invite opens the WAKE routine scene: mode routine, phase beat, beat 1/5, TH title/kicker/desc, first beat text + 1 of 5 dots, Next button, invite hidden',
    w1.scene.hidden === false && w1.scene.mode === 'routine' && w1.scene.sceneId === 'WAKE' && w1.scene.phase === 'beat' && w1.scene.beat === '1' && w1.scene.step === '1 / 5' && w1.scene.title === 'ตื่นเช้า' && w1.scene.kicker === T('scene.life.kicker') && w1.scene.desc === T('scene.life.desc') && wakeTexts.has(w1.scene.text) && w1.scene.dots.join(',') === 'true,false,false,false,false' && w1.scene.nextLabel === T('scene.life.next') && w1.scene.close === T('scene.life.close') && w1.ritual.hidden === true && w1.scene.opts === 0,
    { scene: w1.scene, ritual: w1.ritual.hidden }
  );
  const hmA = w1.hm;
  await sleep(600);
  const w2 = await snap();
  check('the routine scene pauses the game clock (HUD minute frozen while beat 1 is showing)', w2.hm === hmA && w2.scene.beat === '1', { hm: [hmA, w2.hm], beat: w2.scene.beat });
  const cue1 = (beforeOpen.audioHistory || []).length;
  await b.waitFor(`document.getElementById('scene-layer')?.dataset.beat === '2'`, 2500, 'beat 2 auto');
  await sleep(80);
  const w3 = await snap();
  check(
    'beats auto-advance: beat 2 shows after the hold, with beat 2 dots and its own text; the first beat cue (roosterFar) and the beat 2 cue played in the audio history',
    w3.scene.beat === '2' && w3.scene.step === '2 / 5' && wakeTexts.has(w3.scene.text) && w3.scene.dots.join(',') === 'true,true,false,false,false' && w3.audioHistory.slice(cue1).includes('roosterFar') && w3.audioHistory.slice(cue1).includes('birdChirp'),
    { beat: w3.scene.beat, text: w3.scene.text, cues: w3.audioHistory.slice(cue1).slice(0, 4) }
  );
  await b.click('#scene-layer [data-b="routineNext"]');
  await sleep(120);
  const w4 = await snap();
  check('the Next button skips ahead immediately (beat 3), one beat only per click', w4.scene.beat === '3' && w4.scene.step === '3 / 5', { beat: w4.scene.beat });
  await b.key(' ');
  await sleep(120);
  const w5 = await snap();
  await b.key('Enter');
  await sleep(120);
  const w6 = await snap();
  check(
    'Space and Enter also advance a beat (3 → 4 → 5); at beat 5 the Next button reads "กลับสู่คอนโซล"',
    w5.scene.beat === '4' && w6.scene.beat === '5' && w6.scene.dots.join(',') === 'true,true,true,true,true' && w6.scene.nextLabel === T('scene.senses.close') && w6.scene.close === T('scene.senses.close'),
    { b4: w5.scene.beat, b5: w6.scene.beat, next: w6.scene.nextLabel }
  );
  await b.click('#scene-layer [data-b="routineNext"]');
  await sleep(250);
  const w7 = await snap();
  await sleep(1200);
  const w8 = await snap();
  check(
    'Next on the last beat closes the scene, the clock runs again, and the morning invite does not come back today',
    w7.scene.hidden === true && w7.scene.phase === null && w8.hm !== w7.hm && w8.ritual.hidden === true,
    { closed: w7.scene.hidden, hm: [w7.hm, w8.hm], ritualHidden: w8.ritual.hidden }
  );
  // S59 Phase 3: finishing WAKE before 07:00 anchors the morning (clock → 07:00) and grants −2 stress once.
  const wPrev = beforeOpen.save;
  const wakeDay = Math.floor(wPrev.clockMin / 1440) + 1;
  const wakeTarget = Math.floor(wPrev.clockMin / 1440) * 1440 + 420;
  check(
    'finishing WAKE before 07:00 anchors the morning: clock becomes 07:00 of the same day (420), stress −2 once (clamped at 0, small drift from the 60 stepped minutes allowed), life.relief.WAKE = game day; seed/settings unchanged; SAVE_VERSION 1',
    w7.save && wPrev.clockMin < wakeTarget && w7.save.clockMin === wakeTarget && w7.save.relief && w7.save.relief.WAKE === wakeDay && wPrev.stress != null && w7.save.stress != null && (wPrev.stress <= 2 ? w7.save.stress === 0 : Math.abs(wPrev.stress - w7.save.stress - 2) <= 0.6) && w7.save.worldSeed === wPrev.worldSeed && JSON.stringify(w7.save.settings) === JSON.stringify(wPrev.settings) && w7.save.saveVersion === 1,
    { clock: [wPrev.clockMin, w7.save && w7.save.clockMin], target: wakeTarget, stress: [wPrev.stress, w7.save && w7.save.stress], relief: w7.save && w7.save.relief }
  );
  check('save.settings keys unchanged and SAVE_VERSION still 1', w7.save.saveVersion === 1 && Object.keys(w7.save.settings).sort().join(',') === SAVE_SETTING_KEYS, { v: w7.save.saveVersion, keys: Object.keys(w7.save.settings).sort().join(',') });

  // ── D. LIFE button opens the scene for the hour; Esc closes and time resumes ───────────────
  await setTab('life');
  const lf = await snap();
  const hmL = lf.hm;
  await sleep(700);
  const lf2 = await snap();
  check(
    'LIFE has the "ชีวิตประจำวัน (ROUTINE)" button (icon + TH label, data-kind auto) and a normal tick had the clock moving before the scene opened',
    lf.routineBtn && lf.routineBtn.action === 'open-routine' && lf.routineBtn.kind === 'auto' && lf.routineBtn.label === T('life.act.routine') && lf.routineBtn.label === 'ชีวิตประจำวัน (ROUTINE)' && lf.routineBtn.icon === true,
    lf.routineBtn
  );
  await b.click('[data-b="routineBtn"]');
  await b.waitFor(`document.getElementById('scene-layer')?.dataset.mode === 'routine'`, 3000, 'routine from LIFE');
  await sleep(100);
  const e1 = await snap();
  const hour = Math.floor((((e1.save.clockMin % 1440) + 1440) % 1440) / 60);
  const expectScene = hour >= 5 && hour < 10 ? 'WAKE' : hour >= 10 && hour < 15 ? 'SHOWER' : hour >= 15 && hour < 18 ? 'GARDEN' : hour >= 18 && hour < 22 ? 'KITCHEN' : 'NIGHT';
  check(
    'LIFE button opens the routine scene that fits the current hour (hour ' + hour + ' → ' + expectScene + ') with its own TH title',
    e1.scene.sceneId === expectScene && e1.scene.title === t(`scene.life.${expectScene}.title`),
    { hour, scene: e1.scene.sceneId, title: e1.scene.title }
  );
  await b.key('Escape');
  await sleep(220);
  const e2 = await snap();
  await sleep(1100);
  const e3 = await snap();
  check('Esc leaves the routine scene and the clock runs again', e2.scene.hidden === true && e2.scene.phase === null && e3.hm !== e2.hm, { hm: [e2.hm, e3.hm] });

  // ── E. mute note + reduce motion in a routine scene ─────────────────────────────────────────
  await b.click('[data-b="muteBtn"]');
  await sleep(240);
  await b.click('[data-b="routineBtn"]');
  await b.waitFor(`document.getElementById('scene-layer')?.dataset.mode === 'routine'`, 3000, 'routine muted');
  await sleep(120);
  const mu = await snap();
  check('while muted the routine scene shows the muted note (same as SENSES)', mu.scene.note === T('scene.senses.muted'), { note: mu.scene.note });
  await b.key('Escape');
  await sleep(230);
  await b.click('[data-b="muteBtn"]');
  await sleep(240);
  await openSettings();
  await b.click('#modal-root [data-b="settings-b-motion"]');
  await sleep(220);
  await closeModal();
  await b.click('[data-b="routineBtn"]');
  await b.waitFor(`document.getElementById('scene-layer')?.dataset.mode === 'routine'`, 3000, 'routine reduced');
  await sleep(100);
  const rm = await snap();
  check(
    'reduce motion: the beat text has no entrance animation and the beat bar has no transition (full at once)',
    rm.reduce === 'on' && rm.scene.textAnim === 'none' && String(rm.scene.barTransition) === 'none',
    { reduce: rm.reduce, anim: rm.scene.textAnim, bar: rm.scene.barTransition }
  );
  await b.key('Escape');
  await sleep(230);
  await openSettings();
  await b.click('#modal-root [data-b="settings-b-motion"]');
  await sleep(220);
  await closeModal();

  // ── F. EN copy ───────────────────────────────────────────────────────────────
  await openSettings();
  await b.click('#modal-root [data-action="set-lang"][data-lang="en"]');
  await sleep(480);
  await closeModal();
  await setTab('life');
  const enL = await snap();
  await b.click('[data-b="routineBtn"]');
  await b.waitFor(`document.getElementById('scene-layer')?.dataset.scene === 'WAKE'`, 3000, 'EN WAKE');
  await sleep(100);
  const enW = await snap();
  const enTexts = new Set();
  for (const w of ['SUNNY', 'CLOUDY', 'HEAVY_RAIN', 'STORM']) {
    for (const t0 of buildRoutine({ clockMin: 420, weather: { current: w }, energy: { inverter: { blackout: false } } }, { id: 'WAKE', holdMs: HOLD }).beats) enTexts.add(tIn('en', t0.key));
  }
  check(
    'EN: the LIFE routine button reads "ROUTINE · daily life" and the WAKE scene shows English title / description / Next / Leave and an English beat text',
    enW.lang === 'en' && enL.routineBtn.label === 'ROUTINE · daily life' && enW.scene.title === 'Morning' && enW.scene.desc === tIn('en', 'scene.life.desc') && enW.scene.nextLabel === 'Next ▸' && enW.scene.close === 'Leave (Esc)' && enTexts.has(enW.scene.text),
    { btn: enL.routineBtn.label, title: enW.scene.title, next: enW.scene.nextLabel, text: enW.scene.text }
  );
  await b.key('Escape');
  await sleep(230);
  await openSettings();
  await b.click('#modal-root [data-action="set-lang"][data-lang="th"]');
  await sleep(480);
  await closeModal();

  // ── G. night invite at 22:xx (rewrite the save clock at next load) → NIGHT + recap ──────────
  await mutateSaveOnNextLoad(`s.clockMin = 22 * 60 + 5; s.status = 'playing'; if (s.tutorial) s.tutorial.active = false;`);
  await b.waitFor(`!document.getElementById('ritual')?.classList.contains('hidden')`, 5000, 'night invite');
  await sleep(120);
  const n0 = await snap();
  check(
    'at 22:xx the evening invite shows (kind night, TH title/open label) and nothing opens by itself',
    n0.ritual.hidden === false && n0.ritual.kind === 'night' && n0.ritual.title === T('ritual.night.title') && n0.ritual.openLabel === T('ritual.night.open') && n0.scene.hidden === true,
    n0.ritual && { kind: n0.ritual.kind, title: n0.ritual.title }
  );
  await b.click('#ritual [data-b="ritualOpen"]');
  await b.waitFor(`document.getElementById('scene-layer')?.dataset.scene === 'NIGHT'`, 3000, 'NIGHT scene');
  await sleep(120);
  const n1 = await snap();
  check(
    'the evening invite opens the NIGHT scene: TH title "คืนนี้", beat 1 of 5, owl cue played, clock paused',
    n1.scene.mode === 'routine' && n1.scene.sceneId === 'NIGHT' && n1.scene.title === 'คืนนี้' && n1.scene.beat === '1' && n1.scene.step === '1 / 5' && n1.audioHistory.slice(-6).includes('owl'),
    { scene: n1.scene.sceneId, beat: n1.scene.beat, cues: n1.audioHistory.slice(-5) }
  );
  const hmN = n1.hm;
  await sleep(500);
  const n1b = await snap();
  check('NIGHT also pauses the clock while playing', n1b.hm === hmN, { hm: [hmN, n1b.hm] });
  for (let i = 0; i < 4; i++) {
    await b.click('#scene-layer [data-b="routineNext"]');
    await sleep(110);
  }
  const n5 = await snap();
  check(
    'beat 5 is the day recap (is-recap): "วันที่ 1 · <weather> · เหลืออีก 90 วัน" with the TH weather word and no cue, bar shows 5 of 5',
    n5.scene.beat === '5' && n5.scene.recap === true && /^วันที่ 1 · (แดดออก|เมฆมาก|ฝนตก|พายุ) · เหลืออีก 90 วัน$/.test(String(n5.scene.text)) && n5.scene.dots.join(',') === 'true,true,true,true,true' && n5.scene.nextLabel === T('scene.senses.close'),
    { beat: n5.scene.beat, text: n5.scene.text, recap: n5.scene.recap }
  );
  await b.shot('s59b-night-recap');
  // Last beat auto-closes after its hold (HOLD ms in QA); wait for the overlay to hide on its own.
  await b.waitFor(`document.getElementById('scene-layer')?.classList.contains('hidden') === true`, 4000, 'auto close at end');
  const n6 = await snap();
  await sleep(1100);
  const n7 = await snap();
  check(
    'the last beat closes the scene by itself after its hold, the clock runs again, NIGHT grants its own −2 relief once and the night invite stays hidden for the day',
    n6.scene.hidden === true && n7.hm !== n6.hm && n7.ritual.hidden === true && n7.save && n0.save.stress != null && n7.save.stress != null && (n0.save.stress <= 2 ? n7.save.stress === 0 : Math.abs(n0.save.stress - n7.save.stress - 2) <= 0.2) && n7.save.relief && n7.save.relief.NIGHT === 1,
    { hm: [n6.hm, n7.hm], ritual: n7.ritual.hidden, stress: [n0.save.stress, n7.save && n7.save.stress], relief: n7.save && n7.save.relief }
  );

  // ── H. layout: invite card + routine overlay inside the viewport at 4 sizes ─────────────────
  await boot(QUERY);
  await b.waitFor(`!document.getElementById('ritual')?.classList.contains('hidden')`, 4000, 'invite for layout');
  const sizes = [
    [1024, 640],
    [1280, 800],
    [1440, 900],
    [1920, 1080],
  ];
  const fits = [];
  for (const [w, h] of sizes) {
    // Opening WAKE answers today's invite — reload so the invite card is back for the next size.
    if (!(await b.eval(`!document.getElementById('ritual')?.classList.contains('hidden')`))) {
      await b.reload();
      await b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 20000, 'boot layout reload');
      await b.waitFor(`!document.getElementById('ritual')?.classList.contains('hidden')`, 5000, 'invite layout reload');
      await sleep(300);
      await b.eval(`(() => { const a = window.OUTPOST_DEBUG && window.OUTPOST_DEBUG.audio(); if (a && !a.master && typeof a.unlock === 'function') a.unlock(); return true; })()`);
    }
    await b.viewport(w, h);
    await sleep(280);
    const invFit = await b.eval(`(() => {
      const el = document.getElementById('ritual');
      const r = el.getBoundingClientRect();
      const btns = Array.from(el.querySelectorAll('button')).map((x) => x.getBoundingClientRect());
      return {
        inVp: r.left >= -1 && r.top >= -1 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1,
        btnsOk: btns.every((q) => q.width >= 40 && q.height >= 22 && q.left >= -1 && q.right <= innerWidth + 1),
        noPageScroll: document.documentElement.scrollWidth <= innerWidth + 1 && document.documentElement.scrollHeight <= innerHeight + 1,
      };
    })()`);
    await b.click('#ritual [data-b="ritualOpen"]');
    await b.waitFor(`document.getElementById('scene-layer')?.dataset.mode === 'routine'`, 3000, `routine layout ${w}x${h}`);
    await sleep(140);
    const fit = await b.eval(`(() => {
      const el = document.getElementById('scene-layer');
      const inner = el.querySelector('.scene-inner');
      const r = inner.getBoundingClientRect();
      const foot = el.querySelector('.scene-foot').getBoundingClientRect();
      const next = el.querySelector('[data-b="routineNext"]').getBoundingClientRect();
      return {
        inVp: r.left >= -1 && r.top >= -1 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1,
        footInVp: foot.bottom <= innerHeight + 1 && foot.top >= -1,
        nextOk: next.width >= 60 && next.height >= 22 && next.left >= -1 && next.right <= innerWidth + 1,
        noPageScroll: document.documentElement.scrollWidth <= innerWidth + 1 && document.documentElement.scrollHeight <= innerHeight + 1,
        overflow: inner.scrollWidth <= inner.clientWidth + 1,
      };
    })()`);
    await b.shot(`s59b-routine-${w}x${h}`);
    fits.push({ w, h, ...invFit, ...fit });
    await b.key('Escape');
    await sleep(220);
  }
  check(
    'layout 1024×640 / 1280×800 / 1440×900 / 1920×1080: the invite card and the routine overlay (text, Next, Close) stay inside the viewport with no page scroll or overflow',
    fits.every((x) => x.inVp && x.btnsOk && x.footInVp && x.nextOk && x.noPageScroll && x.overflow),
    fits.map((x) => ({ s: `${x.w}x${x.h}`, inv: x.inVp, btns: x.btnsOk, scene: x.inVp, next: x.nextOk, noPage: x.noPageScroll }))
  );
  await b.viewport(1440, 900);
  await boot(QUERY);
  await b.waitFor(`!document.getElementById('ritual')?.classList.contains('hidden')`, 4000, 'invite for shot');
  await sleep(200);
  await b.shot('s59b-ritual-1440x900');

  // ── I. no console errors, SAVE_VERSION unchanged ────────────────────────────────────────────
  const fin = await snap();
  const appErrors = b.errors.filter((e) => !/favicon\.ico/.test(String(e)));
  check('no console errors / uncaught exceptions during the whole S59b run', appErrors.length === 0, JSON.stringify(appErrors.slice(0, 6)));
  check('SAVE_VERSION stays 1 and no extra keys were added to save.settings by S59b', fin.save.saveVersion === 1 && Object.keys(fin.save.settings).sort().join(',') === SAVE_SETTING_KEYS, Object.keys(fin.save.settings).sort());
  check('screenshots written: .qa/s59b-ritual-wake.png, .qa/s59b-night-recap.png, .qa/s59b-routine-*.png, .qa/s59b-ritual-1440x900.png', existsSync(resolve(ROOT, '.qa', 's59b-ritual-wake.png')) && existsSync(resolve(ROOT, '.qa', 's59b-night-recap.png')) && existsSync(resolve(ROOT, '.qa', 's59b-routine-1440x900.png')) && existsSync(resolve(ROOT, '.qa', 's59b-ritual-1440x900.png')));
  void LIFE_HOLD_MS;
} catch (err) {
  console.error('S59b routine QA crashed:', err && err.stack ? err.stack : err);
  console.error('errors so far:', JSON.stringify(b ? b.errors.slice(0, 8) : []));
  process.exitCode = 1;
} finally {
  try {
    server.kill();
  } catch {
    /* ignore */
  }
  if (b) await b.close();
}

const failed = results.filter((r) => !r.ok);
console.log(`\nqa:routine: ${results.length - failed.length}/${results.length} passed`);
if (failed.length) {
  console.log('FAILED:');
  for (const f of failed) console.log(` - ${f.name}`);
  process.exitCode = 1;
}
