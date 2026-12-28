// scripts/qa/run-s16a.mjs — S16a browser QA: CAM-01 comes alive (rig motion, PATROL sweep, mode reveals, canvas clip playback).
// Covers (through the real app at 1440×900 unless noted):
//   - camera moves while the game clock is paused (hand-held drift / autofocus: frames + camPan/camZoom change)
//   - the five modes AUTO → DAY → NV → THERMAL → PATROL each paint a different frame (screenshots)
//   - PATROL sweeps the yard by itself (camPan/camSweep move over time, camPatrol=1, searchlight)
//   - a live event locks the camera: camTrack=locked, camZoom jumps in vs idle, detection punch peaks on the ramp
//   - THERMAL reveals the hidden second heat signature behind the intruder (camSecond=1) — DAY and NV do not
//   - ▶ CLIP replays the latest finished event live on canvas (camPlayback=1, seen event = clip kind, progress runs, loop), then stops
//   - no clip before any event finished → button is off, click keeps playback off
//   - reduce motion freezes the whole camera (identical frames across 600 ms, camReduced=1)
//   - layout 1440×900 / 1280×800 with the extra button: no page scroll, play button stays inside the CCTV card head, errors: []
// Usage: start `npm run dev` (or set QA_URL), then `node scripts/qa/run-s16a.mjs`. Screenshots → .qa/s16a-*.png.
import { launch, sleep } from './cdp.mjs';
import { setLang, t } from '../../src/i18n.js';
import { camSchedule, camEventAt, camLastClip } from '../../src/camera.js';

const BASE = (process.env.QA_URL || 'http://localhost:5173/') + '?incident=0';
const SAVE_KEY = 'sovereign-origin-os.save.v1';
const PREFS_KEY = 'sovereign-origin-os.prefs.v1'; // S54: device prefs win over save.settings on boot — mirror reduceMotion here too
const results = [];
function check(name, cond, detail = '') {
  results.push({ name, ok: !!cond, detail });
  const text = detail ? String(detail).replace(/\s+/g, ' ') : '';
  console.log(`${cond ? 'ok  ' : 'FAIL'} ${name}${text ? ` — ${text.slice(0, 320)}` : ''}`);
}
const L = (lang, key, params) => { setLang(lang); return t(key, params); };
setLang('th');

