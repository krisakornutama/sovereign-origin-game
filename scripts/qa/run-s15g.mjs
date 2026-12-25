// scripts/qa/run-s15g.mjs — S15g browser QA: audible output regression.
// S15f checked gain nodes; a player still heard nothing because post-master peaks were -20..-24 dBFS
// and tab-rail clicks never requested a cue at all. This script taps the real audio bus with an
// AnalyserNode and measures the post-compressor waveform for every cue, the wind bed, mute, and
// every UI action click (including the tab rail + the STUDY book/page-turn cue).
// Usage: start `npm run dev` (or set QA_URL), then `node scripts/qa/run-s15g.mjs`.
import { launch, sleep } from './cdp.mjs';

const BASE = (process.env.QA_URL || 'http://localhost:5173/') + '?incident=0';
const results = [];
function check(name, cond, detail = '') {
  results.push({ name, ok: !!cond, detail });
  const text = detail ? String(detail).replace(/\s+/g, ' ') : '';
  console.log(`${cond ? 'ok  ' : 'FAIL'} ${name}${text ? ` — ${text.slice(0, 300)}` : ''}`);
}
const db = (x) => (x > 0 ? +(20 * Math.log10(x)).toFixed(1) : -99);

const b = await launch({ port: 9367, profile: 'profile-s15g' });
try {
  await b.viewport(1440, 900);
  await b.goto(BASE);
  await b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 15000, 'boot');
  await sleep(320);
  await b.key('Shift', 'ShiftLeft');
  await sleep(320);
  // Tap the bus output (post-compressor) with an analyser; it does not alter the destination path.
  await b.eval(`(() => {
    const a = window.OUTPOST_DEBUG.audio();
    a._ctx();
    const an = a.ctx.createAnalyser();
    an.fftSize = 2048;
    (a.bus || a.master).connect(an);
    window.__an = an;
    window.__s15gBuf = new Float32Array(an.fftSize);
    // S36: keep nature beds + bird/owl callers out of cue/bed measurements.
    a._applyNatureBeds = () => {};
    a._syncNature = () => {};
    if (a.natureTimer) { clearTimeout(a.natureTimer); a.natureTimer = 0; }
    for (const bed of [a.breezeBed, a.roofBed, a.cricketBed]) {
      if (bed && bed.g) { const now = a.ctx.currentTime; bed.g.gain.cancelScheduledValues(now); bed.g.gain.setValueAtTime(0, now); }
    }
    // Keep the app's own ambient weather cues (auto wind-gust / thunder) out of cue measurements.
    const rawPlay = a.play.bind(a);
    window.__qaPlay = (name) => { window.__qaCue = 1; try { rawPlay(name); } finally { window.__qaCue = 0; } };
    a.play = (name) => {
      if (window.__qaCue) return rawPlay(name);
      if (['windGust', 'thunderNear', 'thunderRoll', 'thunderDistant', 'thunder', 'intrusionSiren', 'birdChirp', 'birdWhistle', 'birdTrill', 'owl'].includes(name)) return;
      return rawPlay(name);
    };
  })()`);
  const readPeak = () => b.eval(`(() => {
    const an = window.__an, buf = window.__s15gBuf;
    an.getFloatTimeDomainData(buf);
    let p = 0, s = 0;
    for (const x of buf) { const q = Math.abs(x); if (q > p) p = q; s += x * x; }
    return { peak: p, rms: Math.sqrt(s / buf.length) };
  })()`);
  async function measure(ms = 520, every = 18) {
    let peak = 0, rms = 0;
    const n = Math.max(1, Math.round(ms / every));
    for (let i = 0; i < n; i++) {
      const v = await readPeak();
      if (v.peak > peak) peak = v.peak;
      if (v.rms > rms) rms = v.rms;
      await sleep(every);
    }
    return { peak, rms };
  }
  let floors = {};
  async function measureCue(name) {
    const floor = floors[name] || 0.1;
    await b.eval(`window.__qaPlay(${JSON.stringify(name)})`);
    let peak = 0, rms = 0;
    const start = Date.now();
    let lastLoud = start;
    // S15h cues have real swells and tails (gust rises for ~1 s, bells ring ~1.6 s): always listen
    // for at least 1.4 s, then stop once the cue has clearly decayed (or at 3 s). thunder-distant is
    // a 9.5 s clip whose main swell peaks ~3 s in, so it gets a longer fixed listen window.
    const minMs = name === 'thunderDistant' ? 3600 : 1400;
    const maxMs = name === 'thunderDistant' ? 4800 : 3000;
    while (Date.now() - start < maxMs) {
      const v = await readPeak();
      if (v.peak > peak) peak = v.peak;
      if (v.rms > rms) rms = v.rms;
      if (v.peak > floor * 0.5) lastLoud = Date.now();
      if (Date.now() - start > minMs && Date.now() - lastLoud > 420) break;
      await sleep(16);
    }
    await sleep(180);
    return { peak, rms };
  }

  // ── A. engine state ─────────────────────────────────────────────────────────────────────
  const eng = await b.eval(`(() => {
    const a = window.OUTPOST_DEBUG.audio();
    return {
      ctxState: a.ctx && a.ctx.state, sampleRate: a.ctx && a.ctx.sampleRate, unlocked: a.unlocked,
      muted: a.muted, volume: a.volume, masterGain: a.master ? a.master.gain.value : null, bus: !!a.bus,
      comp: a.bus ? { threshold: a.bus.threshold.value, knee: a.bus.knee.value, ratio: a.bus.ratio.value, attack: a.bus.attack.value } : null,
    };
  })()`);
  check('engine after first gesture: AudioContext running 48 kHz, master 1.68 (2.4 × 0.7), soft limiter on the bus (-6 dB, knee 6, 12:1)',
    eng.ctxState === 'running' && eng.sampleRate === 48000 && eng.unlocked === true && eng.muted === false &&
      Math.abs(eng.masterGain - 1.68) < 0.05 && eng.bus === true && eng.comp &&
      eng.comp.threshold === -6 && eng.comp.knee === 6 && eng.comp.ratio === 12 && eng.comp.attack < 0.005,
    JSON.stringify(eng));

  // ── A2. isolate one-shots from the looping beds ──────────────────────────────────────────
  // Pause the sim at speed 0 (so main.js keeps this mix), stop the piano loop + wind/rain/hum,
  // then let any ringing piano note decay — cue peaks are then the cue itself, not a bed overlap.
  await b.click('[data-action="set-speed"][data-speed="0"]');
  await sleep(220);
  // S36: also freeze the per-frame bed glide before zeroing the beds, so a rainy/cloudy fresh
  // save cannot push the live wind/rain/nature gains back over the isolated profile.
  await b.eval(`(() => { const a = window.OUTPOST_DEBUG.audio(); a.setBedLevels = () => {}; a.setMix({ ...a.profile, pianoOn: false, windGain: 0, rainGain: 0, humGain: 0, nature: false }); })()`);
  await sleep(6200); // piano notes ring ≤ ~3.9 s; 6 s lets them and their hall tail fall silent
  const isolated = await b.eval(`(() => { const a = window.OUTPOST_DEBUG.audio(); return { pianoOn: a.profile.pianoOn, timer: !!a.pianoTimer, windGain: a.profile.windGain }; })()`);
  check('one-shot measurements are isolated: piano loop stopped and wind/rain/hum muted (profile pianoOn=false, no timer, windGain 0)',
    isolated.pianoOn === false && isolated.timer === false && isolated.windGain === 0, JSON.stringify(isolated));

  // ── B. real measured output levels (post-compressor) ───────────────────────────────────
  // Minimum peak per cue: quiet-but-clear UI confirmations ~ -15 dBFS; alarms/weather/sirens louder.
  floors = {
    click: 0.14, relay: 0.16, info: 0.14, warn: 0.14, critical: 0.16, jobDone: 0.16, levelup: 0.16,
    backupArpeggio: 0.15, fanfare: 0.18, countdown: 0.12, boot: 0.12,
    siren: 0.26, intrusionSiren: 0.26, freezerSiren: 0.26, windGust: 0.22,
    thunderNear: 0.45, thunderDistant: 0.2, thunderRoll: 0.25,
    rainStorm: 0.26, rainHeavy: 0.22, rooster: 0.15, chickens: 0.15,
    rest: 0.16, meditate: 0.18, study: 0.16,
  };
  const levels = {};
  for (const name of Object.keys(floors)) levels[name] = await measureCue(name);
  const weak = Object.keys(floors).filter((n) => levels[n].peak < floors[n]);
  const hot = Object.keys(floors).filter((n) => levels[n].peak > 0.985);
  check('every one-shot cue produces audible output: each measured peak above its floor (click ≥ 0.14, study ≥ 0.16, sirens ≥ 0.26, thunderNear ≥ 0.45) and none clips',
    weak.length === 0 && hot.length === 0,
    JSON.stringify({ weak, hot, db: Object.fromEntries(Object.keys(floors).map((n) => [n, db(levels[n].peak)])) }));
  const uiCues = ['click', 'relay', 'info', 'warn', 'jobDone', 'levelup', 'backupArpeggio', 'fanfare'];
  check('UI/feedback cues sit in a consistent audible band (-16…-8 dBFS peak): no cue is buried at -20 dBFS or quieter',
    uiCues.every((n) => levels[n].peak >= 0.14 && levels[n].peak <= 0.5),
    JSON.stringify(Object.fromEntries(uiCues.map((n) => [n, { peak: +levels[n].peak.toFixed(3), dB: db(levels[n].peak) }]))));

  // ── C. STUDY: real button click plays the book open / page flip cue (audible) ──────────
  await b.click('[data-action="set-speed"][data-speed="0"]');
  await sleep(180);
  await b.click('[data-action="set-tab"][data-tab="life"]');
  await b.waitFor(`!!document.querySelector('#stage .tab.is-active[data-tab="life"]')`, 5000, 'life tab');
  await sleep(260);
  await b.eval(`window.__s15gStudyMark = window.OUTPOST_DEBUG.audio().history.length`);
  await b.click('[data-action="study"]');
  await sleep(40);
  const studyMark = await b.eval(`(() => {
    const a = window.OUTPOST_DEBUG.audio();
    const added = a.history.slice(window.__s15gStudyMark).map((h) => h.name);
    const m = document.getElementById('mood-overlay');
    return { added, overlayClass: m ? m.className : null };
  })()`);
  const studyLvl = await measure(1500, 16);
  check('STUDY button: history records "study" and the real click output is audible (book cover + page flips, peak ≥ 0.16) with the mood overlay shown',
    studyMark.added.includes('study') && studyLvl.peak >= 0.16 && studyLvl.peak <= 0.985 && /is-on|is-study|is-visible/.test(studyMark.overlayClass || ''),
    JSON.stringify({ added: studyMark.added, peak: +studyLvl.peak.toFixed(3), dB: db(studyLvl.peak), overlay: studyMark.overlayClass }));
  await sleep(2900);

  // ── D. every UI action click makes a sound — tab rail included ─────────────────────────
  const tabs = ['command', 'energy', 'farm', 'warroom', 'ai', 'life', 'command'];
  const tabCues = [];
  for (const tab of tabs) {
    await b.eval(`window.__s15gMark = window.OUTPOST_DEBUG.audio().history.length`);
    await b.click(`[data-action="set-tab"][data-tab="${tab}"]`);
    await sleep(70);
    const added = await b.eval(`window.OUTPOST_DEBUG.audio().history.slice(window.__s15gMark).map((h) => h.name)`);
    tabCues.push({ tab, added });
  }
  // Measure one dedicated tab click from the moment it fires (the 50 ms tick is over by the time
  // the per-tab audit loop above finishes, so it needs its own immediately-following measurement).
  await b.eval(`document.querySelector('[data-action="set-tab"][data-tab="energy"]').click()`);
  const tabLvl = await measure(260, 12);
  check('clicking each of the 6 rail tabs (and back to COMMAND) records a "click" cue every time and produces audible output',
    tabCues.every((t) => t.added.includes('click')) && tabLvl.peak >= 0.14 && tabLvl.peak <= 0.985,
    JSON.stringify({ tabCues, peak: +tabLvl.peak.toFixed(3), dB: db(tabLvl.peak) }));
  // Other previously-silent action: speed buttons? (already sound) — check a goto-tab button if present.
  const gotoAudit = await b.eval(`(() => {
    const a = window.OUTPOST_DEBUG.audio();
    const el = document.querySelector('[data-action="goto-tab"]');
    if (!el) return { present: false };
    const n = a.history.length;
    el.click();
    return { present: true, added: a.history.slice(n).map((h) => h.name) };
  })()`);
  check('delegated click fallback: any [data-action] handler that plays no cue of its own still gets a click (verified on goto-tab when present)',
    !gotoAudit.present || gotoAudit.added.includes('click'), JSON.stringify(gotoAudit));

  // ── E. wind bed + mute ──────────────────────────────────────────────────────────────────
  // main.js calls setBedLevels() every frame with the live mix, which overwrites a manual bed gain
  // (a fresh game's weather is random, so the check used to pass only when the sky happened to be
  // storm). Freeze that per-frame glide for the measurement and drive the wind bed with the storm
  // profile value (0.17) — isolated from rain / hum / piano so the bus level is the wind bed only.
  await b.eval(`(() => {
    const a = window.OUTPOST_DEBUG.audio();
    a.setBedLevels = () => {};
    a.setMix({ ...a.profile, pianoOn: false, rainGain: 0, humGain: 0, windGain: 0.17, nature: false });
  })()`);
  await sleep(3300);
  const windLvl = await measure(620);
  const windState = await b.eval(`(() => { const a = window.OUTPOST_DEBUG.audio(); return { profWind: a.profile.windGain, bedGain: a.windBed && a.windBed.g ? a.windBed.g.gain.value : null, sample: !!(a.windBed && a.windBed.sampleSrc) }; })()`);
  check('storm wind bed (gain 0.17) measured at the bus: audible howl (RMS ≥ 0.03, never clipping)',
    Math.abs(windState.profWind - 0.17) < 1e-6 && windState.bedGain > 0.15 && windState.sample && windLvl.rms >= 0.03 && windLvl.peak <= 0.985,
    JSON.stringify({ rms: +windLvl.rms.toFixed(3), rmsDb: db(windLvl.rms), peak: +windLvl.peak.toFixed(3), peakDb: db(windLvl.peak), state: windState }));
  await b.eval(`(() => { const a = window.OUTPOST_DEBUG.audio(); a.setMix({ ...a.profile, windGain: 0, nature: false }); a.windBed.g.gain.cancelScheduledValues(a.ctx.currentTime); a.windBed.g.gain.setValueAtTime(0, a.ctx.currentTime); })()`);

  await b.click('[data-action="toggle-mute"]');
  await sleep(420);
  await b.eval(`window.OUTPOST_DEBUG.audio().play('click')`);
  const mutedLvl = await measure(260, 16);
  const mutedState = await b.eval(`(() => { const a = window.OUTPOST_DEBUG.audio(); return { muted: a.muted, gain: a.master.gain.value }; })()`);
  await b.click('[data-action="toggle-mute"]');
  await sleep(420);
  await b.eval(`window.OUTPOST_DEBUG.audio().play('click')`);
  const unmutedLvl = await measure(260, 16);
  const unmutedState = await b.eval(`(() => { const a = window.OUTPOST_DEBUG.audio(); return { muted: a.muted, gain: a.master.gain.value }; })()`);
  check('MUTE silences the bus completely (master gain → 0, measured peak ≈ 0) and unmuting restores gain 1.68 + audible click',
    mutedState.muted === true && mutedState.gain < 0.01 && mutedLvl.peak < 0.005 &&
      unmutedState.muted === false && Math.abs(unmutedState.gain - 1.68) < 0.05 && unmutedLvl.peak >= 0.14,
    JSON.stringify({ muted: [mutedState, +mutedLvl.peak.toFixed(4)], unmuted: [unmutedState, +unmutedLvl.peak.toFixed(3)] }));

  // ── F. errors ───────────────────────────────────────────────────────────────────────────
  const appErrors = b.errors.filter((e) => !/favicon\.ico/.test(String(e)));
  check('no console errors / uncaught exceptions during the whole S15g run', appErrors.length === 0, JSON.stringify(appErrors).slice(0, 500));
} finally {
  await b.close();
}

const failed = results.filter((r) => !r.ok);
console.log(`\nS15g QA: ${results.length - failed.length}/${results.length} passed`);
if (failed.length) {
  console.log('FAILED:');
  for (const f of failed) console.log(` - ${f.name}${f.detail ? ` — ${String(f.detail).slice(0, 450)}` : ''}`);
  process.exitCode = 1;
}
