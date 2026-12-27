// scripts/qa/run-s1.mjs — Sprint S1 browser QA: random seed, settings persistence, achievements
// (retro + live + persistence across New Game), platform bridge, EN rendering of LIFE & OPS.
import { loadSeed } from '../../src/seed.js';
import { createInitialState } from '../../src/state.js';
import { launch, sleep } from './cdp.mjs';

const URL = (process.env.QA_URL || 'http://localhost:5173/') + '?incident=0';
const SAVE_KEY = 'sovereign-origin-os.save.v1';
const ACH_KEY = 'sovereign-origin-os.achievements.v1';
const seed = await loadSeed();

const results = [];
function check(name, cond, detail = '') {
  results.push({ name, ok: !!cond, detail });
  console.log(`${cond ? 'ok  ' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`);
}

function makeSave(mut = () => {}) {
  const state = createInitialState(seed);
  mut(state);
  return state;
}

const b = await launch({ port: 9335, profile: 'profile-s1' });
try {
  await b.viewport(1440, 900);
  await b.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
  await b.goto(URL);
  await b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 15000, 'boot');
  await b.eval(`localStorage.removeItem(${JSON.stringify(SAVE_KEY)}); localStorage.removeItem(${JSON.stringify(ACH_KEY)});`);
  await b.reload();
  await b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 15000, 'boot fresh');
  await b.click('[data-action="set-speed"][data-speed="0"]');
  await b.click('[data-action="set-tab"][data-tab="life"]');
  await sleep(400);

  // ── A. fresh boot: random seed, settings defaults, achievements empty ──
  const fresh = await b.eval(`(() => ({
    seed: document.querySelector('[data-b="setSeed"]')?.textContent,
    vol: document.querySelector('[data-b="setVolVal"]')?.textContent,
    volInput: document.querySelector('[data-input="volume"]')?.value,
    motion: document.querySelector('[data-b="setMotionBtn"]')?.textContent,
    pressed: document.querySelector('[data-b="setMotionBtn"]')?.getAttribute('aria-pressed'),
    rm: document.documentElement.dataset.reduceMotion,
    ach: document.querySelector('[data-b="achSub"]')?.textContent,
    achItems: document.querySelectorAll('.ach-item').length,
    unlocked: document.querySelectorAll('.ach-item.is-unlocked').length,
  }))()`);
  console.log('FRESH', JSON.stringify(fresh));
  check('fresh run seed is a random 0x hex (not default)', /^0x[0-9A-F]{8}$/.test(fresh.seed) && fresh.seed !== '0x0050C0A1', fresh.seed);
  check('fresh volume 70%', fresh.vol === '70%' && fresh.volInput === '70');
  check('fresh reduce motion OFF', fresh.motion === 'OFF' && fresh.pressed === 'false' && fresh.rm === 'off');
  check('fresh achievements 0/20 (20 items)', fresh.ach === '0/20 UNLOCKED' && fresh.achItems === 20 && fresh.unlocked === 0, fresh.ach);
  const seed0 = fresh.seed;

  // ── B. settings: volume slider + reduce motion, persist across reload ──
  const motionBefore = await b.eval(`(() => ({ dur: getComputedStyle(document.querySelector('.tab.is-active')).animationDuration }))()`);
  await b.eval(`(() => { const el = document.querySelector('[data-input="volume"]'); el.value = '45'; el.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  await sleep(250);
  await b.click('[data-b="setMotionBtn"]');
  await sleep(300);
  const changed = await b.eval(`(() => ({ vol: document.querySelector('[data-b="setVolVal"]')?.textContent, motion: document.querySelector('[data-b="setMotionBtn"]')?.textContent, pressed: document.querySelector('[data-b="setMotionBtn"]')?.getAttribute('aria-pressed'), rm: document.documentElement.dataset.reduceMotion, dur: getComputedStyle(document.querySelector('.tab.is-active')).animationDuration, saved: JSON.parse(localStorage.getItem(${JSON.stringify(SAVE_KEY)}) || '{}').settings }))()`);
  console.log('SETTINGS_CHANGED', JSON.stringify({ motionBefore, changed }));
  check('volume slider updates UI + save (0.45)', changed.vol === '45%' && changed.saved && changed.saved.volume === 0.45);
  check('reduce motion ON sets data attr + save', changed.motion === 'ON' && changed.pressed === 'true' && changed.rm === 'on' && changed.saved.reduceMotion === true);
  check('reduce motion CSS shortens transitions', motionBefore.dur !== changed.dur, `${motionBefore.dur} → ${changed.dur}`);

  await b.reload();
  await b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 15000, 'boot reload settings');
  await b.click('[data-action="set-speed"][data-speed="0"]');
  await b.click('[data-action="set-tab"][data-tab="life"]');
  await sleep(350);
  const persisted = await b.eval(`(() => ({ seed: document.querySelector('[data-b="setSeed"]')?.textContent, vol: document.querySelector('[data-b="setVolVal"]')?.textContent, volInput: document.querySelector('[data-input="volume"]')?.value, motion: document.querySelector('[data-b="setMotionBtn"]')?.textContent, rm: document.documentElement.dataset.reduceMotion }))()`);
  console.log('SETTINGS_PERSISTED', JSON.stringify(persisted));
  check('settings + same run seed survive reload', persisted.vol === '45%' && persisted.volInput === '45' && persisted.motion === 'ON' && persisted.rm === 'on' && persisted.seed === seed0, JSON.stringify(persisted));

  // ── C. victory save injection → end modal seed, achievements (retro + live), New Game reroll ──
  const victorySave = makeSave((s) => {
    s.clockMin = seed.constants.victoryDay * 1440 - 1;
    s.food.kcalDry = 5_000_000;
    s.food.kcalFresh = 0;
    s.meta.worldSeed = 0x0badf00d;
    s.stats.harvests = 1; // retro-grant first_harvest silently on boot
    // S53: a real Day-90 save has already evaluated the S42 mid-game milestones on Day 20/40/60.
    // Mark them evaluated so the victory tick does not fire a burst of "milestone missed" keep
    // toasts that would fill the 2-slot toast stack and hide the later custom_rule unlock toast.
    s.milestones = { evaluated: ['day20_routine', 'day40_steady', 'day60_stronghold'], history: [], done: 0, missed: 0 };
    s.settings.volume = 0.45; // keep the player's settings through the injected save
    s.settings.reduceMotion = true;
  });
  const inj = await b.send('Page.addScriptToEvaluateOnNewDocument', {
    source: `try { localStorage.removeItem(${JSON.stringify(ACH_KEY)}); localStorage.setItem(${JSON.stringify(SAVE_KEY)}, ${JSON.stringify(JSON.stringify(victorySave))}); } catch (e) {}`,
  });
  await b.reload();
  await b.waitFor(`document.querySelector('[data-action="new-game"]') !== null`, 15000, 'victory modal');
  await b.click('[data-action="set-tab"][data-tab="life"]');
  await sleep(350);
  const victory = await b.eval(`(() => ({
    modalTitle: document.querySelector('.modal-title')?.textContent,
    stats: [...document.querySelectorAll('.modal-stat')].map(el => el.innerText.replace(/\\s+/g,' ').trim()),
    seed: document.querySelector('[data-b="setSeed"]')?.textContent,
    ach: document.querySelector('[data-b="achSub"]')?.textContent,
    store: JSON.parse(localStorage.getItem(${JSON.stringify(ACH_KEY)}) || '{}').unlocked,
    toasts: [...document.querySelectorAll('#toast-root .toast')].map(el => el.innerText.replace(/\\s+/g,' ').trim()),
  }))()`);
  console.log('VICTORY', JSON.stringify(victory));
  check('victory modal opens from injected end-of-run save', !!victory.modalTitle && victory.stats.length === 7);
  check('end modal shows the run seed', victory.stats.some((s) => s.includes('SEED') && s.includes(victory.seed)), `${victory.stats.join(' | ')}`);
  check('retro-grant first_harvest silently on boot', !!victory.store.first_harvest && !victory.toasts.some((t) => t.includes('เก็บเกี่ยวครั้งแรก')));
  check('live unlock victory + perfect_victory + day milestones on victory tick', ['first_harvest','victory','perfect_victory','day_7','day_30','day_60','blackout_free_30'].every((k) => !!victory.store[k]) && Object.keys(victory.store).length === 7, JSON.stringify(Object.keys(victory.store || {})));
  check('LIFE achievements card reflects unlocks under the modal', victory.ach === '7/20 UNLOCKED', victory.ach);

  // New Game: NEW GAME → confirm → ERASE & RESTART
  await b.click('[data-action="new-game"]');
  await sleep(250);
  check('confirm modal pauses on cancel option', await b.eval(`document.querySelector('[data-action="confirm-new-game"]') !== null`));
  await b.click('[data-action="confirm-new-game"]');
  await sleep(500);
  // S13b: a new run auto-starts the basic tutorial (locked tabs + paused clock) — skip it.
  await b.waitFor(`!document.getElementById('tutorial')?.classList.contains('hidden')`, 5000, 'tutorial auto-start');
  await b.click('[data-action="tutorial-end"]');
  await b.waitFor(`document.getElementById('tutorial')?.classList.contains('hidden') === true`, 5000, 'tutorial skipped');
  await b.click('[data-action="set-tab"][data-tab="life"]');
  await sleep(400);
  const afterNew = await b.eval(`(() => ({
    modalOpen: !!document.querySelector('.modal-backdrop'),
    seed: document.querySelector('[data-b="setSeed"]')?.textContent,
    vol: document.querySelector('[data-b="setVolVal"]')?.textContent,
    motion: document.querySelector('[data-b="setMotionBtn"]')?.textContent,
    rm: document.documentElement.dataset.reduceMotion,
    ach: document.querySelector('[data-b="achSub"]')?.textContent,
    day: document.querySelector('[data-b="day"]')?.textContent,
    speedSaved: JSON.parse(localStorage.getItem(${JSON.stringify(SAVE_KEY)}) || '{}').settings,
    storedSeed: JSON.parse(localStorage.getItem(${JSON.stringify(SAVE_KEY)}) || '{}').meta?.worldSeed,
  }))()`);
  console.log('NEW_GAME', JSON.stringify(afterNew));
  check('New Game closes modal and restores Day 1', !afterNew.modalOpen && /DAY 01/.test(afterNew.day || ''), afterNew.day);
  check('New Game rolls a fresh random seed', /^0x[0-9A-F]{8}$/.test(afterNew.seed) && afterNew.seed !== victory.seed && afterNew.seed !== '0x0050C0A1', `${victory.seed} → ${afterNew.seed}`);
  check('New Game keeps settings (volume 45%, motion ON)', afterNew.vol === '45%' && afterNew.motion === 'ON' && afterNew.rm === 'on' && afterNew.speedSaved.volume === 0.45);
  check('New Game keeps global achievements (7/20)', afterNew.ach === '7/20 UNLOCKED', afterNew.ach);

  // ── D. live unlock through real UI: create a custom rule → custom_rule ──
  await b.click('[data-action="set-tab"][data-tab="energy"]');
  await sleep(300);
  await b.click('[data-action="toggle-rule-editor"]');
  await sleep(250);
  await b.eval(`(() => {
    const set = (f, v) => { const el = document.querySelector('[data-f="' + f + '"]'); if (el) { el.value = v; el.dispatchEvent(new Event('change', { bubbles: true })); } };
    set('name', 'QA S1 rule');
    set('metric1', 'BATT_SOC'); set('op1', '<'); set('val1', '30');
    set('metric2', 'NONE'); set('actionType', 'SHED_LOAD'); set('target', 'LIGHTS');
  })()`);
  // S53: keep-toasts from an earlier tick (milestone / directive offers) last up to 6.5 s and a
  // non-keep toast is dropped while both slots are held, so wait for them to clear like a player
  // would before creating the rule that must show the unlock toast.
  try {
    await b.waitFor(`document.querySelectorAll('#toast-root .toast').length === 0`, 8000, 'toast stack clear');
  } catch { /* still busy: the unlock check below reports the real visible stack */ }
  await b.click('[data-action="create-rule"]');
  await sleep(400);
  await b.click('[data-action="set-tab"][data-tab="life"]');
  await sleep(350);
  const custom = await b.eval(`(() => ({
    toast: [...document.querySelectorAll('#toast-root .toast')].map(el => el.innerText.replace(/\\s+/g,' ').trim()),
    store: JSON.parse(localStorage.getItem(${JSON.stringify(ACH_KEY)}) || '{}').unlocked,
    ach: document.querySelector('[data-b="achSub"]')?.textContent,
    unlockedEls: [...document.querySelectorAll('.ach-item.is-unlocked')].map(el => el.dataset.ach),
  }))()`);
  console.log('CUSTOM_RULE', JSON.stringify(custom));
  check('live unlock: custom rule creation unlocks custom_rule', !!custom.store.custom_rule && custom.ach === '8/20 UNLOCKED', custom.ach);
  check('live unlock toast shown + badge highlighted', custom.toast.some((t) => t.includes('ปลดล็อกความสำเร็จ')) && custom.unlockedEls.includes('custom_rule'), JSON.stringify(custom.toast));
  await b.click('[data-action="set-tab"][data-tab="life"]');
  await sleep(350);
  await b.shot('s1-1440-life-unlocked');

  // ── E. EN rendering of LIFE & OPS ──
  await b.click('[data-action="set-lang"][data-lang="en"]');
  await sleep(450);
  const en = await b.eval(`(() => {
    const act = document.querySelector('.tab.is-active');
    const txt = act.innerText;
    const thai = (txt.match(/[\\u0E00-\\u0E7F]+/g) || []).slice(0, 5);
    const rawKeys = (txt.match(/(?:life\\.|ach\\.)[a-zA-Z0-9_.]+/g) || []).slice(0, 5);
    const clipped = [...act.querySelectorAll('*')].filter(el => { const cs = getComputedStyle(el); if (cs.display === 'none') return false; if (el.closest('.study-log, .ach-list')) return false; return (cs.overflowY === 'hidden' || cs.overflow === 'hidden') && el.scrollHeight > el.clientHeight + 4 && el.clientHeight > 0 && el.textContent.trim().length > 0; }).map(el => (el.className || el.tagName) + ' sh=' + el.scrollHeight + ' ch=' + el.clientHeight).slice(0, 6);
    const overflow = [...act.querySelectorAll('*')].filter(el => { const cs = getComputedStyle(el); if (cs.display === 'none') return false; if (el.closest('.study-log, .ach-list')) return false; return el.scrollWidth > el.clientWidth + 2 && cs.overflowX === 'visible' && el.clientWidth > 0; }).map(el => (el.className || el.tagName) + ' sw=' + el.scrollWidth + ' cw=' + el.clientWidth).slice(0, 6);
    return { thai, rawKeys, clipped, overflow, doc: { sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, vw: innerWidth, vh: innerHeight }, title: document.querySelector('#tab-life .card-title')?.textContent, achTitle: [...document.querySelectorAll('#tab-life .card-title')].map(x => x.textContent).slice(4), sub: document.querySelector('[data-b="achSub"]')?.textContent };
  })()`);
  console.log('EN', JSON.stringify(en));
  check('EN: no Thai or raw keys in LIFE & OPS', en.thai.length === 0 && en.rawKeys.length === 0, JSON.stringify({ thai: en.thai, rawKeys: en.rawKeys }));
  check('EN: new cards localized', en.title === 'OPERATOR WELLBEING' && en.achTitle.join('|') === 'SYSTEM SETTINGS|ACHIEVEMENTS' && en.sub === '8/20 UNLOCKED', JSON.stringify(en.achTitle));
  check('EN: fits 1440x900 with no clipped/overflow', en.doc.sw <= en.doc.vw && en.doc.sh <= en.doc.vh && en.clipped.length === 0 && en.overflow.length === 0, JSON.stringify({ clipped: en.clipped, overflow: en.overflow }));
  await b.shot('s1-1440-life-en');
  await b.click('[data-action="set-lang"][data-lang="th"]');
  await sleep(350);

  // ── F. platform bridge: wrapper injected before boot receives ready + unlock ──
  const bridgeSave = makeSave((s) => { s.stats.drills = 1; });
  const inj2 = await b.send('Page.addScriptToEvaluateOnNewDocument', {
    source: `try {
      localStorage.removeItem(${JSON.stringify(ACH_KEY)});
      localStorage.setItem(${JSON.stringify(SAVE_KEY)}, ${JSON.stringify(JSON.stringify(bridgeSave))});
      window.__platCalls = [];
      window.SovereignPlatform = {
        name: 'steam',
        ready(info) { window.__platCalls.push(['ready', info]); },
        unlockAchievement(id) { window.__platCalls.push(['unlock', id]); return true; },
        setStat(k, v) { window.__platCalls.push(['stat', k, v]); return true; }
      };
    } catch (e) {}`,
  });
  await b.reload();
  await b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 15000, 'boot bridge');
  await sleep(400);
  const plat = await b.eval(`(() => ({ calls: window.__platCalls || [], store: JSON.parse(localStorage.getItem(${JSON.stringify(ACH_KEY)}) || '{}').unlocked }))()`);
  console.log('PLATFORM', JSON.stringify(plat));
  const readyCall = plat.calls.find((c) => c[0] === 'ready');
  check('platform ready(info) called at boot', !!readyCall && readyCall[1].apiVersion === 1 && readyCall[1].saveVersion === 1);
  check('platform unlockAchievement mirrored for retro unlock', plat.calls.some((c) => c[0] === 'unlock' && c[1] === 'drill_verified') && !!plat.store.drill_verified, JSON.stringify(plat.calls));

  await b.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: inj.identifier });
  await b.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: inj2.identifier });
  console.log('errors:', JSON.stringify(b.errors));
  check('no console errors', b.errors.length === 0, JSON.stringify(b.errors.slice(0, 3)));

  const failed = results.filter((r) => !r.ok);
  console.log(`S1 QA: ${results.length - failed.length}/${results.length} passed`);
  if (failed.length) process.exitCode = 1;
} finally {
  await b.close();
}
