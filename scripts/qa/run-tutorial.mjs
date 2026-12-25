// scripts/qa/run-tutorial.mjs — Sprint S13b browser QA: Basic Tutorial 2.0 + difficulties.
// Covers: title setup = 4 difficulties + hint, no tutorial picker; START RUN auto-starts the
// basic 4-step tutorial (survive → energy two-phase → farm → goal); game time frozen while
// active; spotlight cutout placed over the real target; rail tabs veiled/locked and ignored,
// unlocking one step at a time; real actions advance steps; skip step, skip tutorial,
// restart from LIFE & OPS, reload never replays; ?tutorial=0 / ?tutorial=1; confirm-new-game
// auto-start; EN labels; layout 1440×900 / 1920×1080 / 1280×800 + zero console errors.
// Usage: start `npm run dev` (or set QA_URL), then `node scripts/qa/run-tutorial.mjs`.

import { launch, sleep } from './cdp.mjs';

const BASE = process.env.QA_URL || 'http://localhost:5173/';
const SAVE_KEY = 'sovereign-origin-os.save.v1';
const results = [];
function check(name, cond, detail = '') {
  results.push({ name, ok: !!cond, detail });
  const text = detail ? String(detail).replace(/\s+/g, ' ') : '';
  console.log(`${cond ? 'ok  ' : 'FAIL'} ${name}${text ? ` — ${text.slice(0, 240)}` : ''}`);
}

