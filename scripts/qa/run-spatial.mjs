// scripts/qa/run-spatial.mjs — S72 browser QA: spatial + material audio (audio-only, no game state).
// Measures real engine routing decisions (lastOut holds the live GainNode / StereoPannerNode):
//   A. pure camEventPan + closed/outdoor baseline (send 0.28, pan 0.20 — pre-S72 numbers)
//   B. five OUTPOST LIFE scenes: KITCHEN x0.70, GARDEN x0.40, SHOWER x1.15 +pan 0.05, WAKE x0.85 -0.05,
//      NIGHT x0.80 on a real drip cue; leaving the overlay restores the flat space
//   C. live CAM intruder: main plays the siren with the intruder's stereo pan (engine pan bias +
//      CAM-01 progress), and the bias is gone on the next normal cue
//   D. blackout power-down: hum GainNode decays to ~0 (0.3 s) while the spin-down cue + relay clunk
//      are recorded ~620 ms apart
//   E. relay materials rotate steel → brass → damp → steel with distinct pan per material
//   F. no extra save field, SAVE_VERSION 1, errors [], screenshots .qa/s72-*.png
// Self-contained: dev server (QA_PORT 5213) + Edge/CDP (9413).
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, sleep } from './cdp.mjs';
import { camSchedule, camEventPan } from '../../src/camera.js';
import { SCENE_SPACES } from '../../src/audio.js';
import { seasonForDay } from '../../src/weather.js';