const b = await launch({ port: 9375, profile: 'profile-s16a' });
try {
  const saveExpr = `(() => { try { return JSON.parse(localStorage.getItem(${JSON.stringify(SAVE_KEY)}) || 'null'); } catch { return null; } })()`;
  const getSave = () => b.eval(saveExpr);

  const info = () => b.eval(`(() => {
    const cv = document.querySelector('[data-b="cctv"]');
    const d = cv ? cv.dataset : {};
    const btn = document.querySelector('[data-b="camPlayBtn"]');
    const head = document.querySelector('.cctv-card .card-head');
    const de = document.documentElement;
    const modeBtn = document.querySelector('[data-b="camModeBtn"]');
    const br = btn ? btn.getBoundingClientRect() : null;
    const hr = head ? head.getBoundingClientRect() : null;
    let sum = 0, nz = 0;
    try {
      const g = cv.getContext('2d'); const W = cv.width, H = cv.height; const px = g.getImageData(0, 0, W, H).data;
      let s = 0;
      for (let i = 0; i < px.length; i += 4 * 37) { s = (s * 31 + px[i] + px[i + 1] * 3 + px[i + 2] * 7 + px[i + 3]) % 1000000007; if (px[i + 3] > 0) nz++; }
      sum = s;
    } catch (e) { sum = -1; }
    return {
      mode: d.camMode, req: d.camRequested, track: d.camTrack, zoom: Number(d.camZoom), pan: Number(d.camPan), sweep: Number(d.camSweep),
      patrol: d.camPatrol, detect: Number(d.camDetect), punch: Number(d.camPunch), second: d.camSecond,
      playback: d.camPlayback, pbKind: d.camPlaybackKind, pbP: Number(d.camPlaybackP), event: d.camEvent, eventKey: d.camEventKey,
      reduced: d.camReduced, ms: Number(d.camMsAvg), sum, nz,
      modeBtn: modeBtn ? modeBtn.textContent.trim() : '',
      playBtn: btn ? btn.textContent.trim() : '', playCls: btn ? btn.className : '', playClip: btn ? btn.dataset.clip : '', playOn: btn ? btn.dataset.playing : '',
      playInHead: !!(br && hr && br.left >= hr.left - 1 && br.right <= hr.right + 2 && br.top >= hr.top - 1 && br.bottom <= hr.bottom + 2),
      headOverflow: head ? head.scrollWidth > head.clientWidth + 1 : null,
      hud: (document.querySelector('[data-b="cctvMode"]') || {}).textContent || '',
      sub: (document.querySelector('[data-b="cctvSub"]') || {}).textContent || '',
      doc: { sw: de.scrollWidth, sh: de.scrollHeight, cw: de.clientWidth, ch: de.clientHeight },
    };
  })()`);

  async function unlockAudio() {
    await b.key('Shift', 'ShiftLeft');
    await sleep(150);
  }
  async function openTab(tab) {
    await b.click(`[data-action="set-tab"][data-tab="${tab}"]`);
    await b.waitFor(`!!document.querySelector('#stage .tab.is-active[data-tab="${tab}"]')`, 5000, `tab ${tab}`);
    await sleep(280);
  }
  let base = null;
  async function withSave(mutator) {
    const next = mutator(JSON.parse(JSON.stringify(base)));
    await b.goto(BASE.replace(/\?.*$/, '') + 'manifest.webmanifest');
    await b.eval(`(() => { try {
      localStorage.setItem(${JSON.stringify(SAVE_KEY)}, ${JSON.stringify(JSON.stringify(next))});
      const cur = JSON.parse(localStorage.getItem(${JSON.stringify(PREFS_KEY)}) || '{}') || {};
      cur.version = 1;
      cur.reduceMotion = ${JSON.stringify(!!(next.settings && next.settings.reduceMotion))};
      localStorage.setItem(${JSON.stringify(PREFS_KEY)}, JSON.stringify(cur));
    } catch { return false; } return true; })()`);
    await b.goto(BASE);
    await b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 15000, 'boot reload');
    await sleep(240);
    await unlockAudio();
    await sleep(120);
    return next;
  }
  // S26: a save loaded inside a live CAM-01 intruder window pops the INTRUDER ALERT automatically;
  // acknowledge it so the camera checks and WAR-ROOM layout screenshots see the real card.
  async function dismissIntruder(label) {
    const had = await b.eval(`!!document.querySelector('#modal-root .intruder-modal')`);
    if (!had) return false;
    await b.click('#modal-root [data-action="intruder-ok"]');
    await b.waitFor(`!document.querySelector('#modal-root .intruder-modal')`, 4000, label || 'intruder popup acknowledged');
    await sleep(100);
    return true;
  }
  const dayStartOf = (clock) => clock - (((clock % 1440) + 1440) % 1440);
  const dayOf = (d) => (d - 1) * 1440;
  const atClock = (clock, extra = {}) => (s) => {
    s.clockMin = clock;
    s.settings.speed = 0;
    s.settings.lang = 'th';
    s.settings.reduceMotion = false;
    s.weather.current = 'SUNNY';
    s.operator.stress = 20;
    if (s.crisis) { s.crisis.active = null; s.crisis.queue = []; }
    s.energy.inverter.blackout = false;
    s.energy.relays.CAMERAS = { on: true, watts: 18 };
    s.energy.relays.LIGHTS = { on: false, watts: 40 };
    return Object.assign(s, extra);
  };

  // ── A. boot → WAR-ROOM ─────────────────────────────────────────────────────
  await b.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
  await b.viewport(1440, 900);
  await b.goto(BASE);
  await b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 15000, 'boot');
  await sleep(300);
  await unlockAudio();
  await b.click('[data-action="set-speed"][data-speed="0"]');
  await b.waitFor(saveExpr + ' !== null', 5000, 'first save');
  await sleep(200);
  base = JSON.parse(JSON.stringify(await getSave()));
  const ws = base.meta.worldSeed;
  check('fresh save exposes a numeric worldSeed for the deterministic camera engine', Number.isFinite(ws), `worldSeed=${ws}`);

  // Deterministic windows from the pure schedule (same module the game uses).
  const day = 3;
  const s3 = camSchedule(ws, day);
  const visitor = s3.find((e) => e.kind === 'visitor');
  const intrDay = [4, 8, 12].find((d) => camSchedule(ws, d).some((e) => e.kind === 'intruder'));
  const intr = camSchedule(ws, intrDay).find((e) => e.kind === 'intruder');
  // Latest finished event on day 3 (the ▶ CLIP target) and its replay window.
  const clockAfter = dayOf(day) + 23 * 60 + 30;
  const clip = camLastClip(ws, clockAfter);
  const clipClock = clip ? clip.endAbs + 5 : null;

  // ── B. camera is alive while the game clock is paused ──────────────────────
  await withSave(atClock(dayOf(day) + 12 * 60));
  await openTab('warroom');
  const a1 = await info();
  await sleep(420);
  const a2 = await info();
  await sleep(900);
  const a3 = await info();
  check('camera is alive while the game clock is paused: frames change over time and camPan / camZoom keep drifting',
    a1.mode === 'DAY' && a1.track === 'idle' && a1.sum !== a2.sum && a2.sum !== a3.sum && (a1.pan !== a2.pan || a2.pan !== a3.pan) && (a1.zoom !== a3.zoom) && a1.patrol === '0',
    JSON.stringify({ sum: [a1.sum, a2.sum, a3.sum], pan: [a1.pan, a2.pan, a3.pan], zoom: [a1.zoom, a2.zoom, a3.zoom] }));

  // ── C. five modes paint distinct frames at the same clock ──────────────────
  const modes = [{ name: 'AUTO', info: a1 }];
  for (const name of ['DAY', 'NV', 'THERMAL', 'PATROL']) {
    await b.click('[data-action="cam-mode"]');
    await sleep(340);
    modes.push({ name, info: await info() });
    await b.shot(`s16a-1440-mode-${name.toLowerCase()}`);
  }
  // AUTO resolves to DAY at noon (button still reads AUTO); the forced modes must match their own button + canvas mode.
  const modeOk = modes[0].info.mode === 'DAY' && modes[0].info.modeBtn === 'AUTO' && modes.slice(1).every((m) => m.info.mode === m.name && m.info.modeBtn === m.name);
  const sums = modes.map((m) => m.info.sum);
  const pairwise = new Set(sums).size === sums.length;
  const patrolSample = modes[4].info;
  check('AUTO → DAY → NV → THERMAL → PATROL each paint a different frame (button + dataset agree, 5 distinct checksums)',
    modeOk && pairwise && patrolSample.patrol === '1' && modes.every((m) => m.info.headOverflow === false),
    JSON.stringify({ modes: modes.map((m) => `${m.name}:${m.info.mode}:${m.info.sum}`), pairwise }));
  const saveAfterModes = await getSave();
  check('camera modes + playback stay view-only (no game state / save schema field added)', saveAfterModes.settings && saveAfterModes.settings.camMode === undefined, JSON.stringify({ camMode: saveAfterModes.settings && saveAfterModes.settings.camMode }));

  // ── D. PATROL sweeps the yard by itself ────────────────────────────────────
  const pans = [];
  const sweeps = [];
  let patrolMoved = false;
  for (let i = 0; i < 26; i++) {
    const cur = await info();
    pans.push(cur.pan);
    sweeps.push(cur.sweep);
    if (Math.max(...pans) - Math.min(...pans) > 0.1) { patrolMoved = true; break; }
    await sleep(320);
  }
  const panRange = Math.max(...pans) - Math.min(...pans);
  check('PATROL sweeps by itself: camPan/camSweep change over real time while the game is paused (wide sweep, camPatrol=1)',
    patrolMoved && panRange > 0.1 && sweeps.every((s) => Math.abs(s) <= 1) && (await info()).patrol === '1',
    JSON.stringify({ panRange: +panRange.toFixed(3), pans: pans.slice(0, 12), sweeps: sweeps.slice(0, 12) }));

  // ── E. live event locks the camera + detection punch ───────────────────────
  const intrMid = dayOf(intrDay) + intr.startMin + Math.floor(intr.durMin / 2);
  const intrRamp = dayOf(intrDay) + intr.startMin + Math.round(intr.durMin * 0.13);
  await withSave(atClock(dayOf(day) + 12 * 60));
  await openTab('warroom');
  const idleDay = await info();
  await withSave(atClock(intrMid));
  await openTab('warroom');
  // S26: the live intruder on CAM-01 pops the INTRUDER ALERT card automatically — verify it, then
  // acknowledge it so the camera checks below read the real CCTV card.
  await b.waitFor(`!!document.querySelector('#modal-root .intruder-modal')`, 5000, 'intruder popup at live intruder minute');
  await sleep(160);
  const ipInfo = await b.eval(`(() => {
    const m = document.querySelector('#modal-root .intruder-modal');
    const c = m ? m.querySelector('.intruder-canvas') : null;
    let opaque = 0;
    try { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; for (let i = 3; i < d.length; i += 4 * 41) if (d[i] > 0) opaque++; } catch { opaque = -1; }
    return { open: !!m, parents: document.querySelectorAll('#modal-root > *').length, key: m ? m.dataset.intruderKey || '' : '', ack: m && m.querySelector('[data-action="intruder-ok"]') ? m.querySelector('[data-action="intruder-ok"]').textContent.trim() : '', canvas: c ? { w: c.width, opaque } : null };
  })()`);
  check('S26: loading a save inside a live CAM-01 intruder minute pops the intruder alert automatically (one card in #modal-root, real CCTV snapshot, acknowledge button)',
    ipInfo.open && ipInfo.parents === 1 && ipInfo.key.length > 0 && ipInfo.ack === L('th', 'intruder.ack') && ipInfo.canvas && ipInfo.canvas.w >= 400 && ipInfo.canvas.opaque > 50,
    JSON.stringify(ipInfo));
  await b.shot('s16a-1440-intruder-popup');
  await dismissIntruder('intruder popup acknowledged');
  // force DAY mode (AUTO at 01:xx would pick NV)
  await b.click('[data-action="cam-mode"]');
  await sleep(360);
  const lockDay = await info();
  check('a live intruder locks the camera: camTrack=locked, detect=1 and zoom jumps in well above the idle framing (DAY)',
    lockDay.mode === 'DAY' && lockDay.event === 'intruder' && lockDay.track === 'locked' && lockDay.detect === 1 && lockDay.zoom > idleDay.zoom + 0.1 && lockDay.zoom > 1.15 && lockDay.punch === 0,
    JSON.stringify({ idleZoom: idleDay.zoom, lock: { ev: lockDay.event, track: lockDay.track, zoom: lockDay.zoom, detect: lockDay.detect, punch: lockDay.punch } }));
  await b.shot('s16a-1440-intruder-locked-day');
  // ramp minute: detect 0.5 → punch peaks
  await withSave(atClock(intrRamp));
  await openTab('warroom');
  await dismissIntruder();
  await b.click('[data-action="cam-mode"]');
  await sleep(360);
  const ramp = await info();
  // minute 2 of a 13-minute window → progress 2/13 ≈ 0.154 → detect ≈ 0.67 → punch = sin(π·detect) ≈ 0.86 (peaks at detect 0.5)
  const expDetect = Math.round(((2 / intr.durMin - 0.06) / 0.14) * 1000) / 1000;
  const expPunch = Math.round(Math.sin(Math.PI * expDetect) * 1000) / 1000;
  check('detection punch: on the detect ramp (minute 2 of the window) the camera snaps — camPunch = sin(π·camDetect) on the kick curve (> 0.8), camDetect rises toward full lock, still tracking',
    ramp.event === 'intruder' && Math.abs(ramp.detect - expDetect) < 0.03 && ramp.punch > 0.8 && Math.abs(ramp.punch - expPunch) < 0.03 && (ramp.track === 'locked' || ramp.track === 'moving') && ramp.zoom > idleDay.zoom + 0.08,
    JSON.stringify({ p: ramp.detect, punch: ramp.punch, expect: { detect: expDetect, punch: expPunch }, track: ramp.track, zoom: ramp.zoom }));

  // ── F. THERMAL reveals the second heat signature; DAY / NV do not ───────────
  await withSave(atClock(intrMid));
  await openTab('warroom'); // AUTO at night → NV
  await dismissIntruder();
  const secNv = await info();
  // AUTO → DAY → NV → THERMAL (the camera mode resets to AUTO on reload)
  for (let i = 0; i < 4; i++) { await b.click('[data-action="cam-mode"]'); await sleep(200); if ((await info()).mode === 'THERMAL') break; }
  const secTh = await info();
  await b.shot('s16a-1440-intruder-thermal-second-sig');
  // DAY at the same night clock (forced)
  await withSave(atClock(intrMid));
  await openTab('warroom');
  await dismissIntruder();
  const perDay = [];
  for (let i = 0; i < 5; i++) { await b.click('[data-action="cam-mode"]'); await sleep(120); perDay.push((await info()).mode); if ((await info()).mode === 'DAY') break; }
  const secDay = await info();
  check('THERMAL sees what the other modes miss: a second heat signature behind the intruder (camSecond=1 only in THERMAL; NV and DAY report 0)',
    secNv.mode === 'NV' && secTh.mode === 'THERMAL' && secDay.mode === 'DAY' && secTh.event === 'intruder' && secTh.second === '1' && secNv.second === '0' && secDay.second === '0' && secTh.track === 'locked' && secTh.zoom > 1.15,
    JSON.stringify({ nv: secNv.second, th: secTh.second, day: secDay.second, modes: [secNv.mode, secTh.mode, secDay.mode], perDay }));

  // ── G. ▶ CLIP playback — drawn live on canvas, no video files ──────────────
  await withSave(atClock(clipClock));
  await openTab('warroom');
  const beforePlay = await info();
  await sleep(260);
  await b.click('[data-action="cam-playback"]');
  await b.waitFor(`(() => { const cv = document.querySelector('[data-b="cctv"]'); return cv && cv.dataset.camPlayback === '1'; })()`, 4000, 'playback on');
  const p1 = await info();
  await sleep(420);
  const p2 = await info();
  await b.shot('s16a-1440-clip-playback');
  const clipKindTh = clip ? L('th', 'war.cam.event.' + clip.kind) : '';
  const clipWhen = clip ? `D${clip.day}` : '';
  check('▶ CLIP replays the latest finished event in the live canvas: camPlayback=1, the seen event is the clip kind (key clip:*), progress advances, HUD shows PLAYBACK with time + kind, button flips to STOP',
    beforePlay.playback === '0' && beforePlay.playClip === clip.kind && p1.playback === '1' && p1.pbKind === clip.kind && p1.event === clip.kind && /^clip:/.test(p1.eventKey) && p2.pbP > p1.pbP && p1.hud.includes(clipWhen) && p1.hud.includes(clipKindTh) && /PLAYBACK/.test(p1.sub) && p1.playBtn === L('th', 'war.cam.playback.stop') && p1.playOn === '1',
    JSON.stringify({ clip: clip && `${clip.kind}@D${clip.day}`, before: beforePlay.playClip, p1: { kind: p1.pbKind, ev: p1.event, key: p1.eventKey, p: p1.pbP, hud: p1.hud, sub: p1.sub }, p2: p2.pbP }));
  await b.click('[data-action="cam-playback"]');
  await sleep(320);
  const stopped = await info();
  check('▶ CLIP stops: camPlayback=0, the live feed returns (no event at this quiet minute), HUD + button return to the live mode',
    stopped.playback === '0' && stopped.event === '' && stopped.playBtn === L('th', 'war.cam.playback.btn') && stopped.playOn === '0' && /PLAYBACK/.test(stopped.sub) === false,
    JSON.stringify({ playback: stopped.playback, ev: stopped.event, btn: stopped.playBtn, sub: stopped.sub }));

  // No clip yet (very first minutes of day 1): button off, click keeps playback off.
  await withSave(atClock(2));
  await openTab('warroom');
  const noClip = await info();
  await b.click('[data-action="cam-playback"]');
  await sleep(260);
  const noClipAfter = await info();
  check('before any event has finished there is no clip: button is marked off, and clicking it does not start playback',
    noClip.playClip === '' && /is-off/.test(noClip.playCls) && noClipAfter.playback === '0' && noClipAfter.playOn === '0',
    JSON.stringify({ clip: noClip.playClip, cls: noClip.playCls, after: noClipAfter.playback }));

  // ── H. reduce motion freezes the camera rig ────────────────────────────────
  await withSave(atClock(dayOf(day) + 12 * 60, { settings: { ...JSON.parse(JSON.stringify(base.settings)), speed: 0, lang: 'th', reduceMotion: true } }));
  await openTab('warroom');
  const rmA = await info();
  await sleep(600);
  const rmB = await info();
  check('REDUCE MOTION: the camera rig is frozen (identical checksum across 600 ms, camReduced=1, zoom fixed, no shake) and still painted',
    rmA.reduced === '1' && rmA.sum === rmB.sum && rmA.zoom === rmB.zoom && rmA.pan === rmB.pan && rmA.nz > 800 && rmA.zoom >= 1.02 && rmA.zoom <= 1.1,
    JSON.stringify({ a: rmA.sum, b: rmB.sum, zoom: rmA.zoom, pan: rmA.pan, nz: rmA.nz }));
  await b.shot('s16a-1440-reduce-motion');

  // ── I. layout: 1440×900 and 1280×800 with intruder + playback button in the card head ──
  await withSave(atClock(intrMid));
  for (const [w, hgt] of [[1440, 900], [1280, 800]]) {
    await b.viewport(w, hgt);
    await openTab('warroom');
    await dismissIntruder();
    await sleep(420);
    // let the rolling frame-time meter settle after the canvas remount (first frames include cache build)
    for (let i = 0; i < 6; i++) await sleep(110);
    const lay = await info();
    check(`${w}×${hgt}: WAR-ROOM with the extra ▶ CLIP button has no page scroll, no card-head overflow, button stays inside the CCTV card head (frame time < 6 ms)`,
      lay.doc.sw <= lay.doc.cw + 1 && lay.doc.sh <= lay.doc.ch + 1 && lay.headOverflow === false && lay.playInHead === true && lay.ms < 6 && lay.event === 'intruder',
      JSON.stringify({ doc: lay.doc, headOverflow: lay.headOverflow, playInHead: lay.playInHead, ms: lay.ms }));
    if (w !== 1440) await b.shot('s16a-1280-warroom');
  }
  await b.viewport(1440, 900);
  await sleep(200);

  // ── J. errors ───────────────────────────────────────────────────────────────
  const appErrors = b.errors.filter((e) => !/favicon\.ico/.test(String(e)));
  check('no console errors / uncaught exceptions during the whole S16a run', appErrors.length === 0, JSON.stringify(appErrors).slice(0, 500));
} finally {
  await b.close();
}

const failed = results.filter((r) => !r.ok);
console.log(`\nS16a QA: ${results.length - failed.length}/${results.length} passed`);
if (failed.length) {
  console.log('FAILED:');
  for (const f of failed) console.log(` - ${f.name}${f.detail ? ` — ${String(f.detail).slice(0, 450)}` : ''}`);
  process.exitCode = 1;
}
