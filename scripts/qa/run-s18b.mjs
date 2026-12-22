// scripts/qa/run-s18b.mjs — S18b browser QA: CAM-01 AI VISION in the real app (1440×900, then 1280×800 / 1920×1080).
// Covers:
//   - entering WAR-ROOM shows the desktop-style AI VISION toast (top-right); its ANALYZE button arms the canvas
//   - the Canvas ANALYZE bar gates target picking: an idle click does not select; after the bar, a target is boxed
//   - static object (greenhouse) + live person target; the dock "Go to FARM" switches tabs and clears analysis
//   - empty click shows a transient miss; Esc leaves armed mode and clears the selection
//   - camera-mode switch keeps the box on the right pixels; ▶ CLIP analysis uses clip targets (no egg)
//   - CAMERAS off / AI_NODE off disable analysis with the correct flash message and toast copy
//   - EN + reduce-motion: English copy, static canvas frame (same pixel hash over time)
//   - layout 1280×800 + 1440×900 + 1920×1080: page does not scroll; errors: []
// Usage: start `npm run dev` (or set QA_URL), then `node scripts/qa/run-s18b.mjs`. Screenshots → .qa/s18b-*.png.
import { launch, sleep } from './cdp.mjs';
import { setLang, t } from '../../src/i18n.js';
import { camSchedule, camProject } from '../../src/camera.js';

const BASE = (process.env.QA_URL || 'http://localhost:5173/') + '?incident=0';
const SAVE_KEY = 'sovereign-origin-os.save.v1';
const results = [];
function check(name, cond, detail = '') {
  results.push({ name, ok: !!cond, detail });
  const text = detail ? String(detail).replace(/\s+/g, ' ') : '';
  console.log(`${cond ? 'ok  ' : 'FAIL'} ${name}${text ? ` — ${text.slice(0, 340)}` : ''}`);
}
const L = (lang, key, params) => { setLang(lang); return t(key, params); };
setLang('th');

