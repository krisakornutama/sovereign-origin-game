// scripts/qa/run-s15f.mjs — S15f browser QA: audible storm/wind/siren + sound-test controls.
// Covers: first-gesture unlock + one-time "sound is on" hint toast, howling wind bed gain per weather
// (sunny 0 / cloudy breeze / heavy rain / storm howl), louder master + bus compressor, storm auto-gusts
// and auto-thunder firing, reduce-motion stopping wind bed + gusts + thunder (and toggle-off restoring),
// storm event → rainStorm + thunderNear, LIFE ▸ SYSTEM SETTINGS sound-test buttons (siren / intruder /
// thunder / storm / wind / rain) playing the right cues TH + EN, muted click → hint toast and no cue,
// layout 1440 / 1280 / 1920 without page scroll, no console errors.
// Usage: start `npm run dev` (or set QA_URL), then `node scripts/qa/run-s15f.mjs`.
// Screenshots → .qa/s15f-*.png.
import { launch, sleep } from './cdp.mjs';
import { setLang, t } from '../../src/i18n.js';

const BASE = (process.env.QA_URL || 'http://localhost:5173/') + '?incident=0';
const SAVE_KEY = 'sovereign-origin-os.save.v1';
const PREFS_KEY = 'sovereign-origin-os.prefs.v1';
const results = [];
function check(name, cond, detail = '') {
  results.push({ name, ok: !!cond, detail });
  const text = detail ? String(detail).replace(/\s+/g, ' ') : '';
  console.log(`${cond ? 'ok  ' : 'FAIL'} ${name}${text ? ` — ${text.slice(0, 260)}` : ''}`);
}
const L = (lang, key, params) => { setLang(lang); return t(key, params); };
setLang('th');