const ROOT = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const PORT = Number(process.env.QA_PORT || 5213);
const CDP_PORT = Number(process.env.QA_CDP_PORT || 9413);
const BASE = `http://127.0.0.1:${PORT}/`;
const SAVE_KEY = 'sovereign-origin-os.save.v1';
const PREFS_KEY = 'sovereign-origin-os.prefs.v1';
const QUERY = '?incident=0&title=0&tutorial=0';
const ALL_ARCHIVE = ['day1', 'day7', 'day30', 'day60', 'after_crisis', 'day90'];
const results = [];
function check(name, cond, detail = '') {
  results.push({ name, ok: !!cond, detail });
  const text = detail ? JSON.stringify(detail).replace(/\s+/g, ' ') : '';
  console.log(`${cond ? 'ok  ' : 'FAIL'} ${name}${text ? ` — ${text.slice(0, 360)}` : ''}`);
}
const near = (a, b, tol) => Number.isFinite(a) && Math.abs(a - b) <= tol;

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
      up = (await fetch(BASE + 'index.html')).ok;
    } catch {
      /* not up yet */
    }
    if (!up) await sleep(100);
  }
  if (!up) throw new Error('dev server did not start');
  check('dev server starts', up, BASE);

  // ── A0. pure CAM pan mapping ────────────────────────────────────────────────────────────────
  check(
    'camEventPan (pure): intruder starts right (+0.528) and crosses left (-0.336); centred events stay 0; bounded ±0.6; garbage-safe',
    near(camEventPan('intruder', 0), 0.528, 0.002) && near(camEventPan('intruder', 1), -0.336, 0.002) &&
      camEventPan('passerby', 0.5) === 0 && near(camEventPan('observer', 0.5), 0.162, 0.002) && camEventPan('nope', 0.3) === 0 &&
      [0, 0.25, 0.5, 0.75, 1].every((p) => Math.abs(camEventPan('intruder', p)) <= 0.6) && Number.isFinite(camEventPan('intruder', NaN)),
    { i0: camEventPan('intruder', 0), i1: camEventPan('intruder', 1), obs: camEventPan('observer', 0.5) }
  );

  b = await launch({ port: CDP_PORT, profile: 'profile-spatial' });
  try {
    await b.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
  } catch {
    /* ignore */
  }

  const waitBoot = async (label) => {
    await b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 20000, 'boot ' + label);
    await sleep(400);
    await b.eval(`(() => { const a = window.OUTPOST_DEBUG && window.OUTPOST_DEBUG.audio(); if (a && !a.master && typeof a.unlock === 'function') a.unlock(); return true; })()`);
    await sleep(220);
  };
  const readOut = () =>
    b.eval(`(() => {
      const a = window.OUTPOST_DEBUG.audio();
      const o = a.lastOut || {};
      const st = window.OUTPOST_DEBUG.state();
      const saveRaw = localStorage.getItem(${JSON.stringify(SAVE_KEY)});
      let save = null; try { save = JSON.parse(saveRaw); } catch {}
      return {
        spaceId: a.spaceId || null,
        relayMaterial: a.relayMaterial || null,
        lastRelay: a.lastRelay || null,
        out: { send: o.send, pan: o.pan, space: o.space || null, panVal: o.panNode ? o.panNode.pan.value : null, sendVal: o.sendNode ? o.sendNode.gain.value : null },
        histAt: (a.history || []).map((x) => ({ n: x.name, at: x.at })),
        amb: a.ambience && a.ambience.g ? a.ambience.g.gain.value : null,
        ctxState: a.ctx ? a.ctx.state : null,
        clockMin: st ? st.clockMin : null,
        save: save ? { v: save.meta && save.meta.saveVersion, keys: Object.keys(save).sort() } : null,
        saveRaw,
      };
    })()`);
  // Plays one cue and reads lastOut in the SAME eval (other loop cues — piano etc. — would overwrite it).
  const play = async (name, opts) => {
    const r = await b.eval(`(() => {
      const a = window.OUTPOST_DEBUG.audio();
      a.play(${JSON.stringify(name)}${opts ? `, ${JSON.stringify(opts)}` : ''});
      const o = a.lastOut || {};
      return { send: o.send, pan: o.pan, space: o.space || null,
        panVal: o.panNode ? o.panNode.pan.value : null, sendVal: o.sendNode ? o.sendNode.gain.value : null,
        spaceId: a.spaceId || null, relayMaterial: a.relayMaterial || null };
    })()`);
    await sleep(60);
    return r;
  };
  const clearHist = () => b.eval(`(() => { const a = window.OUTPOST_DEBUG.audio(); if (a) a.history.length = 0; return true; })()`);
  const stage = async (mutator) => {
    await b.goto(BASE + 'manifest.webmanifest');
    const res = await b.eval(`(() => { try { const s = JSON.parse(localStorage.getItem(${JSON.stringify(SAVE_KEY)}) || 'null'); if (!s) return 'no-save'; ${mutator}; localStorage.setItem(${JSON.stringify(SAVE_KEY)}, JSON.stringify(s)); return true; } catch (e) { return String(e); } })()`);
    if (res !== true) throw new Error('save staging failed: ' + JSON.stringify(res));
    await b.goto(BASE + QUERY);
    await waitBoot('staged');
  };
  const baseMutator = (clock) => `s.clockMin = ${clock};
    s.status = 'playing';
    s.endless = true;
    if (s.tutorial) { s.tutorial.active = false; s.tutorial.mode = 'off'; }
    s.settings = s.settings || {}; s.settings.speed = 0; s.settings.lang = 'th';
    s.origin = s.origin || {}; s.origin.prologueSeen = true; s.origin.archiveSeen = ${JSON.stringify(ALL_ARCHIVE)};
    s.crisis = s.crisis || {}; s.crisis.active = null; s.crisis.queue = [];
    s.energy = s.energy || {}; s.energy.inverter = s.energy.inverter || {}; s.energy.inverter.blackout = false;
    s.energy.relays = s.energy.relays || {}; s.energy.relays.CAMERAS = { on: true, watts: 60 };
    s.alerts = []; s.alertState = {};
    s.home = { event: null, log: [], parts: 2, pendingLeakClock: 0, stats: { knock: 0, leak: 0, fixed: 0, taped: 0, ignored: 0, robbed: 0, injured: 0 } };
    s.visitors = { event: null, log: [], trust: {}, heat: {}, met: {}, refused: {}, stats: { visits: 0, greeted: 0, turned: 0, ignored: 0, robbed: 0, gifts: 0, viewed: 0, chains: 0, rare: 0 } };
    try { const p = JSON.parse(localStorage.getItem(${JSON.stringify(PREFS_KEY)}) || '{}'); p.lang = 'th'; localStorage.setItem(${JSON.stringify(PREFS_KEY)}, JSON.stringify(p)); } catch (e) {}`;
  const wxDay = (day, wx, season) => `s.weather = s.weather || {}; s.weather.current = '${wx}';
    s.weather.days = [{ day: ${day}, main: '${wx}', season: '${season}', baseTempC: 27, blocks: ['${wx}', '${wx}', '${wx}', '${wx}'] }];`;
  const setSpeed = async (speed) => {
    await b.eval(`document.querySelector('[data-action="set-speed"][data-speed="${speed}"]')?.click()`);
    await sleep(180);
  };
  const openRoutine = async (id) => {
    await b.click('[data-action="set-tab"][data-tab="life"]');
    await sleep(280);
    await b.click('[data-b="routineBtn"]');
    await b.waitFor(`document.getElementById('scene-layer')?.dataset.scene === ${JSON.stringify(id)} && !document.getElementById('scene-layer').classList.contains('hidden')`, 5000, 'scene ' + id);
    await sleep(220);
  };

  // Fresh run to produce a real save, then keep its top-level key list and worldSeed.
  await b.goto(BASE + QUERY);
  await waitBoot('fresh');
  const hasSave = () => b.eval(`localStorage.getItem(${JSON.stringify(SAVE_KEY)}) !== null`);
  for (let i = 0; i < 12 && !(await hasSave()); i++) await sleep(120);
  if (!(await hasSave())) {
    await b.click('.speed-btn.is-active');
    await sleep(300);
  }
  const fresh = await readOut();
  const ws = await b.eval(`(() => { try { return JSON.parse(localStorage.getItem(${JSON.stringify(SAVE_KEY)})).meta.worldSeed; } catch { return null; } })()`);
  check('fresh run has a save (SAVE_VERSION 1) with worldSeed to stage from', fresh.save && fresh.save.v === 1 && Number.isFinite(ws), { v: fresh.save && fresh.save.v, ws });

  // ── A. closed overlay: the drip keeps its pre-S72 numbers (send 0.28, pan 0.20) ──────────────
  await stage(`${baseMutator((4 - 1) * 1440 + 19 * 60 + 5)} ${wxDay(4, 'SUNNY', seasonForDay(4).id)}`);
  const base = await readOut();
  const baseOut = await play('drip');
  check(
    'flat baseline (no scene open): drip keeps the pre-S72 route — send 0.28, pan 0.20, no space',
    base.spaceId === null && baseOut.spaceId === null && near(baseOut.send, 0.28, 0.001) && near(baseOut.sendVal, 0.28, 0.001) && near(baseOut.pan, 0.2, 0.001) && near(baseOut.panVal, 0.2, 0.001) && baseOut.space === null,
    baseOut
  );

  // ── B. five life scenes: reverb send multiplier + room pan on the real send / pan nodes ─────
  const SCENES = [
    { id: 'WAKE', clock: 6 * 60 + 5 },
    { id: 'SHOWER', clock: 12 * 60 + 5 },
    { id: 'GARDEN', clock: 16 * 60 + 5 },
    { id: 'KITCHEN', clock: 19 * 60 + 5 },
    { id: 'NIGHT', clock: 22 * 60 + 5 },
  ];
  const sceneRows = {};
  for (const sc of SCENES) {
    await stage(`${baseMutator((4 - 1) * 1440 + sc.clock)} ${wxDay(4, 'SUNNY', seasonForDay(4).id)}`);
    await openRoutine(sc.id);
    const r = await play('drip');
    sceneRows[sc.id] = r;
    const sp = SCENE_SPACES[sc.id];
    const wantSend = 0.28 * sp.send;
    const wantPan = 0.2 + sp.pan;
    check(
      `${sc.id} scene: space active, drip send GainNode = 0.28 x${sp.send} = ${wantSend.toFixed(3)}, pan = ${wantPan.toFixed(2)}`,
      r.spaceId === sc.id && r.space === sc.id && near(r.send, wantSend, 0.001) && near(r.sendVal, wantSend, 0.001) && near(r.pan, wantPan, 0.001) && near(r.panVal, wantPan, 0.001),
      r
    );
    if (sc.id === 'KITCHEN') await b.shot('s72-scene-kitchen');
    await b.key('Escape');
    await sleep(260);
    const after = await readOut();
    check(`${sc.id} scene closed: engine leaves the scene space (spaceId null)`, after.spaceId === null && after.out.space === null, { spaceId: after.spaceId });
  }
  check(
    'scene reverb ordering matches the rooms: GARDEN (open) < KITCHEN < NIGHT < WAKE < SHOWER (tiles)',
    sceneRows.GARDEN.send < sceneRows.KITCHEN.send && sceneRows.KITCHEN.send < sceneRows.NIGHT.send &&
      sceneRows.NIGHT.send < sceneRows.WAKE.send && sceneRows.WAKE.send < sceneRows.SHOWER.send,
    Object.fromEntries(SCENES.map((s) => [s.id, +sceneRows[s.id].send.toFixed(4)]))
  );

  // ── E. relay materials rotate (measured after the scenes so the space is flat again) ────────
  await clearHist();
  const mats = [];
  const rPans = [];
  const rVals = [];
  for (let i = 0; i < 4; i++) {
    const r = await play('relay');
    mats.push(r.relayMaterial);
    rPans.push(r.pan);
    rVals.push(r.panVal);
  }
  check(
    'relay materials rotate steel → brass → damp → steel; each material has its own pan on the real panner (steel -0.07 = S15h voice)',
    JSON.stringify(mats) === JSON.stringify(['steel', 'brass', 'damp', 'steel']) &&
      near(rPans[0], -0.07, 0.001) && near(rPans[1], 0.12, 0.001) && near(rPans[2], -0.18, 0.001) && near(rPans[3], -0.07, 0.001) && new Set(rPans.slice(0, 3)).size === 3 &&
      rPans.every((p, i) => near(p, rVals[i], 0.001)),
    { mats, rPans, rVals }
  );

  // ── D. blackout power-down: hum decays to ~0, spin-down cue + relay clunk ~620 ms apart ─────
  const prePd = await readOut();
  await clearHist();
  await b.eval(`window.OUTPOST_DEBUG.audio().powerDown()`);
  await sleep(90);
  const d1 = await readOut();
  await sleep(300);
  const d2 = await readOut();
  await sleep(700);
  const d3 = await readOut();
  check(
    'powerDown: live hum GainNode decays from the powered level toward 0 (monotonic: 90 ms → 390 ms → 1.09 s)',
    prePd.amb > 0.01 && d1.amb < prePd.amb && d2.amb < d1.amb && d3.amb < d2.amb && d3.amb < 0.0004 && d2.amb < prePd.amb * 0.25,
    { base: +prePd.amb.toFixed(5), at90: +d1.amb.toFixed(5), at390: +d2.amb.toFixed(5), at1090: +d3.amb.toFixed(6) }
  );
  const pdHist = d3.histAt.filter((h) => h.n === 'powerDown' || h.n === 'relayClunk');
  check(
    'powerDown: history records the fan/computer spin-down cue first, then the relay clunk ~620 ms later',
    pdHist.length === 2 && pdHist[0].n === 'powerDown' && pdHist[1].n === 'relayClunk' && pdHist[1].at - pdHist[0].at >= 500 && pdHist[1].at - pdHist[0].at <= 1100,
    pdHist
  );

  // ── C. live CAM intruder: the siren sits where the intruder is on CAM-01 ────────────────────
  const intr = (() => {
    for (let d = 3; d <= 60; d++) {
      const ev = camSchedule(ws, d).find((e) => e.kind === 'intruder');
      if (ev) return ev;
    }
    return null;
  })();
  check('deterministic CAM schedule provides an intruder event to stage', !!intr, intr && intr.id);
  const intrStartAbs = (intr.day - 1) * 1440 + intr.startMin;
  await stage(`${baseMutator(intrStartAbs + 2)} ${wxDay(intr.day, 'SUNNY', seasonForDay(intr.day).id)}`);
  // Wrap play (QA only) so the siren call is captured at the exact moment main fires it, with its options
  // and the routing snapshot from that same call — other loop cues (piano etc.) would overwrite lastOut.
  await b.eval(`(() => {
    const a = window.OUTPOST_DEBUG.audio();
    window.__s72 = { calls: [] };
    if (!a.__s72hook) {
      const orig = a.play.bind(a);
      a.play = function (name, opts) {
        const r = orig(name, opts);
        const o = a.lastOut;
        window.__s72.calls.push({ name, optPan: opts && opts.pan, out: o ? { send: o.send, pan: o.pan, space: o.space || null, panVal: o.panNode ? o.panNode.pan.value : null } : null });
        return r;
      };
      a.__s72hook = true;
    }
    return true;
  })()`);
  await clearHist();
  await setSpeed(4);
  await b.waitFor(`window.OUTPOST_DEBUG.audio().history.some((h) => h.name === 'intrusionSiren')`, 9000, 'intrusion siren');
  await setSpeed(0);
  await sleep(160);
  const c1 = await readOut();
  const sirenCalls = await b.eval(`window.__s72.calls.filter((c) => c.name === 'intrusionSiren')`);
  const sc = sirenCalls[0];
  const pNow = Math.max(0, Math.min(1, ((c1.clockMin || intrStartAbs) - intrStartAbs) / intr.durMin));
  const pStart = 2 / intr.durMin;
  const panNow = camEventPan('intruder', pNow);
  const panStart = camEventPan('intruder', pStart);
  check(
    'live CAM intruder: the siren plays with the intruder stereo pan (non-zero, inside the camEventPan range of this pass, on the real panner)',
    !!sc && !!sc.out && Number.isFinite(sc.optPan) && Math.abs(sc.optPan) > 0.02 && Math.abs(sc.optPan) <= 0.53 &&
      near(sc.out.pan, sc.optPan, 0.001) && near(sc.out.panVal, sc.optPan, 0.001) &&
      sc.optPan <= panStart + 0.002 && sc.optPan >= panNow - 0.02,
    { sirenCalls: sirenCalls.length, optPan: sc && sc.optPan, out: sc && sc.out, panStart, panNow, progress: +pNow.toFixed(3), clockMin: c1.clockMin, startAbs: intrStartAbs }
  );
  await b.shot('s72-intruder-pan');
  // per-cue bias: an explicit pan option shifts only that cue; the next normal cue is centred again.
  const c2 = await play('intrusionSiren', { pan: -0.42 });
  const c3 = await play('drip');
  check(
    'per-cue pan: intrusionSiren { pan: -0.42 } lands on the panner at -0.42, and the next drip is back to its own pan 0.20 (bias reset)',
    near(c2.pan, -0.42, 0.001) && near(c2.panVal, -0.42, 0.001) && near(c3.pan, 0.2, 0.001) && near(c3.panVal, 0.2, 0.001),
    { siren: c2, drip: c3 }
  );

  const fin = await readOut();
  check(
    'S72 adds no save field: top-level save keys match the fresh run, SAVE_VERSION stays 1 and no space/pan state is persisted',
    fin.save && fin.save.v === 1 && JSON.stringify(fin.save.keys) === JSON.stringify(fresh.save.keys) && !/sceneSpace|SCENE_SPACES|powerDownAt|camEventPan/.test(fin.saveRaw),
    { v: fin.save && fin.save.v, sameKeys: fin.save && JSON.stringify(fin.save.keys) === JSON.stringify(fresh.save.keys) }
  );
  const appErrors = b.errors.filter((e) => !/favicon\.ico/.test(String(e)));
  check('no console errors / uncaught exceptions during the whole S72 run', appErrors.length === 0, JSON.stringify(appErrors.slice(0, 6)));
  check('screenshots written: .qa/s72-scene-kitchen.png, .qa/s72-intruder-pan.png', existsSync(resolve(ROOT, '.qa', 's72-scene-kitchen.png')) && existsSync(resolve(ROOT, '.qa', 's72-intruder-pan.png')));
} catch (err) {
  console.error('S72 spatial QA crashed:', err && err.stack ? err.stack : err);
  console.error('errors so far:', JSON.stringify(b ? b.errors.slice(0, 8) : []));
  process.exitCode = 1;
} finally {
  try {
    server.kill();
  } catch {
    /* ignore */
  }
  if (b) await b.close();
}

const failed = results.filter((r) => !r.ok);
console.log(`\nqa:spatial: ${results.length - failed.length}/${results.length} passed`);
if (failed.length) {
  console.log('FAILED:');
  for (const f of failed) console.log(` - ${f.name}`);
  process.exitCode = 1;
}
