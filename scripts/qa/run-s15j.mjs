// scripts/qa/run-s15j.mjs — S15j browser QA: natural alert & siren voices.
// S15g/S15h proved levels and the studio chain; S15j replaced the raw saw/square synthesis in
// warn / critical / siren / intrusionSiren / freezerSiren with modal-resonator and additive siren
// buffers. This checks the new voices keep the same measured loudness band on the post-limiter bus:
//   A. _sirenBuffer() renders a stereo 24 kHz buffer (2.58 s, peak 0.9, wide L/R)
//   B. warn + critical (modal resonator) stay in their old peak bands (≈0.36 / ≈0.39 ± 2 dB)
//   C. siren / intrusionSiren / freezerSiren stay in their old peak bands (≈0.70 / ≈0.50 / ≈0.38 ± 2 dB)
//   D. all five stacked together still stay under full scale and remain loud (limiter holds)
//   E. no console errors, no page scroll at 1440×900
// Usage: start `npm run dev` (or set QA_URL), then `node scripts/qa/run-s15j.mjs`.
import { launch, sleep } from './cdp.mjs';

const BASE = (process.env.QA_URL || 'http://localhost:5173/') + '?incident=0';
const results = [];
function check(name, cond, detail = '') {
  results.push({ name, ok: !!cond, detail });
  const text = detail ? String(detail).replace(/\s+/g, ' ') : '';
  console.log(`${cond ? 'ok  ' : 'FAIL'} ${name}${text ? ` — ${text.slice(0, 320)}` : ''}`);
}
const db = (x) => (x > 0 ? +(20 * Math.log10(x)).toFixed(1) : -99);

