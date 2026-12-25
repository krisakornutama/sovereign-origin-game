// scripts/qa/run-s17b.mjs — S17b browser QA: watering feel (pour cue + droplets + moisture glide).
// Covers (through the real app at 1440×900 unless noted):
//   - clicking WATER on a growing bed: state numbers (+12 % moisture, −6 L tank, −1 stamina) update immediately
//   - the droplet overlay (.farm-fx with 14 .fx-drop + .fx-wet) appears over the watered row, the row gets .is-watered,
//     the moisture bar glides from moistureBefore → moistureAfter, and the overlay cleans itself up
//   - the pour cue plays (audio history) and measures through an AnalyserNode (audible peak, ~1 s stream)
//   - reduce motion: no droplets, static row highlight only, numbers still update
//   - layout 1440×900 / 1280×800 with the overlay: overlay stays inside the plots card, no page scroll, errors: []
// Usage: start `npm run dev` (or set QA_URL), then `node scripts/qa/run-s17b.mjs`. Screenshots → .qa/s17b-*.png.
import { launch, sleep } from './cdp.mjs';
import { setLang, t } from '../../src/i18n.js';

const BASE = (process.env.QA_URL || 'http://localhost:5173/') + '?incident=0';
const SAVE_KEY = 'sovereign-origin-os.save.v1';
const results = [];
function check(name, cond, detail = '') {
  results.push({ name, ok: !!cond, detail });
  const text = detail ? String(detail).replace(/\s+/g, ' ') : '';
  console.log(`${cond ? 'ok  ' : 'FAIL'} ${name}${text ? ` — ${text.slice(0, 320)}` : ''}`);
}
const db = (x) => (x > 0 ? +(20 * Math.log10(x)).toFixed(1) : -99);
const L = (lang, key, params) => { setLang(lang); return t(key, params); };
setLang('th');

