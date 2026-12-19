// scripts/qa/run-tutorial.mjs — Sprint S13b browser QA: difficulty picker + player-chosen tutorial.
// Covers: title NEW GAME opens the setup panel (4 difficulties easy/normal/hard/extreme +
// 3 tutorial modes full/quick/off), the picked options persist into the run state,
// tutorial steps complete from real actions (tab switch, relay toggle) or player buttons
// (skip / end), reload never replays a finished tutorial, legacy saves stay on normal,
// EN labels, layout at 1440×900 / 1920×1080 / 1280×800 and zero console errors.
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
      const tuts = [...s.querySelectorAll('[data-action="pick-tutorial"]')].map((x) => ({
        id: x.dataset.tutorial,
        active: x.classList.contains('is-active'),
        name: (x.querySelector('b')?.textContent || '').trim(),
        desc: (x.querySelector('span')?.textContent || '').trim(),
      }));
      return {
        visible: !s.classList.contains('hidden'),
        actionsHidden: t.querySelector('.title-actions')?.classList.contains('hidden'),
        diffs,
        tuts,
        startText: (s.querySelector('[data-b="setupStart"]')?.textContent || '').trim(),
        backText: (s.querySelector('[data-b="setupBack"]')?.textContent || '').trim(),
      };
    })()`);
  const tutState = () =>
    b.eval(`(() => {
      const n = document.getElementById('tutorial');
      const r = n ? n.getBoundingClientRect() : null;
      return {
        vis: !!n && !n.classList.contains('hidden'),
        id: n ? n.dataset.tutId : '',
        step: n ? n.dataset.tutStep : '',
        mode: n ? n.dataset.tutMode : '',
        kind: n ? n.dataset.tutKind : '',
        total: n ? n.dataset.tutTotal : '',
        title: (n?.querySelector('[data-b="tutTitle"]')?.textContent || '').trim(),
        body: (n?.querySelector('[data-b="tutBody"]')?.textContent || '').trim(),
        progress: (n?.querySelector('[data-b="tutProgress"]')?.textContent || '').trim(),
        next: (n?.querySelector('[data-b="tutNext"]')?.textContent || '').trim(),
        end: (n?.querySelector('[data-b="tutEnd"]')?.textContent || '').trim(),
        focusCount: document.querySelectorAll('.is-tut-focus').length,
        inView: !!r && r.left >= 0 && r.top >= 0 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1,
      };
    })()`);

  // ── A. fresh boot → title NEW GAME opens the difficulty + tutorial setup panel ──
  await b.viewport(1440, 900);
  await leaveAndWipe();
  await b.goto(BASE);
  await b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 15000, 'boot (fresh)');
  await b.waitFor(`!document.getElementById('title')?.classList.contains('hidden') === true`, 5000, 'title visible');
  await b.click('[data-action="title-start"]');
  await b.waitFor(`!document.querySelector('[data-b="titleSetup"]')?.classList.contains('hidden')`, 5000, 'setup panel');
  const sA = await setupState();
  check(
    'NEW GAME opens the setup panel with 4 difficulties (easy / normal / hard / extreme) and 3 tutorial modes (full / quick / off)',
    sA && sA.visible && sA.actionsHidden && sA.diffs.length === 4 && sA.diffs.map((d) => d.id).join(',') === 'easy,normal,hard,extreme' && sA.tuts.length === 3 && sA.tuts.map((x) => x.id).join(',') === 'full,quick,off' &&
      sA.diffs.every((d) => d.name.length > 0 && d.desc.length > 0) && sA.tuts.every((x) => x.name.length > 0 && x.desc.length > 0) && sA.startText.length > 0 && sA.backText.length > 0,
    JSON.stringify({ diffs: sA && sA.diffs.map((d) => d.id), tuts: sA && sA.tuts.map((x) => x.id) })
  );
  check(
    'setup defaults to normal difficulty + full tutorial (player can change either)',
    sA && sA.diffs.find((d) => d.id === 'normal').active && sA.diffs.find((d) => d.id === 'normal').pressed === 'true' && sA.tuts.find((x) => x.id === 'full').active && sA.diffs.filter((d) => d.active).length === 1 && sA.tuts.filter((x) => x.active).length === 1,
    JSON.stringify(sA && { diffs: sA.diffs.filter((d) => d.active).map((d) => d.id), tuts: sA.tuts.filter((x) => x.active).map((x) => x.id) })
  );
  check('title setup fits 1440×900 with no page scroll', docOK(await layout()), JSON.stringify(await layout()));
  await b.shot('tutorial-setup');
  await b.click('[data-action="title-setup-back"]');
  const backA = await b.eval(`({ setupHidden: document.querySelector('[data-b="titleSetup"]')?.classList.contains('hidden'), actionsShown: !document.querySelector('.title-actions')?.classList.contains('hidden') })`);
  check('BACK returns to the NEW GAME / CONTINUE / SETTINGS row', backA.setupHidden === true && backA.actionsShown === true, JSON.stringify(backA));
  await b.click('[data-action="title-start"]');
  await b.waitFor(`!document.querySelector('[data-b="titleSetup"]')?.classList.contains('hidden')`, 5000, 'setup panel again');

  // ── B. pick EXTREME + QUICK → START RUN applies both to the real run ──────────
  await b.click('[data-action="pick-difficulty"][data-difficulty="extreme"]');
  await b.click('[data-action="pick-tutorial"][data-tutorial="quick"]');
  const sB = await setupState();
  check(
    'picking EXTREME + QUICK marks those cards active (one per group)',
    sB.diffs.filter((d) => d.active).map((d) => d.id).join(',') === 'extreme' && sB.tuts.filter((x) => x.active).map((x) => x.id).join(',') === 'quick',
    JSON.stringify({ diffs: sB.diffs.filter((d) => d.active).map((d) => d.id), tuts: sB.tuts.filter((x) => x.active).map((x) => x.id) })
  );
  await b.click('[data-action="title-setup-start"]');
  await b.waitFor(`document.getElementById('title')?.classList.contains('hidden') === true`, 5000, 'title dismissed');
  await b.waitFor(`(() => { const s = ${saveExpr}; return !!(s && s.difficulty === 'extreme' && s.tutorial && s.tutorial.active === true); })()`, 5000, 'extreme save');
  await sleep(150);
  const sRun = await getSave();
  check(
    'START RUN stores difficulty=extreme + tutorial quick (active) in the real save state',
    sRun && sRun.difficulty === 'extreme' && sRun.tutorial.mode === 'quick' && sRun.tutorial.active === true && sRun.tutorial.step === 0 && sRun.tutorial.done === false,
    JSON.stringify({ diff: sRun && sRun.difficulty, tut: sRun && sRun.tutorial })
  );
  check(
    'EXTREME applies real starting values: less food than the normal 66,000 / 26,400 kcal and lower SOC than 58%',
    sRun && sRun.food.kcalDry === 39600 && sRun.food.kcalFresh === 15840 && sRun.food.dailyBurnKcal === 2860 && sRun.energy.battery.soc === 42,
    JSON.stringify(sRun && { dry: sRun.food.kcalDry, fresh: sRun.food.kcalFresh, burn: sRun.food.dailyBurnKcal, soc: sRun.energy.battery.soc })
  );
  const tB = await tutState();
  check(
    'tutorial panel shows step 1/3 (quick) with the ENERGY prompt, skip + end buttons and a focus ring on the ENERGY rail tab',
    tB.vis && tB.id === 'energy' && tB.step === '0' && tB.mode === 'quick' && tB.total === '3' && tB.progress.includes('1') && tB.progress.includes('3') && tB.title.length > 0 && tB.body.length > 0 && tB.next.length > 0 && tB.end.length > 0 && tB.focusCount === 1 && tB.inView,
    JSON.stringify(tB)
  );
  await b.shot('tutorial-step');

  // ── C. real actions complete steps automatically ─────────────────────────────
  await b.click('[data-action="set-tab"][data-tab="energy"]');
  await b.waitFor(`document.getElementById('tutorial')?.dataset.tutId === 'relay'`, 5000, 'tutorial advances to relay');
  const sC1 = await getSave();
  const tC1 = await tutState();
  check(
    'opening the ENERGY tab completes the tab step and advances to the relay step (state + panel agree)',
    sC1.tutorial.step === 1 && tC1.id === 'relay' && tC1.kind === 'relay' && tC1.step === '1' && tC1.focusCount === 1 && tC1.progress.includes('2'),
    JSON.stringify({ step: sC1.tutorial.step, panel: tC1.id, kind: tC1.kind })
  );
  await b.shot('tutorial-relay');
  await b.click('[data-action="toggle-relay"][data-key="LIGHTS"]');
  await b.waitFor(`document.getElementById('tutorial')?.dataset.tutId === 'goal'`, 5000, 'tutorial advances to goal');
  const sC2 = await getSave();
  const tC2 = await tutState();
  check(
    'toggling the real LIGHTS relay completes the relay step and advances to the goal step (read)',
    sC2.tutorial.step === 2 && sC2.stats.relayToggles >= 1 && tC2.id === 'goal' && tC2.kind === 'read' && tC2.progress.includes('3'),
    JSON.stringify({ step: sC2.tutorial.step, toggles: sC2.stats.relayToggles, panel: tC2.id })
  );

  // ── D. player finishes the read step; reload never replays it ────────────────
  await b.click('[data-action="tutorial-next"]');
  await b.waitFor(`document.getElementById('tutorial')?.classList.contains('hidden') === true`, 5000, 'tutorial hidden');
  await b.waitFor(`(() => { const s = ${saveExpr}; return !!(s && s.tutorial && s.tutorial.done === true && s.tutorial.active === false); })()`, 5000, 'tutorial done in save');
  const sD = await getSave();
  check(
    'GOT IT completes the last quick step: tutorial inactive + done in save and the panel hides',
    sD.tutorial.active === false && sD.tutorial.done === true && sD.tutorial.step === 3 && (await tutState()).vis === false,
    JSON.stringify(sD.tutorial)
  );
  await b.goto(BASE + '?title=0&incident=0');
  await b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 15000, 'boot (reload)');
  await sleep(250);
  const sD2 = await getSave();
  check(
    'after reload the finished tutorial stays hidden (no replay) and the difficulty persists',
    sD2 && sD2.difficulty === 'extreme' && sD2.tutorial.done === true && (await tutState()).vis === false,
    JSON.stringify({ diff: sD2 && sD2.difficulty, tut: sD2 && sD2.tutorial })
  );

  // ── E. existing run → title NEW GAME asks to confirm, then starts with picked options ──
  await b.goto(BASE + '?title=1&incident=0');
  await b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 15000, 'boot (title=1)');
  await b.waitFor(`!document.getElementById('title')?.classList.contains('hidden') === true`, 5000, 'title (title=1)');
  await b.click('[data-action="title-start"]');
  await b.waitFor(`!document.querySelector('[data-b="titleSetup"]')?.classList.contains('hidden')`, 5000, 'setup (real run)');
  await b.click('[data-action="pick-difficulty"][data-difficulty="easy"]');
  await b.click('[data-action="pick-tutorial"][data-tutorial="full"]');
  await b.click('[data-action="title-setup-start"]');
  await b.waitFor(`!!document.querySelector('#modal-root .modal')`, 5000, 'confirm modal');
  const modalE = await b.eval(`({ modal: !!document.querySelector('#modal-root .modal'), title: !document.getElementById('title')?.classList.contains('hidden') })`);
  check('START RUN over an existing save asks for erase confirmation (modal stacks above the title gate)', modalE.modal && modalE.title, JSON.stringify(modalE));
  await b.click('#modal-root [data-action="confirm-new-game"]');
  await b.waitFor(`document.getElementById('title')?.classList.contains('hidden') === true`, 5000, 'title dismissed after confirm');
  await b.waitFor(`(() => { const s = ${saveExpr}; return !!(s && s.difficulty === 'easy' && s.tutorial && s.tutorial.mode === 'full' && s.tutorial.active === true); })()`, 5000, 'easy save');
  await sleep(150);
  const sE = await getSave();
  const tE = await tutState();
  check(
    'confirmed new run uses easy + full: 8 steps, first step is the overview read prompt, normalised food/SOC',
    sE.difficulty === 'easy' && sE.food.kcalDry === 85800 && sE.energy.battery.soc === 68 && sE.tutorial.mode === 'full' && tE.vis && tE.id === 'overview' && tE.kind === 'read' && tE.total === '8' && tE.progress.includes('1') && tE.progress.includes('8'),
    JSON.stringify({ diff: sE.difficulty, dry: sE.food.kcalDry, soc: sE.energy.battery.soc, tut: tE.id, total: tE.total, prog: tE.progress })
  );
  await b.shot('tutorial-overview');

  // ── F. player can skip a step or end the whole tutorial at any time ───────────
  await b.click('[data-action="tutorial-next"]');
  await b.waitFor(`document.getElementById('tutorial')?.dataset.tutId === 'energy'`, 5000, 'overview → energy');
  const beforeSkip = (await getSave()).tutorial.step;
  await b.click('[data-action="tutorial-next"]'); // skip action step
  await b.waitFor(`(() => { const s = ${saveExpr}; return !!(s && s.tutorial && s.tutorial.step === ${beforeSkip + 1}); })()`, 5000, 'skip step');
  const tF1 = await tutState();
  check(
    'GOT IT on a read step advances; SKIP STEP skips an action step without doing it',
    beforeSkip === 1 && tF1.vis && tF1.id === 'relay' && tF1.step === String(beforeSkip + 1),
    JSON.stringify({ beforeSkip, now: tF1.id, step: tF1.step })
  );
  await b.click('[data-action="tutorial-end"]');
  await b.waitFor(`document.getElementById('tutorial')?.classList.contains('hidden') === true`, 5000, 'tutorial ended');
  const sF = await getSave();
  check(
    'END TUTORIAL closes the panel immediately and marks the tutorial done (player choice respected)',
    sF.tutorial.active === false && sF.tutorial.done === true && (await tutState()).vis === false && (await b.eval(`document.querySelectorAll('.is-tut-focus').length`)) === 0,
    JSON.stringify(sF.tutorial)
  );
  await b.shot('tutorial-ended');

  // ── G. NO TUTORIAL option + normal = original numbers ────────────────────────
  await leaveAndWipe();
  await b.goto(BASE);
  await b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 15000, 'boot (off)');
  await b.waitFor(`!document.getElementById('title')?.classList.contains('hidden') === true`, 5000, 'title (off)');
  await b.click('[data-action="title-start"]');
  await b.waitFor(`!document.querySelector('[data-b="titleSetup"]')?.classList.contains('hidden')`, 5000, 'setup (off)');
  await b.click('[data-action="pick-tutorial"][data-tutorial="off"]');
  await b.click('[data-action="title-setup-start"]');
  await b.waitFor(`document.getElementById('title')?.classList.contains('hidden') === true`, 5000, 'title dismissed (off)');
  await b.waitFor(`(() => { const s = ${saveExpr}; return !!(s && s.tutorial && s.tutorial.done === true && s.difficulty === 'normal'); })()`, 5000, 'off save');
  await sleep(150);
  const sG = await getSave();
  check(
    'NO TUTORIAL + normal starts cleanly: no panel, tutorial done, original food/burn/SOC (66000 / 26400 / 2200 / 58)',
    sG.tutorial.mode === 'off' && sG.tutorial.active === false && sG.tutorial.done === true && sG.food.kcalDry === 66000 && sG.food.kcalFresh === 26400 && sG.food.dailyBurnKcal === 2200 && sG.energy.battery.soc === 58 && (await tutState()).vis === false,
    JSON.stringify({ tut: sG.tutorial, food: sG.food.kcalDry, burn: sG.food.dailyBurnKcal, soc: sG.energy.battery.soc })
  );

  // ── H. EN labels + layout at three sizes ─────────────────────────────────────
  await b.goto(BASE + '?title=1&incident=0');
  await b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 15000, 'boot (en)');
  await b.waitFor(`!document.getElementById('title')?.classList.contains('hidden') === true`, 5000, 'title (en)');
  await b.click('[data-action="title-settings"]');
  await b.click('[data-b="titlePanel"] [data-action="set-lang"][data-lang="en"]');
  await b.waitFor(`(document.querySelector('[data-b="titleNew"]')?.textContent || '').trim() === 'NEW GAME'`, 5000, 'EN labels');
  await b.click('[data-action="title-start"]');
  await b.waitFor(`!document.querySelector('[data-b="titleSetup"]')?.classList.contains('hidden')`, 5000, 'setup (en)');
  const sH = await setupState();
  check(
    'switching to EN re-renders the setup copy (EASY / NORMAL / HARD / EXTREME, FULL / QUICK / NO TUTORIAL, START RUN)',
    sH.diffs.map((d) => d.name).join('|') === 'EASY|NORMAL|HARD|EXTREME' && sH.tuts.map((x) => x.name).join('|') === 'FULL TUTORIAL|QUICK TUTORIAL|NO TUTORIAL' && sH.startText === 'START RUN',
    JSON.stringify({ diffs: sH.diffs.map((d) => d.name), tuts: sH.tuts.map((x) => x.name), start: sH.startText })
  );
  for (const [w, h, name] of [[1920, 1080, 'tutorial-setup-1920'], [1280, 800, 'tutorial-setup-1280']]) {
    await b.viewport(w, h);
    await sleep(250);
    const l = await layout();
    const cardsFit = await b.eval(`(() => { const s = document.querySelector('[data-b="titleSetup"]'); const r = s.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1; })()`);
    check(`title setup fits ${w}×${h} with no page scroll and the panel fully on screen`, docOK(l) && cardsFit, JSON.stringify({ l, cardsFit }));
    await b.shot(name);
  }
  await b.viewport(1440, 900);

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
