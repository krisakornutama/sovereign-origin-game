// scripts/qa/run-s37.mjs — S37–S39 browser QA (1440×900, real app).
//   S37: fresh title gate never writes the save; reload keeps the title; prologue reopens after reload
//        while it is unread; tutorial stays basic; real start saves; toast stack caps at 2, groups repeats (×N),
//        sits in the bottom-bar lane and covers no card or button (S41).
//   S38: INCIDENT ZERO COMMAND guide shows 0/5 → one click enables all 5 layers and saves them;
//        "go" opens WAR-ROOM/cyber; FAILED backup explains reason + next backup; drill blocked toast.
//   S39: RULE EDITOR closes with Esc and close button; audio hint toast once per profile; FARM water legend +
//        feed-bought toast; STUDY cooldown copy in Thai.
// Usage: npm run dev (or QA_URL), then `npm run qa:s37`. Screenshots → .qa/s37-*.png.
import { launch, sleep } from './cdp.mjs';

const ROOT = process.env.QA_URL || 'http://localhost:5173/';
const SAVE = 'sovereign-origin-os.save.v1';
const results = [];
function check(name, cond, detail = '') {
  results.push({ name, ok: !!cond });
  console.log(`${cond ? 'ok  ' : 'FAIL'} ${name}${detail ? ` — ${String(detail).replace(/\s+/g, ' ').slice(0, 300)}` : ''}`);
}