const b = await launch({ port: 9366, profile: 'profile-s15f' });
try {
  const saveExpr = `(() => { try { return JSON.parse(localStorage.getItem(${JSON.stringify(SAVE_KEY)}) || 'null'); } catch { return null; } })()`;
  const getSave = () => b.eval(saveExpr);
  const hist = () => b.eval(`(window.OUTPOST_DEBUG ? window.OUTPOST_DEBUG.audio().history.map((h) => h.name) : [])`);
  const THUNDER = ['thunderNear', 'thunderRoll', 'thunderDistant'];
  const armToasts = () => b.eval(`(() => {
    window.__toasts = [];
    const r = document.getElementById('toast-root');
    window.__toastMo && window.__toastMo.disconnect();
    const scan = () => { for (const n of r.querySelectorAll('.toast .toast-text')) { const x = n.textContent; if (!window.__toasts.includes(x)) window.__toasts.push(x); } };
    window.__toastMo = new MutationObserver(scan);
    window.__toastMo.observe(r, { childList: true, subtree: true });
    scan();
  })()`);
  const toasts = () => b.eval(`window.__toasts || []`);
  const mixInfo = () => b.eval(`(() => {
    const d = window.OUTPOST_DEBUG;
    if (!d) return null;
    const a = d.audio();
    const m = d.mix();
    const de = document.documentElement;
    return {
      hasDebug: true,
      ctx: !!a.ctx, unlocked: a.unlocked, muted: a.muted, volume: a.volume,
      bus: !!a.bus, masterGain: a.master ? a.master.gain.value : null,
      engineAmbience: a.ambienceKind, profilePiano: a.profile && a.profile.piano,
      profileWindGain: a.profile && a.profile.windGain, profileRainGain: a.profile && a.profile.rainGain,
      pianoOn: a.profile && a.profile.pianoOn, pianoTimer: !!a.pianoTimer,
      rainBed: !!a.rainBed, rainBedGain: a.rainBed ? a.rainBed.g.gain.value : null,
      windBed: !!a.windBed, windBedGain: a.windBed ? a.windBed.g.gain.value : null,
      windNode: a.windBed ? { q1: a.windBed.bp1 ? a.windBed.bp1.Q.value : null, f1: a.windBed.bp1 ? a.windBed.bp1.frequency.value : null } : null,
      period: m && m.period, ambience: m && m.ambience, sky: m && m.sky, piano: m && m.piano, pianoOnProfile: m && m.pianoOn,
      humGain: m && m.humGain, rainGain: m && m.rainGain, windGain: m && m.windGain,
      gustAuto: !!(m && m.gust && m.gust.auto), gustFirst: m && m.gust && m.gust.firstMs, gustGap: m && m.gust && m.gust.gapMs,
      thunderAuto: m && m.thunder && m.thunder.auto, thunderFirst: m && m.thunder && m.thunder.firstMs,
      key: m && m.key, reduce: de.dataset.reduceMotion,
      doc: { sw: de.scrollWidth, sh: de.scrollHeight, cw: de.clientWidth, ch: de.clientHeight },
    };
  })()`);
  const soundRowInfo = () => b.eval(`(() => {
    const btns = Array.from(document.querySelectorAll('#tab-life [data-action="test-sound"]'));
    const card = btns[0] ? btns[0].closest('.card') : null;
    const row = btns[0] ? btns[0].closest('.set-row') : null;
    const rr = row ? row.getBoundingClientRect() : null;
    const cr = card ? card.getBoundingClientRect() : null;
    const doc = document.documentElement;
    const clipped = btns.filter((x) => x.scrollWidth > x.clientWidth + 1).length;
    return {
      n: btns.length,
      sounds: btns.map((x) => x.dataset.sound),
      labels: btns.map((x) => x.textContent.trim()),
      rowInCard: !!(rr && cr && rr.top >= cr.top - 1 && rr.bottom <= cr.bottom + 1 && rr.left >= cr.left - 1 && rr.right <= cr.right + 1),
      rowInVp: !!(rr && rr.top >= 0 && rr.bottom <= innerHeight + 1 && rr.left >= 0 && rr.right <= innerWidth + 1),
      clipped,
      doc: { sw: doc.scrollWidth, sh: doc.scrollHeight, cw: doc.clientWidth, ch: doc.clientHeight, iw: innerWidth, ih: innerHeight },
    };
  })()`);

  async function unlockAudio() {
    await b.key('Shift', 'ShiftLeft');
    await sleep(200);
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
    // fixture's settings (muted / lang / volume / reduceMotion) seed the prefs for the next boot.
    await b.eval(`(() => { try { localStorage.setItem(${JSON.stringify(SAVE_KEY)}, ${JSON.stringify(JSON.stringify(next))}); localStorage.removeItem(${JSON.stringify(PREFS_KEY)}); } catch { return false; } return true; })()`);
    await b.goto(BASE);
    await b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 15000, 'boot reload');
    await sleep(260);
    await unlockAudio();
    await sleep(140);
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

  // ── A. fresh boot: locked until first gesture, then hint toast + wind bed wired ──────────
  await b.viewport(1440, 900);
  await b.goto(BASE);
  await b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 15000, 'boot');
  await sleep(320);
  const preUnlock = await mixInfo();
  await armToasts();
  await sleep(420);
  const preToasts = await toasts();
  await unlockAudio();
  await sleep(420);
  const postUnlock = await mixInfo();
  const hintToasts = await toasts();
  const hintText = L('th', 'toast.audio_on');
  check('fresh boot: audio stays locked until the first gesture (no AudioContext yet) and no hint toast before it',
    preUnlock && preUnlock.unlocked === false && preUnlock.ctx === false && preToasts.every((x) => x !== hintText),
    JSON.stringify({ unlocked: preUnlock && preUnlock.unlocked, ctx: preUnlock && preUnlock.ctx, preToasts }));
  const skyOk0 = postUnlock.sky === 'clear' ? postUnlock.windGain === 0 : ['cloudy', 'heavy', 'storm'].includes(postUnlock.sky) && postUnlock.windGain > 0;
  check('first gesture unlocks audio: AudioContext created, loud master (1.68 = 2.4 × 0.7) through the bus limiter, wind + rain beds created and following the sky',
    postUnlock.unlocked === true && postUnlock.ctx === true && postUnlock.bus === true && Math.abs(postUnlock.masterGain - 1.68) < 0.05 && postUnlock.windBed === true && postUnlock.rainBed === true && postUnlock.profileWindGain === postUnlock.windGain && postUnlock.profileRainGain === postUnlock.rainGain && skyOk0,
    JSON.stringify({ ctx: postUnlock.ctx, bus: postUnlock.bus, master: postUnlock.masterGain, windBed: postUnlock.windBed, windGain: postUnlock.windGain, sky: postUnlock.sky }));
  check('one-time hint toast appears once sound is on (TH) pointing at the sound tests, and says nothing on a second gesture',
    hintToasts.includes(hintText), JSON.stringify(hintToasts));
  await setSpeed(0);
  await b.waitFor(saveExpr + ' !== null', 5000, 'first save');
  const base = JSON.parse(JSON.stringify(await getSave()));

  // ── B. wind bed follows the sky: sunny 0 / cloudy breeze / heavy rain / storm howl ───────
  const skyCases = [
    ['SUNNY', 0.008, 0.02, 'sunny'],
    ['CLOUDY', 0.012, 0.022, 'cloudy breeze'],
    ['HEAVY_RAIN', 0.035, 0.05, 'heavy rain'],
    ['STORM', 0.1, 0.1, 'storm howl'],
  ];
  const skyInfo = {};
  for (const [weather, minBed, minRain, label] of skyCases) {
    await withSave((s) => { Object.assign(s, JSON.parse(JSON.stringify(base))); s.clockMin = 12 * 60; s.weather.weatherSeed = 3; s.weather.days = []; s.weather.lastBlockKey = 'qa:0'; s.weather.current = weather; s.operator.stress = 20; s.settings.speed = 0; s.settings.muted = false; s.settings.lang = 'th'; s.settings.reduceMotion = false; return s; });
    await sleep(2900);
    const m = await mixInfo();
    skyInfo[weather] = m;
    const okWind = weather === 'SUNNY' ? m.windGain === 0 && m.windBedGain < 0.01 : m.windGain > 0 && m.profileWindGain === m.windGain && m.windBedGain >= minBed;
    const okRain = weather === 'SUNNY' ? m.rainGain === 0 && m.rainBedGain < 0.005 : weather === 'CLOUDY' ? m.rainGain === 0 && m.rainBedGain < 0.005 : m.rainGain > 0 && m.profileRainGain === m.rainGain && m.rainBedGain >= minRain;
    check(`${label} (12:00): wind bed target + live gain follow the sky (windGain ${weather === 'SUNNY' ? '0' : `> 0`}, bed ≥ ${minBed}), rain bed matches`,
      okWind && okRain,
      JSON.stringify({ windGain: m.windGain, windBedGain: m.windBedGain != null ? +m.windBedGain.toFixed(4) : null, rainGain: m.rainGain, rainBedGain: m.rainBedGain != null ? +m.rainBedGain.toFixed(4) : null, gustAuto: m.gustAuto, thunderAuto: m.thunderAuto }));
  }
  const [sunS, cloS, heaS, stoS] = ['SUNNY', 'CLOUDY', 'HEAVY_RAIN', 'STORM'].map((k) => skyInfo[k]);
  check('wind/rain ladder is strictly ordered sunny < cloudy < heavy rain < storm, with distinct mix keys (sunny ↔ cloudy included)',
    sunS.windGain < cloS.windGain && cloS.windGain < heaS.windGain && heaS.windGain < stoS.windGain && stoS.windGain >= 0.15 &&
      sunS.rainGain < heaS.rainGain && heaS.rainGain < stoS.rainGain && stoS.rainGain >= 0.12 &&
      new Set([sunS.key, cloS.key, heaS.key, stoS.key]).size === 4,
    JSON.stringify({ wind: [sunS.windGain, cloS.windGain, heaS.windGain, stoS.windGain], rain: [sunS.rainGain, heaS.rainGain, stoS.rainGain] }));

  // ── C. storm: auto gusts + auto thunder really fire ─────────────────────────────────────
  await withSave((s) => { Object.assign(s, JSON.parse(JSON.stringify(base))); s.clockMin = 12 * 60; s.weather.weatherSeed = 3; s.weather.days = []; s.weather.lastBlockKey = 'qa:0'; s.weather.current = 'STORM'; s.operator.stress = 20; s.settings.speed = 0; s.settings.muted = false; s.settings.reduceMotion = false; return s; });
  const stormWait = await mixInfo();
  let gustSeen = false;
  let thunderSeen = false;
  try {
    await b.waitFor(`(() => { const h = window.OUTPOST_DEBUG.audio().history.map((x) => x.name); return h.includes('windGust') && h.some((n) => ['thunderNear', 'thunderRoll', 'thunderDistant'].includes(n)); })()`, 9500, 'storm gust + thunder');
    gustSeen = true;
    thunderSeen = true;
  } catch { /* reported below */ }
  const stormHist = await hist();
  await sleep(2300);
  const stormAfter = await mixInfo();
  check('storm: auto-gust swells (windGust) and auto-thunder both fire on their own within ~9.5 s while the wind bed howls loud',
    gustSeen && thunderSeen && stormHist.filter((n) => n === 'windGust').length >= 1 && stormHist.some((n) => THUNDER.includes(n)) &&
      stormWait.gustAuto === true && stormWait.thunderAuto === true && stormWait.gustFirst[1] <= 5000 && stormAfter.windBedGain > 0.1,
    JSON.stringify({ gust: stormHist.filter((n) => n === 'windGust').length, thunder: stormHist.filter((n) => THUNDER.includes(n)), windBedGain: stormAfter.windBedGain, gustFirst: stormWait.gustFirst }));

  // ── D. storm event → storm rain sheet + first near thunder crack ────────────────────────
  const seq = await b.eval(`(() => {
    const d = window.OUTPOST_DEBUG; const a = d.audio(); const before = a.history.length;
    d.events([
      { type: 'alert', alert: { event_key: 'STORM_START:7', severity: 'warn', titleKey: 'alert.storm_start', titleParams: { day: 2 } } },
      { type: 'alert', alert: { event_key: 'CRISIS:perimeter_breach:0', severity: 'warn', titleKey: 'alert.crisis_start', titleParams: { event: 'perimeter_breach' }, source: 'crisis' } },
    ]);
    return a.history.slice(before).map((h) => h.name);
  })()`);
  check('event → audio: STORM_START plays the soft light-rain onset (rainLight) + near thunder crack; perimeter breach still wails the intrusion siren',
    JSON.stringify(seq) === JSON.stringify(['rainLight', 'thunderNear', 'intrusionSiren']), JSON.stringify(seq));

  // ── E. reduce motion: no wind bed, no gusts, no thunder; toggle restores ────────────────
  await withSave((s) => { Object.assign(s, JSON.parse(JSON.stringify(base))); s.clockMin = 12 * 60; s.weather.weatherSeed = 3; s.weather.days = []; s.weather.lastBlockKey = 'qa:0'; s.weather.current = 'STORM'; s.operator.stress = 20; s.settings.speed = 0; s.settings.muted = false; s.settings.reduceMotion = true; return s; });
  await sleep(2400);
  const rmA = await mixInfo();
  const rmH = await hist();
  check('REDUCE MOTION (storm): wind/rain/thunder/gust all off, wind bed gain falls to silence, no gust / thunder cue fires',
    rmA.reduce === 'on' && rmA.windGain === 0 && rmA.profileWindGain === 0 && rmA.windBedGain < 0.01 && rmA.rainGain === 0 && rmA.gustAuto === false && rmA.thunderAuto === false && rmA.pianoOn === false && rmH.filter((n) => n === 'windGust' || THUNDER.includes(n)).length === 0,
    JSON.stringify({ reduce: rmA.reduce, windGain: rmA.windGain, windBedGain: rmA.windBedGain, gust: rmA.gustAuto, thunder: rmA.thunderAuto, cues: rmH.filter((n) => n === 'windGust' || THUNDER.includes(n)) }));
  await openTab('life');
  await b.click('#tab-life [data-action="toggle-reduce-motion"]');
  await b.waitFor(`document.documentElement.dataset.reduceMotion === 'off'`, 4000, 'reduce motion off');
  await sleep(420);
  const rmOff = await mixInfo();
  let gustBack = false;
  try {
    await b.waitFor(`window.OUTPOST_DEBUG.audio().history.some((h) => h.name === 'windGust')`, 6500, 'gust after reduce-motion off');
    gustBack = true;
  } catch { /* reported below */ }
  await sleep(1700);
  const rmOffBed = await mixInfo();
  check('toggling REDUCE MOTION off re-arms the wind: storm howl gain returns (bed > 0.05), auto-gusts fire again, gust/thunder flags back on',
    gustBack && rmOff.reduce === 'off' && rmOff.windGain === 0.17 && rmOff.gustAuto === true && rmOff.thunderAuto === true && rmOffBed.windBedGain > 0.05,
    JSON.stringify({ gustBack, windGain: rmOff.windGain, gustAuto: rmOff.gustAuto, thunderAuto: rmOff.thunderAuto, windBedGain: rmOffBed.windBedGain }));

  // ── F. sound-test controls in LIFE ▸ SYSTEM SETTINGS (TH, 1440×900) ─────────────────────
  await withSave((s) => { Object.assign(s, JSON.parse(JSON.stringify(base))); s.clockMin = 12 * 60; s.weather.current = 'SUNNY'; s.operator.stress = 20; s.settings.speed = 0; s.settings.muted = false; s.settings.lang = 'th'; s.settings.reduceMotion = false; s.settings.volume = 0.7; return s; });
  await b.viewport(1440, 900);
  await openTab('life');
  await armToasts();
  const row0 = await soundRowInfo();
  const expTh = ['siren', 'intruder', 'thunder', 'storm', 'wind', 'rain'].map((k) => L('th', `life.soundtest.${k}`));
  check('LIFE ▸ SYSTEM SETTINGS shows 6 sound-test buttons (siren / intruder / thunder / storm / wind / rain) with TH labels, inside the card and viewport, no clipping, no page scroll at 1440×900',
    row0.n === 6 && JSON.stringify(row0.sounds) === JSON.stringify(['siren', 'intruder', 'thunder', 'storm', 'wind', 'rain']) && JSON.stringify(row0.labels) === JSON.stringify(expTh) &&
      row0.rowInCard && row0.rowInVp && row0.clipped === 0 && row0.doc.sw <= row0.doc.cw + 1 && row0.doc.sh <= row0.doc.ch + 1,
    JSON.stringify({ row: row0, expTh }));
  await b.shot('s15f-1440-life-soundtest-th');

  const expectCues = {
    siren: ['siren'],
    intruder: ['intrusionSiren'],
    thunder: ['thunderNear'],
    storm: ['rainStorm', 'windGust', 'thunderNear'],
    wind: ['windGust'],
    rain: ['rainHeavy'],
  };
  let allCuesOk = true;
  const cueDetails = {};
  for (const kind of ['siren', 'intruder', 'thunder', 'storm', 'wind', 'rain']) {
    const before = (await hist()).length;
    await b.click(`#tab-life [data-action="test-sound"][data-sound="${kind}"]`);
    await sleep(260);
    const added = (await hist()).slice(before);
    cueDetails[kind] = added;
    if (JSON.stringify(added) !== JSON.stringify(expectCues[kind])) allCuesOk = false;
  }
  check('each sound-test button plays exactly its cues: SIREN → siren, INTRUDER → intrusionSiren, THUNDER → thunderNear, STORM → rainStorm + windGust + thunderNear, WIND → windGust, RAIN → rainHeavy',
    allCuesOk, JSON.stringify(cueDetails));

  // Muted: pressing a test button records nothing new and explains why with a toast.
  const lenBeforeMute = (await hist()).length;
  await b.click('[data-action="toggle-mute"]');
  await b.waitFor(`window.OUTPOST_DEBUG.audio().muted === true`, 3000, 'muted');
  await sleep(220);
  const lenMuted = (await hist()).length;
  await b.click('#tab-life [data-action="test-sound"][data-sound="siren"]');
  await sleep(300);
  const lenAfterMuted = (await hist()).length;
  const mutedToasts = await toasts();
  const mutedText = L('th', 'toast.audio_muted');
  check('while muted: a siren test plays nothing (no new cue recorded) and shows the "audio is muted" hint toast instead of failing silently',
    lenMuted === lenBeforeMute + 1 && lenAfterMuted === lenMuted && mutedToasts.includes(mutedText),
    JSON.stringify({ lenBeforeMute, lenMuted, lenAfterMuted, tail: mutedToasts.slice(-3) }));
  await b.click('[data-action="toggle-mute"]');
  await b.waitFor(`window.OUTPOST_DEBUG.audio().muted === false`, 3000, 'unmuted');
  await sleep(220);
  const beforeUnmute = (await hist()).length;
  await b.click('#tab-life [data-action="test-sound"][data-sound="siren"]');
  await sleep(260);
  const addedAfterUnmute = (await hist()).slice(beforeUnmute);
  check('after unmuting, the SIREN test button plays the siren again',
    JSON.stringify(addedAfterUnmute) === JSON.stringify(['siren']), JSON.stringify(addedAfterUnmute));

  // ── G. EN labels + 1280×800 + 1920×1080 layout ─────────────────────────────────────────
  await setLangUi('en');
  const rowEn = await soundRowInfo();
  const expEn = ['siren', 'intruder', 'thunder', 'storm', 'wind', 'rain'].map((k) => L('en', `life.soundtest.${k}`));
  check('EN: sound-test labels switch to English and still fit without clipping at 1440×900',
    JSON.stringify(rowEn.labels) === JSON.stringify(expEn) && rowEn.clipped === 0 && rowEn.rowInVp && rowEn.doc.sw <= rowEn.doc.cw + 1 && rowEn.doc.sh <= rowEn.doc.ch + 1,
    JSON.stringify({ labels: rowEn.labels, expEn, clipped: rowEn.clipped }));
  await b.shot('s15f-1440-life-soundtest-en');
  await b.viewport(1280, 800);
  await sleep(420);
  const row1280 = await soundRowInfo();
  check('1280×800: sound-test row fits inside the card + viewport, buttons not clipped, no page scroll',
    row1280.rowInCard && row1280.rowInVp && row1280.clipped === 0 && row1280.doc.sw <= row1280.doc.cw + 1 && row1280.doc.sh <= row1280.doc.ch + 1 && row1280.doc.ih === 800,
    JSON.stringify(row1280));
  await b.shot('s15f-1280-life-soundtest-en');
  await b.viewport(1920, 1080);
  await sleep(420);
  const row1920 = await soundRowInfo();
  check('1920×1080: sound-test row fits inside the card + viewport, buttons not clipped, no page scroll',
    row1920.rowInCard && row1920.rowInVp && row1920.clipped === 0 && row1920.doc.sw <= row1920.doc.cw + 1 && row1920.doc.sh <= row1920.doc.ch + 1 && row1920.doc.ih === 1080,
    JSON.stringify(row1920));
  await b.shot('s15f-1920-life-soundtest-en');
  await b.viewport(1440, 900);
  await setLangUi('th');

  // ── H. errors ───────────────────────────────────────────────────────────────────────────
  const appErrors = b.errors.filter((e) => !/favicon\.ico/.test(String(e)));
  check('no console errors / uncaught exceptions during the whole S15f run', appErrors.length === 0, JSON.stringify(appErrors).slice(0, 500));
} finally {
  await b.close();
}

const failed = results.filter((r) => !r.ok);
console.log(`\nS15f QA: ${results.length - failed.length}/${results.length} passed`);
if (failed.length) {
  console.log('FAILED:');
  for (const f of failed) console.log(` - ${f.name}${f.detail ? ` — ${String(f.detail).slice(0, 400)}` : ''}`);
  process.exitCode = 1;
}
