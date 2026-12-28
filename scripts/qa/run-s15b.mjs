// scripts/qa/run-s15b.mjs — S15b browser QA: audio & mood through the real app.
// Covers: mood mix profile across dawn / day / dusk / night / storm / heavy rain / stress (engine profile +
// data-mood hooks), procedural piano actually ticking + rain bed gain in a real AudioContext, dawn cues
// (rooster / roosterFar / chickens, none before 05:00), auto storm thunder, event → audio mapping
// (RAIN_START, STORM_START, CRISIS:perimeter_breach → intrusionSiren, other crises → siren), REST / MEDITATE /
// STUDY dim overlay + SFX (TH + EN, 1440 + 1280), locked STUDY fires no overlay / no SFX, reduce-motion
// (static dim, no loops, one-shots still recorded, toggle re-arms the piano), no page scroll, no console errors.
// Usage: start `npm run dev` (or set QA_URL), then `node scripts/qa/run-s15b.mjs`.
// Screenshots → .qa/s15b-*.png.
import { readFileSync } from 'node:fs';
import { launch, sleep } from './cdp.mjs';
import { setLang, t } from '../../src/i18n.js';
import { hydrateState } from '../../src/state.js';
import { rest6h, meditate, studySkill } from '../../src/simulation.js';

const BASE = (process.env.QA_URL || 'http://localhost:5173/') + '?incident=0';
const SAVE_KEY = 'sovereign-origin-os.save.v1';
const PREFS_KEY = 'sovereign-origin-os.prefs.v1';
const results = [];
function check(name, cond, detail = '') {
  results.push({ name, ok: !!cond, detail });
  const text = detail ? String(detail).replace(/\s+/g, ' ') : '';
  console.log(`${cond ? 'ok  ' : 'FAIL'} ${name}${text ? ` — ${text.slice(0, cond ? 260 : 1400)}` : ''}`);
}
const L = (lang, key, params) => { setLang(lang); return t(key, params); };
setLang('th');

