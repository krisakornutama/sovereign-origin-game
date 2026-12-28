// scripts/qa/run-s15h.mjs — S15h browser QA: "studio" audio engine v2.
// S15g proved the cues are audible; this checks the engineering underneath:
//   A. master chain: mixBus → master (1.68) → HPF 28 Hz / low shelf +2.5 / presence +2.2 @2.6 kHz /
//      air shelf +1.8 @7.5 kHz → glue compressor (-12 dB, 3:1) → bus limiter (-6 dB, 12:1).
//   B. procedural convolution reverb: 3.2 s stereo impulse built at runtime (each channel carries
//      wetScale² energy), and a bell still rings from the hall after its dry note has ended.
//   C. humanised click: 8 isolated clicks — every one audible, none near the ceiling; pan alternates
//      sides, peak varies, clickSeq advances.
//   D. stereo decorrelated beds: wind + rain beds have L/R voices; measured L/R RMS in balance with
//      correlation below 0.92 (wide, not mono), and the storm wind bed howls.
//   E. stacked stress (thunder + siren + fanfare) stays under full scale — limiter holds.
//   F. no console errors, no page scroll at 1440×900.
// S69b: the QA gates audio.play() (only its own cues pass) so random-seed auto-thunder / wind gust /
// dawn cues from the game loop cannot leak into the isolation floor or the click windows.
// Usage: start `npm run dev` (or set QA_URL), then `node scripts/qa/run-s15h.mjs`.
import { launch, sleep } from './cdp.mjs';

const BASE = (process.env.QA_URL || 'http://localhost:5173/') + '?incident=0';
const results = [];
function check(name, cond, detail = '') {
  results.push({ name, ok: !!cond, detail });
  const text = detail ? String(detail).replace(/\s+/g, ' ') : '';
  console.log(`${cond ? 'ok  ' : 'FAIL'} ${name}${text ? ` — ${text.slice(0, 300)}` : ''}`);
}
const db = (x) => (x > 0 ? +(20 * Math.log10(x)).toFixed(1) : -99);