const b = await launch({ port: 9380, profile: 'profile-s17b' });
try {
  const saveExpr = `(() => { try { return JSON.parse(localStorage.getItem(${JSON.stringify(SAVE_KEY)}) || 'null'); } catch { return null; } })()`;
  const getSave = () => b.eval(saveExpr);
  const hist = () => b.eval(`(() => { try { return window.OUTPOST_DEBUG.audio().history.map((h) => h.name); } catch { return []; } })()`);
  const histReset = () => b.eval(`(() => { try { window.OUTPOST_DEBUG.audio().history.length = 0; return true; } catch { return false; } })()`);

  const fxInfo = () => b.eval(`(() => {
    const body = document.querySelector('#tab-farm [data-b="plotsBody"]');
    const fx = body ? body.querySelector('.farm-fx') : null;
    const row = document.querySelector('#tab-farm .plot-row.is-watered');
    const br = body ? body.getBoundingClientRect() : null;
    const fr = fx ? fx.getBoundingClientRect() : null;
    const rr = row ? row.getBoundingClientRect() : null;
    const de = document.documentElement;
    const wBtn = document.querySelector('#tab-farm [data-action="water"]');
    const bar = row ? row.querySelector('.plot-barcell .bar-fill') : null;
    const num = row ? row.querySelector('.plot-barcell .plot-num') : null;
    const barRatio = bar && bar.parentElement && bar.parentElement.clientWidth ? bar.getBoundingClientRect().width / bar.parentElement.clientWidth : 0;
    return {
      barRatio,
      fx: !!fx,
      drops: fx ? fx.querySelectorAll('.fx-drop').length : 0,
      wet: fx ? !!fx.querySelector('.fx-wet') : false,
      fxDisplay: fx ? getComputedStyle(fx).display : '',
      fxInBody: !!(fx && br && fr && fr.left >= br.left - 1 && fr.right <= br.right + 1 && fr.top >= br.top - 1 && fr.bottom <= br.bottom + 1),
      rowCls: row ? row.className : '',
      rowAnim: row ? getComputedStyle(row).animationName : '',
      barWidth: bar ? bar.style.width : '',
      barTransition: bar ? bar.style.transition : '',
      num: num ? num.textContent.trim() : '',
      aria: wBtn ? wBtn.getAttribute('aria-label') || '' : '',
      doc: { sw: de.scrollWidth, sh: de.scrollHeight, cw: de.clientWidth, ch: de.clientHeight },
      rowRect: rr ? { t: Math.round(rr.top), b: Math.round(rr.bottom) } : null,
    };
  })()`);

  async function unlockAudio() {
    await b.key('Shift', 'ShiftLeft');
    await sleep(150);
    // S36: silence nature beds/roof/crickets + bird/owl callers after every reload.
    await b.eval(`(() => {
      const a = window.OUTPOST_DEBUG.audio();
      if (!a || !a.ctx) return false;
      const ctx = a.ctx;
      a._applyNatureBeds = () => {};
      a._syncNature = () => {};
      a.setBedLevels = () => {};
      if (a.natureTimer) { clearTimeout(a.natureTimer); a.natureTimer = 0; }
      for (const bed of [a.breezeBed, a.roofBed, a.cricketBed]) {
        if (bed && bed.g) { const now = ctx.currentTime; bed.g.gain.cancelScheduledValues(now); bed.g.gain.setValueAtTime(0, now); }
      }
      if (!a.__qaRawPlay) {
        a.__qaRawPlay = a.play.bind(a);
        a.play = (name) => {
          if (['birdChirp', 'birdWhistle', 'birdTrill', 'owl'].includes(name)) return;
          return a.__qaRawPlay(name);
        };
      }
      return true;
    })()`);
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
    await b.eval(`(() => { try { localStorage.setItem(${JSON.stringify(SAVE_KEY)}, ${JSON.stringify(JSON.stringify(next))}); } catch { return false; } return true; })()`);
    await b.goto(BASE);
    await b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 15000, 'boot reload');
    await sleep(240);
    await unlockAudio();
    await sleep(120);
    return next;
  }
  // A growing bed at 50 % moisture, tank at 620 L, paused at midday.
  const waterSave = (extra = {}) => (s) => {
    s.clockMin = (5 - 1) * 1440 + 12 * 60;
    s.settings.speed = 0;
    s.settings.lang = 'th';
    s.settings.reduceMotion = false;
    s.weather.current = 'SUNNY';
    if (s.crisis) { s.crisis.active = null; s.crisis.queue = []; }
    s.energy.inverter.blackout = false;
    if (s.operator) { s.operator.stamina = 90; s.operator.stress = 20; }
    const p = s.farm.plots[0];
    p.status = 'growing';
    p.dead = false;
    p.moisture = 50;
    s.farm.water.tankL = 620;
    return Object.assign(s, extra);
  };

  // ── A. boot → base save ──────────────────────────────────────────────────────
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
  const plotId = base.farm.plots[0].id;
  check('fresh save loaded; the target bed exists and is ready to water', !!plotId && Number.isFinite(base.farm.plots[0].moisture) && !!base.farm.plots[0].status, JSON.stringify({ plotId, status: base.farm.plots[0].status, moisture: base.farm.plots[0].moisture }));

  // ── B. pour cue measured through an AnalyserNode (real bus) ──────────────────
  await withSave(waterSave());
  await openTab('farm');
  await b.eval(`(() => {
    const a = window.OUTPOST_DEBUG.audio();
    a._ctx();
    const an = a.ctx.createAnalyser();
    an.fftSize = 2048;
    (a.bus || a.master).connect(an);
    window.__an = an;
    window.__buf = new Float32Array(an.fftSize);
    // isolate the cue from the looping beds (same approach as qa:s15g)
    a.setMix({ ...a.profile, pianoOn: false, windGain: 0, rainGain: 0, humGain: 0, nature: false });
  })()`);
  const readPeak = () => b.eval(`(() => {
    const an = window.__an, buf = window.__buf;
    an.getFloatTimeDomainData(buf);
    let p = 0, s = 0;
    for (const x of buf) { const q = Math.abs(x); if (q > p) p = q; s += x * x; }
    return { peak: p, rms: Math.sqrt(s / buf.length) };
  })()`);
  await sleep(4200); // let the beds and any ringing piano note fall silent
  await b.eval(`window.OUTPOST_DEBUG.audio().play('pour')`);
  let peak = 0, rms = 0, lastLoud = Date.now();
  const t0 = Date.now();
  while (Date.now() - t0 < 2600) {
    const v = await readPeak();
    if (v.peak > peak) peak = v.peak;
    if (v.rms > rms) rms = v.rms;
    if (v.peak > 0.05) lastLoud = Date.now();
    if (Date.now() - t0 > 350 && Date.now() - lastLoud > 380) break;
    await sleep(16);
  }
  const durMs = lastLoud - t0;
  check('pour cue measured on the real bus: audible stream (peak > −30 dBFS, no clip) that runs ≳ 0.6 s',
    peak > 0.0316 && peak < 0.995 && durMs >= 600 && durMs <= 2400,
    JSON.stringify({ peak: +peak.toFixed(3), peakDb: db(peak), rms: +rms.toFixed(3), durMs }));

  // ── C. real WATER click: overlay + row sheen + bar glide + state numbers ─────
  await histReset();
  const before = await getSave();
  const sel = `#tab-farm [data-action="water"][data-id="${plotId}"]`;
  await b.click(sel);
  await sleep(70);
  const fx = await fxInfo(); // overlay on screen + bar still at / just above the before value
  await sleep(170);
  const afterFx = await fxInfo(); // new number shown, bar target applied
  await b.shot('s17b-1440-water-fx');
  await sleep(950);
  const gone = await fxInfo();
  const after = await getSave();
  const h = await hist();
  const p0 = before.farm.plots[0];
  const p1 = after.farm.plots[0];
  const expMoisture = Math.min(84, p0.moisture + 12);
  check('WATER updates the real numbers: moisture 50 → 62, tank −6 L, stamina −1, and the moisture cell shows the new value',
    p1.moisture === expMoisture && Math.abs(before.farm.water.tankL - after.farm.water.tankL - 6) < 0.01 && after.operator.stamina === before.operator.stamina - 1 && afterFx.num === `${Math.round(expMoisture)}%`,
    JSON.stringify({ moisture: [p0.moisture, p1.moisture], tank: [before.farm.water.tankL, after.farm.water.tankL], stamina: [before.operator.stamina, after.operator.stamina], num: afterFx.num }));
  check('droplet overlay appears over the watered row: .farm-fx with 14 .fx-drop + .fx-wet, clipped inside the plots card, row gets .is-watered',
    fx.fx === true && fx.drops === 14 && fx.wet === true && fx.fxInBody === true && fx.rowCls.includes('is-watered') && fx.rowAnim.includes('plot-water-sheen'),
    JSON.stringify({ fx: fx.fx, drops: fx.drops, wet: fx.wet, inBody: fx.fxInBody, rowCls: fx.rowCls, anim: fx.rowAnim }));
  check('the moisture bar glides from 50 % toward 62 % (width transition armed, bar still ≤ before value right after the click, target 62 % applied later) and the overlay removes itself',
    /width 0\.55s/.test(fx.barTransition) && fx.barRatio >= 0.49 && fx.barRatio < 0.615 && afterFx.barWidth === `${Math.round(expMoisture)}%` && gone.fx === false && gone.rowCls.includes('is-watered') === false,
    JSON.stringify({ midRatio: +fx.barRatio.toFixed(3), midWidth: fx.barWidth, afterBar: afterFx.barWidth, transition: fx.barTransition, fxGone: gone.fx === false, rowClsAfter: gone.rowCls }));
  check('the pour cue plays from the real click (audio history) and the water button exposes a localized aria-label',
    h.includes('pour') && fx.aria === L('th', 'farm.waterAria', { name: base.farm.plots[0].name }) && fx.doc.sw <= fx.doc.cw + 1 && fx.doc.sh <= fx.doc.ch + 1,
    JSON.stringify({ hist: h.slice(-4), aria: fx.aria, doc: fx.doc }));

  // ── D. reduce motion: no droplets, static highlight only, numbers still update ──
  await b.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await withSave((s) => { waterSave()(s); s.settings.reduceMotion = true; return s; });
  await openTab('farm');
  await histReset();
  const rmBefore = await getSave();
  await b.click(sel);
  await sleep(110);
  const rmFx = await fxInfo();
  await sleep(140);
  const rmAfter = await getSave();
  check('REDUCE MOTION: no droplet overlay or sheen animation (row gets the static .is-watered highlight) while moisture still rises 50 → 62 and pour still plays',
    rmFx.fx === false && rmFx.rowCls.includes('is-watered') && rmFx.rowAnim === 'none' && rmAfter.farm.plots[0].moisture === 62 && rmAfter.farm.plots[0].moisture === rmBefore.farm.plots[0].moisture + 12 && (await hist()).includes('pour'),
    JSON.stringify({ fx: rmFx.fx, rowCls: rmFx.rowCls, anim: rmFx.rowAnim, moisture: rmAfter.farm.plots[0].moisture }));
  await b.shot('s17b-1440-water-reduce');
  await b.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });

  // ── E. layout 1280×800 with the overlay on screen (second bed) ───────────────
  await b.viewport(1280, 800);
  await withSave((s) => {
    waterSave()(s);
    const p2 = s.farm.plots[1];
    p2.status = 'growing';
    p2.dead = false;
    p2.moisture = 40;
    return s;
  });
  await openTab('farm');
  const id2 = base.farm.plots[1].id;
  await b.click(`#tab-farm [data-action="water"][data-id="${id2}"]`);
  await sleep(80);
  const lay = await fxInfo();
  await b.shot('s17b-1280-water-fx');
  const layAfter = await getSave();
  check('1280×800: droplets stay inside the plots card, no page scroll while the overlay is on screen, bed #2 goes 40 → 52 %',
    lay.fx === true && lay.fxInBody === true && lay.doc.sw <= lay.doc.cw + 1 && lay.doc.sh <= lay.doc.ch + 1 && layAfter.farm.plots[1].moisture === 52,
    JSON.stringify({ fx: lay.fx, inBody: lay.fxInBody, doc: lay.doc, moisture: layAfter.farm.plots[1].moisture }));
  await b.viewport(1440, 900);

  // ── F. errors ────────────────────────────────────────────────────────────────
  const appErrors = b.errors.filter((e) => !/favicon\.ico/.test(String(e)));
  check('no console errors / uncaught exceptions during the whole S17b run', appErrors.length === 0, JSON.stringify(appErrors).slice(0, 500));
} finally {
  await b.close();
}

const failed = results.filter((r) => !r.ok);
console.log(`\nS17b QA: ${results.length - failed.length}/${results.length} passed`);
if (failed.length) {
  console.log('FAILED:');
  for (const f of failed) console.log(` - ${f.name}${f.detail ? ` — ${String(f.detail).slice(0, 500)}` : ''}`);
  process.exitCode = 1;
}