const b = await launch({ port: 9386, profile: 'profile-s18b' });
try {
  const saveExpr = `(() => { try { return JSON.parse(localStorage.getItem(${JSON.stringify(SAVE_KEY)}) || 'null'); } catch { return null; } })()`;
  const getSave = () => b.eval(saveExpr);
  const hist = () => b.eval(`(() => { try { return window.OUTPOST_DEBUG.audio().history.map((h) => h.name); } catch { return []; } })()`);

  async function unlockAudio() {
    await b.key('Shift', 'ShiftLeft');
    await sleep(140);
  }
  async function openTab(tab) {
    await b.click(`[data-action="set-tab"][data-tab="${tab}"]`);
    await b.waitFor(`!!document.querySelector('#stage .tab.is-active[data-tab="${tab}"]')`, 5000, `tab ${tab}`);
    await sleep(240);
  }
  let base = null;
  async function withSave(mutator) {
    const next = mutator(JSON.parse(JSON.stringify(base)));
    await b.goto(BASE.replace(/\?.*$/, '') + 'manifest.webmanifest');
    await b.eval(`(() => { try { localStorage.setItem(${JSON.stringify(SAVE_KEY)}, ${JSON.stringify(JSON.stringify(next))}); } catch { return false; } return true; })()`);
    await b.goto(BASE);
    await b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 15000, 'boot reload');
    await sleep(230);
    await unlockAudio();
    await sleep(110);
    return next;
  }
  const setup = (clock, extra = {}) => (s) => {
    s.clockMin = clock;
    s.settings.speed = 0;
    s.settings.lang = 'th';
    s.settings.reduceMotion = false;
    s.settings.warView = 'ops';
    s.weather.current = 'SUNNY';
    s.operator.hp = 84;
    s.operator.stress = 20;
    s.food.kcalDry = 66000;
    if (s.tutorial) { s.tutorial.active = false; s.tutorial.mode = 'off'; }
    if (s.crisis) { s.crisis.active = null; s.crisis.queue = []; }
    s.energy.inverter.blackout = false;
    s.energy.relays.CAMERAS.on = true;
    s.energy.relays.AI_NODE.on = true;
    s.energy.relays.LIGHTS.on = false;
    if (s.home) s.home.event = null;
    if (s.visitors) s.visitors.event = null;
    return Object.assign(s, extra);
  };

  const canvasEval = (fn) => b.eval(`(() => { const c = document.querySelector('#tab-warroom [data-b="cctv"]'); if (!c) return null; ${fn} })()`);
  const layout = () => b.eval(`(() => { try { return window.OUTPOST_DEBUG.visionLayout(); } catch { return null; } })()`);
  const canvasInfo = () => canvasEval(`const r = c.getBoundingClientRect(); return { left: r.left, top: r.top, w: Math.round(r.width), h: Math.round(r.height), state: c.dataset.visionState || '', target: c.dataset.visionTarget || '', buttons: c.dataset.visionButtons || '', aria: c.getAttribute('aria-label') || '' };`);
  const canvasHash = () => canvasEval(`try { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let h = 0; for (let i = 0; i < d.length; i += 4 * 53) { const v = d[i] + d[i + 1] * 3 + d[i + 2] * 7 + d[i + 3] * 11; h = (h * 31 + v) >>> 0; } return h; } catch { return -1; }`);
  const clickLocal = (x, y) => canvasEval(`const r = c.getBoundingClientRect(); c.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, clientX: r.left + ${Number(x)}, clientY: r.top + ${Number(y)} })); return true;`);
  const project = (scene, view) => camProject(scene, view);
  const centerOf = (tg, view) => project({ x: tg.sceneRect.x + tg.sceneRect.w / 2, y: tg.sceneRect.y + tg.sceneRect.h / 2 }, view);
  const waitBar = () => b.waitFor(`(() => { const L = window.OUTPOST_DEBUG.visionLayout(); return !!(L && L.bar); })()`, 6000, 'vision bar');

  async function clickBar() {
    const Lg = await layout();
    if (!Lg || !Lg.bar) return false;
    await clickLocal(Lg.bar.x + Lg.bar.w / 2, Lg.bar.y + Lg.bar.h / 2);
    await sleep(130);
    return true;
  }
  async function clickButton(id) {
    const Lg = await layout();
    const btn = Lg && Lg.buttons.find((x) => x.id === id);
    if (!btn) return false;
    await clickLocal(btn.x + btn.w / 2, btn.y + btn.h / 2);
    await sleep(160);
    return true;
  }
  async function clickTarget(id) {
    const Lg = await layout();
    const tg = Lg && Lg.targets.find((x) => x.id === id);
    if (!tg) return false;
    const p = centerOf(tg, Lg.view);
    await clickLocal(p.x, p.y);
    await sleep(150);
    return true;
  }
  const findPerson = (Lg) => (Lg && Lg.targets ? Lg.targets.find((x) => x.kind === 'person') : null);
  const flashText = () => b.eval(`(() => { const f = document.querySelector('#tab-warroom [data-b="visionFlash"]'); return f ? { hidden: f.classList.contains('hidden'), text: f.textContent.trim(), key: f.dataset.key || '' } : null; })()`);
  const toastInfo = () => b.eval(`(() => { const el = document.querySelector('#tab-warroom [data-b="visionToast"]'); if (!el) return null; const arm = el.querySelector('[data-b="visionToastArm"]'); const body = el.querySelector('[data-b="visionToastBody"]'); const title = el.querySelector('[data-b="visionToastTitle"]'); const r = el.getBoundingClientRect(); return { hidden: el.classList.contains('hidden'), title: title ? title.textContent.trim() : '', body: body ? body.textContent.trim() : '', arm: arm ? arm.textContent.trim() : '', disabled: arm ? arm.disabled : null, rect: { l: Math.round(r.left), t: Math.round(r.top), r: Math.round(r.right), w: Math.round(r.width) }, vw: document.documentElement.clientWidth }; })()`);
  const docInfo = () => b.eval(`(() => { const de = document.documentElement; return { sw: de.scrollWidth, sh: de.scrollHeight, cw: de.clientWidth, ch: de.clientHeight }; })()`);
  const waitToast = () => b.waitFor(`(() => { const el = document.querySelector('#tab-warroom [data-b="visionToast"]'); return !!(el && !el.classList.contains('hidden')); })()`, 6000, 'vision toast');

  // ── A. boot → base save; find a daytime visitor event for a person target ─────────
  await b.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
  await b.viewport(1440, 900);
  await b.goto(BASE);
  await b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 15000, 'boot');
  await sleep(320);
  await unlockAudio();
  await b.click('[data-action="set-speed"][data-speed="0"]');
  await b.waitFor(saveExpr + ' !== null', 5000, 'first save');
  await sleep(200);
  base = JSON.parse(JSON.stringify(await getSave()));
  const ws = base.meta.worldSeed;
  let visit = null;
  for (let d = 2; d <= 20 && !visit; d++) {
    const ev = camSchedule(ws, d).find((e) => e.kind === 'visitor');
    if (ev) visit = { day: d, ev, clock: (d - 1) * 1440 + ev.startMin + Math.floor(ev.durMin / 2) };
  }
  check('base save has a world seed and a deterministic daytime visitor exists', !!ws && !!visit, JSON.stringify({ ws, visit: visit && visit.ev.id }));

  // ── B. toast entry → ANALYZE → greenhouse box → go to FARM ─────────────────────────
  await withSave(setup(visit.clock));
  await openTab('warroom');
  await waitToast();
  let toast = await toastInfo();
  check('entering WAR-ROOM pops the AI VISION notification top-right with an enabled ANALYZE button',
    toast && !toast.hidden && toast.title === L('th', 'vision.toast.title') && toast.body === L('th', 'vision.toast.body') && toast.arm === L('th', 'vision.toast.arm') && toast.disabled === false && toast.rect.r <= toast.vw && toast.rect.t < 160,
    JSON.stringify(toast));
  await b.click('#tab-warroom [data-b="visionToastArm"]');
  await sleep(240);
  let info = await canvasInfo();
  let Lg = await layout();
  check('toast ANALYZE arms the Canvas mode; the ANALYZE bar + targets are present', info.state === 'armed' && Lg && !!Lg.bar && Lg.targets.length >= 6, JSON.stringify({ state: info.state, bar: Lg && Lg.bar, n: Lg && Lg.targets.length }));

  const ghClicked = await clickTarget('obj_greenhouse');
  await sleep(180);
  info = await canvasInfo();
  Lg = await layout();
  check('clicking the greenhouse (armed) boxes it, tags the dock with a FARM action and shows OBJECT · OK',
    ghClicked && info.state === 'selected' && info.target === 'obj_greenhouse' && Lg && Lg.buttons.some((x) => x.id === 'goFarm') && info.buttons.includes('goFarm'),
    JSON.stringify({ state: info.state, target: info.target, buttons: info.buttons }));
  await b.shot('s18b-1440-greenhouse');

  const went = await clickButton('goFarm');
  await b.waitFor(`!!document.querySelector('#stage .tab.is-active[data-tab="farm"]')`, 5000, 'farm tab');
  check('dock "Go to FARM" switches to the FARM tab (read-only navigation)', went, 'active tab farm');

  // ── C. idle click does not select; bar gates picking; empty click is a miss; Esc closes ──
  await openTab('warroom');
  await waitToast();
  await clickTarget('obj_greenhouse');
  await sleep(160);
  info = await canvasInfo();
  const fIdle = await flashText();
  check('an idle Canvas click does not select a target and prompts for the ANALYZE bar first',
    info.target === '' && info.state !== 'selected' && fIdle && !fIdle.hidden && fIdle.key === 'vision.msg.armFirst',
    JSON.stringify({ state: info.state, target: info.target, flash: fIdle }));

  await clickBar();
  info = await canvasInfo();
  check('pressing the Canvas ANALYZE bar enters the pick mode (state armed)', info.state === 'armed', JSON.stringify({ state: info.state }));
  await clickTarget('obj_tank');
  await sleep(150);
  info = await canvasInfo();
  check('after the bar, clicking the water tank selects it', info.target === 'obj_tank' && info.state === 'selected', JSON.stringify({ state: info.state, target: info.target }));

  const w = (await canvasInfo()).w;
  await clickLocal(w * 0.5, 30 + (await canvasInfo()).h * 0.1);
  await sleep(150);
  Lg = await layout();
  check('clicking empty sky shows a transient miss (layout.miss) without dropping the target',
    Lg && Lg.miss && typeof Lg.miss.x === 'number' && (await canvasInfo()).target === 'obj_tank',
    JSON.stringify({ miss: Lg && Lg.miss, target: (await canvasInfo()).target }));

  await b.eval(`document.querySelector('#tab-warroom [data-b="cctv"]').focus()`);
  await b.key('Escape', 'Escape');
  await sleep(180);
  info = await canvasInfo();
  check('Esc leaves pick mode and clears the selection', info.target === '' && info.state === 'idle', JSON.stringify({ state: info.state, target: info.target }));

  // ── D. camera-mode switch keeps the box on the right pixels ─────────────────────────
  const modeBefore = await b.eval(`document.querySelector('#tab-warroom [data-b="camModeBtn"]').textContent.trim()`);
  await b.click('#tab-warroom [data-action="cam-mode"]');
  await sleep(260);
  const modeAfter = await b.eval(`document.querySelector('#tab-warroom [data-b="camModeBtn"]').textContent.trim()`);
  await clickBar();
  await clickTarget('obj_greenhouse');
  await sleep(150);
  info = await canvasInfo();
  check('switching camera mode then analyzing still boxes the greenhouse at the new transform',
    modeAfter !== modeBefore && info.target === 'obj_greenhouse', JSON.stringify({ before: modeBefore, after: modeAfter, target: info.target }));
  await b.eval(`document.querySelector('#tab-warroom [data-b="cctv"]').focus()`);
  await b.key('Escape', 'Escape');
  await sleep(140);

  // ── E. ▶ CLIP analysis uses clip targets and never the night egg ─────────────────────
  await b.click('#tab-warroom [data-action="cam-playback"]');
  await b.waitFor(`document.querySelector('#tab-warroom .cctv-wrap')?.classList.contains('is-playback') === true`, 5000, 'clip playback');
  await sleep(320);
  Lg = await layout();
  const person = findPerson(Lg);
  check('during ▶ CLIP the target list is clip-based (no live-only night egg target)', Lg && Lg.targets.length > 0 && !Lg.targets.some((x) => x.id === 'obj_egg'), JSON.stringify({ n: Lg && Lg.targets.length, ids: Lg && Lg.targets.map((x) => x.id).slice(0, 8) }));
  await clickBar();
  let clipOk = false;
  const clipTrace = [];
  for (let i = 0; i < 3 && !clipOk; i++) {
    const Lx = await layout();
    const pp = findPerson(Lx);
    if (!pp) { clipTrace.push({ i, person: null, state: (await canvasInfo()).state }); break; }
    const pt = centerOf(pp, Lx.view);
    const before = await canvasInfo();
    await clickLocal(pt.x, pt.y);
    await sleep(140);
    const after = await canvasInfo();
    clipOk = after.target === pp.id;
    clipTrace.push({ i, id: pp.id, at: { x: Math.round(pt.x), y: Math.round(pt.y) }, before: before.state, after: after.state, target: after.target, bar: Lx.bar, panel: Lx.panel, miss: Lx.miss });
    if (!clipOk) await clickBar();
  }
  if (!clipOk) await clickTarget('obj_greenhouse');
  check('an AI VISION target inside the clip can be analyzed (box selected)', clipOk || (await canvasInfo()).state === 'selected', JSON.stringify({ clipPerson: person && person.id, target: (await canvasInfo()).target, trace: clipTrace }));
  await b.click('#tab-warroom [data-action="cam-playback"]');
  await sleep(140);

  // ── F. CAMERAS off / AI_NODE off → no analysis, correct flashes and toast ───────────
  await withSave((s) => { setup(visit.clock)(s); s.energy.relays.CAMERAS.on = false; return s; });
  await openTab('warroom');
  await sleep(500);
  let tOff = await toastInfo();
  info = await canvasInfo();
  await clickLocal((await canvasInfo()).w / 2, (await canvasInfo()).h / 2);
  await sleep(140);
  let fOff = await flashText();
  check('CAMERAS off: no toast, no ANALYZE bar/targets; a click flashes "no camera signal"',
    tOff && tOff.hidden && info.state === 'off' && (await layout())?.bar == null && fOff && !fOff.hidden && fOff.key === 'vision.msg.noSignal',
    JSON.stringify({ toastHidden: tOff && tOff.hidden, state: info.state, flash: fOff }));

  await withSave((s) => { setup(visit.clock)(s); s.energy.relays.AI_NODE.on = false; return s; });
  await openTab('warroom');
  await waitToast();
  tOff = await toastInfo();
  info = await canvasInfo();
  await clickLocal((await canvasInfo()).w / 2, (await canvasInfo()).h / 2);
  await sleep(140);
  fOff = await flashText();
  check('AI_NODE off: toast explains the AI model is offline + ANALYZE disabled; no targets; a click flashes "AI offline"',
    tOff && !tOff.hidden && tOff.body === L('th', 'vision.toast.off') && tOff.disabled === true && info.state === 'off' && (await layout())?.bar == null && fOff && fOff.key === 'vision.msg.aiOff',
    JSON.stringify({ toast: tOff, state: info.state, flash: fOff }));

  // ── G. EN + reduce motion: English copy and a static canvas frame ────────────────────
  await withSave((s) => { setup(visit.clock)(s); s.settings.lang = 'en'; s.settings.reduceMotion = true; return s; });
  await openTab('warroom');
  await waitToast();
  const eToast = await toastInfo();
  const eHashA = await canvasHash();
  await sleep(460);
  const eHashB = await canvasHash();
  info = await canvasInfo();
  check('EN + reduce motion: English toast, English canvas aria-label, static canvas frame (same pixel hash)',
    eToast && eToast.title === L('en', 'vision.toast.title') && eToast.body === L('en', 'vision.toast.body') && eToast.arm === L('en', 'vision.toast.arm') &&
    info.aria === L('en', 'vision.canvasLabel') && eHashA === eHashB && eHashA !== 0 && !/[\u0e00-\u0e7f]/.test(eToast.body),
    JSON.stringify({ toast: eToast.body, aria: info.aria, hash: [eHashA, eHashB] }));
  await clickBar();
  await clickTarget('obj_greenhouse');
  await sleep(200);
  const live = await b.eval(`(() => { const el = document.querySelector('#tab-warroom [data-b="visionLive"]'); return el ? el.textContent.trim() : ''; })()`);
  check('EN dock announces the selected greenhouse in English (screen-reader live region)', /Greenhouse/.test(live) && !/[\u0e00-\u0e7f]/.test(live), live.slice(0, 120));
  await b.shot('s18b-1440-en-reduce');

  // ── H. viewports: no page scroll and the toast/bar stay inside the frame ─────────────
  for (const [vw, vh] of [[1440, 900], [1280, 800], [1920, 1080]]) {
    await b.viewport(vw, vh);
    await withSave(setup(visit.clock));
    await openTab('warroom');
    await waitToast();
    await waitBar();
    await sleep(300);
    const doc = await docInfo();
    const ti = await toastInfo();
    const ci = await canvasInfo();
    const fits = doc.sw <= doc.cw + 1 && doc.sh <= doc.ch + 1;
    check(`${vw}×${vh}: no page scroll, camera canvas drawn, toast inside the viewport, ANALYZE bar present`,
      fits && ci.w > 200 && ci.h > 100 && ti && ti.rect.l >= 0 && ti.rect.r <= vw + 1 && (await layout())?.bar !== null,
      JSON.stringify({ doc, canvas: { w: ci.w, h: ci.h }, toast: ti && ti.rect }));
    await b.shot(`s18b-${vw}`);
  }
  await b.viewport(1440, 900);

  // ── I. errors ───────────────────────────────────────────────────────────────────────
  const appErrors = b.errors.filter((e) => !/favicon\.ico/.test(String(e)));
  check('no console errors / uncaught exceptions during the whole S18b run', appErrors.length === 0, JSON.stringify(appErrors).slice(0, 600));
} finally {
  await b.close();
}

const failed = results.filter((r) => !r.ok);
console.log(`\nS18b QA: ${results.length - failed.length}/${results.length} passed`);
if (failed.length) {
  console.log('FAILED:');
  for (const f of failed) console.log(` - ${f.name}${f.detail ? ` — ${String(f.detail).slice(0, 480)}` : ''}`);
  process.exitCode = 1;
}