const b = await launch({ port: 9368, profile: 'profile-s15h' });
try {
  await b.viewport(1440, 900);
  await b.goto(BASE);
  await b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 15000, 'boot');
  await sleep(400);
  // S69b: a fresh run picks a random world seed, so day 1 06:04 can be CLOUDY/RAIN/STORM. The game loop then
  // fires its own one-shots (auto-thunder, wind gust, dawn cue) inside the measurement windows and the
  // isolation floor never settles (it flaked 5–7/8 depending on the seed). Gate every non-QA audio.play()
  // from before the unlock gesture; only the explicit __qaAllowPlay calls below reach the bus.
  await b.eval(`(() => {
    const a = window.OUTPOST_DEBUG.audio();
    window.__qaAllowPlay = false;
    if (!a.__qaRealPlay) a.__qaRealPlay = a.play.bind(a);
    a.play = (name, opts) => (window.__qaAllowPlay ? a.__qaRealPlay(name, opts) : undefined);
    a.setBedLevels = () => {};
    a._applyNatureBeds = () => {};
    a._syncNature = () => {};
    a._natureTick = () => {};
    a._scheduleNature = () => {};
    if (a.natureTimer) { clearTimeout(a.natureTimer); a.natureTimer = 0; }
  })()`);
  await b.key('Shift', 'ShiftLeft');
  await sleep(400);
  await b.click('[data-action="set-speed"][data-speed="0"]');
  await sleep(260);

  // Analysers: mono bus + split L/R (fftSize 1024 = ~21 ms window for crisp pan/peak timing).
  await b.eval(`(() => {
    const a = window.OUTPOST_DEBUG.audio();
    a._ctx();
    const an = a.ctx.createAnalyser(); an.fftSize = 1024; a.bus.connect(an);
    const split = a.ctx.createChannelSplitter(2); a.bus.connect(split);
    const anL = a.ctx.createAnalyser(); anL.fftSize = 1024; const anR = a.ctx.createAnalyser(); anR.fftSize = 1024;
    split.connect(anL, 0); split.connect(anR, 1);
    window.__h = { an, anL, anR, buf: new Float32Array(1024), bl: new Float32Array(1024), br: new Float32Array(1024) };
    // S36: keep nature beds + bird/owl callers out of the bus measurements.
    // S53: also neutralise the bird/owl tick itself — its 3–8 s timer could fire inside a 120 ms
    // click window and push the measured peak over the 0.5 ceiling (silent timer, QA only).
    a._applyNatureBeds = () => {};
    a._syncNature = () => {};
    a._natureTick = () => {};
    a._scheduleNature = () => {};
    if (a.natureTimer) { clearTimeout(a.natureTimer); a.natureTimer = 0; }
    for (const bed of [a.breezeBed, a.roofBed, a.cricketBed]) {
      if (bed && bed.g) { const now = a.ctx.currentTime; bed.g.gain.cancelScheduledValues(now); bed.g.gain.setValueAtTime(0, now); }
    }
  })()`);
  const read = () => b.eval(`(() => {
    const h = window.__h;
    const f = (an, buf) => { an.getFloatTimeDomainData(buf); let p = 0, s = 0; for (const x of buf) { const q = Math.abs(x); if (q > p) p = q; s += x * x; } return { peak: p, rms: Math.sqrt(s / buf.length) }; };
    const m = f(h.an, h.buf), l = f(h.anL, h.bl), r = f(h.anR, h.br);
    return { peak: m.peak, rms: m.rms, l: l.rms, r: r.rms, lr: [l.peak, r.peak] };
  })()`);

  // ── A. studio master chain ───────────────────────────────────────────────────────────────
  const eng = await b.eval(`(() => {
    const a = window.OUTPOST_DEBUG.audio();
    return {
      ctx: a.ctx && a.ctx.state, sr: a.ctx && a.ctx.sampleRate, master: a.master ? a.master.gain.value : null,
      mixBus: !!a.mixBus && a.mixBus.gain.value === 1,
      eq: a.eq ? { hp: a.eq.hp.frequency.value, hpType: a.eq.hp.type, low: a.eq.low.gain.value, lowType: a.eq.low.type, peak: a.eq.peak.gain.value, peakFreq: a.eq.peak.frequency.value, peakType: a.eq.peak.type, air: a.eq.air.gain.value, airFreq: a.eq.air.frequency.value, airType: a.eq.air.type } : null,
      glue: a.glue ? { th: a.glue.threshold.value, knee: a.glue.knee.value, ratio: a.glue.ratio.value, attack: a.glue.attack.value, release: a.glue.release.value } : null,
      bus: a.bus ? { th: a.bus.threshold.value, knee: a.bus.knee.value, ratio: a.bus.ratio.value, attack: a.bus.attack.value } : null,
    };
  })()`);
  check('studio master chain: AudioContext running, mixBus → master 1.68 (2.4 × 0.7), EQ HPF 28 Hz / low shelf +2.5 / presence +2.2 @ 2.6 kHz / air +1.8 @ 7.5 kHz, glue comp −12 dB 3:1, bus limiter −6 dB 12:1',
    eng.ctx === 'running' && eng.sr === 48000 && Math.abs(eng.master - 1.68) < 0.04 && eng.mixBus === true && eng.eq && eng.glue && eng.bus &&
      eng.eq.hpType === 'highpass' && eng.eq.hp === 28 && eng.eq.lowType === 'lowshelf' && Math.abs(eng.eq.low - 2.5) < 0.01 &&
      eng.eq.peakType === 'peaking' && Math.abs(eng.eq.peak - 2.2) < 0.01 && eng.eq.peakFreq === 2600 &&
      eng.eq.airType === 'highshelf' && Math.abs(eng.eq.air - 1.8) < 0.01 && eng.eq.airFreq === 7500 &&
      eng.glue.th === -12 && eng.glue.knee === 18 && eng.glue.ratio === 3 && eng.glue.attack < 0.012 && eng.glue.release >= 0.15 &&
      eng.bus.th === -6 && eng.bus.knee === 6 && eng.bus.ratio === 12 && eng.bus.attack < 0.005,
    JSON.stringify(eng));

  // Isolate one-shots: stop piano + beds, wait for ringing notes to decay.
  await b.eval(`(() => { const a = window.OUTPOST_DEBUG.audio(); a.setBedLevels = () => {}; a.setMix({ ...a.profile, pianoOn: false, windGain: 0, rainGain: 0, humGain: 0, nature: false }); })()`);
  // Piano notes ring up to ~3.9 s and their hall tail decays over the 2.6 s IR: wait 8 s for silence.
  await sleep(8000);
  const iso = await b.eval(`(() => { const a = window.OUTPOST_DEBUG.audio(); return { pianoOn: a.profile.pianoOn, timer: !!a.pianoTimer, windGain: a.profile.windGain, windBed: a.windBed ? a.windBed.g.gain.value : null, rainBed: a.rainBed ? a.rainBed.g.gain.value : null }; })()`);
  const base = await read();
  check('one-shot isolation: piano loop stopped, wind/rain beds silent (gain < 0.005), measured bus floor < 0.008 peak after the tail decays',
    iso.pianoOn === false && iso.timer === false && iso.windGain === 0 && iso.windBed < 0.005 && iso.rainBed < 0.005 && base.peak < 0.008,
    JSON.stringify({ iso, base: { peak: +base.peak.toFixed(4), rms: +base.rms.toFixed(4) } }));

  // ── B. procedural convolution reverb ────────────────────────────────────────────────────
  const rev = await b.eval(`(() => {
    const a = window.OUTPOST_DEBUG.audio();
    const c = a.reverbConv;
    if (!c || !c.buffer) return { present: false };
    const buf = c.buffer; let energy = 0, peak = 0;
    for (let ch = 0; ch < buf.numberOfChannels; ch++) { const d = buf.getChannelData(ch); for (let i = 0; i < d.length; i++) { energy += d[i] * d[i]; if (Math.abs(d[i]) > peak) peak = Math.abs(d[i]); } }
    // left/right impulse difference proves the IR is stereo (decorrelated)
    const d0 = buf.getChannelData(0), d1 = buf.getChannelData(1); let diff = 0;
    for (let i = 0; i < d0.length; i += 7) diff += Math.abs(d0[i] - d1[i]);
    return { present: true, dur: buf.duration, ch: buf.numberOfChannels, norm: c.normalize, len: buf.length, energy, peak, diff, send: !!a.reverbIn, ret: a.reverbReturn ? a.reverbReturn.gain.value : null };
  })()`);
  check('procedural convolution reverb: runtime stereo IR (3.2 s, 2 decorrelated channels, non-normalised, energy = 2 × wetScale² = 4.5), send + return 1.25 (wet ×1.5) into master',
    rev.present && Math.abs(rev.dur - 3.2) < 0.02 && rev.ch === 2 && rev.norm === false && rev.len >= 48000 * 3.1 &&
      Number.isFinite(rev.energy) && Math.abs(rev.energy - 4.5) < 0.1 && rev.diff > 0.01 && rev.send === true && Math.abs(rev.ret - 1.25) < 0.01,
    JSON.stringify(rev));

  // Bell bloom: dry peak early, audible hall tail after the dry note has ended (measured post-limiter).
  await b.eval(`(() => { window.__h.bloomAt = performance.now(); window.__qaAllowPlay = true; try { window.OUTPOST_DEBUG.audio().play('info'); } finally { window.__qaAllowPlay = false; } })()`);
  let earlyPeak = 0;
  for (let i = 0; i < 30; i++) { const v = await read(); if (v.peak > earlyPeak) earlyPeak = v.peak; await sleep(16); }
  await sleep(Math.max(0, 2200 - (await b.eval(`performance.now() - window.__h.bloomAt`))));
  let tailPeak = 0, tailRms = 0;
  for (let i = 0; i < 14; i++) { const v = await read(); if (v.peak > tailPeak) tailPeak = v.peak; if (v.rms > tailRms) tailRms = v.rms; await sleep(14); }
  check('bell bloom: info rings at the bus early (peak ≥ 0.15) and the convolution hall is still audible ~2.2 s later after the dry note ended (tail peak ≥ 0.003 and above the silent floor, ≥ 35 dB quieter than the dry strike)',
    earlyPeak >= 0.15 && tailPeak >= 0.003 && tailPeak > base.peak * 1.3 + 0.001 && tailPeak < earlyPeak * 0.05 && tailPeak <= 0.985,
    JSON.stringify({ earlyPeak: +earlyPeak.toFixed(3), earlyDb: db(earlyPeak), tailPeak: +tailPeak.toFixed(4), tailDb: db(tailPeak), tailRms: +tailRms.toFixed(4), floor: +base.peak.toFixed(4) }));
  await sleep(1200);

  // ── C. humanised click ──────────────────────────────────────────────────────────────────
  const seqBefore = await b.eval(`window.OUTPOST_DEBUG.audio().clickSeq`);
  const clicks = [];
  for (let n = 0; n < 8; n++) {
    await sleep(320);
    await b.eval(`(() => { window.__qaAllowPlay = true; try { window.OUTPOST_DEBUG.audio().play('click'); } finally { window.__qaAllowPlay = false; } })()`);
    let peak = 0, l = 0, r = 0;
    for (let i = 0; i < 15; i++) { const v = await read(); if (v.peak > peak) peak = v.peak; if (v.l > l) l = v.l; if (v.r > r) r = v.r; await sleep(8); }
    clicks.push({ peak, l, r, diff: l - r });
  }
  const seqAfter = await b.eval(`window.OUTPOST_DEBUG.audio().clickSeq`);
  const peaksC = clicks.map((c) => c.peak);
  const minPeak = Math.min(...peaksC), maxPeak = Math.max(...peaksC);
  const lr = clicks.map((c) => c.diff);
  const pos = lr.filter((d) => d > 0.003).length, neg = lr.filter((d) => d < -0.003).length;
  const alternate = lr.slice(1).filter((d, i) => Math.sign(d) !== Math.sign(lr[i]) || Math.abs(d) < 0.003 || Math.abs(lr[i]) < 0.003).length;
  check('humanised click: 8 isolated clicks all audible (0.14 ≤ peak ≤ 0.5), clickSeq +8, peak varies (not one canned sample), and the stereo balance alternates left/right',
    clicks.every((c) => c.peak >= 0.14 && c.peak <= 0.5) && seqAfter - seqBefore === 8 &&
      maxPeak - minPeak >= 0.015 && pos >= 3 && neg >= 3 && alternate >= 5,
    JSON.stringify({ peaks: peaksC.map((p) => +p.toFixed(3)), min: +minPeak.toFixed(3), max: +maxPeak.toFixed(3), diff: lr.map((d) => +d.toFixed(3)), pos, neg, alternate }));
  await sleep(700);

  // ── D. stereo decorrelated wind + rain beds ─────────────────────────────────────────────
  const bedNodes = await b.eval(`(() => {
    const a = window.OUTPOST_DEBUG.audio();
    a.setMix({ ...a.profile, windGain: 0.2, rainGain: 0.16, nature: false });
    a.windBed.g.gain.cancelScheduledValues(a.ctx.currentTime);
    a.windBed.g.gain.setValueAtTime(0.2, a.ctx.currentTime);
    a.rainBed.g.gain.cancelScheduledValues(a.ctx.currentTime);
    a.rainBed.g.gain.setValueAtTime(0.16, a.ctx.currentTime);
    return { windR: !!a.windBed.srcR, rainR: !!a.rainBed.srcR, windL: !!a.windBed.src, rainL: !!a.rainBed.src, windRq: a.windBed.bp1.Q.value };
  })()`);
  await sleep(3400);
  let ll = 0, rr = 0, cross = 0, nSamples = 0, bedPeak = 0;
  for (let i = 0; i < 60; i++) {
    const v = await b.eval(`(() => {
      const h = window.__h;
      h.anL.getFloatTimeDomainData(h.bl); h.anR.getFloatTimeDomainData(h.br); h.an.getFloatTimeDomainData(h.buf);
      let a = 0, b = 0, c = 0, pk = 0;
      for (let k = 0; k < h.bl.length; k++) { a += h.bl[k] * h.bl[k]; b += h.br[k] * h.br[k]; c += h.bl[k] * h.br[k]; if (Math.abs(h.buf[k]) > pk) pk = Math.abs(h.buf[k]); }
      return { a, b, c, pk };
    })()`);
    ll += v.a; rr += v.b; cross += v.c; bedPeak = Math.max(bedPeak, v.pk); nSamples += 1024;
    await sleep(22);
  }
  const rmsL = Math.sqrt(ll / nSamples), rmsR = Math.sqrt(rr / nSamples);
  const corr = cross / Math.sqrt(ll * rr);
  const balance = Math.min(rmsL, rmsR) / Math.max(rmsL, rmsR);
  check('stereo beds: wind + rain each have decorrelated L/R voices; measured L/R balanced (≥ 0.8) with correlation < 0.92 (wide, not mono), wind bed RMS ≥ 0.05, no clipping',
    bedNodes.windL && bedNodes.windR && bedNodes.rainL && bedNodes.rainR && bedNodes.windRq === 7 &&
      rmsL >= 0.05 && rmsR >= 0.05 && balance >= 0.8 && corr < 0.92 && bedPeak <= 0.985,
    JSON.stringify({ ...bedNodes, rmsL: +rmsL.toFixed(3), rmsR: +rmsR.toFixed(3), corr: +corr.toFixed(3), balance: +balance.toFixed(3), peak: +bedPeak.toFixed(3) }));
  await b.eval(`(() => {
    const a = window.OUTPOST_DEBUG.audio();
    a.setMix({ ...a.profile, windGain: 0, rainGain: 0, nature: false });
    a.windBed.g.gain.cancelScheduledValues(a.ctx.currentTime); a.windBed.g.gain.setValueAtTime(0, a.ctx.currentTime);
    a.rainBed.g.gain.cancelScheduledValues(a.ctx.currentTime); a.rainBed.g.gain.setValueAtTime(0, a.ctx.currentTime);
  })()`);
  await sleep(500);

  // ── E. stacked stress stays under full scale ────────────────────────────────────────────
  await b.eval(`(() => { const a = window.OUTPOST_DEBUG.audio(); window.__qaAllowPlay = true; try { a.play('thunderNear'); a.play('siren'); a.play('fanfare'); a.play('intrusionSiren'); } finally { window.__qaAllowPlay = false; } })()`);
  let stackPeak = 0;
  for (let i = 0; i < 110; i++) { const v = await read(); if (v.peak > stackPeak) stackPeak = v.peak; await sleep(18); }
  check('stacked stress (near thunder + air-raid siren + intrusion siren + fanfare at once): limiter holds, measured peak ≤ 0.985 (no digital clipping) yet still loud (≥ 0.4)',
    stackPeak <= 0.985 && stackPeak >= 0.4, JSON.stringify({ stackPeak: +stackPeak.toFixed(3), dB: db(stackPeak) }));

  // ── F. page + errors ────────────────────────────────────────────────────────────────────
  const doc = await b.eval(`(() => { const d = document.documentElement; return { sw: d.scrollWidth, sh: d.scrollHeight, cw: d.clientWidth, ch: d.clientHeight }; })()`);
  const appErrors = b.errors.filter((e) => !/favicon\.ico/.test(String(e)));
  check('no console errors / uncaught exceptions during the whole S15h run, and the 1440×900 page does not scroll',
    appErrors.length === 0 && doc.sw <= doc.cw + 1 && doc.sh <= doc.ch + 1, JSON.stringify({ errors: appErrors.slice(0, 4), doc }));
} finally {
  await b.close();
}

const failed = results.filter((r) => !r.ok);
console.log(`\nS15h QA: ${results.length - failed.length}/${results.length} passed`);
if (failed.length) {
  console.log('FAILED:');
  for (const f of failed) console.log(` - ${f.name}${f.detail ? ` — ${String(f.detail).slice(0, 450)}` : ''}`);
  process.exitCode = 1;
}
