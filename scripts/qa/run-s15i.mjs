// scripts/qa/run-s15i.mjs — S15i browser QA: "organic" rendered voices (felt piano, modal click, formant birds).
// S15g/S15h proved cue levels and the studio chain; this checks the S15i rendered-material path:
//   A. _pianoBuffer() renders a 24 kHz buffer in real time (duration, peak ≈ 0.9, no DC, silent tail, fast)
//   B. a felt piano note played through _pianoNote() is clearly audible on the post-limiter bus
//   C. the humanised modal click stays in the 0.14–0.5 peak band
//   D. rooster + chickens (formant voice calls) are both audible with no clipping
//   E. no console errors, no page scroll at 1440×900
// Usage: start `npm run dev` (or set QA_URL), then `node scripts/qa/run-s15i.mjs`.
import { launch, sleep } from './cdp.mjs';

const BASE = (process.env.QA_URL || 'http://localhost:5173/') + '?incident=0';
const results = [];
function check(name, cond, detail = '') {
  results.push({ name, ok: !!cond, detail });
  const text = detail ? String(detail).replace(/\s+/g, ' ') : '';
  console.log(`${cond ? 'ok  ' : 'FAIL'} ${name}${text ? ` — ${text.slice(0, 300)}` : ''}`);
}

const b = await launch({ port: 9369, profile: 'profile-s15i' });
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
    const an = a.ctx.createAnalyser(); an.fftSize = 1024; a.bus.connect(an);
    window.__i = { an, buf: new Float32Array(1024) };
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
  })()`);
  // Let any auto-started piano note + hall tail decay before measuring.
  await sleep(6500);
  const read = () => b.eval(`(() => {
    const h = window.__i; h.an.getFloatTimeDomainData(h.buf);
    let p = 0, s = 0; for (const x of h.buf) { const q = Math.abs(x); if (q > p) p = q; s += x * x; }
    return { peak: p, rms: Math.sqrt(s / h.buf.length) };
  })()`);
  const measure = async (ms, every = 14) => {
    let peak = 0, rms = 0;
    const n = Math.max(1, Math.round(ms / every));
    for (let i = 0; i < n; i++) { const v = await read(); if (v.peak > peak) peak = v.peak; if (v.rms > rms) rms = v.rms; await sleep(every); }
    return { peak, rms };
  };

  // ── A. piano buffer render ───────────────────────────────────────────────────────────────
  const pb = await b.eval(`(() => {
    const a = window.OUTPOST_DEBUG.audio();
    const t0 = performance.now();
    const buf = a._pianoBuffer(261.63, 2.8, 1);
    const dt = performance.now() - t0;
    if (!buf) return { ok: false };
    const d = buf.getChannelData(0);
    let peak = 0, sum = 0, dc = 0, edge = 0;
    for (let i = 0; i < d.length; i++) { const x = d[i]; const ax = Math.abs(x); if (ax > peak) peak = ax; sum += x * x; dc += x; }
    for (let i = d.length - 96; i < d.length; i++) edge = Math.max(edge, Math.abs(d[i]));
    return { ok: true, dur: buf.duration, sr: buf.sampleRate, ch: buf.numberOfChannels, peak, rms: Math.sqrt(sum / d.length), dc: dc / d.length, edge, dt };
  })()`);
  check('felt piano buffer: _pianoBuffer() renders mono 24 kHz audio of 1.18×dur (≈3.30 s) in < 250 ms, normalised peak ≈ 0.9, real RMS body, no DC, silent tail',
    pb.ok && pb.ch === 1 && pb.sr === 24000 && Math.abs(pb.dur - 3.304) < 0.06 && pb.peak >= 0.82 && pb.peak <= 0.92 &&
      pb.rms >= 0.02 && Math.abs(pb.dc) < 0.01 && pb.edge < 0.004 && pb.dt < 250,
    JSON.stringify({ ...pb, dur: +pb.dur.toFixed(3), peak: +pb.peak.toFixed(3), rms: +pb.rms.toFixed(3), dc: +pb.dc.toFixed(4), edge: +pb.edge.toFixed(4), dt: +pb.dt.toFixed(1) }));
  await sleep(350);

  // ── B. piano note through the real bus ────────────────────────────────────────────────────
  const base = await measure(120, 20);
  await b.eval(`(() => { const a = window.OUTPOST_DEBUG.audio(); a._pianoNote(261.63, a.ctx.currentTime + 0.02, 0.044, 2.8); })()`);
  const pn = await measure(420, 12);
  check('felt piano note on the bus: _pianoNote() produces a clean note (peak 0.05–0.985, ≥ 0.2 s sustained RMS) above the silent floor',
    pn.peak >= 0.05 && pn.peak <= 0.985 && pn.peak > base.peak * 3 + 0.01 && pn.rms >= 0.015,
    JSON.stringify({ peak: +pn.peak.toFixed(3), rms: +pn.rms.toFixed(3), floor: +base.peak.toFixed(4) }));
  await sleep(3600);

  // ── C. modal click ───────────────────────────────────────────────────────────────────────
  const click = [];
  for (let i = 0; i < 3; i++) {
    await sleep(260);
    await b.eval(`window.OUTPOST_DEBUG.audio().play('click')`);
    click.push(await measure(180, 10));
  }
  check('modal click: three clicks are all audible in the 0.14–0.5 peak band (rendered key-switch foley, not a clipped pip)',
    click.every((c) => c.peak >= 0.14 && c.peak <= 0.5),
    JSON.stringify(click.map((c) => +c.peak.toFixed(3))));
  await sleep(500);

  // ── D. formant voice calls ───────────────────────────────────────────────────────────────
  await b.eval(`window.OUTPOST_DEBUG.audio().play('rooster')`);
  const roo = await measure(1700, 18);
  await sleep(2200);
  await b.eval(`window.OUTPOST_DEBUG.audio().play('chickens')`);
  const chi = await measure(1000, 16);
  check('formant voices: rooster + chickens are both clearly audible (peak ≥ 0.15 each, no clipping) through the real bus',
    roo.peak >= 0.15 && roo.peak <= 0.985 && chi.peak >= 0.15 && chi.peak <= 0.985,
    JSON.stringify({ rooster: +roo.peak.toFixed(3), chickens: +chi.peak.toFixed(3) }));

  // ── E. page + errors ───────────────────────────────────────────────────────────────────────
  const doc = await b.eval(`(() => { const d = document.documentElement; return { sw: d.scrollWidth, sh: d.scrollHeight, cw: d.clientWidth, ch: d.clientHeight }; })()`);
  const appErrors = b.errors.filter((e) => !/favicon\.ico/.test(String(e)));
  check('no console errors / uncaught exceptions during the whole S15i run, and the 1440×900 page does not scroll',
    appErrors.length === 0 && doc.sw <= doc.cw + 1 && doc.sh <= doc.ch + 1, JSON.stringify({ errors: appErrors.slice(0, 4), doc }));
} finally {
  await b.close();
}

const failed = results.filter((r) => !r.ok);
console.log(`\nS15i QA: ${results.length - failed.length}/${results.length} passed`);
if (failed.length) {
  console.log('FAILED:');
  for (const f of failed) console.log(` - ${f.name}${f.detail ? ` — ${String(f.detail).slice(0, 450)}` : ''}`);
  process.exitCode = 1;
}
