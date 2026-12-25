// scripts/qa/run-sounds.mjs — browser QA for the recorded sound samples (thunder / rain / wind /
// sirens + looping piano BGM): all 13 Ogg files decode, the recorded weather beds replace the synth loops, every cue
// uses its recording, sampled audio feeds the real bus, mute silences it, and when a sample is
// missing the synthesised fallback still plays. Run with the dev server up (npm run dev):
//   node scripts/qa/run-sounds.mjs        (QA_URL / QA_PORT override the URL / CDP port)

import { launch, sleep } from './cdp.mjs';

const BASE = (process.env.QA_URL || 'http://localhost:5173/') + '?incident=0';
const PORT = Number(process.env.QA_PORT || 9394);

const results = [];
function check(name, cond, detail = '') {
  results.push({ name, ok: !!cond, detail });
  const text = detail ? String(detail).replace(/\s+/g, ' ') : '';
  console.log(`${cond ? 'ok  ' : 'FAIL'} ${name}${text ? ` — ${text.slice(0, 320)}` : ''}`);
}

const EXPECTED_DUR = {
  'thunder-near': [2.0, 4.0],
  'thunder-roll': [12, 18],
  'thunder-distant': [8, 11],
  'rain-bed': [24, 31],
  'rain-light': [4, 6.5],
  'rain-heavy': [5, 7],
  'rain-storm': [6, 9],
  'wind-bed': [5, 8],
  'wind-gust': [4, 7],
  siren: [2, 3.5],
  'intrusion-siren': [2, 4],
  'freezer-siren': [1, 2],
  'piano-bgm': [120, 135],
};

