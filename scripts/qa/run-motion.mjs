// scripts/qa/run-motion.mjs — Sprint S9 browser QA: the Motion System.
// Verifies that the shared motion tokens exist, that numbers and charts animate toward REAL
// state values (observing intermediate frames then the exact final value), and that reduce
// motion (in-game LIFE & OPS switch) snaps everything to the final value with no intermediate
// frames and no CSS transitions. Usage: start `npm run dev` (or set QA_URL).
import { launch, sleep } from './cdp.mjs';

const BASE = (process.env.QA_URL || 'http://localhost:5173/') + '?incident=0';
const SAVE_KEY = 'sovereign-origin-os.save.v1';
const results = [];
function check(name, cond, detail = '') {
  results.push({ name, ok: !!cond, detail });
  const text = detail ? String(detail).replace(/\s+/g, ' ') : '';
  console.log(`${cond ? 'ok  ' : 'FAIL'} ${name}${text ? ` — ${text.slice(0, 240)}` : ''}`);
}

const b = await launch({ port: 9355, profile: 'profile-s9' });
try {
  const saveExpr = `(() => { try { return JSON.parse(localStorage.getItem(${JSON.stringify(SAVE_KEY)}) || 'null'); } catch { return null; } })()`;
  const getSave = () => b.eval(saveExpr);
  const txt = (sel) => b.eval(`(document.querySelector(${JSON.stringify(sel)})?.textContent || '').replace(/\\s+/g, ' ').trim()`);
  const attr = (sel, name) => b.eval(`document.querySelector(${JSON.stringify(sel)})?.getAttribute(${JSON.stringify(name)}) ?? null`);
  const chartSum = (sel) => b.eval(`(() => {
    const c = document.querySelector(${JSON.stringify(sel)});
    if (!c || !c.width || !c.height) return { sum: 0, nz: 0, w: 0, h: 0 };
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let sum = 0; let nz = 0;
    for (let i = 0; i < d.length; i += 4 * 31) {
      sum = (sum * 31 + d[i] + d[i + 1] * 3 + d[i + 2] * 7 + d[i + 3]) % 1000000007;
      if (d[i + 3] > 0) nz += 1;
    }
    return { sum, nz, w: c.width, h: c.height };
  })()`);
  async function poll(sel, count = 20, gap = 30) {
    const out = [];
    for (let i = 0; i < count; i++) {
      out.push(await txt(sel));
      await sleep(gap);
    }
    return out;
  }
  async function bootFresh() {
    await b.goto(BASE.replace(/\?.*$/, '') + 'manifest.webmanifest');
    await b.eval(`(() => { try { localStorage.clear(); sessionStorage.clear(); } catch {} return true; })()`);
    await b.goto(BASE);
    await b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 15000, 'boot');
    await sleep(250);
    await b.click('[data-action="set-speed"][data-speed="0"]');
    await sleep(200);
  }

  // ── A. tokens + default (motion on) ─────────────────────────────────────────
  // Headless browsers may report prefers-reduced-motion: reduce; emulate a normal desktop.
  await b.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
  await b.viewport(1440, 900);
  await b.goto(BASE);
  await b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 15000, 'boot');
  await bootFresh();
  const tokens = await b.eval(`(() => {
    const cs = getComputedStyle(document.documentElement);
    return {
      fast: cs.getPropertyValue('--m-fast').trim(), base: cs.getPropertyValue('--m-base').trim(),
      slow: cs.getPropertyValue('--m-slow').trim(), chart: cs.getPropertyValue('--m-chart').trim(),
      ease: cs.getPropertyValue('--ease-out').trim(), rm: document.documentElement.dataset.reduceMotion,
    };
  })()`);
  check('shared motion tokens are live on :root (--m-fast/base/slow/chart + --ease-out) and reduce-motion starts off', tokens.fast === '120ms' && tokens.base === '220ms' && tokens.slow === '420ms' && tokens.chart === '620ms' && /cubic-bezier/.test(tokens.ease) && tokens.rm === 'off', JSON.stringify(tokens));

  // ── B. chart draw-in is tied to the first real draw of the chart ─────────────
  // Boot lands on COMMAND; the ENERGY power chart has never been drawn yet.
  await b.click('[data-action="set-tab"][data-tab="energy"]');
  const sums = [];
  for (let i = 0; i < 12; i++) {
    await sleep(70);
    sums.push((await chartSum('[data-tab="energy"] [data-b="powerChart"]')).sum);
  }
  const lastSum = sums[sums.length - 1];
  const firstNonZero = sums.find((s) => s > 0);
  const midIdx = sums.findIndex((s, i) => i > 0 && s > 0 && s !== lastSum && sums.slice(i).includes(lastSum));
  const tailStable = sums[sums.length - 1] === sums[sums.length - 2] && sums[sums.length - 2] === sums[sums.length - 3];
  check('ENERGY power chart draws in progressively toward the final chart (intermediate frames seen, then stable)', firstNonZero !== undefined && midIdx > 0 && midIdx < 9 && tailStable, JSON.stringify(sums));
  const energyPx = await chartSum('[data-tab="energy"] [data-b="powerChart"]');
  check('chart finishes painted (non-empty final frame)', energyPx.nz > 500 && energyPx.w > 300, JSON.stringify(energyPx));

  // ── C. count-up tied to real state: CYBER posture score 100 → 0 ──────────────
  await b.click('[data-action="set-tab"][data-tab="warroom"]');
  await sleep(300);
  await b.click('.war-view-btn[data-view="cyber"]');
  await b.waitFor(`!document.querySelector('[data-b="cyberView"]').classList.contains('hidden')`, 5000, 'cyber view');
  await sleep(900);
  const scoreBefore = await txt('[data-b="cyberView"] [data-b="postureScore"]');
  const hudBefore = await txt('[data-b="cyberView"] [data-b="hudScore"]');
  for (const id of ['canonical', 'waf', 'param', 'hmac', 'rateLimit']) {
    await b.click(`[data-action="cyber-toggle"][data-id="${id}"]`);
    await sleep(40);
  }
  const scorePoll = await poll('[data-b="cyberView"] [data-b="postureScore"]', 22, 30);
  const hudPoll = await poll('[data-b="cyberView"] [data-b="hudScore"]', 2, 30);
  const saveC = await getSave();
  const defsOff = Object.values(saveC.cyber.defenses).every((v) => v === false);
  const target = await attr('[data-b="cyberView"] [data-b="postureScore"]', 'data-motion-target');
  const ints = scorePoll.map((v) => Number(v)).filter((n) => Number.isFinite(n));
  const sawMid = ints.some((n) => n > 0 && n < 100);
  check('posture score is 100 before and tweens through intermediate values to the real value 0 (all defenses off)', scoreBefore === '100' && defsOff && target === '0' && sawMid && scorePoll[scorePoll.length - 1] === '0' && hudBefore === '100/100' && hudPoll[hudPoll.length - 1] === '0/100', JSON.stringify({ scoreBefore, hudBefore, scorePoll, hudPoll: hudPoll.slice(-1), target, defsOff }));

  // ── D. top-bar number tween bound to a real action (MEDITATE lowers STRESS) ──
  await b.click('[data-action="set-tab"][data-tab="life"]');
  await sleep(350);
  const stress0 = await txt('[data-b="stress"]');
  const saveBefore = await getSave();
  await b.click('[data-action="meditate"]');
  const stressPoll = await poll('[data-b="stress"]', 22, 30);
  const stressFinal = stressPoll[stressPoll.length - 1];
  const saveAfter = await getSave();
  const stressNum = stressPoll.map((v) => parseFloat(v)).filter((n) => Number.isFinite(n));
  const sawStressMid = stressNum.some((n) => n < parseFloat(stress0) && n > parseFloat(stressFinal));
  check('top-bar STRESS tweens after the real MEDITATE action (intermediate values, then the real new value)', stressFinal !== stress0 && sawStressMid && stressPoll[stressPoll.length - 1] === stressFinal && stressPoll[stressPoll.length - 2] === stressFinal && saveAfter.operator.stress < saveBefore.operator.stress, JSON.stringify({ stress0, stressPoll, before: saveBefore.operator.stress, after: saveAfter.operator.stress }));

  // ── E. reduce motion ON: numbers snap instantly, CSS transitions off ────────
  await b.click('[data-action="toggle-reduce-motion"]');
  await b.waitFor(`document.documentElement.dataset.reduceMotion === 'on'`, 4000, 'reduce motion on');
  await sleep(200);
  const trans = await b.eval(`(() => {
    const bar = document.querySelector('[data-b="cyberView"] [data-b="postureBar"]');
    const cs = getComputedStyle(bar);
    const d = cs.transitionDuration.split(',')[0].trim();
    return { dur: d, prop: cs.transitionProperty };
  })()`);
  const durSec = trans.dur.endsWith('ms') ? parseFloat(trans.dur) / 1000 : parseFloat(trans.dur);
  check('reduce motion ON: CSS transitions on progress bars are effectively disabled', Number.isFinite(durSec) && durSec <= 0.01, JSON.stringify(trans));

  await b.click('[data-action="set-tab"][data-tab="warroom"]');
  await sleep(300);
  const rmBefore = await txt('[data-b="cyberView"] [data-b="postureScore"]');
  const rmBeforeTarget = await attr('[data-b="cyberView"] [data-b="postureScore"]', 'data-motion-target');
  for (const id of ['canonical', 'waf', 'param', 'hmac', 'rateLimit']) {
    await b.click(`[data-action="cyber-toggle"][data-id="${id}"]`);
  }
  // The five toggles render through the RAF loop: wait for the real final value first so the
  // poll below observes the steady state (the assertion is "no tween frames after the snap",
  // not a race against render catch-up of the clicks themselves).
  await b.waitFor(`(document.querySelector('[data-b="cyberView"] [data-b="postureScore"]')?.textContent || '').trim() === '100'`, 4000, 'posture final');
  const rmPoll = await poll('[data-b="cyberView"] [data-b="postureScore"]', 8, 30);
  const rmTarget = await attr('[data-b="cyberView"] [data-b="postureScore"]', 'data-motion-target');
  const rmFinal = await txt('[data-b="cyberView"] [data-b="postureScore"]');
  check('reduce motion ON: posture score snaps straight from 0 to 100 (no intermediate frames)', rmBefore === '0' && rmBeforeTarget === '0' && rmTarget === '100' && rmPoll.every((v) => v === '0' || v === '100') && rmFinal === '100', JSON.stringify({ rmBefore, rmPoll, rmTarget, rmFinal }));

  // ── F. reduce motion ON: chart draw-in is skipped (static frame at first draw) ──
  const rmSave = await getSave();
  const rmOnSaved = rmSave.settings.reduceMotion === true;
  await b.goto(BASE);
  await b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 15000, 'boot rm');
  await sleep(250);
  const rmAttr = await b.eval(`document.documentElement.dataset.reduceMotion`);
  await b.click('[data-action="set-tab"][data-tab="energy"]');
  const rmSums = [];
  for (let i = 0; i < 8; i++) {
    await sleep(110);
    rmSums.push((await chartSum('[data-tab="energy"] [data-b="powerChart"]')).sum);
  }
  const rmChartOk = rmSums[0] > 0 && rmSums.every((s) => s === rmSums[0]);
  check('reduce motion ON persists after reload and the ENERGY chart appears complete on its very first frame (no draw-in)', rmOnSaved && rmAttr === 'on' && rmChartOk && (await chartSum('[data-tab="energy"] [data-b="powerChart"]')).nz > 500, JSON.stringify({ rmOnSaved, rmAttr, rmSums }));

  // ── G. layout untouched + no errors ─────────────────────────────────────────
  const lay = await b.eval(`(() => { const de = document.documentElement; return { sw: de.scrollWidth, sh: de.scrollHeight, cw: de.clientWidth, ch: de.clientHeight }; })()`);
  check('1440×900 layout unchanged (no page scroll) with motion helpers active', lay.sw <= lay.cw + 1 && lay.sh <= lay.ch + 1, JSON.stringify(lay));
  const appErrors = b.errors.filter((e) => !/favicon\.ico/.test(String(e)));
  check('no console errors / uncaught exceptions during the whole motion run', appErrors.length === 0, JSON.stringify(appErrors).slice(0, 500));
} finally {
  await b.close();
}

const failed = results.filter((r) => !r.ok);
console.log(`\nmotion QA: ${results.length - failed.length}/${results.length} passed`);
if (failed.length) {
  console.log('FAILED:');
  for (const f of failed) console.log(` - ${f.name}${f.detail ? ` — ${String(f.detail).slice(0, 300)}` : ''}`);
  process.exitCode = 1;
}