const b = await launch({ port: 9370, profile: 'profile-s15j' });
try {
  await b.viewport(1440, 900);
  await b.goto(BASE);
  await b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 15000, 'boot');
  await sleep(320);
  await b.key('Shift', 'ShiftLeft');
  await sleep(320);
  await b.click('[data-action="set-speed"][data-speed="0"]');
  await sleep(260);

  await b.eval(`(() => {
    const a = window.OUTPOST_DEBUG.audio();
    a._ctx();
    // fftSize 4096 = 85 ms window at 48 kHz: no transient peaks fall between CDP polls.
    const an = a.ctx.createAnalyser(); an.fftSize = 4096; a.bus.connect(an);
    const split = a.ctx.createChannelSplitter(2); a.bus.connect(split);
    const anL = a.ctx.createAnalyser(); anL.fftSize = 4096; const anR = a.ctx.createAnalyser(); anR.fftSize = 4096;
    split.connect(anL, 0); split.connect(anR, 1);
    window.__j = { an, anL, anR, buf: new Float32Array(4096), bl: new Float32Array(4096), br: new Float32Array(4096) };
    // S36: keep nature beds + bird/owl callers out of the cue measurements.
    a._applyNatureBeds = () => {};
    a._syncNature = () => {};
    a.setBedLevels = () => {};
    if (a.natureTimer) { clearTimeout(a.natureTimer); a.natureTimer = 0; }
    for (const bed of [a.breezeBed, a.roofBed, a.cricketBed]) {
      if (bed && bed.g) { const now = a.ctx.currentTime; bed.g.gain.cancelScheduledValues(now); bed.g.gain.setValueAtTime(0, now); }
    }
    a.setMix({ ...a.profile, pianoOn: false, windGain: 0, rainGain: 0, humGain: 0, nature: false });
    a._syncPiano();
    // Isolate measurements from the app's own ambient cues (auto wind-gust / thunder): the main
    // loop can fire them while a cue is measured. Only this QA's __qaPlay() may start weather or
    // intrusion cues; UI clicks and alert cues keep going through the normal play() path.
    const rawPlay = a.play.bind(a);
    window.__qaPlay = (name) => { window.__qaCue = 1; try { rawPlay(name); } finally { window.__qaCue = 0; } };
    a.play = (name) => {
      if (window.__qaCue) return rawPlay(name);
      if (['windGust', 'thunderNear', 'thunderRoll', 'thunderDistant', 'thunder', 'intrusionSiren', 'birdChirp', 'birdWhistle', 'birdTrill', 'owl'].includes(name)) return;
      return rawPlay(name);
    };
  })()`);
  await sleep(6500); // let any auto piano note + hall tail decay
  const read = () => b.eval(`(() => {
    const h = window.__j;
    const f = (an, buf) => { an.getFloatTimeDomainData(buf); let p = 0, s = 0; for (const x of buf) { const q = Math.abs(x); if (q > p) p = q; s += x * x; } return { peak: p, rms: Math.sqrt(s / buf.length) }; };
    const m = f(h.an, h.buf), l = f(h.anL, h.bl), r = f(h.anR, h.br);
    return { peak: m.peak, rms: m.rms, l: l.rms, r: r.rms };
  })()`);
  async function measureCue(name, floor = 0.08) {
    await b.eval(`window.__qaPlay(${JSON.stringify(name)})`);
    let peak = 0, rms = 0, l = 0, r = 0;
    const start = Date.now();
    let lastLoud = start;
    while (Date.now() - start < 3400) {
      const v = await read();
      if (v.peak > peak) peak = v.peak;
      if (v.rms > rms) rms = v.rms;
      if (v.l > l) l = v.l;
      if (v.r > r) r = v.r;
      if (v.peak > floor * 0.5) lastLoud = Date.now();
      // Hold longer before calling a cue finished: the recorded siren samples run ~2.7–2.9 s, and a
      // short CDP poll stall must not end a cue early so the next one overlaps it.
      if (Date.now() - start > 1700 && Date.now() - lastLoud > 1100) break;
      await sleep(16);
    }
    await sleep(500);
    return { peak, rms, l, r };
  }

  // ── A. rendered siren buffer ─────────────────────────────────────────────────────────────
  const sb = await b.eval(`(() => {
    const a = window.OUTPOST_DEBUG.audio();
    const t0 = performance.now();
    const buf = a._sirenBuffer({ seconds: 2.58, cycleDur: 0.86, f1: 470, f2: 1040 });
    const dt = performance.now() - t0;
    if (!buf) return { ok: false };
    const L = buf.getChannelData(0), R = buf.getChannelData(1);
    let peak = 0, sum = 0, dc = 0, diff = 0;
    for (let i = 0; i < L.length; i++) {
      const aL = Math.abs(L[i]), aR = Math.abs(R[i]);
      if (aL > peak) peak = aL; if (aR > peak) peak = aR;
      sum += L[i] * L[i] + R[i] * R[i]; dc += L[i] + R[i];
      diff += Math.abs(L[i] - R[i]);
    }
    return { ok: true, dur: buf.duration, sr: buf.sampleRate, ch: buf.numberOfChannels, peak, rms: Math.sqrt(sum / (L.length * 2)), dc: dc / (L.length * 2), diff: diff / L.length, dt };
  })()`);
  check('rendered siren buffer: _sirenBuffer() returns a stereo 24 kHz AudioBuffer (2.58 s, joint peak ≈ 0.9, real RMS body, low DC, decorrelated L/R) rendered in < 300 ms',
    sb.ok && sb.ch === 2 && sb.sr === 24000 && Math.abs(sb.dur - 2.58) < 0.05 && sb.peak >= 0.8 && sb.peak <= 0.92 &&
      sb.rms >= 0.08 && Math.abs(sb.dc) < 0.02 && sb.diff > 0.005 && sb.dt < 300,
    JSON.stringify({ ...sb, dur: +sb.dur.toFixed(3), peak: +sb.peak.toFixed(3), rms: +sb.rms.toFixed(3), dc: +sb.dc.toFixed(4), diff: +sb.diff.toFixed(4), dt: +sb.dt.toFixed(1) }));
  await sleep(400);

  // ── B. warn + critical (modal resonator) ──────────────────────────────────────────────────
  const warn = await measureCue('warn');
  const crit = await measureCue('critical');
  check('warn + critical keep their loudness band on the real bus (warn 0.28–0.44, critical 0.32–0.48) with no clipping',
    warn.peak >= 0.28 && warn.peak <= 0.44 && crit.peak >= 0.32 && crit.peak <= 0.48,
    JSON.stringify({ warn: { peak: +warn.peak.toFixed(3), dB: db(warn.peak), rms: +warn.rms.toFixed(3) }, critical: { peak: +crit.peak.toFixed(3), dB: db(crit.peak), rms: +crit.rms.toFixed(3) } }));

  // ── C. sirens (rendered additive siren) ───────────────────────────────────────────────────
  const siren = await measureCue('siren');
  const intr = await measureCue('intrusionSiren');
  const frz = await measureCue('freezerSiren');
  check('siren / intrusionSiren / freezerSiren keep their loudness bands (0.58–0.84 / 0.40–0.60 / 0.30–0.47), stereo body present, no clipping',
    siren.peak >= 0.58 && siren.peak <= 0.84 && intr.peak >= 0.40 && intr.peak <= 0.60 && frz.peak >= 0.30 && frz.peak <= 0.47 &&
      Math.min(siren.l, siren.r) > 0.05 && Math.min(intr.l, intr.r) > 0.05 &&
      Math.max(siren.peak, intr.peak, frz.peak) <= 0.985,
    JSON.stringify({
      siren: { peak: +siren.peak.toFixed(3), dB: db(siren.peak), l: +siren.l.toFixed(3), r: +siren.r.toFixed(3) },
      intrusion: { peak: +intr.peak.toFixed(3), dB: db(intr.peak), l: +intr.l.toFixed(3), r: +intr.r.toFixed(3) },
      freezer: { peak: +frz.peak.toFixed(3), dB: db(frz.peak), l: +frz.l.toFixed(3), r: +frz.r.toFixed(3) },
    }));

  // ── D. all five alert voices stacked: limiter holds ───────────────────────────────────────
  await sleep(900);
  await b.eval(`(() => { for (const c of ['warn','critical','siren','intrusionSiren','freezerSiren']) window.__qaPlay(c); })()`);
  let stackPeak = 0;
  for (let i = 0; i < 100; i++) { const v = await read(); if (v.peak > stackPeak) stackPeak = v.peak; await sleep(18); }
  check('all five alert/siren voices stacked at once: limiter holds (peak ≤ 0.985) and the stack is still loud (≥ 0.5)',
    stackPeak <= 0.985 && stackPeak >= 0.5, JSON.stringify({ stackPeak: +stackPeak.toFixed(3), dB: db(stackPeak) }));

  // ── E. page + errors ───────────────────────────────────────────────────────────────────────
  const doc = await b.eval(`(() => { const d = document.documentElement; return { sw: d.scrollWidth, sh: d.scrollHeight, cw: d.clientWidth, ch: d.clientHeight }; })()`);
  const appErrors = b.errors.filter((e) => !/favicon\.ico/.test(String(e)));
  check('no console errors / uncaught exceptions during the whole S15j run, and the 1440×900 page does not scroll',
    appErrors.length === 0 && doc.sw <= doc.cw + 1 && doc.sh <= doc.ch + 1, JSON.stringify({ errors: appErrors.slice(0, 4), doc }));
} finally {
  await b.close();
}

const failed = results.filter((r) => !r.ok);
console.log(`\nS15j QA: ${results.length - failed.length}/${results.length} passed`);
if (failed.length) {
  console.log('FAILED:');
  for (const f of failed) console.log(` - ${f.name}${f.detail ? ` — ${String(f.detail).slice(0, 450)}` : ''}`);
  process.exitCode = 1;
}
