// scripts/qa/run-return.mjs — S60 browser QA: return hook (title welcome-back card, one daily goal,
// one-line end-of-session summary).
// Covers: fresh gate hides the welcome card; the LIFE tab shows one daily goal row (label, text,
// done badge consistent with the live state); after a short play the title gate shows the
// welcome-back card (day, yesterday weather, tonight visitors, today's goal, one-line session
// summary); language switch re-renders the card in EN; a day-37 save shows "Day 37 of 90 / yesterday
// HEAVY_RAIN"; opening the title does not write the save; layout fits 1440×900, 1280×800, 1920×1080;
// screenshots .qa/s60-*.png; no console errors; SAVE_VERSION 1.
// Self-contained: dev server (QA_PORT 5205) + Edge/CDP (9405).
import { spawn } from 'node:child_process';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, sleep } from './cdp.mjs';
import { setLang, t, tIn } from '../../src/i18n.js';
import { GOAL_IDS, GOAL_TARGETS } from '../../src/returnHook.js';

const ROOT = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const PORT = Number(process.env.QA_PORT || 5205);
const CDP_PORT = Number(process.env.QA_CDP_PORT || 9405);
const BASE = `http://127.0.0.1:${PORT}/`;
const SAVE_KEY = 'sovereign-origin-os.save.v1';
const results = [];
function check(name, cond, detail = '') {
  results.push({ name, ok: !!cond, detail });
  const text = detail ? JSON.stringify(detail).replace(/\s+/g, ' ') : '';
  console.log(`${cond ? 'ok  ' : 'FAIL'} ${name}${text ? ` — ${text.slice(0, 360)}` : ''}`);
}