const b = await launch({ port: 9362, profile: 'profile-s15b' });
try {
  const saveExpr = `(() => { try { return JSON.parse(localStorage.getItem(${JSON.stringify(SAVE_KEY)}) || 'null'); } catch { return null; } })()`;
  const getSave = () => b.eval(saveExpr);
  const hist = () => b.eval(`(window.OUTPOST_DEBUG ? window.OUTPOST_DEBUG.audio().history.map((h) => h.name) : [])`);
  const THUNDER = ['thunderNear', 'thunderRoll', 'thunderDistant'];
  const DAWN = ['rooster', 'roosterFar', 'chickens'];
  const mixInfo = () => b.eval(`(() => {
    const d = window.OUTPOST_DEBUG;
    if (!d) return null;
    const a = d.audio();
    const m = d.mix();
    const el = document.getElementById('mood-overlay');
    const de = document.documentElement;
    return {
      hasDebug: true,
      ctx: !!a.ctx, unlocked: a.unlocked, muted: a.muted,
      engineAmbience: a.ambienceKind, profilePiano: a.profile && a.profile.piano, profileAmbience: a.profile && a.profile.ambience,
      profilePianoOn: a.profile && a.profile.pianoOn, profileRainGain: a.profile && a.profile.rainGain,
      profileGap: a.profile && a.profile.pianoGapMs && a.profile.pianoGapMs[0],
      pianoTimer: !!a.pianoTimer, pianoStep: a.pianoStep,
      rainBed: !!a.rainBed, rainBedGain: a.rainBed ? a.rainBed.g.gain.value : null,
      period: m && m.period, ambience: m && m.ambience, piano: m && m.piano, pianoOn: m && m.pianoOn,
      humGain: m && m.humGain, rainGain: m && m.rainGain, thunderAuto: m && m.thunder && m.thunder.auto,
      thunderFirst: m && m.thunder && m.thunder.firstMs, sfx: m && m.sfx, key: m && m.key,
      dataMood: de.dataset.mood, dataPiano: de.dataset.moodPiano, dataReduce: de.dataset.reduceMotion,
      overlay: el ? { cls: el.className, action: el.dataset.action || null, reduce: el.dataset.reduce || null, pe: getComputedStyle(el).pointerEvents, z: getComputedStyle(el).zIndex, visibility: getComputedStyle(el).visibility, opacity: parseFloat(getComputedStyle(el).opacity), transition: getComputedStyle(el).transitionDuration } : null,
      doc: { sw: de.scrollWidth, sh: de.scrollHeight, cw: de.clientWidth, ch: de.clientHeight },
    };
  })()`);
  const overlayInfo = () => b.eval(`(() => {
    const el = document.getElementById('mood-overlay');
    const c = el.querySelector('.mood-card');
    const cs = getComputedStyle(el);
    const cc = getComputedStyle(c);
    const after = getComputedStyle(c, '::after');
    const r = c.getBoundingClientRect();
    const de = document.documentElement;
    const txt = (sel) => { const x = el.querySelector(sel); return x ? x.textContent : null; };
    return {
      cls: el.className, action: el.dataset.action, reduce: el.dataset.reduce,
      kicker: txt('[data-b="moodKicker"]'), title: txt('[data-b="moodTitle"]'), sub: txt('[data-b="moodSub"]'),
      on: el.classList.contains('is-on'), opacity: parseFloat(cs.opacity), vis: cs.visibility, pe: cs.pointerEvents, z: cs.zIndex,
      transition: cs.transitionDuration, anim: cc.animationName, afterAnim: after.animationName,
      cardInVp: r.left >= 0 && r.top >= 0 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1,
      vp: [innerWidth, innerHeight],
      doc: { sw: de.scrollWidth, sh: de.scrollHeight, cw: de.clientWidth, ch: de.clientHeight },
    };
  })()`);

  async function unlockAudio() {
    // A real keydown unlocks the AudioContext (b.click() uses el.click(), which fires no pointerdown).
    await b.key('Shift', 'ShiftLeft');
    await sleep(160);
    // S36: silence the nature beds/roof/crickets + bird/owl callers so cue history and mix
    // assertions only see the cue under test (same isolation as the other audio QA scripts).
    await b.eval(`(() => {
      const a = window.OUTPOST_DEBUG.audio();
      if (!a || !a.ctx) return false;
      const ctx = a.ctx;
      a._applyNatureBeds = () => {};
      a._syncNature = () => {};
      if (a.natureTimer) { clearTimeout(a.natureTimer); a.natureTimer = 0; }
      for (const bed of [a.breezeBed, a.roofBed, a.cricketBed]) {
        if (bed && bed.g) { const now = ctx.currentTime; bed.g.gain.cancelScheduledValues(now); bed.g.gain.setValueAtTime(0, now); }
      }
      if (!a.__qaRawPlay) {
        a.__qaRawPlay = a.play.bind(a);
        a.play = (name) => {
          if (['birdChirp', 'birdWhistle', 'birdTrill', 'owl'].includes(name)) return;
          return a.__qaRawPlay(name);
        };
      }
      return true;
    })()`);
  }
  async function setSpeed(n) {
    await b.click(`[data-action="set-speed"][data-speed="${n}"]`);
    await b.waitFor(`(() => { const s = ${saveExpr}; return !!(s && s.settings && s.settings.speed === ${n}); })()`, 5000, `speed ${n}`);
    await sleep(160);
  }
  async function withSave(mutator) {
    const save = await getSave();
    const next = mutator(JSON.parse(JSON.stringify(save)));
    await b.goto(BASE.replace(/\?.*$/, '') + 'manifest.webmanifest');
    // S54: device prefs (localStorage) win over the save's device fields — drop them so this crafted
    // fixture's settings (lang / reduceMotion / volume) seed the prefs on the next boot.
    await b.eval(`(() => { try { localStorage.setItem(${JSON.stringify(SAVE_KEY)}, ${JSON.stringify(JSON.stringify(next))}); localStorage.removeItem(${JSON.stringify(PREFS_KEY)}); } catch { return false; } return true; })()`);
    await b.goto(BASE);
    await b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 15000, 'boot reload');
    await sleep(260);
    await unlockAudio();
    await sleep(120);
    return next;
  }
  async function openTab(tab) {
    await b.click(`[data-action="set-tab"][data-tab="${tab}"]`);
    await b.waitFor(`!!document.querySelector('#stage .tab.is-active[data-tab="${tab}"]')`, 5000, `tab ${tab}`);
    await sleep(260);
  }
  async function setLangUi(lang) {
    await b.click(`[data-action="set-lang"][data-lang="${lang}"]`);
    await b.waitFor(`document.documentElement.dataset.lang === ${JSON.stringify(lang)}`, 5000, `lang ${lang}`);
    await sleep(300);
  }
  const waitOverlayHidden = (label) =>
    b.waitFor(`!document.getElementById('mood-overlay').classList.contains('is-on')`, 7000, `${label} overlay hides`);
  // QA timing: the 0.32 s opacity fade can lag under a loaded headless renderer — wait for it.
  const waitOverlayOn = async () => {
    for (let i = 0; i < 30; i += 1) {
      const o = await overlayInfo();
      if (o.on === true && o.opacity > 0.95) return o;
      await sleep(80);
    }
    return overlayInfo();
  };
  // QA timing: day piano gap is 1700–2900 ms (PIANO_VOICINGS.day), so poll until the next note.
  const waitPianoAdvance = async (fromStep) => {
    let m = await mixInfo();
    for (let i = 0; i < 45 && !(m.pianoStep > fromStep); i += 1) {
      await sleep(100);
      m = await mixInfo();
    }
    return m;
  };

  // ── A. fresh boot 1440×900, paused, TH ───────────────────────────────────────
  await b.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
  await b.viewport(1440, 900);
  await b.goto(BASE);
  await b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 15000, 'boot');
  await sleep(300);
  await unlockAudio();
  await setSpeed(0);
  await b.waitFor(saveExpr + ' !== null', 5000, 'first save');
  const s0 = await getSave();
  const base = JSON.parse(JSON.stringify(s0));
  // S53: S41 stops REST / MEDITATE / STUDY when a timed decision is pending (visitor at the gate,
  // knock, outpost side event, crisis). The old fixture always started at Day 1 12:00, where every
  // worldSeed schedules a first visitor around 12:31–13:03: REST was cut short before the "rested"
  // alert (the info cue under test) and MEDITATE ran while the visitor popup held the clock.
  // Dry-run the pure sim on a copy of THIS save to pick a start where REST 6 h, then MEDITATE
  // 20 min and STUDY 45 min all finish without an interruption (deterministic for any seed).
  const quiet = (() => {
    const blob = JSON.parse(readFileSync(new URL('../../data/seed/sovereign-origin.seed.json', import.meta.url), 'utf8'));
    const prep = (clock, study = false) => {
      const s = hydrateState(JSON.parse(JSON.stringify(base)), blob);
      s.clockMin = clock; s.weather.current = 'SUNNY'; s.settings.speed = 0; s.status = 'playing';
      s.operator.stress = study ? 15 : 25; s.operator.stamina = study ? 80 : 60; s.operator.hp = 92; s.operator.sleepDebtH = 0;
      if (study) s.operator.studyCooldownUntil = 0;
      return s;
    };
    for (let start = 6 * 60; start <= 2 * 1440 - 8 * 60; start += 30) {
      const a = prep(start);
      const evRest = rest6h(a, blob);
      if (a.clockMin - start !== 360 || evRest.some((e) => e.type === 'toast' && e.code === 'wellbeing_woken')) continue;
      const bMed = hydrateState(JSON.parse(JSON.stringify(a)), blob);
      const m0 = bMed.clockMin;
      meditate(bMed, blob);
      if (bMed.clockMin - m0 !== 20) continue;
      const c = prep(bMed.clockMin, true);
      const c0 = c.clockMin;
      studySkill(c, blob);
      if (c.clockMin - c0 !== 45) continue;
      return { rest: start, meditate: start + 360, study: start + 380 };
    }
    return null;
  })();
  if (!quiet) throw new Error('S15b QA: no quiet window for REST/MEDITATE/STUDY');
  console.log('QUIET_WINDOW', JSON.stringify(quiet));
  // Deterministic dawn: the fresh boot uses a random seed, whose first morning may be a storm
  // (which changes the piano voicing and ambience bed). Stage a clear day-1 06:00 (weatherSeed 3
  // is all SUNNY on day 1) before reading the dawn mood hooks.
  await withSave((s) => {
    s.clockMin = 6 * 60; s.weather.weatherSeed = 3; s.weather.days = []; s.weather.lastBlockKey = 'qa:0'; s.weather.current = 'SUNNY';
    s.operator.stress = 20; s.settings.speed = 0; return s;
  });
  const info0 = await mixInfo();
  check('fresh boot: QA debug handle present, AudioContext unlocked + created on first gesture, overlay idle (hidden, pointer-events none, z 130)',
    !!info0 && info0.hasDebug && info0.unlocked === true && info0.ctx === true && !!info0.overlay && info0.overlay.cls === 'mood-overlay' && info0.overlay.visibility === 'hidden' && info0.overlay.pe === 'none' && info0.overlay.z === '130',
    JSON.stringify(info0 && { ctx: info0.ctx, unlocked: info0.unlocked, overlay: info0.overlay }));
  check('06:00 fresh boot: mood hooks report dawn (period dawn, piano voicing dawn, day ambience bed) and piano loop is scheduled',
    info0.period === 'dawn' && info0.piano === 'dawn' && info0.ambience === 'day' && info0.profilePiano === 'dawn' && info0.profilePianoOn === true && info0.pianoTimer === true && info0.dataMood === 'dawn' && info0.dataPiano === 'dawn' && info0.sfx.freqScale > 1,
    JSON.stringify({ period: info0.period, piano: info0.piano, ambience: info0.ambience, timer: info0.pianoTimer, dataMood: info0.dataMood, sfx: info0.sfx, hum: info0.humGain }));

  // ── B. dawn cues via real clock (save) ───────────────────────────────────────
  const dawnCases = [
    [1440 + 305, 'rooster', 'Day 2 05:05 → rooster'],
    [1440 + 350, 'roosterFar', 'Day 2 05:50 → far rooster'],
    [1440 + 380, 'chickens', 'Day 2 06:20 → chickens'],
  ];
  for (const [clock, cue, label] of dawnCases) {
    await withSave((s) => { s.clockMin = clock; s.weather.current = 'SUNNY'; s.settings.speed = 0; return s; });
    const h = await hist();
    const m = await mixInfo();
    const dawns = h.filter((n) => DAWN.includes(n));
    check(`dawn cue ${label}: exactly one cue fired, mood is dawn, day ambience, piano loop armed`,
      dawns.length === 1 && dawns[0] === cue && m.period === 'dawn' && m.piano === 'dawn' && m.ambience === 'day' && m.engineAmbience === 'day' && m.dataMood === 'dawn' && m.ctx === true,
      JSON.stringify({ dawns, all: h, period: m.period, engine: m.engineAmbience }));
  }
  await withSave((s) => { s.clockMin = 1440 + 290; s.weather.current = 'SUNNY'; s.settings.speed = 0; return s; }); // 04:50
  const preDawn = await hist();
  const preMix = await mixInfo();
  check('04:50 (before the window): no rooster / chickens cue and the night voicing is active',
    preDawn.filter((n) => DAWN.includes(n)).length === 0 && preMix.period === 'night' && preMix.piano === 'night' && preMix.ambience === 'night' && preMix.humGain === 0.015 && preMix.sfx.freqScale < 1,
    JSON.stringify({ h: preDawn, period: preMix.period, piano: preMix.piano, hum: preMix.humGain, sfx: preMix.sfx }));

  // ── C. mood profiles across day / dusk / night / stress / storm / heavy rain / cloudy ──
  await withSave((s) => { s.clockMin = 12 * 60; s.weather.current = 'SUNNY'; s.operator.stress = 20; s.settings.speed = 0; return s; });
  const dayA = await mixInfo();
  const step0 = dayA.pianoStep;
  const dayB = await waitPianoAdvance(step0);
  check('12:00 sunny (stress 20): day mix (day ambience + piano, hum 0.022, no rain / thunder, SFX neutral) and the procedural piano really advances notes',
    dayA.period === 'day' && dayA.piano === 'day' && dayA.ambience === 'day' && dayA.profilePiano === 'day' && dayA.profileAmbience === 'day' && dayA.humGain === 0.022 && dayA.rainGain === 0 && dayA.profileRainGain === 0 && dayA.thunderAuto === false && dayA.sfx.freqScale === 1 && dayA.sfx.gainScale <= 1 && dayA.dataMood === 'day' && dayA.pianoTimer === true && dayB.pianoStep > step0,
    JSON.stringify({ period: dayA.period, piano: dayA.piano, hum: dayA.humGain, sfx: dayA.sfx, step0, step1: dayB.pianoStep }));
  const dayGap = dayA.profileGap;

  await withSave((s) => { s.clockMin = 18 * 60; s.weather.current = 'SUNNY'; s.operator.stress = 20; s.settings.speed = 0; return s; });
  const duskA = await mixInfo();
  check('18:00 dusk: dusk piano voicing, day ambience bed, SFX slightly lower than daytime',
    duskA.period === 'dusk' && duskA.piano === 'dusk' && duskA.ambience === 'day' && duskA.profilePiano === 'dusk' && duskA.sfx.freqScale < 1 && duskA.sfx.freqScale > 0.84 && duskA.dataMood === 'dusk',
    JSON.stringify({ period: duskA.period, piano: duskA.piano, ambience: duskA.ambience, sfx: duskA.sfx }));

  await withSave((s) => { s.clockMin = 23 * 60; s.weather.current = 'SUNNY'; s.operator.stress = 20; s.settings.speed = 0; return s; });
  const nightA = await mixInfo();
  check('23:00 night: night ambience + lower/slower night piano (gap > day gap), softer lower SFX',
    nightA.period === 'night' && nightA.piano === 'night' && nightA.ambience === 'night' && nightA.profilePiano === 'night' && nightA.profileAmbience === 'night' && nightA.engineAmbience === 'night' && nightA.humGain === 0.015 && nightA.profileGap > dayGap && nightA.sfx.freqScale < dayA.sfx.freqScale && nightA.sfx.gainScale < dayA.sfx.gainScale && nightA.dataMood === 'night',
    JSON.stringify({ period: nightA.period, gap: nightA.profileGap, dayGap, sfx: nightA.sfx, hum: nightA.humGain }));

  await withSave((s) => { s.clockMin = 12 * 60; s.weather.current = 'SUNNY'; s.operator.stress = 85; s.settings.speed = 0; return s; });
  const stressA = await mixInfo();
  check('12:00 with stress 85: tense piano voicing + sharper, slightly louder SFX',
    stressA.period === 'day' && stressA.piano === 'tense' && stressA.profilePiano === 'tense' && stressA.dataPiano === 'tense' && stressA.sfx.freqScale > dayA.sfx.freqScale && stressA.sfx.gainScale > dayA.sfx.gainScale && stressA.key !== dayA.key,
    JSON.stringify({ piano: stressA.piano, sfx: stressA.sfx, daySfx: dayA.sfx, key: stressA.key }));

  await withSave((s) => { s.clockMin = 12 * 60; s.weather.weatherSeed = 3; s.weather.days = []; s.weather.lastBlockKey = 'qa:0'; s.weather.current = 'STORM'; s.operator.stress = 20; s.settings.speed = 0; return s; });
  const stormA = await mixInfo();
  let stormThunder = [];
  try {
    await b.waitFor(`window.OUTPOST_DEBUG.audio().history.some((h) => ['thunderNear', 'thunderRoll', 'thunderDistant'].includes(h.name))`, 9500, 'auto storm thunder');
  } catch { /* checked below */ }
  stormThunder = (await hist()).filter((n) => THUNDER.includes(n));
  const stormB = await mixInfo();
  check('12:00 storm: storm ambience + storm voicing, hum 0.05, rain bed on (looping source, gain rising), auto-thunder fires one of the three variants within ~9 s',
    stormA.period === 'day' && stormA.ambience === 'storm' && stormA.piano === 'storm' && stormA.profileAmbience === 'storm' && stormA.engineAmbience === 'storm' && stormA.humGain === 0.05 && stormA.rainGain >= 0.07 && stormA.thunderAuto === true && stormB.rainBed === true && stormB.rainBedGain > 0.02 && stormThunder.length >= 1,
    JSON.stringify({ ambience: stormA.ambience, piano: stormA.piano, rainGain: stormA.rainGain, first: stormA.thunderFirst, thunder: stormThunder, rainBed: stormB.rainBed, bedGain: stormB.rainBedGain && stormB.rainBedGain.toFixed(3) }));

  await withSave((s) => { s.clockMin = 12 * 60; s.weather.weatherSeed = 3; s.weather.days = []; s.weather.lastBlockKey = 'qa:0'; s.weather.current = 'HEAVY_RAIN'; s.operator.stress = 20; s.settings.speed = 0; return s; });
  const heavyA = await mixInfo();
  check('12:00 heavy rain: day ambience + day piano, lighter rain bed (0.04), occasional auto-thunder (first ≥ 18 s, not immediate)',
    heavyA.period === 'day' && heavyA.ambience === 'day' && heavyA.piano === 'day' && heavyA.rainGain > 0 && heavyA.rainGain < stormA.rainGain && heavyA.profileRainGain === heavyA.rainGain && heavyA.thunderAuto === true && heavyA.thunderFirst && heavyA.thunderFirst[0] >= 18000,
    JSON.stringify({ ambience: heavyA.ambience, piano: heavyA.piano, rainGain: heavyA.rainGain, first: heavyA.thunderFirst }));

  await withSave((s) => { s.clockMin = 12 * 60; s.weather.current = 'CLOUDY'; s.operator.stress = 20; s.settings.speed = 0; return s; });
  const cloudyA = await mixInfo();
  check('12:00 cloudy: no rain bed and no auto-thunder',
    cloudyA.rainGain === 0 && cloudyA.thunderAuto === false && cloudyA.ambience === 'day' && cloudyA.piano === 'day',
    JSON.stringify({ rainGain: cloudyA.rainGain, thunderAuto: cloudyA.thunderAuto }));

  // ── D. simulation events → audio mapping through the real processEvents bridge ──
  const seq = await b.eval(`(() => {
    const d = window.OUTPOST_DEBUG; const a = d.audio(); const before = a.history.length;
    d.events([
      { type: 'alert', alert: { event_key: 'RAIN_START:0', severity: 'info', titleKey: 'alert.rain_start', titleParams: { day: 2 } } },
      { type: 'alert', alert: { event_key: 'STORM_START:1', severity: 'warn', titleKey: 'alert.storm_start', titleParams: { day: 2 } } },
      { type: 'alert', alert: { event_key: 'CRISIS:perimeter_breach:0', severity: 'warn', titleKey: 'alert.crisis_start', titleParams: { event: 'perimeter_breach' }, source: 'crisis' } },
      { type: 'alert', alert: { event_key: 'CRISIS:thermal_spike:0', severity: 'critical', titleKey: 'alert.crisis_start', titleParams: { event: 'thermal_spike' }, source: 'crisis' } },
    ]);
    return a.history.slice(before).map((h) => h.name);
  })()`);
  check('event → audio: RAIN_START → rainLight; STORM_START → rainLight + thunderNear (S24 soft onset, no heavy burst); CRISIS:perimeter_breach → intrusionSiren; other CRISIS critical → siren',
    JSON.stringify(seq) === JSON.stringify(['rainLight', 'rainLight', 'thunderNear', 'intrusionSiren', 'siren']),
    JSON.stringify(seq));

  // ── E. REST / MEDITATE dim overlay + SFX (TH, 1440×900) ──────────────────────
  await withSave((s) => { Object.assign(s, JSON.parse(JSON.stringify(base))); s.clockMin = quiet.rest; s.weather.current = 'SUNNY'; s.operator.stress = 25; s.operator.stamina = 60; s.settings.speed = 0; s.settings.lang = 'th'; s.settings.reduceMotion = false; return s; });
  await openTab('life');
  const beforeRest = await hist();
  await b.click('#tab-life [data-action="rest"]');
  const restOv = await waitOverlayOn();
  const afterRest = await hist();
  const expRest = { kicker: L('th', 'mood.rest.kicker'), title: L('th', 'mood.rest.title'), sub: L('th', 'mood.rest.sub') };
  check('REST: dim overlay appears (is-rest, visible, full opacity, pointer-events none, z 130) with TH copy, breathing card animation + hairline animation, overlay inside card fits viewport',
    restOv.on === true && restOv.action === 'rest' && /is-rest/.test(restOv.cls) && restOv.opacity > 0.9 && restOv.vis === 'visible' && restOv.pe === 'none' && restOv.z === '130' && restOv.kicker === expRest.kicker && restOv.title === expRest.title && restOv.sub === expRest.sub && restOv.anim === 'mood-rise' && restOv.afterAnim === 'mood-line-rest' && restOv.cardInVp === true && restOv.vp[0] === 1440,
    JSON.stringify({ ov: restOv, exp: expRest }));
  check('REST: plays the rest pad + the rested info cue, and no page scroll / overflow appears while the dim is open',
    afterRest.length > beforeRest.length && afterRest.includes('rest') && afterRest.includes('info') && restOv.doc.sw <= restOv.doc.cw + 1 && restOv.doc.sh <= restOv.doc.ch + 1,
    JSON.stringify({ added: afterRest.slice(beforeRest.length), doc: restOv.doc }));
  await b.shot('s15b-1440-rest-overlay');
  await waitOverlayHidden('rest');
  let restGone = await overlayInfo();
  for (let i = 0; i < 30 && restGone.vis !== 'hidden'; i += 1) {
    await sleep(80);
    restGone = await overlayInfo();
  }
  check('REST overlay fades away by itself (no is-on, hidden again, card no longer animating) while the clock has advanced 6 h',
    restGone.on === false && restGone.vis === 'hidden' && restGone.anim === 'none',
    JSON.stringify({ on: restGone.on, vis: restGone.vis, anim: restGone.anim }));

  const clockBeforeMed = (await getSave()).clockMin;
  await b.click('#tab-life [data-action="meditate"]');
  const medOv = await waitOverlayOn();
  const afterMed = await hist();
  const expMed = { kicker: L('th', 'mood.meditate.kicker'), title: L('th', 'mood.meditate.title'), sub: L('th', 'mood.meditate.sub') };
  const saveAfterMed = await getSave();
  const addedMed = afterMed.filter((n) => n === 'meditate').length - beforeRest.filter((n) => n === 'meditate').length;
  check('MEDITATE: singing-bowl cue + violet dim overlay (is-meditate) with TH copy, bowl hairline animation, clock +20 game-min',
    medOv.on === true && /is-meditate/.test(medOv.cls) && medOv.opacity > 0.9 && medOv.title === expMed.title && medOv.kicker === expMed.kicker && medOv.sub === expMed.sub && medOv.anim === 'mood-rise' && medOv.afterAnim === 'mood-line-meditate' && addedMed === 1 && saveAfterMed.clockMin === clockBeforeMed + 20,
    JSON.stringify({ ov: medOv, exp: expMed, added: afterMed.slice(beforeRest.length), clockBeforeMed, clockAfter: saveAfterMed.clockMin }));
  await b.shot('s15b-1440-meditate-overlay');
  await waitOverlayHidden('meditate');

  // ── F. STUDY: book-open SFX + overlay only when the study really runs ────────
  await withSave((s) => {
    Object.assign(s, JSON.parse(JSON.stringify(base)));
    s.clockMin = quiet.study; s.weather.current = 'SUNNY'; s.settings.speed = 0; s.settings.lang = 'th'; s.settings.reduceMotion = false;
    s.operator.stress = 15; s.operator.stamina = 80; s.operator.hp = 92; s.operator.sleepDebtH = 0; s.operator.studyCooldownUntil = 0;
    return s;
  });
  await openTab('life');
  const hBeforeStudy = await hist();
  await b.click('#tab-life [data-action="study"]');
  const studyOv = await waitOverlayOn();
  const hAfterStudy = await hist();
  const expStudy = { kicker: L('th', 'mood.study.kicker'), title: L('th', 'mood.study.title'), sub: L('th', 'mood.study.sub') };
  const addedStudy = hAfterStudy.filter((n) => n === 'study').length - hBeforeStudy.filter((n) => n === 'study').length;
  check('STUDY (available): book-open cue + amber dim overlay (is-study) with TH copy, study hairline animation',
    studyOv.on === true && /is-study/.test(studyOv.cls) && studyOv.opacity > 0.9 && studyOv.kicker === expStudy.kicker && studyOv.title === expStudy.title && studyOv.sub === expStudy.sub && studyOv.anim === 'mood-rise' && studyOv.afterAnim === 'mood-line-study' && addedStudy === 1,
    JSON.stringify({ ov: studyOv, exp: expStudy, added: hAfterStudy.slice(hBeforeStudy.length) }));
  await b.shot('s15b-1440-study-overlay');
  await waitOverlayHidden('study');
  await sleep(760);
  const hBeforeLocked = await hist();
  const clockBeforeLocked = (await getSave()).clockMin;
  await b.click('#tab-life [data-action="study"]'); // still on cooldown → locked
  await sleep(360);
  const lockedOv = await overlayInfo();
  const hAfterLocked = await hist();
  check('STUDY while on cooldown: no overlay, no study SFX, clock does not advance (toast only)',
    lockedOv.on === false && hAfterLocked.filter((n) => n === 'study').length === hBeforeLocked.filter((n) => n === 'study').length && (await getSave()).clockMin === clockBeforeLocked,
    JSON.stringify({ on: lockedOv.on, added: hAfterLocked.slice(hBeforeLocked.length), clockBeforeLocked }));

  // ── G. EN copy + 1280×800 overlay layout ─────────────────────────────────────
  await setLangUi('en');
  await b.viewport(1280, 800);
  await sleep(350);
  await b.click('#tab-life [data-action="meditate"]');
  await sleep(480);
  const enOv = await overlayInfo();
  const expMedEn = { kicker: L('en', 'mood.meditate.kicker'), title: L('en', 'mood.meditate.title'), sub: L('en', 'mood.meditate.sub') };
  check('EN + 1280×800: overlay copy switches to EN, card stays inside the viewport, no page scroll / clipped overlay',
    enOv.on === true && enOv.kicker === expMedEn.kicker && enOv.title === expMedEn.title && enOv.sub === expMedEn.sub && enOv.cardInVp === true && enOv.vp[0] === 1280 && enOv.vp[1] === 800 && enOv.doc.sw <= enOv.doc.cw + 1 && enOv.doc.sh <= enOv.doc.ch + 1,
    JSON.stringify({ ov: enOv, exp: expMedEn }));
  await b.shot('s15b-1280-meditate-en');
  await waitOverlayHidden('meditate-en');
  await b.viewport(1440, 900);
  await setLangUi('th');
  await sleep(300);

  // ── H. reduce motion: static short dim, no loops, one-shots still fire ───────
  await withSave((s) => {
    Object.assign(s, JSON.parse(JSON.stringify(base)));
    s.weather.weatherSeed = 3; s.weather.days = []; s.weather.lastBlockKey = 'qa:0';
    s.clockMin = 12 * 60; s.weather.current = 'STORM'; s.settings.speed = 0; s.settings.lang = 'th'; s.settings.reduceMotion = true; s.operator.stress = 20;
    return s;
  });
  await b.viewport(1280, 800);
  await sleep(400);
  const rmA = await mixInfo();
  const rmStep0 = rmA.pianoStep;
  await sleep(1300);
  const rmB = await mixInfo();
  check('REDUCE MOTION (storm, 12:00): data hook on, every looping bed off (piano off + loop stopped, hum 0, rain bed 0, auto-thunder off) and no thunder / piano notes fire',
    rmA.dataReduce === 'on' && rmA.pianoOn === false && rmA.profilePianoOn === false && rmA.pianoTimer === false && rmA.humGain === 0 && rmA.rainGain === 0 && rmA.profileRainGain === 0 && rmA.thunderAuto === false && rmB.pianoStep === rmStep0 && rmB.rainBedGain !== null && rmB.rainBedGain < 0.005,
    JSON.stringify({ reduce: rmA.dataReduce, pianoOn: rmA.pianoOn, timer: rmA.pianoTimer, hum: rmA.humGain, rain: rmA.rainGain, bedGain: rmB.rainBedGain, step0: rmStep0, step1: rmB.pianoStep }));
  await openTab('life');
  // Toggle off first (storm still active — no game time has passed yet): the loop + beds must come back.
  await b.click('#tab-life [data-action="toggle-reduce-motion"]');
  await b.waitFor(`document.documentElement.dataset.reduceMotion === 'off'`, 4000, 'reduce motion off');
  await sleep(350);
  const rmOff = await mixInfo();
  check('toggling REDUCE MOTION off from the UI re-arms the storm mix: piano loop restarts, rain bed target restored, auto-thunder back on',
    rmOff.dataReduce === 'off' && rmOff.pianoOn === true && rmOff.profilePianoOn === true && rmOff.pianoTimer === true && rmOff.profileRainGain > 0.05 && rmOff.thunderAuto === true && rmOff.rainBed === true,
    JSON.stringify({ reduce: rmOff.dataReduce, pianoOn: rmOff.pianoOn, timer: rmOff.pianoTimer, rain: rmOff.profileRainGain, thunder: rmOff.thunderAuto }));
  await b.click('#tab-life [data-action="toggle-reduce-motion"]');
  await b.waitFor(`document.documentElement.dataset.reduceMotion === 'on'`, 4000, 'reduce motion on again');
  await sleep(300);
  const rmAgain = await mixInfo();
  check('toggling REDUCE MOTION back on stops the piano loop again and silences the beds',
    rmAgain.pianoTimer === false && rmAgain.profilePianoOn === false && rmAgain.rainGain === 0 && rmAgain.thunderAuto === false,
    JSON.stringify({ timer: rmAgain.pianoTimer, pianoOn: rmAgain.pianoOn, rain: rmAgain.rainGain, thunder: rmAgain.thunderAuto }));
  const tClick = Date.now();
  await b.click('#tab-life [data-action="meditate"]');
  await sleep(420);
  const rmOv = await overlayInfo();
  const rmH = await hist();
  check('REDUCE MOTION MEDITATE: overlay is a static dim (no card/hairline animation, 0 s transition) with data-reduce=on, and the one-shot SFX is still requested',
    rmOv.on === true && rmOv.reduce === 'on' && rmOv.anim === 'none' && rmOv.afterAnim === 'none' && parseFloat(rmOv.transition) < 0.01 && rmOv.vis === 'visible' && rmOv.cardInVp === true && rmH[rmH.length - 1] === 'meditate',
    JSON.stringify({ ov: rmOv, last: rmH.slice(-2) }));
  await b.shot('s15b-1280-meditate-rm');
  await b.waitFor(`!document.getElementById('mood-overlay').classList.contains('is-on')`, 1700, 'static dim hides quickly');
  const rmHideMs = Date.now() - tClick;
  check('REDUCE MOTION: static dim clears quickly (hold ≈ 0.9 s + fade)', rmHideMs < 1700, `${rmHideMs} ms`);

  // ── I. errors ────────────────────────────────────────────────────────────────
  const appErrors = b.errors.filter((e) => !/favicon\.ico/.test(String(e)));
  check('no console errors / uncaught exceptions during the whole S15b run', appErrors.length === 0, JSON.stringify(appErrors).slice(0, 500));
} finally {
  await b.close();
}

const failed = results.filter((r) => !r.ok);
console.log(`\nS15b QA: ${results.length - failed.length}/${results.length} passed`);
if (failed.length) {
  console.log('FAILED:');
  for (const f of failed) console.log(` - ${f.name}${f.detail ? ` — ${String(f.detail).slice(0, 400)}` : ''}`);
  process.exitCode = 1;
}
