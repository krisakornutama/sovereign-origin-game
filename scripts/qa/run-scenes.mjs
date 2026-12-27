// scripts/qa/run-scenes.mjs — S59a + S59c browser QA.
// S59a: LIFE ▸ SENSES overlay (หลับตาฟัง): opens from LIFE, pauses the clock, 3 rounds of
// listen → ask (3 labels) → feedback → done, real AudioEngine cues in the history, wrong + right
// answers, done count, state/save untouched, Esc / Close close and time resumes, Tab trap,
// EN copy, muted note, reduce motion, no console errors.
// S59c: calm console: topbar + SETTINGS toggle → html[data-density="calm"], secondary cards hidden
// on all six tabs while primary cards stay, prefs.uiDensity persisted (save.settings untouched),
// survives a slider change + reload, reset settings → full, layout fit 1024×640 … 1920×1080,
// screenshots .qa/s59-*.png.
// Self-contained: starts its own dev server (QA_PORT default 5195) and Edge/CDP (9398).
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, sleep } from './cdp.mjs';
import { setLang, t, tIn } from '../../src/i18n.js';
import { buildSensesPlan, SENSES_SOUNDS } from '../../src/scenes/engine.js';

const ROOT = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const PORT = Number(process.env.QA_PORT || 5195);
const CDP_PORT = Number(process.env.QA_CDP_PORT || 9398);
const BASE = `http://127.0.0.1:${PORT}/`;
const SAVE_KEY = 'sovereign-origin-os.save.v1';
const PREFS_KEY = 'sovereign-origin-os.prefs.v1';
const QUERY = '?incident=0&title=0&tutorial=0&senses_listen=900&senses_feedback=400';
const SAVE_SETTING_KEYS = 'aiReportAuto,ambienceVolume,autoLights,lang,musicVolume,muted,presetsOpen,reduceMotion,ruleEditorOpen,sfxVolume,speed,volume,warView';
const TABS = ['command', 'energy', 'farm', 'warroom', 'ai', 'life'];
const results = [];
function check(name, cond, detail = '') {
  results.push({ name, ok: !!cond, detail });
  const text = detail ? JSON.stringify(detail).replace(/\s+/g, ' ') : '';
  console.log(`${cond ? 'ok  ' : 'FAIL'} ${name}${text ? ` — ${text.slice(0, 360)}` : ''}`);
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

  b = await launch({ port: CDP_PORT, profile: 'profile-scenes' });
  // Emulate a player WITHOUT OS-level reduced motion, so the motion paths are exercised
  // (the in-game reduce-motion toggle is tested separately in section I).
  try {
    await b.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
  } catch {
    /* older CDP: leave as-is; the motion assertions below accept the reduced fallback */
  }
  setLang('th');
  const T = (k) => t(k);

  const boot = async (query) => {
    await b.goto(BASE + query);
    await b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 20000, 'boot ' + query);
    await sleep(450);
    if (query.includes('title=0')) {
      const hasSave = () => b.eval(`localStorage.getItem(${JSON.stringify(SAVE_KEY)}) !== null`);
      for (let i = 0; i < 12 && !(await hasSave()); i++) await sleep(120);
      if (!(await hasSave())) {
        await b.click('.speed-btn.is-active');
        await sleep(280);
      }
    }
    await b.eval(`(() => { const a = window.OUTPOST_DEBUG && window.OUTPOST_DEBUG.audio(); if (a && !a.master && typeof a.unlock === 'function') a.unlock(); return true; })()`);
    await sleep(260);
  };
  const snap = () =>
    b.eval(`(() => {
      const prefsRaw = localStorage.getItem(${JSON.stringify(PREFS_KEY)});
      let prefs = null; try { prefs = JSON.parse(prefsRaw); } catch {}
      const saveRaw = localStorage.getItem(${JSON.stringify(SAVE_KEY)});
      let save = null; try { save = JSON.parse(saveRaw); } catch {}
      const a = window.OUTPOST_DEBUG && window.OUTPOST_DEBUG.audio ? window.OUTPOST_DEBUG.audio() : null;
      const el = document.getElementById('scene-layer');
      const q = (n) => (el ? el.querySelector('[data-b="' + n + '"]') : null);
      const opts = el ? Array.from(el.querySelectorAll('[data-action="senses-answer"]')) : [];
      const bar = q('sceneTimerBar');
      const ring = el && el.querySelector('.scene-rings > i');
      const note = q('sceneNote');
      const fb = q('sceneFb');
      const stage = q('sceneStage');
      const secondary = Array.from(document.querySelectorAll('.tab.is-active .card--secondary'));
      const cards = Array.from(document.querySelectorAll('.tab.is-active .card'));
      return {
        prefs, prefsRaw,
        save: save ? { clockMin: save.clockMin, worldSeed: save.meta && save.meta.worldSeed, saveVersion: save.meta && save.meta.saveVersion, settings: save.settings, energy: save.energy, resources: save.resources, stress: save.operator && Number.isFinite(save.operator.stress) ? save.operator.stress : null, relief: save.life && save.life.relief ? save.life.relief : null } : null,
        saveRaw,
        hm: (document.querySelector('[data-b="hm"]') || {}).textContent,
        lang: document.documentElement.lang,
        reduce: document.documentElement.dataset.reduceMotion,
        density: document.documentElement.dataset.density || null,
        scene: el ? {
          hidden: el.classList.contains('hidden'),
          ariaHidden: el.getAttribute('aria-hidden'),
          phase: el.dataset.phase || null,
          round: el.dataset.round || null,
          rounds: el.dataset.rounds || null,
          salt: el.dataset.salt || null,
          listenMs: el.dataset.listenMs || null,
          title: (q('sceneTitle') || {}).textContent || '',
          kicker: (q('sceneKicker') || {}).textContent || '',
          desc: (q('sceneDesc') || {}).textContent || '',
          step: (q('sceneStep') || {}).textContent || '',
          close: (q('sceneClose') || {}).textContent || '',
          note: note && !note.classList.contains('hidden') ? note.textContent : null,
          barWidth: bar ? bar.style.width : null,
          barTransition: bar ? bar.style.transition : null,
          ringAnim: ring ? getComputedStyle(ring).animationName : null,
          opts: opts.map((x) => ({ id: x.dataset.id, label: x.textContent })),
          fb: fb ? { text: fb.textContent, cls: fb.className } : null,
          doneTitle: stage && stage.querySelector('.scene-done-title') ? stage.querySelector('.scene-done-title').textContent : null,
          doneSub: q('sceneDoneSub') ? q('sceneDoneSub').textContent : null,
          listenLabel: stage && stage.querySelector('.scene-listen-label') ? stage.querySelector('.scene-listen-label').textContent : null,
          askLabel: stage && stage.querySelector('.scene-q') ? stage.querySelector('.scene-q').textContent : null,
        } : null,
        modalOpen: !!document.querySelector('#modal-root .modal'),
        modalCls: (document.querySelector('#modal-root .modal') || {}).className || '',
        densityBtn: (() => { const d = document.querySelector('[data-b="densityBtn"]'); return d ? { pressed: d.getAttribute('aria-pressed'), on: d.classList.contains('is-on'), title: d.title, icon: !!d.querySelector('svg') } : null; })(),
        setDensityBtn: (() => { const d = document.querySelector('#modal-root [data-b="settings-b-density"]'); return d ? { text: d.textContent, pressed: d.getAttribute('aria-pressed'), on: d.classList.contains('is-on') } : null; })(),
        sensesBtn: (() => { const d = document.querySelector('[data-b="sensesBtn"]'); return d ? { action: d.dataset.action, label: d.textContent, inCard: !!d.closest('.card'), gutter: d.getBoundingClientRect().height } : null; })(),
        activeTab: (document.querySelector('#stage .tab.is-active') || { dataset: {} }).dataset.tab || null,
        cards: { total: cards.length, visible: cards.filter((x) => getComputedStyle(x).display !== 'none').length, secTotal: secondary.length, secHidden: secondary.filter((x) => getComputedStyle(x).display === 'none').length },
        toasts: Array.from(document.querySelectorAll('#toast-root .toast')).map((x) => x.textContent),
        audioHistory: a ? (a.history || []).map((x) => (x && x.name) || String(x)) : null,
        audioMuted: a ? !!a.muted : null,
        noPageScroll: document.documentElement.scrollWidth <= innerWidth + 1 && document.documentElement.scrollHeight <= innerHeight + 1,
      };
    })()`);
  const setTab = async (id) => {
    await b.click(`[data-action="set-tab"][data-tab="${id}"]`);
    await sleep(320);
  };
  /** Find the engine plan for this save + salt that matches the rendered round-1 option ids. */
  const planFor = (save, salt, listenMs, feedbackMs, renderedIds) => {
    const want = renderedIds.slice().sort().join(',');
    const saveWeather = save && save.weather ? (typeof save.weather === 'string' ? save.weather : save.weather.current) || 'SUNNY' : 'SUNNY';
    const blackout = !!(save && save.energy && save.energy.inverter && save.energy.inverter.blackout);
    // The live clock can cross an hour (or weather) boundary between the last save and the open:
    // try the nearby hours and the four weathers until the plan matches the rendered option ids.
    for (const offset of [0, 60, 120, -60, 240, -120]) {
      for (const w of [saveWeather, 'SUNNY', 'CLOUDY', 'HEAVY_RAIN', 'STORM']) {
        const plan = buildSensesPlan({ clockMin: save.clockMin + offset, meta: { worldSeed: save.worldSeed }, weather: { current: w }, energy: { inverter: { blackout } } }, { salt, listenMs, feedbackMs });
        const ids = plan.rounds[0].options.map((o) => o.id).sort().join(',');
        if (ids === want) return plan;
      }
    }
    return null;
  };
  const soundLabel = (id, lang = 'th') => tIn(lang, SENSES_SOUNDS[id].labelKey);

  // ── A. fresh boot → LIFE tab has the SENSES button ─────────────────────────────────────────
  const injClear = await b.send('Page.addScriptToEvaluateOnNewDocument', { source: `try { localStorage.clear(); } catch (e) {}` });
  await boot(QUERY);
  await b.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: injClear.identifier });
  await setTab('life');
  const s0 = await snap();
  check(
    'LIFE tab shows the SENSES entry button (data-action="open-senses", icon + TH label) inside a card; fresh run has no calm class and default prefs uiDensity "full"',
    s0.activeTab === 'life' && s0.sensesBtn && s0.sensesBtn.action === 'open-senses' && s0.sensesBtn.inCard === true && s0.sensesBtn.label === T('life.act.senses') && s0.sensesBtn.label === 'หลับตาฟัง (SENSES)' && s0.density === null && s0.prefs.uiDensity === 'full' && s0.save.settings.uiDensity === undefined,
    { tab: s0.activeTab, btn: s0.sensesBtn, density: s0.density, prefs: s0.prefs && s0.prefs.uiDensity }
  );

  // ── B. open the overlay: pauses time, listen phase ──────────────────────────────────────────
  const beforeOpen = await snap();
  await b.click('[data-b="sensesBtn"]');
  await b.waitFor(`document.getElementById('scene-layer')?.dataset.phase === 'listen'`, 3000, 'scene listen');
  await sleep(120);
  const l1 = await snap();
  check(
    'SENSES opens full-screen: hidden=false, aria-hidden=false, phase "listen", round 1 of 3, TH title/kicker/desc/listen label, timer bar animating from 0',
    l1.scene && l1.scene.hidden === false && l1.scene.ariaHidden === 'false' && l1.scene.phase === 'listen' && l1.scene.round === '1' && l1.scene.rounds === '3' && l1.scene.title === 'หลับตาลง แล้วฟัง' && l1.scene.kicker === T('scene.senses.kicker') && l1.scene.desc === T('scene.senses.desc') && l1.scene.listenLabel === T('scene.senses.listen') && l1.scene.step === '1 / 3' && l1.scene.listenMs === '900' && l1.scene.barWidth === '100%' && String(l1.scene.barTransition).includes('width 900ms') && l1.scene.ringAnim !== 'none' && l1.scene.close === T('scene.senses.quit') && l1.scene.note === null,
    l1.scene
  );
  check('no modal / mixer popover is open while the overlay is up', l1.modalOpen === false && (await b.eval(`!document.querySelector('#mixer-pop:not(.hidden)')`)));
  const hm1 = l1.hm;
  await sleep(950);
  const l2 = await snap();
  check('the game loop pauses while the overlay is open (HUD clock frozen for ~1 s)', l2.hm === hm1, { hm: [hm1, l2.hm] });

  // ── C. round 1: ask → wrong answer → feedback → round 2 ────────────────────────────────────
  await b.waitFor(`document.getElementById('scene-layer')?.dataset.phase === 'ask'`, 3000, 'scene ask 1');
  await sleep(80);
  const a1 = await snap();
  const plan = planFor(beforeOpen.save, Number(a1.scene.salt), 900, 400, a1.scene.opts.map((o) => o.id));
  check(
    'round 1 "ask": three distinct label buttons, each label is a TH sound name; the options match the deterministic engine plan for this run (weather/hour/salt)',
    a1.scene.phase === 'ask' && a1.scene.round === '1' && a1.scene.askLabel === 'ได้ยินเสียงอะไร?' && a1.scene.opts.length === 3 && new Set(a1.scene.opts.map((o) => o.id)).size === 3 && a1.scene.opts.every((o) => o.label === soundLabel(o.id, 'th')) && !!plan && plan.rounds.length === 3,
    { opts: a1.scene.opts, salt: a1.scene.salt }
  );
  if (!plan) throw new Error('could not match the rendered options to an engine plan');
  const cue1 = plan.rounds[0].cue;
  const hist1 = a1.audioHistory || [];
  check(
    'the real AudioEngine cue for round 1 was played while listening (cue in audio history)',
    hist1.includes(cue1) && cue1 === SENSES_SOUNDS[plan.rounds[0].id].cue,
    { cue: cue1, last: hist1.slice(-4) }
  );
  const wrong1 = a1.scene.opts.find((o) => o.id !== plan.rounds[0].answer);
  await b.click(`#scene-layer [data-action="senses-answer"][data-id="${wrong1.id}"]`);
  await sleep(90);
  const f1 = await snap();
  check(
    'a wrong answer shows the gentle feedback (class is-miss, "that was <name>", no fail / no score), same round',
    f1.scene.phase === 'feedback' && f1.scene.round === '1' && f1.scene.fb && f1.scene.fb.cls.includes('is-miss') && f1.scene.fb.text === t('scene.senses.wrong', { name: soundLabel(plan.rounds[0].answer, 'th') }) && f1.scene.opts.length === 0,
    f1.scene.fb
  );
  await b.waitFor(`document.getElementById('scene-layer')?.dataset.phase === 'ask' && document.getElementById('scene-layer')?.dataset.round === '2'`, 3000, 'round 2');

  // ── D. round 2: right answer → feedback ok → round 3 ───────────────────────────────────────
  const a2 = await snap();
  const ids2 = a2.scene.opts.map((o) => o.id);
  const r2 = plan.rounds[1];
  check(
    'round 2 is a different sound from round 1, with its own three labels matching the plan',
    a2.scene.round === '2' && new Set(ids2).size === 3 && ids2.slice().sort().join(',') === r2.options.map((o) => o.id).sort().join(',') && r2.id !== plan.rounds[0].id,
    { ids: ids2, expected: r2.id }
  );
  check('round 2 cue played in the audio history', (a2.audioHistory || []).includes(r2.cue), { cue: r2.cue, last: (a2.audioHistory || []).slice(-4) });
  await b.click(`#scene-layer [data-action="senses-answer"][data-id="${r2.answer}"]`);
  await sleep(90);
  const f2 = await snap();
  check(
    'a right answer shows the positive feedback (class is-ok, "yes — <name>")',
    f2.scene.phase === 'feedback' && f2.scene.fb && f2.scene.fb.cls.includes('is-ok') && f2.scene.fb.text === t('scene.senses.correct', { name: soundLabel(r2.answer, 'th') }),
    f2.scene.fb
  );
  await b.waitFor(`document.getElementById('scene-layer')?.dataset.phase === 'ask' && document.getElementById('scene-layer')?.dataset.round === '3'`, 3000, 'round 3');

  // ── E. round 3: right answer → done "2/3", state untouched ─────────────────────────────────
  const a3 = await snap();
  const r3 = plan.rounds[2];
  await b.click(`#scene-layer [data-action="senses-answer"][data-id="${r3.answer}"]`);
  await b.waitFor(`document.getElementById('scene-layer')?.dataset.phase === 'done'`, 3000, 'scene done');
  await sleep(120);
  const d1 = await snap();
  const beforeDone = await snap();
  check(
    'after round 3 the overlay shows the done card: "2/3" heard, TH done title, step cleared, primary Close label "กลับสู่คอนโซล"',
    d1.scene.phase === 'done' && d1.scene.step === '' && d1.scene.round === null && d1.scene.doneTitle === T('scene.senses.doneTitle') && d1.scene.doneSub === t('scene.senses.doneSub', { n: 2, total: 3 }) && d1.scene.close === T('scene.senses.close') && d1.scene.close === 'กลับสู่คอนโซล',
    { phase: d1.scene.phase, done: [d1.scene.doneTitle, d1.scene.doneSub], close: d1.scene.close }
  );
  const cuesPlayed = [cue1, r2.cue, r3.cue].every((c) => (d1.audioHistory || []).includes(c));
  check('all three round cues were played through the AudioEngine during the session', cuesPlayed, { cues: [cue1, r2.cue, r3.cue] });
  check(
    'while the overlay is open the run is untouched: save (clock, seed, energy, resources, settings) is identical before opening and on the done card (the outcome applies on close); SAVE_VERSION 1',
    beforeOpen.saveRaw === d1.saveRaw || (d1.save && beforeDone.save && beforeDone.save.clockMin === beforeOpen.save.clockMin && beforeDone.save.worldSeed === beforeOpen.save.worldSeed && JSON.stringify(beforeDone.save.energy) === JSON.stringify(beforeOpen.save.energy) && JSON.stringify(beforeDone.save.resources) === JSON.stringify(beforeOpen.save.resources) && JSON.stringify(beforeDone.save.settings) === JSON.stringify(beforeOpen.save.settings)) ,
    { clock: [beforeOpen.save.clockMin, d1.save.clockMin], identicalRaw: beforeOpen.saveRaw === d1.saveRaw }
  );
  check('save.settings has no uiDensity and SAVE_VERSION is still 1', d1.save.saveVersion === 1 && Object.keys(d1.save.settings).sort().join(',') === SAVE_SETTING_KEYS, Object.keys(d1.save.settings).sort());
  await b.shot('s59-senses-done');

  // ── F. Close button → time resumes; reopen → Esc during listen → time resumes ─────────────
  await b.click('#scene-layer [data-action="scene-close"]');
  await sleep(200);
  const c1 = await snap();
  await sleep(1100);
  const c2 = await snap();
  check(
    'Close button hides the overlay (aria-hidden true, no phase) and the clock runs again',
    c1.scene.hidden === true && c1.scene.ariaHidden === 'true' && c1.scene.phase === null && c2.hm !== c1.hm,
    { hidden: c1.scene.hidden, hm: [c1.hm, c2.hm] }
  );
  // S59 Phase 3: finishing all 3 rounds grants a small stress relief once per game day.
  const sBefore = beforeOpen.save.stress;
  const sAfter = c1.save && c1.save.stress;
  const sDay = Math.floor(beforeOpen.save.clockMin / 1440) + 1;
  check(
    'closing a finished SENSES session applies the small relief once: stress −4 (clamped at 0, tiny sim drift allowed), life.relief.senses = game day, clock does not jump back and resumes from the same minute, seed/settings unchanged',
    c1.save && sBefore != null && sAfter != null && (sBefore <= 4 ? sAfter === 0 : Math.abs(sBefore - sAfter - 4) <= 0.6) && c1.save.relief && c1.save.relief.senses === sDay && c1.save.clockMin >= beforeOpen.save.clockMin && c1.save.clockMin <= beforeOpen.save.clockMin + 15 && c1.save.worldSeed === beforeOpen.save.worldSeed && JSON.stringify(c1.save.settings) === JSON.stringify(beforeOpen.save.settings) && c1.save.saveVersion === 1,
    { stress: [sBefore, sAfter], relief: c1.save && c1.save.relief, clock: [beforeOpen.save.clockMin, c1.save && c1.save.clockMin] }
  );
  await b.click('[data-b="sensesBtn"]');
  await b.waitFor(`document.getElementById('scene-layer')?.dataset.phase === 'listen'`, 3000, 'reopen listen');
  await sleep(150);
  await b.shot('s59-senses-listen');
  const reopened = await snap();
  await b.key('Escape');
  await sleep(200);
  const c3 = await snap();
  await sleep(1100);
  const c4 = await snap();
  check(
    'reopening uses a new salt (fresh session); Esc during "listen" closes the overlay, the clock runs again and no second relief is granted',
    reopened.scene.salt !== d1.scene.salt && c3.scene.hidden === true && c3.scene.phase === null && c3.modalOpen === false && c4.hm !== c3.hm && c4.save && c4.save.stress === c1.save.stress && c4.save.relief.senses === c1.save.relief.senses,
    { salts: [d1.scene.salt, reopened.scene.salt], hm: [c3.hm, c4.hm], stress: [c1.save.stress, c4.save && c4.save.stress] }
  );

  // ── G. Tab focus trap inside the overlay ───────────────────────────────────────────────────
  await b.click('[data-b="sensesBtn"]');
  await b.waitFor(`document.getElementById('scene-layer')?.dataset.phase === 'ask'`, 3000, 'tab trap ask');
  await sleep(100);
  const focus0 = await b.eval(`(() => { const a = document.activeElement; return { inScene: !!a.closest('#scene-layer'), key: a.dataset ? a.dataset.action || a.tagName : null }; })()`);
  let stayed = true;
  for (let i = 0; i < 7; i++) {
    await b.key('Tab');
    await sleep(70);
    if (!(await b.eval(`!!document.activeElement.closest('#scene-layer')`))) stayed = false;
  }
  const focusN = await b.eval(`(() => { const a = document.activeElement; return { inScene: !!a.closest('#scene-layer'), key: a.dataset ? a.dataset.action || a.tagName : null }; })()`);
  check(
    'opening the ask phase focuses the first option; 7 Tab presses keep keyboard focus inside #scene-layer (options + Close), never on the page behind',
    focus0.inScene === true && focus0.key === 'senses-answer' && stayed === true && focusN.inScene === true,
    { first: focus0, last: focusN }
  );
  await b.shot('s59-senses-ask');

  // ── H. language EN + muted note ─────────────────────────────────────────────────────────────
  await b.click('#scene-layer [data-action="scene-close"]');
  await sleep(220);
  await b.click('[data-b="settingsBtn"]');
  await b.waitFor(`!!document.querySelector('#modal-root .modal.modal-settings')`, 4000, 'settings modal');
  await sleep(180);
  await b.click('#modal-root [data-action="set-lang"][data-lang="en"]');
  await sleep(480);
  await b.click('#modal-root .modal-actions [data-action="close-modal"]');
  await sleep(250);
  await b.click('[data-b="sensesBtn"]');
  await b.waitFor(`document.getElementById('scene-layer')?.dataset.phase === 'ask'`, 3000, 'EN ask');
  await sleep(100);
  const en1 = await snap();
  const enPlan = planFor(beforeOpen.save, Number(en1.scene.salt), 900, 400, en1.scene.opts.map((o) => o.id));
  await b.click(`#scene-layer [data-action="senses-answer"][data-id="${en1.scene.opts[0].id}"]`);
  await sleep(100);
  const en2 = await snap();
  const enR = enPlan ? enPlan.rounds[0] : null;
  const enExpect = enR ? (en1.scene.opts[0].id === enR.answer ? tIn('en', 'scene.senses.correct') : tIn('en', 'scene.senses.wrong')).replace('{name}', soundLabel(enR.answer, 'en')) : null;
  check(
    'EN: title / desc / ask / option labels / feedback all render in English via t()',
    en1.lang === 'en' && en1.scene.title === 'Close your eyes and listen' && en1.scene.desc === tIn('en', 'scene.senses.desc') && en1.scene.askLabel === 'What did you hear?' && en1.scene.opts.every((o) => o.label === soundLabel(o.id, 'en')) && !!enExpect && en2.scene.fb.text === enExpect,
    { title: en1.scene.title, ask: en1.scene.askLabel, fb: en2.scene.fb && en2.scene.fb.text }
  );
  check('EN: step counter + close label are localized too', en1.scene.step === '1 / 3' && en1.scene.close === 'Leave (Esc)', { step: en1.scene.step, close: en1.scene.close });
  await b.key('Escape');
  await sleep(250);
  await b.click('[data-b="muteBtn"]');
  await sleep(250);
  await b.click('[data-b="sensesBtn"]');
  await b.waitFor(`document.getElementById('scene-layer')?.dataset.phase === 'listen'`, 3000, 'muted listen');
  await sleep(120);
  const mu = await snap();
  check(
    'while muted the overlay shows the EN muted note (and the run is muted in state/prefs)',
    mu.scene.note === tIn('en', 'scene.senses.muted') && mu.audioMuted === true && mu.prefs.muted === true,
    { note: mu.scene.note, muted: mu.audioMuted }
  );
  await b.key('Escape');
  await sleep(250);
  await b.click('[data-b="muteBtn"]');
  await sleep(250);

  // ── I. reduce motion: no ring animation, timer bar full instantly ───────────────────────────
  await b.click('[data-b="settingsBtn"]');
  await b.waitFor(`!!document.querySelector('#modal-root .modal.modal-settings')`, 4000, 'settings modal 2');
  await sleep(180);
  await b.click('#modal-root [data-b="settings-b-motion"]');
  await sleep(220);
  await b.click('#modal-root [data-action="set-lang"][data-lang="th"]');
  await sleep(480);
  await b.click('#modal-root .modal-actions [data-action="close-modal"]');
  await sleep(250);
  await b.click('[data-b="sensesBtn"]');
  await b.waitFor(`document.getElementById('scene-layer')?.dataset.phase === 'listen'`, 3000, 'reduced listen');
  await sleep(90);
  const rm = await snap();
  check(
    'reduce motion: the listening rings have no animation and the timer bar is full at once (width 100%, no transition)',
    rm.reduce === 'on' && rm.scene.ringAnim === 'none' && rm.scene.barWidth === '100%' && (await b.eval(`document.querySelector('#scene-layer [data-b="sceneTimerBar"]').style.transition === 'none'`)),
    { reduce: rm.reduce, anim: rm.scene.ringAnim, bar: rm.scene.barWidth }
  );
  await b.key('Escape');
  await sleep(250);
  await b.click('[data-b="settingsBtn"]');
  await b.waitFor(`!!document.querySelector('#modal-root .modal.modal-settings')`, 4000, 'settings modal 3');
  await sleep(180);
  await b.click('#modal-root [data-b="settings-b-motion"]');
  await sleep(220);
  await b.click('#modal-root .modal-actions [data-action="close-modal"]');
  await sleep(250);

  // ── J. calm console: topbar toggle ──────────────────────────────────────────────────────────
  await setTab('life');
  const calm0 = await snap();
  check('topbar has the focus (calm) button with icon + TH label, not pressed in full mode', calm0.densityBtn && calm0.densityBtn.icon === true && calm0.densityBtn.title === T('top.calm') && calm0.densityBtn.pressed === 'false' && calm0.densityBtn.on === false, calm0.densityBtn);
  await b.click('[data-b="densityBtn"]');
  await sleep(280);
  const calm1 = await snap();
  check(
    'topbar calm button: html[data-density="calm"], button is-on + aria-pressed true, toast shown, prefs.uiDensity "calm", save.settings unchanged (no uiDensity)',
    calm1.density === 'calm' && calm1.densityBtn.on === true && calm1.densityBtn.pressed === 'true' && calm1.toasts.some((x) => x.includes(T('toast.calm_on'))) && calm1.prefs.uiDensity === 'calm' && calm1.save.settings.uiDensity === undefined && calm1.save.saveVersion === 1 && Object.keys(calm1.save.settings).sort().join(',') === SAVE_SETTING_KEYS,
    { density: calm1.density, btn: calm1.densityBtn, prefs: calm1.prefs.uiDensity, toast: calm1.toasts.slice(-1) }
  );
  check('LIFE in calm mode: 4 secondary cards hidden, 2 primary cards (wellbeing + settings) still visible — the SENSES button is still reachable', calm1.cards.secTotal === 4 && calm1.cards.secHidden === 4 && calm1.cards.visible === 2 && calm1.cards.total === 6 && calm1.sensesBtn && calm1.sensesBtn.gutter > 0, calm1.cards);
  await b.shot('s59-calm-life');

  // ── K. calm console across all tabs ─────────────────────────────────────────────────────────
  const perTab = [];
  for (const id of TABS) {
    await setTab(id);
    const tSnap = await snap();
    perTab.push({ id, ...tSnap.cards });
  }
  check(
    'calm mode hides the secondary cards on all six tabs (COMMAND 3, ENERGY 1, FARM 2, WAR ROOM 1, AI 1, LIFE 4) while at least one primary card stays visible everywhere',
    perTab.map((x) => x.id).join(',') === TABS.join(',') && perTab.every((x) => x.secTotal > 0 && x.secHidden === x.secTotal && x.visible >= 1),
    perTab
  );
  await setTab('command');
  await b.shot('s59-calm-command');

  // ── L. slider change preserves calm; settings row mirrors; reload keeps calm ────────────────
  await b.click('[data-b="settingsBtn"]');
  await b.waitFor(`!!document.querySelector('#modal-root .modal.modal-settings')`, 4000, 'settings modal 4');
  await sleep(180);
  const sm = await snap();
  check('SETTINGS GAMEPLAY shows the calm row as ON (btn is-on, aria-pressed true, TH "ON")', sm.setDensityBtn && sm.setDensityBtn.on === true && sm.setDensityBtn.pressed === 'true' && sm.setDensityBtn.text === 'ON', sm.setDensityBtn);
  await b.eval(`(() => { const el = document.querySelector('#modal-root [data-b="settings-input-volume"]'); el.value = '55'; el.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);
  await sleep(300);
  const sl = await snap();
  check(
    'moving the volume slider in the modal keeps calm (prefs.uiDensity still "calm", html still calm, row still ON; volume 0.55 saved on both sides)',
    sl.prefs.volume === 0.55 && sl.prefs.uiDensity === 'calm' && sl.density === 'calm' && sl.save.settings.volume === 0.55 && sl.setDensityBtn && sl.setDensityBtn.on === true && sl.save.settings.uiDensity === undefined,
    { prefs: sl.prefs, density: sl.density, row: sl.setDensityBtn }
  );
  await b.click('#modal-root .modal-actions [data-action="close-modal"]');
  await sleep(250);
  await boot(QUERY);
  await setTab('life');
  const rl = await snap();
  check(
    'after reload: calm persists (html data-density calm, prefs uiDensity "calm", volume 0.55 kept, topbar button on, LIFE secondary cards hidden) — SAVE_VERSION 1',
    rl.density === 'calm' && rl.prefs.uiDensity === 'calm' && rl.prefs.volume === 0.55 && rl.densityBtn.on === true && rl.densityBtn.pressed === 'true' && rl.cards.secHidden === rl.cards.secTotal && rl.save.saveVersion === 1 && rl.save.settings.uiDensity === undefined,
    { density: rl.density, prefs: rl.prefs && { d: rl.prefs.uiDensity, v: rl.prefs.volume }, cards: rl.cards }
  );
  check('and the SENSES overlay still works in calm mode (opens, pauses, Esc closes)', await (async () => {
    await b.click('[data-b="sensesBtn"]');
    await b.waitFor(`document.getElementById('scene-layer')?.dataset.phase === 'listen'`, 3000, 'calm senses listen');
    const hmA = (await snap()).hm;
    await sleep(950);
    const hmB = (await snap()).hm;
    await b.key('Escape');
    await sleep(220);
    const closed = await snap();
    return hmA === hmB && closed.scene.hidden === true;
  })());

  // ── M. reset settings → full mode ───────────────────────────────────────────────────────────
  await b.click('[data-b="settingsBtn"]');
  await b.waitFor(`!!document.querySelector('#modal-root .modal.modal-settings')`, 4000, 'settings modal 5');
  await sleep(180);
  await b.click('#modal-root [data-action="reset-settings"]');
  await sleep(600);
  const rs = await snap();
  check(
    'RESET SETTINGS returns to full mode (html data-density removed, prefs uiDensity "full", row OFF, volume 0.7 back) and LIFE secondary cards are visible again',
    rs.density === null && rs.prefs.uiDensity === 'full' && rs.prefs.volume === 0.7 && rs.setDensityBtn && rs.setDensityBtn.on === false && rs.setDensityBtn.text === 'OFF' && rs.modalOpen === true && rs.cards.secHidden === 0,
    { density: rs.density, prefs: rs.prefs && { d: rs.prefs.uiDensity, v: rs.prefs.volume }, cards: rs.cards }
  );
  await b.eval(`(() => { const d = document.querySelector('#modal-root [data-b="settings-b-density"]'); d.click(); return true; })()`);
  await sleep(300);
  const sm2 = await snap();
  check(
    'the SETTINGS calm row toggles calm on (html calm, row ON, prefs "calm") and the topbar button follows; clicking it from the modal again switches back to full with the full-mode toast',
    sm2.density === 'calm' && sm2.prefs.uiDensity === 'calm' && sm2.setDensityBtn.on === true && sm2.densityBtn.on === true,
    { density: sm2.density, row: sm2.setDensityBtn }
  );
  await b.eval(`(() => { const d = document.querySelector('#modal-root [data-b="settings-b-density"]'); d.click(); return true; })()`);
  await sleep(300);
  const sm3 = await snap();
  check('calm off from the modal: density removed, prefs "full", toast calm_off', sm3.density === null && sm3.prefs.uiDensity === 'full' && sm3.toasts.some((x) => x.includes(T('toast.calm_off'))), { density: sm3.density, toasts: sm3.toasts.slice(-1) });
  await b.click('#modal-root .modal-actions [data-action="close-modal"]');
  await sleep(250);
  await setTab('command');
  await b.shot('s59-full-command');
  await setTab('life');

  // ── N. layout fit: overlay + calm console at four sizes ─────────────────────────────────────
  const sizes = [
    [1024, 640],
    [1280, 800],
    [1440, 900],
    [1920, 1080],
  ];
  const fits = [];
  for (const [w, h] of sizes) {
    await b.viewport(w, h);
    await sleep(280);
    await b.click('[data-b="sensesBtn"]');
    await b.waitFor(`document.getElementById('scene-layer')?.dataset.phase === 'ask'`, 3000, `layout ask ${w}x${h}`);
    await sleep(140);
    const fit = await b.eval(`(() => {
      const el = document.getElementById('scene-layer');
      const inner = el.querySelector('.scene-inner');
      const r = inner.getBoundingClientRect();
      const foot = el.querySelector('.scene-foot').getBoundingClientRect();
      const opts = Array.from(el.querySelectorAll('[data-action="senses-answer"]'));
      const rects = opts.map((o) => o.getBoundingClientRect());
      return {
        vw: innerWidth, vh: innerHeight,
        inVp: r.left >= -1 && r.top >= -1 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1,
        footInVp: foot.bottom <= innerHeight + 1 && foot.top >= -1,
        optsInVp: rects.every((q) => q.left >= -1 && q.right <= innerWidth + 1 && q.top >= -1 && q.bottom <= innerHeight + 1 && q.width >= 40 && q.height >= 22),
        noPageScroll: document.documentElement.scrollWidth <= innerWidth + 1 && document.documentElement.scrollHeight <= innerHeight + 1,
        overflow: inner.scrollWidth <= inner.clientWidth + 1,
      };
    })()`);
    await b.shot(`s59-senses-${w}x${h}`);
    fits.push({ w, h, ...fit });
    await b.key('Escape');
    await sleep(220);
  }
  check(
    'layout 1024×640 / 1280×800 / 1440×900 / 1920×1080: the SENSES overlay (title, options, Close) fits inside the viewport with no page scroll or horizontal overflow',
    fits.every((x) => x.inVp && x.footInVp && x.optsInVp && x.noPageScroll && x.overflow),
    fits.map((x) => ({ s: `${x.w}x${x.h}`, inVp: x.inVp, opts: x.optsInVp, foot: x.footInVp, noPage: x.noPageScroll }))
  );
  const calmFits = [];
  await b.click('[data-b="densityBtn"]');
  await sleep(220);
  for (const [w, h] of sizes) {
    await b.viewport(w, h);
    await sleep(260);
    const cf = await snap();
    calmFits.push({ w, h, density: cf.density, noPage: cf.noPageScroll, hidden: cf.cards.secHidden === cf.cards.secTotal });
  }
  await b.viewport(1440, 900);
  await b.shot('s59-calm-1440x900');
  check(
    'calm console layout at the same four sizes: no page scroll, secondary cards stay hidden, primary cards visible',
    calmFits.every((x) => x.density === 'calm' && x.noPage && x.hidden),
    calmFits
  );
  await b.click('[data-b="densityBtn"]');
  await sleep(220);

  // ── O. no console errors, SAVE_VERSION unchanged ────────────────────────────────────────────
  const fin = await snap();
  const appErrors = b.errors.filter((e) => !/favicon\.ico/.test(String(e)));
  check('no console errors / uncaught exceptions during the whole S59 run', appErrors.length === 0, JSON.stringify(appErrors.slice(0, 6)));
  check('SAVE_VERSION stays 1 and no extra keys were added to save.settings by S59', fin.save.saveVersion === 1 && Object.keys(fin.save.settings).sort().join(',') === SAVE_SETTING_KEYS, Object.keys(fin.save.settings).sort());
  check('screenshots written: .qa/s59-senses-*.png, .qa/s59-calm-*.png, .qa/s59-full-command.png', existsSync(resolve(ROOT, '.qa', 's59-senses-done.png')) && existsSync(resolve(ROOT, '.qa', 's59-senses-ask.png')) && existsSync(resolve(ROOT, '.qa', 's59-calm-life.png')) && existsSync(resolve(ROOT, '.qa', 's59-calm-command.png')) && existsSync(resolve(ROOT, '.qa', 's59-full-command.png')) && existsSync(resolve(ROOT, '.qa', 's59-senses-1440x900.png')));
} catch (err) {
  console.error('S59 scenes QA crashed:', err && err.stack ? err.stack : err);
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
console.log(`\nqa:scenes: ${results.length - failed.length}/${results.length} passed`);
if (failed.length) {
  console.log('FAILED:');
  for (const f of failed) console.log(` - ${f.name}`);
  process.exitCode = 1;
}