setLang('th');
const goalTextsTH = Object.fromEntries(GOAL_IDS.map((id) => [id, tIn('th', `goal.${id}`, { target: GOAL_TARGETS[id] })]));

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

  b = await launch({ port: CDP_PORT, profile: 'profile-return' });
  try {
    await b.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
  } catch {
    /* ignore */
  }

  const wipe = async () => {
    await b.goto(BASE + 'manifest.webmanifest');
    await b.eval(`(() => { try { localStorage.clear(); sessionStorage.clear(); } catch {} return true; })()`);
  };
  const waitBoot = async (label) => {
    await b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 20000, 'boot ' + label);
    await sleep(250);
  };
  const layout = () => b.eval(`(() => { const de = document.documentElement; return { sw: de.scrollWidth, sh: de.scrollHeight, cw: de.clientWidth, ch: de.clientHeight }; })()`);
  const docOK = (l) => l.sw <= l.cw + 1 && l.sh <= l.ch + 1;

  const snap = () =>
    b.eval(`(() => {
      const saveRaw = localStorage.getItem(${JSON.stringify(SAVE_KEY)});
      let save = null; try { save = JSON.parse(saveRaw); } catch {}
      const title = document.getElementById('title');
      const w = title ? title.querySelector('[data-b="titleWelcome"]') : null;
      const wq = (n) => (w ? w.querySelector('[data-b="' + n + '"]') : null);
      const wt = (n) => { const e = wq(n); return e && !e.classList.contains('hidden') ? (e.textContent || '').trim() : null; };
      const g = document.querySelector('[data-b="dailyGoal"]');
      const gt = (n) => { const e = g ? g.querySelector('[data-b="' + n + '"]') : null; return e && !e.classList.contains('hidden') ? (e.textContent || '').trim() : null; };
      return {
        saveRaw,
        save: save ? { clockMin: save.clockMin, worldSeed: save.meta && save.meta.worldSeed, saveVersion: save.meta && save.meta.saveVersion } : null,
        hm: (document.querySelector('[data-b="hm"]') || {}).textContent || '',
        lang: document.documentElement.lang,
        title: title ? { vis: !title.classList.contains('hidden') } : null,
        welcome: w ? {
          hidden: w.classList.contains('hidden'),
          day: w.dataset.day || null,
          kicker: wt('welcomeKicker'),
          title: wt('welcomeTitle'),
          weather: wt('welcomeWeather'),
          guest: wt('welcomeGuest'),
          goal: wt('welcomeGoal'),
          session: wt('welcomeSession'),
        } : null,
        goal: g ? {
          hidden: g.classList.contains('hidden'),
          id: g.dataset.goal || null,
          done: g.classList.contains('is-done'),
          label: gt('goalLabel'),
          text: gt('goalText'),
          badge: gt('goalDone'),
        } : null,
        state: (() => {
          const st = window.OUTPOST_DEBUG && typeof window.OUTPOST_DEBUG.state === 'function' ? window.OUTPOST_DEBUG.state() : null;
          if (!st) return null;
          return {
            stress: st.operator && st.operator.stress,
            sleepDebtH: st.operator && st.operator.sleepDebtH,
            soc: st.energy && st.energy.battery && st.energy.battery.soc,
            tankL: st.farm && st.farm.water && st.farm.water.tankL,
            capL: st.farm && st.farm.water && st.farm.water.capacityL,
            dry: st.food && st.food.kcalDry,
            fresh: st.food && st.food.kcalFresh,
            spoil: st.food && st.food.spoilageRate,
            burn: st.food && st.food.dailyBurnKcal,
          };
        })(),
      };
    })()`);

  // "done" expectation for a goal id from the page state (mirrors src/returnHook.js thresholds).
  const expectDone = (id, st) => {
    if (!st) return null;
    if (id === 'battery') return Math.round(st.soc) >= GOAL_TARGETS.battery;
    if (id === 'water') return Math.round((st.tankL / st.capL) * 100) >= GOAL_TARGETS.water;
    if (id === 'stress') return Math.round(st.stress) <= GOAL_TARGETS.stress;
    if (id === 'rested') return Math.round(st.sleepDebtH * 10) / 10 < GOAL_TARGETS.rested;
    if (id === 'food') return Math.floor((st.dry + st.fresh * (1 - st.spoil)) / st.burn) >= GOAL_TARGETS.food;
    return null;
  };

  // ── A. fresh gate: welcome card hidden ─────────────────────────────────────
  await b.viewport(1440, 900);
  await wipe();
  await b.goto(BASE + '?tutorial=0');
  await waitBoot('fresh');
  await b.waitFor(`document.getElementById('title')?.classList.contains('hidden') === false`, 6000, 'fresh title');
  const a = await snap();
  check(
    'fresh run: the title gate opens with the welcome-back card hidden (nothing to come back to) and no day attribute',
    a.title && a.title.vis && a.welcome && a.welcome.hidden === true && a.welcome.day === null,
    a.welcome
  );

  // ── B. start a run: LIFE tab shows one daily goal row consistent with the live state ──
  await b.click('[data-action="title-start"]');
  await b.waitFor(`!document.querySelector('[data-b="titleSetup"]')?.classList.contains('hidden')`, 5000, 'setup');
  await b.click('[data-action="title-setup-start"]');
  await b.waitFor(`(() => { const p = document.getElementById('prologue'); return !!p && !p.classList.contains('hidden'); })()`, 8000, 'prologue shown');
  await b.click('[data-b="prologueSkip"]');
  await b.waitFor(`document.getElementById('prologue')?.classList.contains('hidden') === true`, 5000, 'prologue skipped');
  await b.waitFor(`document.getElementById('title')?.classList.contains('hidden') === true`, 5000, 'title hidden');
  await sleep(300);
  await b.click('[data-action="set-tab"][data-tab="life"]');
  await sleep(350);
  const g1 = await snap();
  const gDone = expectDone(g1.goal && g1.goal.id, g1.state);
  check(
    'LIFE tab: one daily-goal row shows the TH label, one of the five goal texts with its target, and its done badge/class matches the live state',
    g1.goal && g1.goal.hidden === false && g1.goal.label === 'เป้าหมายวันนี้' && GOAL_IDS.includes(g1.goal.id) && g1.goal.text === goalTextsTH[g1.goal.id] && g1.goal.done === gDone && (g1.goal.done ? g1.goal.badge === 'สำเร็จแล้ว' : g1.goal.badge === null),
    { goal: g1.goal, state: g1.state, expectDone: gDone }
  );

  // ── C. play a few game minutes, open the title → welcome-back card + session line ──
  const hmBefore = g1.hm;
  for (let i = 0; i < 30 && (await snap()).hm === hmBefore; i++) await sleep(150);
  const played = await snap();
  const saveBeforeTitle = played.saveRaw;
  await b.click('[data-b="titleBtn"]');
  await b.waitFor(`document.getElementById('title')?.classList.contains('hidden') === false`, 5000, 'title from topbar');
  await sleep(250);
  const c1 = await snap();
  check(
    'after a short play the title gate shows the welcome-back card: TH kicker "ยินดีต้อนรับกลับ", "วันที่ 1 จาก 90", day-one weather line, tonight guest line and today\'s goal line',
    c1.welcome && c1.welcome.hidden === false && c1.welcome.kicker === 'ยินดีต้อนรับกลับ' && c1.welcome.title === 'วันที่ 1 จาก 90' && c1.welcome.weather === 'ยังไม่มีเมื่อวาน — วันนี้วันแรก' && typeof c1.welcome.guest === 'string' && /^คืนนี้: /.test(c1.welcome.guest) && typeof c1.welcome.goal === 'string' && c1.welcome.goal.startsWith('วันนี้: ') && c1.welcome.goal.includes(goalTextsTH[c1.goal && c1.goal.id || g1.goal.id].replace(/[.*+?^${}()|[\]\\]/g, '\\$&').slice(0, 8)),
    c1.welcome
  );
  check(
    'the session summary is one TH line: "เซสชันนี้: ..." with the elapsed minutes and any deltas (no newline)',
    typeof c1.welcome.session === 'string' && /^เซสชันนี้: /.test(c1.welcome.session) && !c1.welcome.session.includes('\n') && /เวลาเดิน \d+ (นาที|ชม\.)/.test(c1.welcome.session),
    c1.welcome.session
  );
  check('opening the title does not write or change the save (pause only)', c1.saveRaw === saveBeforeTitle && c1.save && c1.save.saveVersion === 1, { same: c1.saveRaw === saveBeforeTitle, v: c1.save && c1.save.saveVersion });
  check('welcome card fits 1440×900 with no page scroll', docOK(await layout()), await layout());
  await b.shot('s60-title-welcome');

  // ── D. language switch re-renders the welcome card (EN) ─────────────────────
  await b.click('[data-action="title-settings"]');
  await b.click('[data-b="titlePanel"] [data-action="set-lang"][data-lang="en"]');
  await sleep(300);
  const d1 = await snap();
  check(
    'switching the title language to EN re-renders the welcome card: "WELCOME BACK", "Day 1 of 90", "No yesterday yet — day one", "Tonight: ...", "Today: ..." and "This session: ..."',
    d1.lang === 'en' && d1.welcome && d1.welcome.hidden === false && d1.welcome.kicker === 'WELCOME BACK' && d1.welcome.title === 'Day 1 of 90' && d1.welcome.weather === 'No yesterday yet — day one' && /^Tonight: /.test(d1.welcome.guest || '') && /^Today: /.test(d1.welcome.goal || '') && /^This session: /.test(d1.welcome.session || ''),
    d1.welcome
  );
  await b.click('[data-b="titlePanel"] [data-action="set-lang"][data-lang="th"]');
  await sleep(200);

  // ── E. a day-37 save with yesterday HEAVY_RAIN → welcome card shows day 37, ฝนหนัก ──
  // Leave the app first (so no unload autosave can overwrite the staged save), edit localStorage on
  // a same-origin static page, then boot straight into the title gate.
  await b.goto(BASE + 'manifest.webmanifest');
  const day37 = await b.eval(`(() => {
    const s = JSON.parse(localStorage.getItem(${JSON.stringify(SAVE_KEY)}) || 'null');
    if (!s) return false;
    s.clockMin = 36 * 1440 + 8 * 60 + 20; // day 37, 08:20
    s.settings = s.settings || {}; s.settings.speed = 0; // paused so the card does not drift
    s.weather = s.weather || { days: [] };
    s.weather.days = (s.weather.days || []).filter((d) => d.day !== 36);
    s.weather.days.push({ day: 36, main: 'HEAVY_RAIN', blocks: ['HEAVY_RAIN', 'HEAVY_RAIN', 'HEAVY_RAIN', 'HEAVY_RAIN'], baseTempC: 27, season: 'early_dry' });
    localStorage.setItem(${JSON.stringify(SAVE_KEY)}, JSON.stringify(s));
    return true;
  })()`);
  check('QA can stage a day-37 save (previous day HEAVY_RAIN) in localStorage', day37 === true);
  await b.goto(BASE + '?incident=0&title=1&tutorial=0');
  await waitBoot('day37');
  await b.waitFor(`document.getElementById('title')?.classList.contains('hidden') === false`, 6000, 'day37 title');
  await sleep(300);
  const e1 = await snap();
  check(
    'day 37 save: welcome card shows "วันที่ 37 จาก 90", "เมื่อวาน: ฝนหนัก", a tonight line and a today goal line',
    e1.welcome && e1.welcome.hidden === false && e1.welcome.title === 'วันที่ 37 จาก 90' && e1.welcome.weather === 'เมื่อวาน: ฝนหนัก' && /^คืนนี้: /.test(e1.welcome.guest || '') && /^วันนี้: /.test(e1.welcome.goal || ''),
    e1.welcome
  );
  await b.shot('s60-title-welcome-day37');
  const l1440 = await layout();
  check('day-37 welcome card fits 1440×900 with no page scroll', docOK(l1440), l1440);
  await b.viewport(1280, 800);
  await sleep(300);
  const l1280 = await layout();
  check('day-37 welcome card fits 1280×800 with no page scroll', docOK(l1280), l1280);
  await b.viewport(1920, 1080);
  await sleep(300);
  const l1920 = await layout();
  check('day-37 welcome card fits 1920×1080 with no page scroll', docOK(l1920), l1920);
  await b.viewport(1440, 900);

  // Continue the day-37 run: the LIFE daily goal follows the new day (rotation moves on) and is consistent.
  await b.click('[data-action="title-continue"]');
  await b.waitFor(`document.getElementById('title')?.classList.contains('hidden') === true`, 5000, 'day37 continue');
  await sleep(300);
  const e2 = await snap();
  const eDone = expectDone(e2.goal && e2.goal.id, e2.state);
  check(
    'day-37 LIFE goal row is visible and consistent with the live state (goal id from the day-37 state, done badge matches)',
    e2.goal && e2.goal.hidden === false && GOAL_IDS.includes(e2.goal.id) && e2.goal.text === goalTextsTH[e2.goal.id] && e2.goal.done === eDone,
    { goal: e2.goal, expectDone: eDone }
  );

  const appErrors = b.errors.filter((e) => !/favicon\.ico/.test(String(e)));
  check('no console errors / uncaught exceptions during the whole return-hook run', appErrors.length === 0, JSON.stringify(appErrors).slice(0, 500));
} finally {
  await b.close();
  try {
    server.kill();
  } catch {
    /* ignore */
  }
}

const failed = results.filter((r) => !r.ok);
console.log(`\nS60 return-hook QA: ${results.length - failed.length}/${results.length} passed`);
if (failed.length) {
  console.log('FAILED:');
  for (const f of failed) console.log(` - ${f.name}${f.detail ? ` — ${String(JSON.stringify(f.detail)).slice(0, 300)}` : ''}`);
  process.exitCode = 1;
}
