// scripts/qa/run-mix-audible.mjs — S26 browser QA: background music and light weather must be
// audible on phone / laptop speakers. Uses the REAL autoplay policy (no bypass), a real mouse
// gesture, and measures the limiter output through an AnalyserNode:
//   - clear day: piano BGM loop (trimmed + EQ) + hum → bus RMS/peak and energy share above 300 Hz
//   - cloudy: wind breeze bed gain + wind-only RMS (was ~-36 dBFS before S26)
//   - storm: rain/wind beds stay loud (rain-only RMS), so the BGM fix did not flatten weather
// Self-contained: starts its own dev server (QA_PORT default 5191) and Edge/CDP (9398).
import { spawn } from 'node:child_process';
import { rmSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, sleep } from './cdp.mjs';

const ROOT = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const PORT = Number(process.env.QA_PORT || 5191);
const CDP_PORT = Number(process.env.QA_CDP_PORT || 9398);
const BASE = `http://127.0.0.1:${PORT}/`;
const results = [];
function check(name, cond, detail = '') {
  results.push({ name, ok: !!cond, detail });
  const text = detail ? JSON.stringify(detail).replace(/\s+/g, ' ') : '';
  console.log(`${cond ? 'ok  ' : 'FAIL'} ${name}${text ? ` — ${text.slice(0, 320)}` : ''}`);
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
      const res = await fetch(BASE + 'index.html');
      up = res.ok;
    } catch { /* not up yet */ }
    if (!up) await sleep(100);
  }
  if (!up) throw new Error('dev server did not start');
  check('dev server starts', up, BASE);

  b = await launch({ port: CDP_PORT, profile: 'profile-mix-audible', autoplayPolicy: 'document-user-activation-required' });
  await b.viewport(390, 844); // phone-sized viewport (the target device for this fix)
  await b.goto(BASE + '?incident=0&title=0');
  await b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 20000, 'boot');
  await sleep(450);
  await b.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 195, y: 420 });
  await b.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: 195, y: 420, button: 'left', clickCount: 1 });
  await b.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 195, y: 420, button: 'left', clickCount: 1 });
  await b.waitFor(`window.OUTPOST_DEBUG.audio().ctx?.state === 'running'`, 5000, 'ctx running');
  await b.waitFor(`(() => { const a = window.OUTPOST_DEBUG.audio(); return !!(a.pianoBgm && a.samples && a.samples['piano-bgm'] && a.samples['rain-bed'] && a.samples['wind-bed']); })()`, 12000, 'samples + piano loop');

  // Shared helpers injected in the page: analyser taps, band energy, RMS/peak sampling.
  const probe = await b.eval(`(async () => {
    const a = window.OUTPOST_DEBUG.audio();
    const ctx = a.ctx;
    // Freeze the per-frame bed writes so forced weather profiles stay in place while measuring.
    a.setBedLevels = () => {};
    // S36: isolate the new nature ambience (breeze/roof/crickets beds + bird/owl timers).
    a._applyNatureBeds = () => {};
    a._syncNature = () => {};
    if (a.natureTimer) { clearTimeout(a.natureTimer); a.natureTimer = 0; }
    for (const bed of [a.breezeBed, a.roofBed, a.cricketBed]) {
      if (bed && bed.g) { const now = ctx.currentTime; bed.g.gain.cancelScheduledValues(now); bed.g.gain.setValueAtTime(0, now); }
    }
    const anBus = ctx.createAnalyser(); anBus.fftSize = 4096;
    (a.bus || a.master).connect(anBus);
    const fd = new Float32Array(anBus.frequencyBinCount);
    const td = new Float32Array(4096);
    function read(an, arr) {
      an.getFloatTimeDomainData(arr);
      let s = 0, p = 0;
      for (let i = 0; i < arr.length; i++) { s += arr[i] * arr[i]; if (Math.abs(arr[i]) > p) p = Math.abs(arr[i]); }
      return { rms: Math.sqrt(s / arr.length), peak: p };
    }
    async function sample(an, ms) {
      const arr = new Float32Array(an.fftSize);
      let mr = 0, mp = 0; const t0 = performance.now();
      while (performance.now() - t0 < ms) {
        await new Promise((r) => setTimeout(r, 80));
        const m = read(an, arr);
        if (m.rms > mr) mr = m.rms; if (m.peak > mp) mp = m.peak;
      }
      return { rms: +mr.toFixed(4), peak: +mp.toFixed(4) };
    }
    function midShare(an, hzMin) {
      an.getFloatFrequencyData(fd);
      const hz = ctx.sampleRate / an.fftSize;
      let lo = 0, hi = 0;
      for (let i = 1; i < fd.length; i++) {
        const pw = Math.pow(10, fd[i] / 10);
        if (i * hz >= hzMin) hi += pw; else lo += pw;
      }
      return +(hi / (lo + hi || 1)).toFixed(2);
    }
    function tap(node) { const an = ctx.createAnalyser(); an.fftSize = 4096; node.connect(an); return an; }
    const out = {};
    // ── 1. clear day: background music + hum ────────────────────────────────────────────────
    // Deterministic fixture: the first boot is a random seed, so its morning weather may be rain
    // or storm. Force the clear-day profile (like the cloudy / storm sections below) before
    // measuring, otherwise the BGM check depends on the random first-day sky.
    const mod = await import('./src/audio.js');
    const clear = mod.mixProfile({ clockMin: 12 * 60, weather: 'SUNNY', stress: 20, reduceMotion: false });
    a.setMix({ ...clear, nature: false });
    a.setBedLevels(clear.rainGain, clear.windGain, clear.rainTone ?? 1);
    out.pianoBgm = {
      gain: a.pianoBgm && a.pianoBgm.g.gain.value,
      hasEqTail: !!(a.pianoBgm && a.pianoBgm.out && a.pianoBgm.out !== a.pianoBgm.g),
      profileGain: a.profile && a.profile.pianoBgmGain,
      key: a.profile && a.profile.key,
    };
    await new Promise((r) => setTimeout(r, 4200)); // let the 1.6 s gain fade settle
    out.pianoBgm.gainSettled = a.pianoBgm && a.pianoBgm.g.gain.value;
    out.masterGain = a.master && a.master.gain.value;
    const anPiano = a.pianoBgm && a.pianoBgm.out ? tap(a.pianoBgm.out) : null;
    out.pianoOnly = anPiano ? await sample(anPiano, 2600) : null;
    out.pianoMid = anPiano ? midShare(anPiano, 300) : null;
    // The bus can also carry one-shot cues (rooster / thunder), so the BGM check uses the
    // post-EQ piano tap scaled by the master gain instead of a raw bus sample.
    out.busEquiv = { rms: +(out.pianoOnly.rms * out.masterGain).toFixed(4), peak: +(out.pianoOnly.peak * out.masterGain).toFixed(4) };
    // ── 2. cloudy: audible breeze ──────────────────────────────────────────────────────────
    const cloudy = mod.mixProfile({ clockMin: 12 * 60, weather: 'CLOUDY', stress: 20, reduceMotion: false });
    a.setMix({ ...cloudy, nature: false });
    a.setBedLevels(cloudy.rainGain, cloudy.windGain, cloudy.rainTone ?? 1);
    const anWind = a.windBed ? tap(a.windBed.g) : null;
    await new Promise((r) => setTimeout(r, 3000));
    out.cloudy = { profileWind: cloudy.windGain, windBedGain: a.windBed && a.windBed.g.gain.value, windOnly: anWind ? await sample(anWind, 2200) : null, windMid: anWind ? midShare(anWind, 300) : null };
    // ── 3. storm: rain + wind stay loud ───────────────────────────────────────────────────
    const storm = mod.mixProfile({ clockMin: 12 * 60, weather: 'STORM', stress: 20, reduceMotion: false });
    a.setMix({ ...storm, nature: false });
    a.setBedLevels(storm.rainGain, storm.windGain, storm.rainTone ?? 1);
    const anRain = a.rainBed ? tap(a.rainBed.g) : null;
    await new Promise((r) => setTimeout(r, 1600));
    out.storm = {
      profileRain: storm.rainGain,
      rainBedGain: a.rainBed && a.rainBed.g.gain.value,
      windBedGain: a.windBed && a.windBed.g.gain.value,
      rainOnly: anRain ? await sample(anRain, 2200) : null,
      rainMid: anRain ? midShare(anRain, 300) : null,
    };
    return out;
  })()`);

  check('clear day: BGM loop runs with the S26 trim (settled gain >= 0.28 = profile × 1.7) and the EQ tail node',
    probe.pianoBgm.gainSettled >= 0.28 && probe.pianoBgm.hasEqTail && probe.pianoBgm.profileGain >= 0.18,
    probe.pianoBgm);
  check('clear day: BGM alone carries real midrange signal — post-EQ RMS >= 0.04, peak >= 0.10, ≥ 60% of energy above 300 Hz',
    probe.pianoOnly && probe.pianoOnly.rms >= 0.04 && probe.pianoOnly.peak >= 0.10 && probe.pianoMid >= 0.6,
    { rms: probe.pianoOnly && probe.pianoOnly.rms, peak: probe.pianoOnly && probe.pianoOnly.peak, midShare: probe.pianoMid });
  check('clear day: BGM at the limiter output is audible on phone / laptop speakers — bus-equivalent RMS >= 0.065, peak >= 0.16',
    probe.busEquiv.rms >= 0.065 && probe.busEquiv.peak >= 0.16,
    { busEquiv: probe.busEquiv, masterGain: probe.masterGain });
  check('cloudy: breeze profile >= 0.05 and the live wind bed gain follows it (>= 0.05)',
    probe.cloudy.profileWind >= 0.05 && probe.cloudy.windBedGain >= 0.05,
    { profileWind: probe.cloudy.profileWind, windBedGain: probe.cloudy.windBedGain });
  check('cloudy: wind-only signal is audible — RMS >= 0.012, peak >= 0.03, ≥ 70% of energy above 300 Hz',
    probe.cloudy.windOnly && probe.cloudy.windOnly.rms >= 0.012 && probe.cloudy.windOnly.peak >= 0.03 && probe.cloudy.windMid >= 0.7,
    { windOnly: probe.cloudy.windOnly, midShare: probe.cloudy.windMid });
  check('storm: weather stays loud — rain bed gain >= 0.3, rain-only RMS >= 0.025 (≈ ×1.68 at the bus), wind bed gain >= 0.12',
    probe.storm.rainBedGain >= 0.3 && probe.storm.rainOnly && probe.storm.rainOnly.rms >= 0.025 && probe.storm.windBedGain >= 0.12,
    { rainBedGain: probe.storm.rainBedGain, windBedGain: probe.storm.windBedGain, rainOnly: probe.storm.rainOnly, rainMid: probe.storm.rainMid });

  check('no console/page errors during the mix audibility QA run', b.errors.length === 0, { errors: b.errors.slice(0, 4) });
} catch (err) {
  check('QA run completed without throwing', false, String(err && err.message ? err.message : err));
} finally {
  try { if (b) await b.close(); } catch { /* ignore */ }
  try { server.kill(); } catch { /* ignore */ }
  try { rmSync(resolve(ROOT, '.qa', 'profile-mix-audible'), { recursive: true, force: true }); } catch { /* ignore */ }
}

const failed = results.filter((r) => !r.ok);
console.log(`\nqa:mix: ${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);
