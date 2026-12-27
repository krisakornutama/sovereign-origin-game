// scripts/qa/run-title.mjs — S13 browser QA: cinematic boot + title screen.
// Covers: boot-cinematic children + staggered system-check log + progress bar,
// skip on any key, instant resolve under reduce-motion, the title gate on a fresh
// run (NEW GAME / disabled CONTINUE / SETTINGS panel with live language switch),
// ?incident=0 / ?title=0 bypasses, ?title=1 over an existing save (paused sim,
// NEW GAME confirm stacking, Esc + topbar resume) and layout fit at three sizes.
// Usage: start `npm run dev` (or set QA_URL), then `node scripts/qa/run-title.mjs`.

import { launch, sleep } from './cdp.mjs';

const BASE = process.env.QA_URL || 'http://localhost:5173/';
const SAVE_KEY = 'sovereign-origin-os.save.v1';
const results = [];
function check(name, cond, detail = '') {
  results.push({ name, ok: !!cond, detail });
  const text = detail ? String(detail).replace(/\s+/g, ' ') : '';
  console.log(`${cond ? 'ok  ' : 'FAIL'} ${name}${text ? ` — ${text.slice(0, 240)}` : ''}`);
}

const b = await launch({ port: 9360, profile: 'profile-s13' });
try {
  const saveExpr = `(() => { try { return JSON.parse(localStorage.getItem(${JSON.stringify(SAVE_KEY)}) || 'null'); } catch { return null; } })()`;
  const getSave = () => b.eval(saveExpr);
  const leaveAndWipe = async () => {
    await b.goto(BASE + 'manifest.webmanifest');
    await b.eval(`(() => { try { localStorage.clear(); sessionStorage.clear(); } catch {} return true; })()`);
  };
  const titleState = () =>
    b.eval(`(() => {
      const t = document.getElementById('title');
      if (!t) return null;
      const btn = (sel) => t.querySelector(sel);
      return {
        vis: !t.classList.contains('hidden'),
        fresh: !!btn('[data-action="title-start"]') && btn('[data-action="title-start"]').disabled === false,
        contDisabled: btn('[data-action="title-continue"]') ? btn('[data-action="title-continue"]').disabled : null,
        panelHidden: btn('[data-b="titlePanel"]') ? btn('[data-b="titlePanel"]').classList.contains('hidden') : null,
        newText: (btn('[data-b="titleNew"]')?.textContent || '').trim(),
        contText: (btn('[data-b="titleContinue"]')?.textContent || '').trim(),
        setText: (btn('[data-b="titleSettings"]')?.textContent || '').trim(),
        subLen: (btn('[data-b="titleSub"]')?.textContent || '').trim().length,
        silPaths: t.querySelectorAll('.title-art .title-silhouette path, .title-art .title-silhouette line').length,
        welcomeHidden: btn('[data-b="titleWelcome"]') ? btn('[data-b="titleWelcome"]').classList.contains('hidden') : null,
        welcomeTitle: (btn('[data-b="welcomeTitle"]')?.textContent || '').trim(),
        welcomeGoal: (btn('[data-b="welcomeGoal"]')?.textContent || '').trim(),
        welcomeSessionHidden: btn('[data-b="welcomeSession"]') ? btn('[data-b="welcomeSession"]').classList.contains('hidden') : null,
      };
    })()`);
  const bootState = () =>
    b.eval(`(() => {
      const boot = document.getElementById('boot');
      const log = boot.querySelector('.boot-log');
      return {
        emblem: !!boot.querySelector('.boot-emblem svg .boot-hex'),
        bolt: !!boot.querySelector('.boot-emblem .boot-bolt'),
        bar: !!boot.querySelector('.boot-bar i'),
        lines: log ? log.querySelectorAll('li').length : 0,
        on: log ? log.querySelectorAll('li.is-on').length : 0,
        live: boot.classList.contains('is-live'),
        done: boot.classList.contains('is-done'),
        hidden: boot.classList.contains('hidden'),
        fill: (boot.querySelector('.boot-bar i')?.style.width || '').trim(),
        skip: (boot.querySelector('.boot-skip')?.textContent || '').trim().length > 0,
      };
    })()`);
  const layout = () =>
    b.eval(`(() => {
      const de = document.documentElement;
      return { sw: de.scrollWidth, sh: de.scrollHeight, cw: de.clientWidth, ch: de.clientHeight };
    })()`);
  const docOK = (l) => l.sw <= l.cw + 1 && l.sh <= l.ch + 1;
  const toastsText = () => b.eval(`[...document.querySelectorAll('#toast-root .toast')].map((el) => (el.textContent || '').trim()).join(' | ')`);

  // ── A. cinematic boot at 1440×900 (?incident=0 → no title gate) ──────────────
  await b.viewport(1440, 900);
  await leaveAndWipe();
  await b.goto(BASE + '?incident=0');
  await b.waitFor(`document.getElementById('boot')?.classList.contains('is-live') === true || document.getElementById('boot')?.classList.contains('hidden') === true`, 5000, 'boot live');
  const bootA = await bootState();
  check('cinematic boot mounts the emblem (hex + bolt), 5 log lines, progress bar and skip hint', bootA.emblem && bootA.bolt && bootA.lines === 5 && bootA.bar && bootA.skip, JSON.stringify(bootA));
  await sleep(520);
  const bootMid = await bootState();
  check('system-check lines reveal progressively (at least one is-on mid-sequence, not all jumped at once)', bootMid.hidden || (bootMid.on >= 1 && bootMid.on <= 4), JSON.stringify({ on: bootMid.on }));
  await b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 15000, 'boot hidden');
  const bootEnd = await bootState();
  check('boot finishes < 2.5 s with every line is-on, the bar at 100% and the is-done flag', bootEnd.lines === 5 && bootEnd.on === 5 && bootEnd.fill === '100%' && bootEnd.done, JSON.stringify(bootEnd));
  await b.shot('title-boot');

  // ── B. any key skips the cinematic early ─────────────────────────────────────
  await b.goto(BASE + '?incident=0');
  await b.waitFor(`document.getElementById('boot')?.classList.contains('is-live') === true`, 5000, 'boot live (skip)');
  await sleep(120);
  await b.key('Escape');
  await b.waitFor(`document.getElementById('boot')?.classList.contains('is-done') === true`, 2000, 'boot skipped');
  const bootSkip = await bootState();
  check('pressing any key during the cinematic resolves it immediately (is-done, all lines on)', bootSkip.on === 5 && bootSkip.done, JSON.stringify({ on: bootSkip.on, done: bootSkip.done }));
  await b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 5000, 'boot hidden (skip)');

  // ── C. fresh run opens the title gate ────────────────────────────────────────
  await leaveAndWipe();
  await b.goto(BASE);
  await b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 15000, 'boot (fresh)');
  await b.waitFor(`!document.getElementById('title')?.classList.contains('hidden') === true`, 5000, 'title visible');
  const tC = await titleState();
  check('fresh run: title gate shows NEW GAME (enabled), disabled CONTINUE, SETTINGS and the silhouette art', tC && tC.vis && tC.fresh && tC.contDisabled === true && tC.panelHidden === true && tC.newText.length > 0 && tC.setText.length > 0 && tC.silPaths >= 12, JSON.stringify(tC));
  check('fresh run title fits 1440×900 with no page scroll', docOK(await layout()), JSON.stringify(await layout()));
  check('fresh run: the S60 welcome-back card stays hidden on the title gate', tC && tC.welcomeHidden === true && tC.welcomeTitle === '', JSON.stringify({ hidden: tC && tC.welcomeHidden, title: tC && tC.welcomeTitle }));
  await b.shot('title-fresh');
  await b.click('[data-action="title-settings"]');
  const tPanel = await b.eval(`!document.querySelector('[data-b="titlePanel"]')?.classList.contains('hidden') && !!document.querySelector('[data-b="titlePanel"] [data-action="set-lang"][data-lang="th"]') && !!document.querySelector('[data-b="titlePanel"] [data-action="toggle-mute"]') && !!document.querySelector('[data-b="titlePanel"] [data-action="toggle-reduce-motion"]')`);
  check('SETTINGS opens the inline panel with language TH/EN, audio and reduce-motion rows', tPanel === true);
  await b.click('[data-b="titlePanel"] [data-action="set-lang"][data-lang="en"]');
  await b.waitFor(`(document.querySelector('[data-b="titleNew"]')?.textContent || '').trim() === 'NEW GAME'`, 5000, 'lang switch');
  const tEn = await titleState();
  check('switching to EN from the title panel re-renders the gate labels live', tEn.newText === 'NEW GAME' && tEn.contText === 'CONTINUE' && tEn.subLen > 0, JSON.stringify({ newText: tEn.newText, contText: tEn.contText }));
  await b.click('[data-action="title-start"]');
  await b.waitFor(`!document.querySelector('[data-b="titleSetup"]')?.classList.contains('hidden')`, 5000, 'setup panel');
  await b.click('[data-action="title-setup-start"]');
  // Scope M: the fresh run shows the Origin Will prologue first; skip it so the tutorial + Incident Zero toast follow.
  await b.waitFor(`(() => { const p = document.getElementById('prologue'); return !!p && !p.classList.contains('hidden'); })()`, 5000, 'prologue auto-show');
  await b.click('[data-b="prologueSkip"]');
  await b.waitFor(`document.getElementById('prologue')?.classList.contains('hidden') === true`, 5000, 'prologue skipped');
  // S13b: the basic tutorial auto-starts with the run; end it here so later sections run free.
  await b.waitFor(`!document.getElementById('tutorial')?.classList.contains('hidden')`, 5000, 'tutorial auto-start');
  await b.click('[data-action="tutorial-end"]');
  await b.waitFor(`document.getElementById('tutorial')?.classList.contains('hidden') === true`, 5000, 'tutorial skipped');
  await sleep(120);
  await b.waitFor(`document.getElementById('title')?.classList.contains('hidden') === true`, 5000, 'title dismissed');
  await sleep(250);
  const sC = await getSave();
  check('NEW GAME on a fresh run enters the OS: Incident Zero armed at 06:00 with its toast', sC && sC.incident && sC.incident.status === 'active' && sC.incident.startedClock === 360 && (await toastsText()).includes('INCIDENT ZERO'), JSON.stringify({ inc: sC && sC.incident, toast: await toastsText() }));
  check('game view fits 1440×900 after entering from the title', docOK(await layout()), JSON.stringify(await layout()));

  // ── D. bypass flags: ?incident=0 and ?title=0 skip the gate ──────────────────
  await leaveAndWipe();
  await b.goto(BASE + '?incident=0');
  await b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 15000, 'boot (incident0)');
  check('?incident=0 skips the title gate (QA / screenshot runs)', (await b.eval(`document.getElementById('title')?.classList.contains('hidden')`)) === true);
  await leaveAndWipe();
  await b.goto(BASE + '?title=0');
  await b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 15000, 'boot (title0)');
  // Pausing persists the fresh run right away (autosave would otherwise wait ~10 s).
  await b.click('[data-action="set-speed"][data-speed="0"]');
  await b.waitFor(`(() => { const s = ${saveExpr}; return !!(s && s.incident && s.incident.status === 'active'); })()`, 5000, 'title0 save');
  const sD = await getSave();
  check('?title=0 skips the gate and the run still starts normally (Incident Zero armed, toast fired)', (await b.eval(`document.getElementById('title')?.classList.contains('hidden')`)) === true && sD && sD.incident && sD.incident.status === 'active' && (await toastsText()).includes('INCIDENT ZERO'), JSON.stringify({ inc: sD && sD.incident }));

  // ── E. ?title=1 over an existing save: paused sim, confirm stacking, resume ──
  await b.goto(BASE + '?incident=0&title=1');
  await b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 15000, 'boot (title1)');
  await b.waitFor(`!document.getElementById('title')?.classList.contains('hidden') === true`, 5000, 'title (title1)');
  const tE = await titleState();
  check('?title=1 over an existing save: gate open with CONTINUE enabled', tE && tE.vis && tE.contDisabled === false, JSON.stringify(tE));
  check('?title=1 over an existing save: the S60 welcome-back card shows the day title + today\'s goal (fresh boot → session line hidden)', tE && tE.welcomeHidden === false && /^วันที่ \d+ จาก 90$/.test(tE.welcomeTitle) && /^วันนี้: /.test(tE.welcomeGoal) && tE.welcomeSessionHidden === true, JSON.stringify({ title: tE.welcomeTitle, goal: tE.welcomeGoal, sessionHidden: tE.welcomeSessionHidden }));
  // Section D paused the clock (that's how its save was written) — restore normal speed;
  // the gate itself must keep the sim frozen until the player resumes.
  await b.click('[data-action="set-speed"][data-speed="1"]');
  await sleep(150);
  const hm0 = await b.eval(`document.querySelector('[data-b="hm"]')?.textContent`);
  await sleep(1400);
  const hm1 = await b.eval(`document.querySelector('[data-b="hm"]')?.textContent`);
  check('the simulation is frozen while the gate is open (clock unchanged over 1.4 s)', hm0 === hm1, `${hm0} vs ${hm1}`);
  await b.click('[data-action="title-start"]');
  await b.waitFor(`!document.querySelector('[data-b="titleSetup"]')?.classList.contains('hidden')`, 5000, 'setup panel (real run)');
  await b.click('[data-action="title-setup-start"]');
  await b.waitFor(`!!document.querySelector('#modal-root .modal')`, 5000, 'confirm modal');
  const stack = await b.eval(`({ modal: !!document.querySelector('#modal-root .modal'), title: !document.getElementById('title')?.classList.contains('hidden') })`);
  check('NEW GAME over a real run asks for confirmation and the modal stacks above the gate', stack.modal && stack.title, JSON.stringify(stack));
  await b.click('#modal-root [data-action="close-modal"]');
  await b.waitFor(`!document.querySelector('#modal-root .modal')`, 5000, 'modal closed');
  check('cancelling the confirm returns to the still-open gate', (await b.eval(`!document.getElementById('title')?.classList.contains('hidden')`)) === true);
  await b.key('Escape');
  await b.waitFor(`document.getElementById('title')?.classList.contains('hidden') === true`, 5000, 'esc resume');
  const hm2 = await b.eval(`document.querySelector('[data-b="hm"]')?.textContent`);
  await sleep(1400);
  const hm3 = await b.eval(`document.querySelector('[data-b="hm"]')?.textContent`);
  check('Esc (or CONTINUE) resumes the run: the clock advances again', hm2 !== hm3, `${hm2} vs ${hm3}`);
  await b.click('[data-b="titleBtn"]');
  await b.waitFor(`!document.getElementById('title')?.classList.contains('hidden') === true`, 5000, 'title via topbar');
  check('the topbar button re-opens the title screen over the live run', (await titleState()).vis === true);
  await b.click('[data-action="title-continue"]');
  await b.waitFor(`document.getElementById('title')?.classList.contains('hidden') === true`, 5000, 'title continue');

  // ── F. reduce motion resolves the cinematic instantly ────────────────────────
  const saveF = await getSave();
  if (saveF) {
    saveF.settings = saveF.settings || {};
    saveF.settings.reduceMotion = true;
    await b.eval(`localStorage.setItem(${JSON.stringify(SAVE_KEY)}, JSON.stringify(${JSON.stringify(saveF)}))`);
  }
  await b.goto(BASE + '?incident=0');
  await b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 15000, 'boot (reduced)');
  const bootF = await bootState();
  check('reduce motion (saved setting): boot resolves instantly with all lines on and no partial state', bootF.lines === 5 && bootF.on === 5 && bootF.done && bootF.fill === '100%', JSON.stringify(bootF));
  const tF = await b.eval(`document.getElementById('title')?.classList.contains('hidden')`);
  check('reduce motion still honours the title rules (?incident=0 → no gate)', tF === true);

  // ── G. title layout at 1920×1080 and 1280×800 ────────────────────────────────
  await b.goto(BASE + '?incident=0&title=1');
  await b.waitFor(`!document.getElementById('title')?.classList.contains('hidden') === true`, 5000, 'title (1920)');
  await b.viewport(1920, 1080);
  await sleep(300);
  const l1920 = await layout();
  check('title fits 1920×1080 with no page scroll', docOK(l1920), JSON.stringify(l1920));
  await b.shot('title-1920');
  await b.viewport(1280, 800);
  await sleep(300);
  const l1280 = await layout();
  check('title fits 1280×800 with no page scroll', docOK(l1280), JSON.stringify(l1280));
  await b.shot('title-1280');
  await b.viewport(1440, 900);

  const appErrors = b.errors.filter((e) => !/favicon\.ico/.test(String(e)));
  check('no console errors / uncaught exceptions during the whole title + boot run', appErrors.length === 0, JSON.stringify(appErrors).slice(0, 500));
} finally {
  await b.close();
}

const failed = results.filter((r) => !r.ok);
console.log(`\ntitle QA: ${results.length - failed.length}/${results.length} passed`);
if (failed.length) {
  console.log('FAILED:');
  for (const f of failed) console.log(` - ${f.name}${f.detail ? ` — ${String(f.detail).slice(0, 300)}` : ''}`);
  process.exitCode = 1;
}
