// scripts/qa/run-s18c.mjs — S18c browser QA: rebuilt storm audio (thunder / heavy rain / wind).
// Covers: engine wiring (rendered loop specs, decorrelated sources, Q-7 bp1 handle), measured bus
// levels for rain-only / wind-only / combined storm + heavy rain, real one-shot peaks/RMS for all
// thunder + rain + wind-gust cues, stereo width, recorded sample use (thunder clips are real
// stereo recordings), distant thunder tail, stacked
// storm limiter ceiling, STORM_START cue sequence, pure-render timing in the browser, errors.
// Usage: PORT=5173 npm run dev (or set QA_URL), then `npm run qa:s18c`.
import { launch, sleep } from './cdp.mjs';

const BASE = (process.env.QA_URL || 'http://localhost:5173/') + '?incident=0';
const results = [];
function check(name, cond, detail = '') {
  results.push({ name, ok: !!cond, detail });
  const text = detail ? String(detail).replace(/\s+/g, ' ') : '';
  console.log(`${cond ? 'ok  ' : 'FAIL'} ${name}${text ? ` — ${text.slice(0, 280)}` : ''}`);
}

const b = await launch({ port: 9387, profile: 'profile-s18c' });
try {
  await b.viewport(1440, 900);
  await b.goto(BASE);
  await b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 15000, 'boot');
  await sleep(320);
  await b.key('Shift', 'ShiftLeft');
  await sleep(480);
  await b.click('[data-action="set-speed"][data-speed="0"]');
  await sleep(260);

  const setup = await b.eval(`(() => {
    const a = window.OUTPOST_DEBUG.audio();
    const ctx = a.ctx;
    const split = ctx.createChannelSplitter(2);
    const an = ctx.createAnalyser(); an.fftSize = 1024;
    const anL = ctx.createAnalyser(); anL.fftSize = 1024;
    const anR = ctx.createAnalyser(); anR.fftSize = 1024;
    a.bus.connect(split); split.connect(anL, 0); split.connect(anR, 1);
    a.bus.connect(an);
    window.__w = { an, anL, anR, bm: new Float32Array(1024), bl: new Float32Array(1024), br: new Float32Array(1024) };
    a.setMix({ ...a.profile, pianoOn: false, humGain: 0, windGain: 0, rainGain: 0, nature: false });
    a._syncPiano();
    // S36: keep nature beds + bird/owl callers out of the isolated weather/cue measurements.
    a._applyNatureBeds = () => {};
    a._syncNature = () => {};
    a.setBedLevels = () => {};
    if (a.natureTimer) { clearTimeout(a.natureTimer); a.natureTimer = 0; }
    for (const bed of [a.breezeBed, a.roofBed, a.cricketBed]) {
      if (bed && bed.g) { const now = ctx.currentTime; bed.g.gain.cancelScheduledValues(now); bed.g.gain.setValueAtTime(0, now); }
    }
    // Keep the app's own ambient weather cues (auto wind-gust / thunder) out of cue measurements.
    const rawPlay = a.play.bind(a);
    window.__qaPlay = (name) => { window.__qaCue = 1; try { rawPlay(name); } finally { window.__qaCue = 0; } };
    a.play = (name) => {
      if (window.__qaCue) return rawPlay(name);
      if (['windGust', 'thunderNear', 'thunderRoll', 'thunderDistant', 'thunder', 'intrusionSiren', 'birdChirp', 'birdWhistle', 'birdTrill', 'owl'].includes(name)) return;
      return rawPlay(name);
    };
    const rb = a.rainBed, wb = a.windBed;
    return {
      ctx: ctx.state, sr: ctx.sampleRate,
      rain: !!(rb && rb.g && rb.src && rb.srcR && rb.spec),
      wind: !!(wb && wb.g && wb.src && wb.srcR && wb.spec && wb.bp1),
      bp1: wb && wb.bp1 ? { type: wb.bp1.type, q: wb.bp1.Q.value, gain: wb.bp1.gain.value } : null,
      rainSpec: rb && rb.spec ? { sr: rb.spec.sampleRate, sec: rb.spec.seconds, kind: rb.spec.kind, ch: rb.spec.channels.length } : null,
      windSpec: wb && wb.spec ? { sr: wb.spec.sampleRate, sec: wb.spec.seconds, kind: wb.spec.kind, ch: wb.spec.channels.length } : null,
      rainSameSrc: rb ? rb.src === rb.srcR : null,
      windSameSrc: wb ? wb.src === wb.srcR : null,
    };
  })()`);
  check('engine: both weather beds exist as rendered stereo loops (rain 24 kHz/10 s, wind 16 kHz/10.5 s), each side has its own source, wind bp1 is a transparent Q-7 node',
    setup.ctx === 'running' && setup.rain && setup.wind && setup.bp1 && setup.bp1.type === 'peaking' && setup.bp1.q === 7 && setup.bp1.gain === 0 &&
      setup.rainSpec && setup.rainSpec.sr === 24000 && setup.rainSpec.sec === 10 && setup.rainSpec.kind === 'bed' && setup.rainSpec.ch === 2 &&
      setup.windSpec && setup.windSpec.sr === 16000 && Math.abs(setup.windSpec.sec - 10.5) < 0.01 && setup.windSpec.kind === 'bed' && setup.windSpec.ch === 2 &&
      setup.rainSameSrc === false && setup.windSameSrc === false,
    JSON.stringify(setup));

  // Let the initial piano / hall tail decay so the bed measurements see only weather.
  await sleep(3800);
  const rec = await b.eval(`(() => {
    const a = window.OUTPOST_DEBUG.audio();
    const dur = (k) => (a.samples[k] ? +a.samples[k].duration.toFixed(1) : 0);
    return {
      loaded: Object.keys(a.samples || {}).length,
      errors: Object.keys(a.sampleErrors || {}),
      rainSample: !!(a.rainBed && a.rainBed.sampleSrc),
      windSample: !!(a.windBed && a.windBed.sampleSrc),
      pianoBgm: a.pianoBgm === null,
      rainDur: dur('rain-bed'), windDur: dur('wind-bed'),
    };
  })()`);
  check('recorded weather beds decoded and replaced the synth loops (all 13 Ogg samples loaded, rain-bed 27 s / wind-bed 6.6 s loops playing through the bed gains; piano BGM off while pianoOn is false)',
    rec.loaded === 13 && rec.errors.length === 0 && rec.rainSample && rec.windSample && rec.rainDur > 20 && rec.windDur > 5 && rec.windDur < 10 && rec.pianoBgm,
    JSON.stringify(rec));

  const setBeds = (wind, rain) => b.eval(`(() => {
    const a = window.OUTPOST_DEBUG.audio(); const now = a.ctx.currentTime;
    a.windBed.g.gain.cancelScheduledValues(now); a.windBed.g.gain.setValueAtTime(${wind}, now);
    a.rainBed.g.gain.cancelScheduledValues(now); a.rainBed.g.gain.setValueAtTime(${rain}, now);
  })()`);
  const read = () => b.eval(`(() => {
    const h = window.__w;
    h.an.getFloatTimeDomainData(h.bm); h.anL.getFloatTimeDomainData(h.bl); h.anR.getFloatTimeDomainData(h.br);
    let pk = 0, ml = 0, ll = 0, rr = 0, cross = 0, zc = 0;
    for (let i = 0; i < h.bm.length; i++) {
      const m = h.bm[i]; if (Math.abs(m) > pk) pk = Math.abs(m); ml += m * m;
      const l = h.bl[i], r = h.br[i]; ll += l * l; rr += r * r; cross += l * r;
      if (i && ((m >= 0) !== (h.bm[i - 1] >= 0))) zc++;
    }
    return { pk, rms: Math.sqrt(ml / h.bm.length), l: Math.sqrt(ll / h.bm.length), r: Math.sqrt(rr / h.bm.length), corr: cross / Math.sqrt((ll * rr) || 1), zcr: (zc * 48000) / h.bm.length };
  })()`);
  const runMeasure = async (ms, every = 24) => {
    const end = Date.now() + ms;
    let pk = 0, sum = 0, lsum = 0, rsum = 0, csum = 0, n = 0;
    const tail = [];
    const t0 = Date.now();
    while (Date.now() < end) {
      const t = Date.now() - t0;
      const v = await read();
      if (v.pk > pk) pk = v.pk;
      sum += v.rms * v.rms; lsum += v.l * v.l; rsum += v.r * v.r; csum += v.corr; n++;
      tail.push({ t, rms: v.rms, l: v.l, r: v.r, zcr: v.zcr });
      await sleep(every);
    }
    const rms = Math.sqrt(sum / Math.max(1, n));
    const l = Math.sqrt(lsum / Math.max(1, n));
    const r = Math.sqrt(rsum / Math.max(1, n));
    return { pk, rms, l, r, corr: csum / Math.max(1, n), balance: Math.min(l, r) / Math.max(1e-6, Math.max(l, r)), tail };
  };

  // ── A. Beds on the real bus ────────────────────────────────────────────────────────────────
  const beds = {};
  for (const [label, wind, rain] of [['rain', 0, 0.16], ['wind', 0.2, 0], ['heavy', 0.075, 0.085], ['storm', 0.2, 0.16]]) {
    await setBeds(wind, rain);
    await sleep(220);
    beds[label] = await runMeasure(1500, 24);
  }
  const fmt = (m) => ({ pk: +m.pk.toFixed(3), rms: +m.rms.toFixed(3), l: +m.l.toFixed(3), r: +m.r.toFixed(3), corr: +m.corr.toFixed(2), bal: +m.balance.toFixed(2) });
  check('rain bed alone (gain 0.16): audible wash (RMS ≥ 0.035), peaks well under full scale, wide decorrelated stereo (balance ≥ 0.8, corr < 0.6)',
    beds.rain.rms >= 0.035 && beds.rain.pk <= 0.6 && beds.rain.pk >= 0.12 && beds.rain.balance >= 0.8 && beds.rain.corr < 0.6,
    JSON.stringify(fmt(beds.rain)));
  check('wind bed alone (gain 0.2): audible howl (RMS ≥ 0.03), peaks well under full scale, wide decorrelated stereo (balance ≥ 0.8, corr < 0.6)',
    beds.wind.rms >= 0.03 && beds.wind.pk <= 0.5 && beds.wind.pk >= 0.08 && beds.wind.balance >= 0.8 && beds.wind.corr < 0.6,
    JSON.stringify(fmt(beds.wind)));
  check('combined storm bed (wind 0.2 + rain 0.16): loud but controlled (RMS 0.055–0.2, peak ≤ 0.7), balanced stereo, and clearly louder than heavy rain (≥ 1.4× RMS)',
    beds.storm.rms >= 0.055 && beds.storm.rms <= 0.2 && beds.storm.pk <= 0.7 && beds.storm.corr < 0.6 && beds.storm.balance >= 0.8 && beds.storm.rms >= beds.heavy.rms * 1.4,
    JSON.stringify({ storm: fmt(beds.storm), heavy: fmt(beds.heavy), ratio: +(beds.storm.rms / Math.max(1e-6, beds.heavy.rms)).toFixed(2) }));

  // ── B. Thunder one-shots ───────────────────────────────────────────────────────────────────
  await setBeds(0, 0);
  await sleep(600);
  const th = {};
  for (const [name, ms, gap] of [['thunderNear', 3000, 1800], ['thunderRoll', 3200, 2400], ['thunderDistant', 4200, 1200]]) {
    await sleep(gap);
    th[name] = { usedSample: await b.eval(`(() => { const a = window.OUTPOST_DEBUG.audio(); a.lastSample = null; window.__qaPlay(${JSON.stringify(name)}); return a.lastSample; })()`) };
    const m = await runMeasure(ms, 22);
    th[name] = { ...th[name], ...m };
  }
  const loudOk = (m) => m.pk >= 0.35 && m.pk <= 0.985 && m.rms >= 0.045;
  check('thunder near / roll / distant all play strong and un-clipped on the bus (peak 0.35–0.985, RMS ≥ 0.045)',
    loudOk(th.thunderNear) && loudOk(th.thunderRoll) && loudOk(th.thunderDistant),
    JSON.stringify({ near: fmt(th.thunderNear), roll: fmt(th.thunderRoll), distant: fmt(th.thunderDistant) }));
  const tailOf = (m, fromSec) => {
    const rows = m.tail.filter((v) => v.t >= fromSec * 1000);
    return Math.sqrt(rows.reduce((s, v) => s + v.rms * v.rms, 0) / Math.max(1, rows.length));
  };
  check('distant thunder keeps a long rumble (tail RMS after 3 s > 0.04) while near thunder has decayed much further (distant tail > near tail × 1.6)',
    tailOf(th.thunderDistant, 3.0) > 0.04 && tailOf(th.thunderDistant, 3.0) > tailOf(th.thunderNear, 2.2) * 1.6,
    JSON.stringify({ distantTail: +tailOf(th.thunderDistant, 3.0).toFixed(3), nearTail: +tailOf(th.thunderNear, 2.2).toFixed(3) }));
  const thSamples = await b.eval(`(() => {
    const a = window.OUTPOST_DEBUG.audio(); const o = {};
    for (const k of ['thunder-near', 'thunder-roll', 'thunder-distant']) {
      const buf = a.samples[k];
      o[k] = buf ? { dur: +buf.duration.toFixed(1), ch: buf.numberOfChannels } : null;
    }
    return o;
  })()`);
  const thUsed = { thunderNear: 'thunder-near', thunderRoll: 'thunder-roll', thunderDistant: 'thunder-distant' };
  check('thunder cues play the recorded clips (near / roll / distant), roll is the longest, every clip is decoded stereo audio',
    Object.entries(thUsed).every(([n, k]) => th[n].usedSample === k && thSamples[k] && thSamples[k].ch === 2) &&
      thSamples['thunder-roll'].dur > thSamples['thunder-near'].dur + 3 && thSamples['thunder-distant'].dur > 7,
    JSON.stringify({ used: Object.fromEntries(Object.keys(thUsed).map((n) => [n, th[n].usedSample])), samples: thSamples }));

  // ── C. Rain one-shots + wind gust ──────────────────────────────────────────────────────────
  await sleep(3600);
  const one = {};
  for (const [name, ms, gap] of [['rainLight', 1500, 1400], ['rainHeavy', 1700, 1600], ['rainStorm', 1900, 1800], ['windGust', 2000, 1300]]) {
    await sleep(gap);
    await b.eval(`window.__qaPlay(${JSON.stringify(name)})`);
    one[name] = await runMeasure(ms, 22);
  }
  check('rain light / heavy / storm and wind gust all play audible un-clipped one-shots (peak 0.2–0.985, RMS ≥ 0.03) with wide stereo (corr < 0.8)',
    ['rainLight', 'rainHeavy', 'rainStorm', 'windGust'].every((n) => one[n].pk >= 0.2 && one[n].pk <= 0.985 && one[n].rms >= 0.03 && one[n].corr < 0.8),
    JSON.stringify({ light: fmt(one.rainLight), heavy: fmt(one.rainHeavy), storm: fmt(one.rainStorm), gust: fmt(one.windGust) }));
  check('storm rain one-shot is louder than light rain on the bus (RMS ≥ light × 1.2) and heavier rain peaks above light (peak heavy > peak light)',
    one.rainStorm.rms >= one.rainLight.rms * 1.2 && one.rainHeavy.pk > one.rainLight.pk,
    JSON.stringify({ light: fmt(one.rainLight), heavy: fmt(one.rainHeavy), storm: fmt(one.rainStorm) }));

  // ── D. Stacked storm (sound-test STORM) stays inside the limiter ───────────────────────────
  await sleep(2200);
  await b.eval(`(() => { for (const c of ['rainStorm', 'windGust', 'thunderNear']) window.__qaPlay(c); })()`);
  const stack = await runMeasure(1500, 20);
  check('sound-test storm stack (rainStorm + windGust + thunderNear together): bus limiter holds (peak ≤ 0.985) while the stack stays loud (peak ≥ 0.4)',
    stack.pk <= 0.985 && stack.pk >= 0.4, JSON.stringify(fmt(stack)));

  // ── E. Event cue sequence (STORM_START) is unchanged ───────────────────────────────────────
  const seq = await b.eval(`(() => {
    const d = window.OUTPOST_DEBUG; const a = d.audio(); const before = a.history.length;
    window.__qaCue = 1;
    try { d.events([{ type: 'alert', alert: { event_key: 'STORM_START:7', severity: 'warn', titleKey: 'alert.storm_start', titleParams: { day: 2 } } }]); }
    finally { window.__qaCue = 0; }
    return a.history.slice(before).map((h) => h.name);
  })()`);
  check('STORM_START plays rainLight + thunderNear in order (S24 soft onset; cue API unchanged)',
    JSON.stringify(seq) === JSON.stringify(['rainLight', 'thunderNear']), JSON.stringify(seq));

  // ── F. Pure render cost in the browser ─────────────────────────────────────────────────────
  const timing = await b.eval(`(async () => {
    const w = await import('./src/weatherAudio.js');
    const t = (fn) => { const a = performance.now(); fn(); return +(performance.now() - a).toFixed(1); };
    return {
      thunderNear: t(() => w.renderThunder('near', { seed: 9 })),
      thunderRoll: t(() => w.renderThunder('roll', { seed: 9 })),
      thunderDistant: t(() => w.renderThunder('distant', { seed: 9 })),
      rainStorm: t(() => w.renderRainOneShot('storm', { seed: 9 })),
      windGust: t(() => w.renderWindGust({ seed: 9 })),
      rainBed: t(() => w.renderRainBed({ seed: 9 })),
      windBed: t(() => w.renderWindBed({ seed: 9 })),
    };
  })()`);
  check('pure render timing in Chrome: thunder < 450 ms each, rainStorm/windGust < 450 ms, loop beds < 800 ms each',
    ['thunderNear', 'thunderRoll', 'thunderDistant', 'rainStorm', 'windGust'].every((k) => timing[k] < 450) && timing.rainBed < 800 && timing.windBed < 800,
    JSON.stringify(timing));

  // ── G. Page + errors ───────────────────────────────────────────────────────────────────────
  const doc = await b.eval(`(() => { const d = document.documentElement; return { sw: d.scrollWidth, sh: d.scrollHeight, cw: d.clientWidth, ch: d.clientHeight }; })()`);
  check('1440×900 layout does not overflow', doc.sw <= doc.cw + 1 && doc.sh <= doc.ch + 1, JSON.stringify(doc));
  const appErrors = b.errors.filter((e) => !/favicon\.ico/.test(String(e)));
  check('no console errors / uncaught exceptions during the whole S18c run', appErrors.length === 0, JSON.stringify(appErrors.slice(0, 5)));
} finally {
  await b.close();
}
const failed = results.filter((r) => !r.ok);
console.log(`\ns18c: ${results.length - failed.length}/${results.length} passed`);
if (failed.length) {
  for (const f of failed) console.error(`FAILED: ${f.name} — ${f.detail}`);
  process.exit(1);
}