const b = await launch({ port: PORT, profile: 'profile-sounds' });
try {
  await b.viewport(1440, 900);
  await b.goto(BASE);
  await b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 20000, 'boot');
  await sleep(320);
  await b.key('Shift', 'ShiftLeft');
  await sleep(320);
  await b.click('[data-action="set-speed"][data-speed="0"]');
  await sleep(260);

  await b.eval(`(() => {
    const a = window.OUTPOST_DEBUG.audio();
    a._ctx();
    const an = a.ctx.createAnalyser(); an.fftSize = 2048; a.bus.connect(an);
    window.__s = { an, buf: new Float32Array(2048) };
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
    // Keep the app's own ambient weather cues (auto wind-gust / thunder) out of cue measurements.
    const rawPlay = a.play.bind(a);
    window.__qaPlay = (name) => { window.__qaCue = 1; try { rawPlay(name); } finally { window.__qaCue = 0; } };
    a.play = (name) => {
      if (window.__qaCue) return rawPlay(name);
      if (['windGust', 'thunderNear', 'thunderRoll', 'thunderDistant', 'thunder', 'intrusionSiren', 'birdChirp', 'birdWhistle', 'birdTrill', 'owl'].includes(name)) return;
      return rawPlay(name);
    };
  })()`);

  // Wait for the fire-and-forget preload to finish.
  let loaded = { keys: [], errors: [] };
  for (let i = 0; i < 40; i++) {
    loaded = await b.eval(`(() => {
      const a = window.OUTPOST_DEBUG.audio();
      return { keys: Object.keys(a.samples || {}).sort(), errors: Object.keys(a.sampleErrors || {}) };
    })()`);
    if (loaded.keys.length >= 13 || loaded.keys.length + loaded.errors.length >= 13) break;
    await sleep(300);
  }
  const info = await b.eval(`(() => {
    const a = window.OUTPOST_DEBUG.audio();
    const out = {};
    for (const k of Object.keys(a.samples || {})) {
      const buf = a.samples[k];
      let peak = 0, sum = 0, n = 0;
      for (let c = 0; c < buf.numberOfChannels; c += 2) {
        const d = buf.getChannelData(c);
        for (let i = 0; i < d.length; i += 31) { const v = Math.abs(d[i]); if (v > peak) peak = v; sum += d[i] * d[i]; n++; }
      }
      out[k] = { dur: +buf.duration.toFixed(2), ch: buf.numberOfChannels, peak: +peak.toFixed(3), rms: +Math.sqrt(sum / Math.max(1, n)).toFixed(3) };
    }
    return out;
  })()`);
  const keys = Object.keys(EXPECTED_DUR);
  const sampleOk = (k) => {
    const s = info[k];
    if (!s) return false;
    const [lo, hi] = EXPECTED_DUR[k];
    return s.ch === 2 && s.dur >= lo && s.dur <= hi && s.peak >= 0.4 && s.peak <= 1.05 && s.rms >= 0.03;
  };
  check('all 13 recorded samples decode as stereo buffers with expected durations and real signal (no sampleErrors)',
    loaded.keys.length === 13 && loaded.errors.length === 0 && keys.every(sampleOk),
    JSON.stringify({ errors: loaded.errors, info }));

  const bedState = await b.eval(`(() => {
    const a = window.OUTPOST_DEBUG.audio();
    const rb = a.rainBed, wb = a.windBed;
    return {
      rainSample: !!(rb && rb.sampleSrc && rb.sampleSrc.buffer === a.samples['rain-bed'] && rb.sampleSrc.loop),
      windSample: !!(wb && wb.sampleSrc && wb.sampleSrc.buffer === a.samples['wind-bed'] && wb.sampleSrc.loop),
      rainSpec: !!(rb && rb.spec && rb.spec.kind === 'bed'),
      windSpec: !!(wb && wb.spec && wb.spec.kind === 'bed' && wb.bp1 && wb.bp1.Q.value === 7),
    };
  })()`);
  check('recorded rain/wind beds are looping through the live bed gains and replace the synth loops (synth handles kept)',
    bedState.rainSample && bedState.windSample && bedState.rainSpec && bedState.windSpec,
    JSON.stringify(bedState));

  const cueMap = [
    ['thunderNear', 'thunder-near'], ['thunderRoll', 'thunder-roll'], ['thunderDistant', 'thunder-distant'],
    ['rainLight', 'rain-light'], ['rainHeavy', 'rain-heavy'], ['rainStorm', 'rain-storm'],
    ['windGust', 'wind-gust'], ['siren', 'siren'], ['intrusionSiren', 'intrusion-siren'], ['freezerSiren', 'freezer-siren'],
  ];
  const used = {};
  for (const [cue, key] of cueMap) {
    await sleep(420);
    used[cue] = await b.eval(`(() => {
      const a = window.OUTPOST_DEBUG.audio();
      a.lastSample = null;
      window.__qaPlay(${JSON.stringify(cue)});
      return a.lastSample;
    })()`);
    await sleep(220);
  }
  check('every recorded cue plays its sample (thunder / rain / wind-gust / 3 sirens → expected sample keys)',
    cueMap.every(([cue, key]) => used[cue] === key),
    JSON.stringify(used));

  // Piano background loop: gated by pianoOn (mute / reduce motion), follows the profile gain.
  const bgm = await b.eval(`(async () => {
    const a = window.OUTPOST_DEBUG.audio();
    const base = a.profile;
    const out = { offWhenPianoOff: a.pianoBgm === null };
    a.setMix({ ...base, pianoOn: true, pianoBgmGain: 0.12, nature: false });
    const live = a.pianoBgm;
    out.loop = !!(live && live.src && live.src.loop === true && live.src.buffer === a.samples['piano-bgm']);
    out.connected = !!(live && live.g);
    await new Promise((r) => setTimeout(r, 900));
    out.gainAfterFade = live ? +live.g.gain.value.toFixed(3) : null;
    a.setMuted(true);
    out.muteStops = a.pianoBgm === null;
    a.setMuted(false);
    a.setMix({ ...base, pianoOn: false });
    out.offAfter = a.pianoBgm === null;
    return out;
  })()`);
  check('piano background loop: piano-bgm plays as a seamless loop through its own gain (fades toward profile pianoBgmGain 0.12), mute stops it, pianoOn off keeps it stopped',
    bgm.offWhenPianoOff && bgm.loop && bgm.connected && bgm.gainAfterFade > 0.01 && bgm.gainAfterFade <= 0.12 && bgm.muteStops && bgm.offAfter,
    JSON.stringify(bgm));

  // Audible + wide stereo on the real bus for a recorded storm one-shot and a recorded siren.
  const read = () => b.eval(`(() => {
    const h = window.__s; h.an.getFloatTimeDomainData(h.buf);
    let p = 0, s = 0;
    for (const x of h.buf) { const q = Math.abs(x); if (q > p) p = q; s += x * x; }
    return { peak: p, rms: Math.sqrt(s / h.buf.length) };
  })()`);
  async function measure(cue, ms) {
    await b.eval(`window.__qaPlay(${JSON.stringify(cue)})`);
    let peak = 0, rms = 0;
    const end = Date.now() + ms;
    while (Date.now() < end) {
      const v = await read();
      if (v.peak > peak) peak = v.peak;
      if (v.rms > rms) rms = v.rms;
      await sleep(24);
    }
    await sleep(350);
    return { peak: +peak.toFixed(3), rms: +rms.toFixed(3) };
  }
  // Measure the short siren first and let its tail clear before the long thunder roll, so the two
  // recordings never stack on the bus during the measurement.
  await sleep(3000);
  const siren = await measure('siren', 2700);
  await sleep(900);
  const thunder = await measure('thunderRoll', 2200);
  check('recorded thunderRoll and siren are audible on the real bus (peak 0.3–0.985, RMS ≥ 0.04) with no clipping',
    thunder.peak >= 0.3 && thunder.peak <= 0.985 && thunder.rms >= 0.04 && siren.peak >= 0.3 && siren.peak <= 0.985 && siren.rms >= 0.04,
    JSON.stringify({ thunderRoll: thunder, siren }));

  // Mute must silence the recorded beds, unmute must bring them back.
  await sleep(4200);
  const setBeds = (wind, rain) => b.eval(`(() => {
    const a = window.OUTPOST_DEBUG.audio(); const now = a.ctx.currentTime;
    a.windBed.g.gain.cancelScheduledValues(now); a.windBed.g.gain.setValueAtTime(${wind}, now);
    a.rainBed.g.gain.cancelScheduledValues(now); a.rainBed.g.gain.setValueAtTime(${rain}, now);
  })()`);
  await setBeds(0.2, 0.16);
  await sleep(350);
  let on = await read();
  for (let i = 0; i < 6; i++) { const v = await read(); if (v.rms > on.rms) on = v; await sleep(20); }
  await b.eval(`window.OUTPOST_DEBUG.audio().setMuted(true)`);
  await sleep(650);
  let muted = { rms: 0, peak: 0 };
  for (let i = 0; i < 8; i++) { const v = await read(); if (v.rms > muted.rms) muted = v; await sleep(20); }
  await b.eval(`window.OUTPOST_DEBUG.audio().setMuted(false)`);
  await sleep(450);
  let back = { rms: 0, peak: 0 };
  for (let i = 0; i < 10; i++) { const v = await read(); if (v.rms > back.rms) back = v; await sleep(20); }
  await setBeds(0, 0);
  check('mute silences the recorded beds (RMS < 0.01) and unmute restores them (audible again)',
    on.rms >= 0.04 && muted.rms < 0.01 && back.rms >= 0.03,
    JSON.stringify({ on: { rms: +on.rms.toFixed(3) }, muted: { rms: +muted.rms.toFixed(4), peak: +muted.peak.toFixed(3) }, back: { rms: +back.rms.toFixed(3) } }));

  // Missing sample → synth fallback: block the sample and confirm the renderer still plays.
  await sleep(600);
  const fb = await b.eval(`(() => {
    const a = window.OUTPOST_DEBUG.audio();
    const origWeather = a._playWeather.bind(a);
    const calls = [];
    a._playWeather = (spec, gain, opts) => { calls.push({ kind: spec && spec.kind, gain }); return origWeather(spec, gain, opts); };
    delete a.samples['thunder-roll'];
    delete a.samples['wind-gust'];
    a.sampleLoading['thunder-roll'] = new Promise(() => {});
    a.sampleLoading['wind-gust'] = new Promise(() => {});
    a.lastSample = null;
    window.__qaPlay('thunderRoll');
    window.__qaPlay('windGust');
    const out = { lastSample: a.lastSample, calls };
    a._playWeather = origWeather;
    return out;
  })()`);
  const fallbackAudio = await read();
  check('missing samples fall back to the synth renderers (thunder-roll + wind-gust call _playWeather and still make sound on the bus)',
    fb.lastSample === null && fb.calls.length === 2 && fallbackAudio.peak >= 0.25,
    JSON.stringify({ ...fb, bus: { peak: +fallbackAudio.peak.toFixed(3), rms: +fallbackAudio.rms.toFixed(3) } }));

  const doc = await b.eval(`(() => { const d = document.documentElement; return { sw: d.scrollWidth, sh: d.scrollHeight, cw: d.clientWidth, ch: d.clientHeight }; })()`);
  const appErrors = b.errors.filter((e) => !/favicon\.ico/.test(String(e)));
  check('no console errors / uncaught exceptions during the whole sounds run, and the 1440×900 page does not scroll',
    appErrors.length === 0 && doc.sw <= doc.cw + 1 && doc.sh <= doc.ch + 1, JSON.stringify({ errors: appErrors.slice(0, 4), doc }));
} finally {
  await b.close();
}

const failed = results.filter((r) => !r.ok);
console.log(`\nSounds QA: ${results.length - failed.length}/${results.length} passed`);
if (failed.length) {
  console.log('FAILED:');
  for (const f of failed) console.log(` - ${f.name}${f.detail ? ` — ${String(f.detail).slice(0, 450)}` : ''}`);
  process.exitCode = 1;
}