const b = await launch({ port: 9370, profile: 'profile-s14' });
try {
  const saveExpr = `(() => { try { return JSON.parse(localStorage.getItem(${JSON.stringify(SAVE_KEY)}) || 'null'); } catch { return null; } })()`;
  const getSave = () => b.eval(saveExpr);
  const leaveAndWipe = async () => {
    await b.goto(BASE + 'manifest.webmanifest');
    await b.eval(`(() => { try { localStorage.clear(); sessionStorage.clear(); } catch {} return true; })()`);
  };
  const layout = () =>
    b.eval(`(() => {
      const de = document.documentElement;
      return { sw: de.scrollWidth, sh: de.scrollHeight, cw: de.clientWidth, ch: de.clientHeight };
    })()`);
  const docOK = (l) => l.sw <= l.cw + 1 && l.sh <= l.ch + 1;
  const setupState = () =>
    b.eval(`(() => {
      const t = document.getElementById('title');
      const s = t && t.querySelector('[data-b="titleSetup"]');
      if (!s) return null;
      const diffs = [...s.querySelectorAll('[data-action="pick-difficulty"]')].map((x) => ({
        id: x.dataset.difficulty,
        active: x.classList.contains('is-active'),
        pressed: x.getAttribute('aria-pressed'),
        name: (x.querySelector('b')?.textContent || '').trim(),
        desc: (x.querySelector('span')?.textContent || '').trim(),
      }));
      return {
        visible: !s.classList.contains('hidden'),
        actionsHidden: t.querySelector('.title-actions')?.classList.contains('hidden'),
        diffs,
        tutPickers: s.querySelectorAll('[data-action="pick-tutorial"]').length,
        hint: (s.querySelector('[data-b="setupNote"]')?.textContent || '').trim(),
        startText: (s.querySelector('[data-b="setupStart"]')?.textContent || '').trim(),
        backText: (s.querySelector('[data-b="setupBack"]')?.textContent || '').trim(),
      };
    })()`);
  const tutState = () =>
    b.eval(`(() => {
      const n = document.getElementById('tutorial');
      const sp = n ? n.querySelector('[data-b="tutSpot"]') : null;
      const card = n ? n.querySelector('[data-b="tutCard"]') : null;
      const sel = n ? n.dataset.tutTarget : '';
      let target = null;
      try { target = sel ? document.querySelector(sel) : null; } catch {}
      const rect = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); return { l: Math.round(r.left), t: Math.round(r.top), r: Math.round(r.right), b: Math.round(r.bottom), w: Math.round(r.width), h: Math.round(r.height) }; };
      const sr = rect(sp);
      const tr = rect(target);
      const cr = rect(card);
      const locked = [...document.querySelectorAll('#rail .rail-btn[data-tab]')]
        .filter((x) => x.classList.contains('is-tut-locked'))
        .map((x) => ({ tab: x.dataset.tab, aria: x.getAttribute('aria-disabled'), title: x.title || '' }));
      const rail = [...document.querySelectorAll('#rail .rail-btn[data-tab]')].map((x) => x.dataset.tab);
      const r = n ? n.getBoundingClientRect() : null;
      return {
        vis: !!n && !n.classList.contains('hidden'),
        id: n ? n.dataset.tutId : '',
        step: n ? n.dataset.tutStep : '',
        mode: n ? n.dataset.tutMode : '',
        kind: n ? n.dataset.tutKind : '',
        total: n ? n.dataset.tutTotal : '',
        targetSel: sel,
        targetMatch: !!(sp && sp.dataset.active === '1' && sr && tr && tr.w > 2 && tr.h > 2 && sr.w >= tr.w - 4 && sr.h >= tr.h - 4 && sr.l <= tr.l + 6 && sr.t <= tr.t + 6 && sr.r >= tr.r - 6 && sr.b >= tr.b - 6),
        spotActive: sp ? sp.dataset.active : '',
        spotOpacity: sp ? sp.style.opacity : '',
        center: n ? n.classList.contains('is-center') : false,
        cardInView: !!cr && cr.l >= 0 && cr.t >= 0 && cr.r <= innerWidth + 1 && cr.b <= innerHeight + 1,
        title: (n?.querySelector('[data-b="tutTitle"]')?.textContent || '').trim(),
        body: (n?.querySelector('[data-b="tutBody"]')?.textContent || '').trim(),
        progress: (n?.querySelector('[data-b="tutProgress"]')?.textContent || '').trim(),
        next: (n?.querySelector('[data-b="tutNext"]')?.textContent || '').trim(),
        end: (n?.querySelector('[data-b="tutEnd"]')?.textContent || '').trim(),
        paused: (n?.querySelector('[data-b="tutPaused"]')?.textContent || '').trim(),
        dots: n ? n.querySelectorAll('.tut-dots i').length : 0,
        dotsOn: n ? [...n.querySelectorAll('.tut-dots i')].findIndex((d) => d.classList.contains('is-on')) : -1,
        focusCount: document.querySelectorAll('.is-tut-focus').length,
        locked,
        rail,
        activeTab: document.querySelector('#rail .rail-btn.is-active')?.dataset.tab || '',
        inView: !!r && r.left >= 0 && r.top >= 0 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1,
      };
    })()`);
  const hmText = () => b.eval(`document.querySelector('[data-b="hm"]')?.textContent || ''`);
  const enterFromTitle = async () => {
    await b.waitFor(`!document.getElementById('title')?.classList.contains('hidden') === true`, 5000, 'title visible');
    await b.click('[data-action="title-start"]');
    await b.waitFor(`!document.querySelector('[data-b="titleSetup"]')?.classList.contains('hidden')`, 5000, 'setup panel');
  };

  // ── A. fresh boot → title NEW GAME opens the difficulty setup (no tutorial picker) ──
  await b.viewport(1440, 900);
  await leaveAndWipe();
  await b.goto(BASE);
  await b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 15000, 'boot (fresh)');
  await enterFromTitle();
  const sA = await setupState();
  check(
    'NEW GAME setup shows 4 difficulties (easy / normal / hard / extreme) and NO tutorial picker cards',
    sA && sA.visible && sA.actionsHidden && sA.diffs.length === 4 && sA.diffs.map((d) => d.id).join(',') === 'easy,normal,hard,extreme' && sA.tutPickers === 0 &&
      sA.diffs.every((d) => d.name.length > 0 && d.desc.length > 0) && sA.startText.length > 0 && sA.backText.length > 0 && sA.hint.length > 0,
    JSON.stringify({ diffs: sA && sA.diffs.map((d) => d.id), pickers: sA && sA.tutPickers, hint: sA && sA.hint })
  );
  check(
    'setup defaults to normal difficulty and explains that the tutorial starts when the run begins',
    sA && sA.diffs.find((d) => d.id === 'normal').active && sA.diffs.find((d) => d.id === 'normal').pressed === 'true' && sA.diffs.filter((d) => d.active).length === 1 && sA.hint.length > 0,
    sA && sA.hint
  );
  check('title setup fits 1440×900 with no page scroll', docOK(await layout()), JSON.stringify(await layout()));
  await b.shot('tutorial-setup');
  await b.click('[data-action="title-setup-back"]');
  const backA = await b.eval(`({ setupHidden: document.querySelector('[data-b="titleSetup"]')?.classList.contains('hidden'), actionsShown: !document.querySelector('.title-actions')?.classList.contains('hidden') })`);
  check('BACK returns to the NEW GAME / CONTINUE / SETTINGS row', backA.setupHidden === true && backA.actionsShown === true, JSON.stringify(backA));
  await b.click('[data-action="title-start"]');
  await b.waitFor(`!document.querySelector('[data-b="titleSetup"]')?.classList.contains('hidden')`, 5000, 'setup panel again');

  // ── B. START RUN on NORMAL auto-starts the basic tutorial with the clock frozen ──
  await b.click('[data-action="pick-difficulty"][data-difficulty="extreme"]');
  const sBx = await setupState();
  await b.click('[data-action="pick-difficulty"][data-difficulty="normal"]');
  const sBn = await setupState();
  check(
    'difficulty cards toggle singly (EXTREME then NORMAL active)',
    sBx.diffs.filter((d) => d.active).map((d) => d.id).join(',') === 'extreme' && sBn.diffs.filter((d) => d.active).map((d) => d.id).join(',') === 'normal',
    JSON.stringify({ x: sBx.diffs.filter((d) => d.active).map((d) => d.id), n: sBn.diffs.filter((d) => d.active).map((d) => d.id) })
  );
  await b.click('[data-action="title-setup-start"]');
  await b.waitFor(`document.getElementById('title')?.classList.contains('hidden') === true`, 5000, 'title dismissed');
  // S37: the prologue pauses the run and blocks saves until dismissed; skip it like a player.
  await b.waitFor(`(() => { const p = document.getElementById('prologue'); return !!p && !p.classList.contains('hidden'); })()`, 5000, 'prologue auto-show');
  await b.click('[data-b="prologueSkip"]');
  await b.waitFor(`document.getElementById('prologue')?.classList.contains('hidden') === true`, 5000, 'prologue skipped');
  await b.waitFor(`!document.getElementById('tutorial')?.classList.contains('hidden')`, 5000, 'tutorial auto-start');
  await b.waitFor(`(() => { const s = ${saveExpr}; return !!(s && s.tutorial && s.tutorial.mode === 'basic' && s.tutorial.active === true && s.tutorial.step === 0); })()`, 5000, 'basic tutorial in save');
  const sB = await getSave();
  check(
    'START RUN stores normal difficulty (original numbers) + basic tutorial active on step 1/4',
    sB.difficulty === 'normal' && sB.food.kcalDry === 66000 && sB.food.kcalFresh === 26400 && sB.food.dailyBurnKcal === 2200 && sB.energy.battery.soc === 58 &&
      sB.tutorial.mode === 'basic' && sB.tutorial.active === true && sB.tutorial.step === 0 && sB.tutorial.done === false,
    JSON.stringify({ diff: sB.difficulty, dry: sB.food.kcalDry, burn: sB.food.dailyBurnKcal, soc: sB.energy.battery.soc, tut: sB.tutorial })
  );
  const tB = await tutState();
  check(
    'step 1/4 (survive, read): spotlight cutout sits over .cmd-kpis, 4 dots, GOT IT + SKIP TUTORIAL + paused chip',
    tB.vis && tB.id === 'survive' && tB.step === '0' && tB.mode === 'basic' && tB.kind === 'read' && tB.total === '4' && tB.progress.includes('1') && tB.progress.includes('4') &&
      tB.targetSel === '.cmd-kpis' && tB.targetMatch && tB.spotActive === '1' && !tB.center && tB.title.length > 0 && tB.body.length > 0 && tB.next.length > 0 && tB.end.length > 0 &&
      tB.paused.length > 0 && tB.dots === 4 && tB.dotsOn === 0 && tB.focusCount === 1 && tB.cardInView && tB.inView,
    JSON.stringify(tB)
  );
  check(
    'step 1 unlocks only COMMAND: the other 5 rail tabs are veiled, aria-disabled and labelled as later unlocks',
    tB.rail.length === 6 && tB.locked.length === 5 && tB.locked.every((x) => x.tab !== 'command' && x.aria === 'true' && x.title.length > 0) && tB.activeTab === 'command',
    JSON.stringify({ rail: tB.rail, locked: tB.locked.map((x) => x.tab) })
  );
  await b.click('[data-action="set-tab"][data-tab="farm"]');
  await sleep(250);
  const tB2 = await tutState();
  check(
    'clicking a locked rail tab does nothing (still COMMAND, still tutorial step 1)',
    tB2.activeTab === 'command' && tB2.id === 'survive' && tB2.locked.length === 5,
    JSON.stringify({ active: tB2.activeTab, id: tB2.id, locked: tB2.locked.length })
  );
  const hm0 = await hmText();
  await sleep(1200);
  const hm1 = await hmText();
  check('game time is frozen while the tutorial is open (clock text unchanged over 1.2 s)', hm0 === hm1 && hm0.length > 0, `${hm0} vs ${hm1}`);
  await b.shot('tutorial-survive');

  // spotlight + card stay on screen at all three layouts while the tutorial is active
  for (const [w, h, name] of [[1920, 1080, 'tutorial-1920'], [1280, 800, 'tutorial-1280']]) {
    await b.viewport(w, h);
    await sleep(350);
    const tl = await layout();
    const tt = await tutState();
    check(`tutorial ${w}×${h}: no page scroll, card fully on screen and spotlight tracks .cmd-kpis`, docOK(tl) && tt.cardInView && tt.targetMatch && tt.inView, JSON.stringify({ tl, card: tt.cardInView, target: tt.targetMatch }));
    await b.shot(name);
  }
  await b.viewport(1440, 900);
  await sleep(300);

  // ── C. GOT IT → energy step: spotlight moves to the ENERGY rail tab, FARM still locked ──
  await b.click('[data-action="tutorial-next"]');
  await b.waitFor(`document.getElementById('tutorial')?.dataset.tutId === 'energy'`, 5000, 'survive → energy');
  await sleep(200);
  const sC = await getSave();
  const tC = await tutState();
  check(
    'GOT IT advances to step 2/4 (energy) and spotlights the ENERGY rail tab',
    sC.tutorial.step === 1 && tC.id === 'energy' && tC.kind === 'energy' && tC.step === '1' && tC.progress.includes('2') && tC.targetSel === '[data-action="set-tab"][data-tab="energy"]' && tC.targetMatch && tC.cardInView && tC.dotsOn === 1,
    JSON.stringify({ saveStep: sC.tutorial.step, id: tC.id, kind: tC.kind, target: tC.targetSel, match: tC.targetMatch })
  );
  check(
    'step 2 unlocks COMMAND + ENERGY only: FARM is now the next unlock and WAR-ROOM / AI / LIFE stay veiled',
    tC.locked.length === 4 && !tC.locked.some((x) => x.tab === 'command' || x.tab === 'energy') && tC.locked.some((x) => x.tab === 'farm'),
    JSON.stringify(tC.locked.map((x) => x.tab))
  );
  await b.shot('tutorial-energy-tab');

  // ── D. open ENERGY → spotlight moves to the real LIGHTS relay ────────────────
  await b.click('[data-action="set-tab"][data-tab="energy"]');
  await b.waitFor(`document.querySelector('#rail .rail-btn.is-active')?.dataset.tab === 'energy'`, 5000, 'ENERGY active');
  await sleep(300);
  const sD = await getSave();
  const tD = await tutState();
  check(
    'opening ENERGY keeps step 2 active and moves the spotlight to the real LIGHTS relay toggle',
    sD.tutorial.step === 1 && sD.tutorial.active === true && tD.id === 'energy' && tD.activeTab === 'energy' && tD.targetSel === '#stage .tab[data-tab="energy"] [data-action="toggle-relay"][data-key="LIGHTS"]' && tD.targetMatch && tD.cardInView,
    JSON.stringify({ step: sD.tutorial.step, tab: tD.activeTab, target: tD.targetSel, match: tD.targetMatch })
  );
  const togglesBefore = sD.stats.relayToggles;
  await b.shot('tutorial-relay');
  await b.click('[data-action="toggle-relay"][data-key="LIGHTS"]');
  await b.waitFor(`document.getElementById('tutorial')?.dataset.tutId === 'farm'`, 5000, 'energy → farm');
  await sleep(200);
  const sE = await getSave();
  const tE = await tutState();
  check(
    'toggling the real LIGHTS relay completes the energy step and advances to step 3/4 (farm)',
    sE.stats.relayToggles === togglesBefore + 1 && sE.tutorial.step === 2 && tE.id === 'farm' && tE.kind === 'tab' && tE.step === '2' && tE.progress.includes('3') && tE.dotsOn === 2,
    JSON.stringify({ toggles: [togglesBefore, sE.stats.relayToggles], saveStep: sE.tutorial.step, id: tE.id })
  );
  check(
    'step 3 spotlights the FARM rail tab and leaves WAR-ROOM / AI / LIFE veiled (3 locked)',
    tE.targetSel === '[data-action="set-tab"][data-tab="farm"]' && tE.targetMatch && tE.cardInView && tE.locked.length === 3 && tE.locked.every((x) => ['warroom', 'ai', 'life'].includes(x.tab)),
    JSON.stringify({ target: tE.targetSel, locked: tE.locked.map((x) => x.tab) })
  );
  await b.shot('tutorial-farm-tab');

  // ── E. open FARM → goal step, everything unlocked, centered card ─────────────
  await b.click('[data-action="set-tab"][data-tab="farm"]');
  await b.waitFor(`document.getElementById('tutorial')?.dataset.tutId === 'goal'`, 5000, 'farm → goal');
  await sleep(250);
  const sF = await getSave();
  const tF = await tutState();
  check(
    'opening FARM completes step 3 and shows step 4/4 (goal): final card centered, no spotlight target, every tab unlocked',
    sF.tutorial.step === 3 && sF.tutorial.active === true && tF.id === 'goal' && tF.kind === 'read' && tF.progress.includes('4') && tF.center && tF.spotActive === '0' && tF.targetSel === '' && tF.locked.length === 0 && tF.cardInView && tF.dotsOn === 3 && tF.next.length > 0,
    JSON.stringify({ saveStep: sF.tutorial.step, id: tF.id, center: tF.center, locked: tF.locked.length, spot: tF.spotActive })
  );
  await b.shot('tutorial-goal');

  // ── F. finish with GOT IT → panel gone, locks cleared, time runs again ───────
  const hm2 = await hmText();
  await b.click('[data-action="tutorial-next"]');
  await b.waitFor(`document.getElementById('tutorial')?.classList.contains('hidden') === true`, 5000, 'tutorial hidden');
  await b.waitFor(`(() => { const s = ${saveExpr}; return !!(s && s.tutorial && s.tutorial.done === true && s.tutorial.active === false); })()`, 5000, 'tutorial done in save');
  const sG = await getSave();
  const afterG = await b.eval(`({
    focus: document.querySelectorAll('.is-tut-focus').length,
    locked: document.querySelectorAll('#rail .rail-btn.is-tut-locked').length,
    unlock: document.querySelectorAll('#rail .rail-btn.is-tut-unlock').length,
    reveal: document.querySelectorAll('#stage .tab.is-tut-reveal').length,
    bodyClass: document.body.classList.contains('is-tut-active'),
  })`);
  check(
    'GOT IT finishes the tutorial: inactive + done in save, panel hidden, locks/focus/body class cleared',
    sG.tutorial.active === false && sG.tutorial.done === true && sG.tutorial.step === 4 && (await tutState()).vis === false && afterG.focus === 0 && afterG.locked === 0 && afterG.unlock === 0 && afterG.reveal === 0 && afterG.bodyClass === false,
    JSON.stringify({ tut: sG.tutorial, after: afterG })
  );
  await sleep(1400);
  const hm3 = await hmText();
  check('game time resumes after the tutorial closes (clock advances within 1.4 s)', hm2 !== hm3, `${hm2} vs ${hm3}`);
  await b.shot('tutorial-done');

  // ── G. reload: finished tutorial never replays ───────────────────────────────
  await b.goto(BASE + '?title=0&incident=0');
  await b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 15000, 'boot (reload)');
  await sleep(300);
  const sH = await getSave();
  check(
    'after reload the finished tutorial stays hidden (no replay) and the run persists',
    sH && sH.tutorial.done === true && sH.tutorial.active === false && (await tutState()).vis === false && (await b.eval(`document.querySelectorAll('#rail .rail-btn.is-tut-locked').length`)) === 0,
    JSON.stringify(sH && sH.tutorial)
  );

  // ── H. ?tutorial=0 skips it completely (title → setup → START RUN) ───────────
  await leaveAndWipe();
  await b.goto(BASE + '?tutorial=0');
  await b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 15000, 'boot (?tutorial=0)');
  await enterFromTitle();
  await b.click('[data-action="title-setup-start"]');
  await b.waitFor(`document.getElementById('title')?.classList.contains('hidden') === true`, 5000, 'title dismissed (off)');
  await b.waitFor(`(() => { const s = ${saveExpr}; return !!(s && s.tutorial && s.tutorial.done === true); })()`, 5000, 'off save');
  await sleep(150);
  const sI = await getSave();
  check(
    '?tutorial=0: START RUN skips the tutorial entirely (off, done, no panel, no lock) with normal numbers',
    sI.tutorial.mode === 'off' && sI.tutorial.active === false && sI.tutorial.done === true && sI.difficulty === 'normal' && sI.food.kcalDry === 66000 && sI.energy.battery.soc === 58 &&
      (await tutState()).vis === false && (await b.eval(`document.querySelectorAll('#rail .rail-btn.is-tut-locked').length`)) === 0,
    JSON.stringify({ tut: sI.tutorial, diff: sI.difficulty })
  );

  // ── I. ?tutorial=1 forces the tutorial on a direct boot ──────────────────────
  await leaveAndWipe();
  await b.goto(BASE + '?title=0&incident=0&tutorial=1');
  await b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 15000, 'boot (?tutorial=1)');
  await b.waitFor(`!document.getElementById('tutorial')?.classList.contains('hidden')`, 5000, 'tutorial forced');
  const tJ = await tutState();
  check(
    '?tutorial=1 forces the basic tutorial on a direct boot (step 1/4 survive, spotlight over .cmd-kpis, 5 tabs locked)',
    tJ.vis && tJ.id === 'survive' && tJ.mode === 'basic' && tJ.step === '0' && tJ.targetMatch && tJ.locked.length === 5,
    JSON.stringify({ id: tJ.id, mode: tJ.mode, locked: tJ.locked.length, target: tJ.targetSel })
  );
  const hJ0 = await hmText();
  await sleep(1100);
  const hJ1 = await hmText();
  check('?tutorial=1 also freezes game time while the panel is open', hJ0 === hJ1, `${hJ0} vs ${hJ1}`);

  // ── J. in-game confirm new run → auto-start; skip-step; replay from LIFE & OPS ─
  await b.click('[data-action="tutorial-end"]');
  await b.waitFor(`document.getElementById('tutorial')?.classList.contains('hidden') === true`, 5000, 'tutorial ended');
  const sJ0 = await getSave();
  check(
    'SKIP TUTORIAL ends it immediately (inactive + done, locks cleared, focus gone)',
    sJ0.tutorial.active === false && sJ0.tutorial.done === true && (await b.eval(`document.querySelectorAll('#rail .rail-btn.is-tut-locked').length`)) === 0 && (await b.eval(`document.querySelectorAll('.is-tut-focus').length`)) === 0,
    JSON.stringify(sJ0.tutorial)
  );
  await b.goto(BASE + '?title=1&incident=0');
  await b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 15000, 'boot (title=1)');
  await enterFromTitle();
  await b.click('[data-action="pick-difficulty"][data-difficulty="easy"]');
  await b.click('[data-action="title-setup-start"]');
  await b.waitFor(`!!document.querySelector('#modal-root .modal')`, 5000, 'confirm modal');
  const modalJ = await b.eval(`({ modal: !!document.querySelector('#modal-root .modal'), title: !document.getElementById('title')?.classList.contains('hidden') })`);
  check('START RUN over an existing save asks for erase confirmation (modal stacks above the title gate)', modalJ.modal && modalJ.title, JSON.stringify(modalJ));
  await b.click('#modal-root [data-action="confirm-new-game"]');
  await b.waitFor(`document.getElementById('title')?.classList.contains('hidden') === true`, 5000, 'title dismissed after confirm');
  await b.waitFor(`!document.getElementById('tutorial')?.classList.contains('hidden')`, 5000, 'tutorial auto-start after confirm');
  await b.waitFor(`(() => { const s = ${saveExpr}; return !!(s && s.difficulty === 'easy' && s.tutorial && s.tutorial.mode === 'basic' && s.tutorial.active === true); })()`, 5000, 'easy save');
  await sleep(200);
  const sK = await getSave();
  const tK = await tutState();
  check(
    'confirmed new run with EASY auto-starts the basic tutorial (step 1/4 survive) and applies easy starting values',
    sK.difficulty === 'easy' && sK.food.kcalDry === 85800 && sK.energy.battery.soc === 68 && sK.food.dailyBurnKcal === 1870 && tK.vis && tK.id === 'survive' && tK.mode === 'basic' && tK.total === '4' && tK.progress.includes('1') && tK.locked.length === 5 && tK.targetMatch,
    JSON.stringify({ diff: sK.difficulty, dry: sK.food.kcalDry, soc: sK.energy.battery.soc, tut: tK.id, locked: tK.locked.length })
  );
  await b.shot('tutorial-easy');

  // skip-step on the energy action step
  await b.click('[data-action="tutorial-next"]');
  await b.waitFor(`document.getElementById('tutorial')?.dataset.tutId === 'energy'`, 5000, 'easy → energy');
  await b.click('[data-action="tutorial-next"]'); // SKIP STEP
  await b.waitFor(`document.getElementById('tutorial')?.dataset.tutId === 'farm'`, 5000, 'skip energy → farm');
  const sL = await getSave();
  const tL = await tutState();
  check(
    'SKIP STEP skips the energy action without doing it (save step 2 = farm, LIGHTS relay untouched, FARM unlocked)',
    sL.tutorial.step === 2 && sL.stats.relayToggles === 0 && tL.id === 'farm' && tL.kind === 'tab' && tL.locked.length === 3 && !tL.locked.some((x) => x.tab === 'farm'),
    JSON.stringify({ step: sL.tutorial.step, toggles: sL.stats.relayToggles, id: tL.id, locked: tL.locked.map((x) => x.tab) })
  );
  await b.click('[data-action="tutorial-end"]');
  await b.waitFor(`document.getElementById('tutorial')?.classList.contains('hidden') === true`, 5000, 'ended for replay');

  // replay from LIFE & OPS
  await b.click('[data-action="set-tab"][data-tab="life"]');
  await b.waitFor(`document.querySelector('#rail .rail-btn.is-active')?.dataset.tab === 'life'`, 5000, 'LIFE tab');
  const replayBtn = await b.eval(`(() => { const btn = document.querySelector('[data-action="restart-tutorial"]'); return btn ? (btn.textContent || '').trim() : ''; })()`);
  check('LIFE & OPS shows a REPLAY TUTORIAL button after the tutorial ends', replayBtn.length > 0, replayBtn);
  await b.click('[data-action="restart-tutorial"]');
  await b.waitFor(`!document.getElementById('tutorial')?.classList.contains('hidden') && document.getElementById('tutorial')?.dataset.tutId === 'survive'`, 5000, 'tutorial replayed');
  await sleep(200);
  const sM = await getSave();
  const tM = await tutState();
  check(
    'REPLAY TUTORIAL restarts the basic track on COMMAND step 1/4 with rail tabs locked again',
    sM.tutorial.active === true && sM.tutorial.step === 0 && tM.vis && tM.id === 'survive' && tM.activeTab === 'command' && tM.locked.length === 5 && tM.targetMatch,
    JSON.stringify({ tut: sM.tutorial, id: tM.id, active: tM.activeTab, locked: tM.locked.length })
  );
  await b.click('[data-action="tutorial-end"]');
  await b.waitFor(`document.getElementById('tutorial')?.classList.contains('hidden') === true`, 5000, 'ended again');

  // ── K. EN labels ─────────────────────────────────────────────────────────────
  await b.goto(BASE + '?title=1&incident=0');
  await b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 15000, 'boot (en)');
  await b.waitFor(`!document.getElementById('title')?.classList.contains('hidden') === true`, 5000, 'title (en)');
  await b.click('[data-action="title-settings"]');
  await b.click('[data-b="titlePanel"] [data-action="set-lang"][data-lang="en"]');
  await b.waitFor(`(document.querySelector('[data-b="titleNew"]')?.textContent || '').trim() === 'NEW GAME'`, 5000, 'EN labels');
  await enterFromTitle();
  const sN = await setupState();
  check(
    'EN setup: EASY / NORMAL / HARD / EXTREME names, START RUN, no tutorial picker and an English hint',
    sN.diffs.map((d) => d.name).join('|') === 'EASY|NORMAL|HARD|EXTREME' && sN.startText === 'START RUN' && sN.tutPickers === 0 && /tutorial/i.test(sN.hint),
    JSON.stringify({ diffs: sN.diffs.map((d) => d.name), hint: sN.hint })
  );
  await b.click('[data-action="title-setup-start"]');
  await b.waitFor(`!!document.querySelector('#modal-root .modal')`, 5000, 'confirm (en)');
  await b.click('#modal-root [data-action="confirm-new-game"]');
  await b.waitFor(`document.getElementById('title')?.classList.contains('hidden') === true`, 5000, 'title dismissed (en)');
  await b.waitFor(`!document.getElementById('tutorial')?.classList.contains('hidden')`, 5000, 'tutorial (en)');
  const tN = await tutState();
  check(
    'EN tutorial card: STEP 1 / 4, "Your vitals", GOT IT, SKIP TUTORIAL, "TIME PAUSED DURING TUTORIAL" and EN rail-lock label',
    tN.progress === 'STEP 1 / 4' && tN.title === 'Your vitals' && tN.next === 'GOT IT' && tN.end === 'SKIP TUTORIAL' && tN.paused === 'TIME PAUSED DURING TUTORIAL' && tN.locked.length === 5 && tN.locked.every((x) => x.title === 'Unlocks later in the tutorial'),
    JSON.stringify({ prog: tN.progress, title: tN.title, next: tN.next, end: tN.end, paused: tN.paused, lock: tN.locked[0] && tN.locked[0].title })
  );
  await b.click('[data-action="tutorial-end"]');
  await b.waitFor(`document.getElementById('tutorial')?.classList.contains('hidden') === true`, 5000, 'tutorial ended (en)');
  await b.shot('tutorial-en-setup');

  const appErrors = b.errors.filter((e) => !/favicon\.ico/.test(String(e)));
  check('no console errors / uncaught exceptions during the whole tutorial + difficulty run', appErrors.length === 0, JSON.stringify(appErrors).slice(0, 500));
} finally {
  await b.close();
}

const failed = results.filter((r) => !r.ok);
console.log(`\ntutorial QA: ${results.length - failed.length}/${results.length} passed`);
if (failed.length) {
  console.log('FAILED:');
  for (const f of failed) console.log(` - ${f.name}${f.detail ? ` — ${String(f.detail).slice(0, 300)}` : ''}`);
  process.exitCode = 1;
}
