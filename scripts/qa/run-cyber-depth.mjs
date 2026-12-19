// scripts/qa/run-cyber-depth.mjs — Sprint S8 browser QA: the pseudo-3D depth layer of the
// CYBER DEFENSE view. Verifies the canvas is mounted behind the bento cards, painted, animated,
// parallax-responsive to pointer moves, frozen under reduce-motion, and that the layout still
// fits 1440×900 / 1280×800 with no console errors. Usage: start `npm run dev` (or QA_URL).
import { launch, sleep } from './cdp.mjs';

const BASE = (process.env.QA_URL || 'http://localhost:5173/') + '?incident=0';
const SAVE_KEY = 'sovereign-origin-os.save.v1';
const results = [];
function check(name, cond, detail = '') {
  results.push({ name, ok: !!cond, detail });
  const text = detail ? String(detail).replace(/\s+/g, ' ') : '';
  console.log(`${cond ? 'ok  ' : 'FAIL'} ${name}${text ? ` — ${text.slice(0, 240)}` : ''}`);
}

const b = await launch({ port: 9347, profile: 'profile-s8' });
try {
  const saveExpr = `(() => { try { return JSON.parse(localStorage.getItem(${JSON.stringify(SAVE_KEY)}) || 'null'); } catch { return null; } })()`;
  const getSave = () => b.eval(saveExpr);

  async function freshBoot() {
    await b.goto(BASE.replace(/\?.*$/, '') + 'manifest.webmanifest');
    await b.eval(`(() => { try { localStorage.clear(); sessionStorage.clear(); } catch {} return true; })()`);
    await b.goto(BASE);
    await b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 15000, 'boot fresh');
    await sleep(200);
    await b.click('[data-action="set-speed"][data-speed="0"]');
    await b.waitFor(`(() => { const s = ${saveExpr}; return !!(s && s.settings); })()`, 5000, 'fresh save');
    await sleep(120);
  }
  async function openCyber() {
    const inCyber = `!!document.querySelector('#stage .tab.is-active[data-tab="warroom"]') && !document.querySelector('[data-b="cyberView"]').classList.contains('hidden')`;
    if (await b.eval(inCyber)) return;
    await b.click('[data-action="set-tab"][data-tab="warroom"]');
    await b.waitFor(`!!document.querySelector('#stage .tab.is-active[data-tab="warroom"] .war-subnav')`, 5000, 'war subnav');
    await b.click('.war-view-btn[data-view="cyber"]');
    await b.waitFor(inCyber, 5000, 'cyber view');
    await sleep(300);
  }
  const checksum = () => b.eval(`(() => {
    const c = document.querySelector('[data-b="cyberView"] [data-b="cyberDepth"]');
    if (!c || !c.width || !c.height) return { sum: 0, nz: 0, w: 0, h: 0 };
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let sum = 0; let nz = 0;
    for (let i = 0; i < d.length; i += 4 * 37) {
      sum = (sum * 31 + d[i] + d[i + 1] * 3 + d[i + 2] * 7 + d[i + 3]) % 1000000007;
      if (d[i + 3] > 0) nz += 1;
    }
    return { sum, nz, w: c.width, h: c.height };
  })()`);
  const layout = () => b.eval(`(() => {
    const de = document.documentElement;
    const view = document.querySelector('#stage .tab.is-active .war-view-cyber');
    const cards = [...view.querySelectorAll('.card')];
    const bad = cards.filter((c) => c.scrollWidth > c.clientWidth + 4 || c.scrollHeight > c.clientHeight + 4).length;
    return {
      doc: { sw: de.scrollWidth, sh: de.scrollHeight, cw: de.clientWidth, ch: de.clientHeight },
      view: { sw: view.scrollWidth, sh: view.scrollHeight, cw: view.clientWidth, ch: view.clientHeight },
      cards: cards.length, bad,
    };
  })()`);
  const movePointer = (fx, fy) => b.eval(`(() => {
    const v = document.querySelector('#stage .tab.is-active .war-view-cyber');
    const r = v.getBoundingClientRect();
    v.dispatchEvent(new PointerEvent('pointermove', { clientX: r.left + r.width * ${fx}, clientY: r.top + r.height * ${fy}, bubbles: true }));
    return true;
  })()`);
  const leavePointer = () => b.eval(`(() => {
    const v = document.querySelector('#stage .tab.is-active .war-view-cyber');
    v.dispatchEvent(new PointerEvent('pointerleave'));
    return true;
  })()`);

  // ── A. default (motion on): mounted, painted, behind cards, animated ──
  await b.viewport(1440, 900);
  await b.goto(BASE);
  await b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 15000, 'boot');
  await freshBoot();
  await openCyber();
  const dom = await b.eval(`(() => {
    const view = document.querySelector('#stage .tab.is-active .war-view-cyber');
    const c = view.querySelector('[data-b="cyberDepth"]');
    const cs = c ? getComputedStyle(c) : null;
    const cards = [...view.querySelectorAll('.card')];
    const cardZ = cards.map((x) => getComputedStyle(x).zIndex);
    const r = c ? c.getBoundingClientRect() : null;
    const vr = view.getBoundingClientRect();
    return {
      exists: !!c, cls: c ? c.className : '', pos: cs ? cs.position : '', pe: cs ? cs.pointerEvents : '', z: cs ? cs.zIndex : '',
      cardZ, cardCount: cards.length, sameBox: !!r && Math.abs(r.width - vr.width) < 3 && Math.abs(r.height - vr.height) < 3,
      firstChild: view.firstElementChild === c, ariaHidden: c ? c.getAttribute('aria-hidden') : null,
    };
  })()`);
  check('depth canvas is mounted as the first child of the cyber view, covers the bento, pointer-events none, z-index 0 behind cards', dom.exists && dom.cls.includes('cyber-depth') && dom.pos === 'absolute' && dom.pe === 'none' && dom.z === '0' && dom.sameBox && dom.firstChild && dom.ariaHidden === 'true' && dom.cardCount === 5 && dom.cardZ.every((z) => z === '1'), JSON.stringify(dom));
  const px0 = await checksum();
  check('canvas is sized in device pixels and painted (non-empty frame)', px0.w >= 600 && px0.h >= 400 && px0.nz > 500 && px0.sum > 0, JSON.stringify(px0));
  await sleep(500);
  const px1 = await checksum();
  check('tunnel scene animates over time (motion on)', px1.sum !== px0.sum, `${px0.sum} → ${px1.sum}`);
  const layA = await layout();
  check('1440×900: cyber view + depth canvas cause no page scroll / card overflow', layA.doc.sw <= layA.doc.cw + 1 && layA.doc.sh <= layA.doc.ch + 1 && layA.view.sw <= layA.view.cw + 1 && layA.view.sh <= layA.view.ch + 1 && layA.bad === 0 && layA.cards === 5, JSON.stringify(layA));

  // ── B. pointer parallax (motion on) ──
  await movePointer(0.08, 0.1);
  await sleep(500);
  const pxL = await checksum();
  await movePointer(0.92, 0.9);
  await sleep(500);
  const pxR = await checksum();
  await leavePointer();
  check('pointer position shifts the parallax camera (left-top vs right-bottom frames differ)', pxL.sum !== pxR.sum && pxL.sum !== px1.sum, `${pxL.sum} vs ${pxR.sum}`);

  // ── C. real live-fire verdict still drives the view (and fires a pulse) ──
  await b.click('[data-action="cyber-preset"][data-id="sqli"]');
  await sleep(150);
  await b.click('[data-action="cyber-send"]');
  await b.waitFor(`/\\u0e2a\\u0e14\\u0e14|\\u0e01\\u0e31\\u0e49\\u0e19|\\u0e1a\\u0e25\\u0e47\\u0e2d\\u0e01|BLOCK|blocked/i.test((document.querySelector('[data-b="cyberView"] [data-b="fireResult"]')?.textContent || ''))`, 6000, 'fire result');
  const fireTxt = await b.eval(`(document.querySelector('[data-b="cyberView"] [data-b="fireResult"]')?.textContent || '').replace(/\\s+/g, ' ').trim()`);
  const saveAfter = await getSave();
  check('live-fire SEND with all layers on is blocked by the real pipeline (no breach) while the depth layer keeps rendering', /\u0e2a\u0e14\u0e14|\u0e01\u0e31\u0e49\u0e19|\u0e1a\u0e25\u0e47\u0e2d\u0e01|BLOCK|blocked/i.test(fireTxt) && saveAfter.cyber.threat.breaches === 0 && (await b.eval(`document.querySelector('[data-b="cyberView"] [data-b="cyberDepth"]').width > 0`)), fireTxt.slice(0, 60));

  // ── D. reduce motion (real LIFE & OPS setting): frame frozen, parallax still works ──
  await b.click('[data-action="set-tab"][data-tab="life"]');
  await sleep(250);
  await b.click('[data-action="toggle-reduce-motion"]');
  await b.waitFor(`document.documentElement.getAttribute('data-reduce-motion') === 'on'`, 4000, 'reduce motion on');
  await sleep(200);
  await openCyber();
  await sleep(250);
  const rmA = await checksum();
  await sleep(500);
  const rmB = await checksum();
  check('reduce motion ON: the depth frame is frozen (identical checksum across 500 ms)', rmA.sum === rmB.sum && rmA.nz > 500 && rmB.nz > 500, `${rmA.sum} vs ${rmB.sum}`);
  await movePointer(0.1, 0.12);
  await sleep(180);
  const rmL = await checksum();
  await movePointer(0.9, 0.9);
  await sleep(180);
  const rmR = await checksum();
  await leavePointer();
  await sleep(180);
  const rmC = await checksum();
  check('reduce motion ON: pointer parallax still re-frames the static scene (and leaving resets it)', rmL.sum !== rmR.sum && rmL.sum !== rmA.sum && rmC.sum !== rmR.sum, `${rmA.sum} / ${rmL.sum} / ${rmR.sum} / ${rmC.sum}`);

  // ── E. 1280×800 fit with depth layer ──
  await b.viewport(1280, 800);
  await sleep(300);
  const layB = await layout();
  check('1280×800: no page scroll / card overflow with the depth canvas', layB.doc.sw <= layB.doc.cw + 1 && layB.doc.sh <= layB.doc.ch + 1 && layB.view.sw <= layB.view.cw + 1 && layB.view.sh <= layB.view.ch + 1 && layB.bad === 0, JSON.stringify(layB));

  const appErrors = b.errors.filter((e) => !/favicon\.ico/.test(String(e)));
  check('no console errors / uncaught exceptions during the whole depth-layer run', appErrors.length === 0, JSON.stringify(appErrors).slice(0, 500));
} finally {
  await b.close();
}

const failed = results.filter((r) => !r.ok);
console.log(`\ncyber depth QA: ${results.length - failed.length}/${results.length} passed`);
if (failed.length) {
  console.log('FAILED:');
  for (const f of failed) console.log(` - ${f.name}${f.detail ? ` — ${String(f.detail).slice(0, 300)}` : ''}`);
  process.exitCode = 1;
}