const b = await launch({ port: 9391, profile: 'profile-s37' });
const out = {};
try {
  await b.viewport(1440, 900);
  const boot = () => b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 15000, 'boot');
  const save = () => b.eval(`(() => { try { return JSON.parse(localStorage.getItem(${JSON.stringify(SAVE)}) || 'null'); } catch { return null; } })()`);
  const toasts = () => b.eval(`[...document.querySelectorAll('#toast-root .toast')].map(e => ({ t: (e.querySelector('.toast-text') || e).textContent, c: (e.querySelector('.toast-count') || {}).textContent || '' }))`);
  const hidden = (sel) => b.eval(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); return !el || el.hidden || el.classList.contains('hidden'); })()`);
  const inject = async (mut) => {
    const n = mut(JSON.parse(JSON.stringify(await save())));
    await b.goto(ROOT + 'manifest.webmanifest');
    await b.eval(`localStorage.setItem(${JSON.stringify(SAVE)}, ${JSON.stringify(JSON.stringify(n))})`);
    await b.goto(ROOT + '?prologue=0&tutorial=0');
    await boot();
    await sleep(600);
  };

  // ── S37 title guard + prologue/tutorial ──
  await b.goto(ROOT + 'manifest.webmanifest');
  await b.eval('localStorage.clear()');
  await b.goto(ROOT);
  await boot();
  await sleep(1200);
  check('S37 fresh title gate: no save is written before a real run starts', (await save()) === null);
  await b.goto(ROOT + 'manifest.webmanifest');
  await b.goto(ROOT);
  await boot();
  check('S37 reload on the title gate stays on the title', (await hidden('#title')) === false);
  await b.click('[data-action="title-start"]');
  await sleep(250);
  await b.click('[data-action="title-setup-start"]');
  await sleep(800);
  check('S37 start opens the prologue', (await hidden('#prologue')) === false);
  await b.goto(ROOT + 'manifest.webmanifest');
  await b.goto(ROOT);
  await boot();
  await sleep(500);
  check('S37 reload during the prologue reopens the prologue (not skipped)', (await hidden('#prologue')) === false);
  await b.eval(`(() => { const btn = document.querySelector('#prologue [data-action="prologue-skip"]'); if (btn) btn.click(); })()`);
  await sleep(700);
  check('S37 tutorial stays basic after the prologue', (await save()).tutorial.mode === 'basic');

  // ── S39 audio hint once per profile ──
  await b.goto(ROOT + 'manifest.webmanifest');
  await b.eval('localStorage.clear()');
  await b.goto(ROOT + '?tutorial=0&prologue=0');
  await boot();
  await b.eval(`window.__seenHint = 0; window.__hintObs = new MutationObserver((ms) => { for (const m of ms) for (const n of m.addedNodes) if (n.nodeType === 1 && (n.textContent || '').includes('เปิดเสียงแล้ว')) window.__seenHint++; }); window.__hintObs.observe(document.getElementById('toast-root'), { childList: true });`);
  check('S39 fresh profile starts without the audio-hint flag', (await b.eval("localStorage.getItem('sovereign-origin-os.audio-hint.v1')")) === null);
  await b.click('[data-action="title-start"]');
  await sleep(250);
  await b.click('[data-action="title-setup-start"]');
  await sleep(1400);
  out.hint1 = await b.eval('window.__seenHint');
  check('S39 audio hint toast fires once on first unlock in a fresh profile', out.hint1 === 1, JSON.stringify(out.hint1));
  check('S39 audio hint flag persisted', (await b.eval("localStorage.getItem('sovereign-origin-os.audio-hint.v1')")) === '1');
  await b.click('[data-action="set-speed"][data-speed="0"]');
  await sleep(350);
  await b.goto(ROOT + 'manifest.webmanifest');
  await b.goto(ROOT + '?prologue=0&tutorial=0');
  await boot();
  await sleep(300);
  await b.eval(`window.__seenHint = 0; window.__hintObs = new MutationObserver((ms) => { for (const m of ms) for (const n of m.addedNodes) if (n.nodeType === 1 && (n.textContent || '').includes('เปิดเสียงแล้ว')) window.__seenHint++; }); window.__hintObs.observe(document.getElementById('toast-root'), { childList: true });`);
  await b.click('[data-action="set-speed"][data-speed="0"]');
  await sleep(1500);
  out.hint2 = await b.eval('window.__seenHint');
  check('S39 audio hint toast does not repeat after reload', out.hint2 === 0, JSON.stringify(out.hint2));
  await sleep(150);

  // ── S37 toast stack ──
  await b.eval(`(() => { const d = window.OUTPOST_DEBUG; for (let i = 0; i < 3; i++) d.events([{ type: 'toast', code: 'feed_full', params: {}, tone: 'info' }]); d.events([{ type: 'toast', code: 'no_food_to_trade', params: {}, tone: 'warn' }]); })()`);
  await sleep(250);
  const ts = await toasts();
  check('S37 toast stack: max 2 visible', ts.length === 2, JSON.stringify(ts));
  check('S37 toast stack: repeated toast merges with ×N counter', ts[0] && ts[0].c === '×3', JSON.stringify(ts));
  out.geo = await b.eval(`(() => { const root = document.getElementById('toast-root'); const r = root.getBoundingClientRect(); const bb = document.getElementById('bottombar').getBoundingClientRect(); const els = [...document.querySelectorAll('.tab.is-active .card, .tab.is-active .btn, .tab.is-active button')]; const hit = els.filter((el) => { const c = el.getBoundingClientRect(); return c.width > 0 && c.height > 0 && c.top < r.bottom && c.bottom > r.top && c.left < r.right && c.right > r.left; }).length; const ts = [...root.querySelectorAll('.toast')].map((el) => { const c = el.getBoundingClientRect(); return { h: Math.round(c.height), top: Math.round(c.top), bottom: Math.round(c.bottom) }; }); return { left: Math.round(r.left), right: Math.round(r.right), top: Math.round(r.top), bottom: Math.round(r.bottom), bbTop: Math.round(bb.top), vh: innerHeight, hit, ts }; })()`);
  check('S41 toast lane sits inside the bottom bar and covers no card or button', out.geo.top >= out.geo.bbTop && out.geo.bottom <= out.geo.vh && out.geo.hit === 0 && out.geo.ts.length > 0 && out.geo.ts.every((t) => t.top >= out.geo.bbTop && t.bottom <= out.geo.vh), JSON.stringify(out.geo));

  // ── S38 INCIDENT ZERO guide + enable all ──
  check('S38 incident guide banner is visible on COMMAND', (await hidden('[data-b="incidentGuide"]')) === false && (await hidden('#title')));
  out.guide0 = await b.eval(`document.querySelector('[data-b="incidentGuideText"]').textContent`);
  check('S38 incident guide shows defense count 0/5 before enabling', out.guide0.includes('0/5'), out.guide0);
  await b.click('[data-b="incidentGuideFix"]');
  await sleep(500);
  const sd = await save();
  check('S38 enable-all turns on all 5 defenses and saves them', ['waf', 'canonical', 'param', 'rateLimit', 'hmac'].every((k) => sd.cyber.defenses[k] === true), JSON.stringify(sd.cyber.defenses));
  out.guide5 = await b.eval(`document.querySelector('[data-b="incidentGuideText"]').textContent`);
  check('S38 incident guide shows 5/5 and disables the button', out.guide5.includes('5/5') && (await b.eval(`document.querySelector('[data-b="incidentGuideFix"]').disabled`)), out.guide5);
  await b.click('[data-b="incidentGuideGo"]');
  await sleep(700);
  out.go = await b.eval(`({ tab: document.querySelector('#stage .tab.is-active')?.dataset.tab, cyber: !document.querySelector('[data-b="cyberView"]').classList.contains('hidden'), allBtn: (document.querySelector('[data-b="enableAllBtn"]') || {}).textContent || '' })`);
  check('S38 guide "go" opens WAR-ROOM cyber view and the posture button shows all on', out.go.tab === 'warroom' && out.go.cyber && out.go.allBtn.includes('ครบแล้ว'), JSON.stringify(out.go));

  // ── S38/S39 backup, study, farm, rule editor ──
  await inject((s) => {
    s.clockMin = 4 * 1440 + 12 * 60;
    s.settings.speed = 0;
    s.operator.studyCooldownUntil = 4 * 1440 + 13 * 60;
    s.food.kcalDry = 50000;
    s.farm.water.tankL = 400;
    s.farm.livestock.feedKg = 2;
    for (const p of s.farm.plots) if (p.status === 'growing') p.moisture = 79;
    s.ops.lastBackup = { day: 4, clock: 4 * 1440 + 180, status: 'FAILED', reason: 'blackout' };
    return s;
  });
  await b.click('[data-action="set-tab"][data-tab="farm"]');
  await sleep(700);
  out.legend = await b.eval(`(document.querySelector('[data-b="waterLegend"]') || {}).textContent || ''`);
  check('S39 FARM explains disabled water buttons with a visible legend', out.legend.includes('80%') && out.legend.includes('6 L'), out.legend);
  await b.click('[data-action="buy-feed"]');
  await sleep(500);
  out.feedToast = (await toasts()).map((x) => x.t);
  check('S39 buying chicken feed shows feedback toast and increases feed', out.feedToast.some((x) => x.includes('อาหารไก่ +10 kg')) && (await save()).farm.livestock.feedKg === 12, out.feedToast.join(' | '));
  await b.click('[data-action="set-tab"][data-tab="life"]');
  await sleep(700);
  out.bhint = await b.eval(`(document.querySelector('[data-b="backupHint"]') || {}).textContent || ''`);
  out.dhint = await b.eval(`(document.querySelector('[data-b="drillHint"]') || {}).textContent || ''`);
  out.study = await b.eval(`(document.querySelector('[data-b="studyBtnLabel"]') || {}).textContent || ''`);
  check('S38 FAILED backup explains the reason (blackout) and the next backup day', out.bhint.includes('ไฟดับ') && out.bhint.includes('สำรองถัดไป Day 6 03:00'), out.bhint);
  check('S38 drill hint explains it needs an OK backup', out.dhint.includes('สถานะ OK'), out.dhint);
  check('S39 STUDY cooldown copy is Thai (รออีก … นาที)', out.study.includes('รออีก') && out.study.includes('นาที'), out.study);
  await b.click('[data-b="drillBtn"]');
  await sleep(450);
  out.drillToast = (await toasts()).map((x) => x.t);
  check('S38 blocked restore drill shows the reason toast', out.drillToast.some((x) => x.includes('ทดสอบกู้คืนไม่ได้') && x.includes('Day 6')), out.drillToast.join(' | '));
  await b.click('[data-action="set-tab"][data-tab="energy"]');
  await sleep(650);
  await b.click('#tab-energy [data-action="toggle-rule-editor"]');
  await sleep(350);
  check('S39 RULE EDITOR opens from ENERGY', (await hidden('[data-b="ruleEditor"]')) === false);
  await b.key('Escape', 'Escape');
  await sleep(350);
  check('S39 RULE EDITOR closes with Esc', (await hidden('[data-b="ruleEditor"]')) === true);
  await b.click('#tab-energy [data-action="toggle-rule-editor"]');
  await sleep(350);
  await b.click('#tab-energy [data-action="close-rule-editor"]');
  await sleep(350);
  check('S39 RULE EDITOR closes with the close button', (await hidden('[data-b="ruleEditor"]')) === true);

  const appErrors = b.errors.filter((e) => !/favicon\.ico/.test(String(e)));
  check('no app console errors during the S37–S39 QA run', appErrors.length === 0, JSON.stringify(appErrors.slice(0, 4)).slice(0, 400));
  console.log(`\nS37–S39 QA: ${results.filter((r) => r.ok).length}/${results.length} passed`);
  if (results.some((r) => !r.ok)) process.exitCode = 1;
} catch (err) {
  console.error('QA S37 crashed:', err && err.stack ? err.stack : err);
  try { console.error('errors:', JSON.stringify(b.errors.slice(0, 8))); } catch { /* ignore */ }
  process.exitCode = 1;
} finally {
  await b.close();
}
