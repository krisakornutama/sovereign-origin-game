// scripts/qa/run-s15a.mjs — S15a browser QA: player-feedback fixes driven through the real UI.
// Covers: 05:00 DAYBREAK forecast + NOW chip (TH/EN), REST/MEDITATE/STUDY ghost-bar previews
// (hover + focus), achievement medal/stars + unlock toast + fanfare-safe, AI queue reward lines,
// last-job payoff banner with real XP/results, empty-result rows + quick actions, cancel banner,
// cyber breach explainer (cause layers, dismiss, one-click re-enable, alert feed cause, EN),
// layout at 1440×900 / 1280×800 / 1920×1080, reduce-motion, no console errors.
// Usage: start `npm run dev` (or set QA_URL), then `node scripts/qa/run-s15a.mjs`.
// Screenshots → .qa/s15a-*.png.
import { launch, sleep } from './cdp.mjs';
import { genDayWeather, weatherAt, getForecast } from '../../src/weather.js';
import { wellbeingPreview } from '../../src/simulation.js';
import { fmtHM } from '../../src/util.js';
import { setLang, t, cyberEffectText } from '../../src/i18n.js';

const BASE = (process.env.QA_URL || 'http://localhost:5173/') + '?incident=0';
const SAVE_KEY = 'sovereign-origin-os.save.v1';
const results = [];
function check(name, cond, detail = '') {
  results.push({ name, ok: !!cond, detail });
  const text = detail ? String(detail).replace(/\s+/g, ' ') : '';
  console.log(`${cond ? 'ok  ' : 'FAIL'} ${name}${text ? ` — ${text.slice(0, 260)}` : ''}`);
}
// Localised expectation built from the same dictionary the UI uses (Node-safe i18n).
const L = (lang, key, params) => { setLang(lang); return t(key, params); };
setLang('th');
const clampPct = (v) => `${Math.max(0, Math.min(100, v)).toFixed(0)}%`;
const signed = (n, digits = 0) => {
  const v = digits ? Number(n).toFixed(digits) : Math.round(n);
  return `${Number(v) > 0 ? '+' : ''}${v}`;
};
const layerNames = (lang, ids) => ids.map((id) => L(lang, `cyber.layer.${id}`)).join(' + ');

const b = await launch({ port: 9361, profile: 'profile-s15a' });
try {
  // Headless tabs are unfocused by default, so element.focus() would set activeElement without firing focus events.
  // Focus emulation makes keyboard focus/blur QA behave like a real focused window.
  await b.send('Emulation.setFocusEmulationEnabled', { enabled: true });
  const saveExpr = `(() => { try { return JSON.parse(localStorage.getItem(${JSON.stringify(SAVE_KEY)}) || 'null'); } catch { return null; } })()`;
  const getSave = () => b.eval(saveExpr);
  const txt = (sel) => b.eval(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); return el ? (el.textContent || '').replace(/\\s+/g, ' ').trim() : null; })()`);
  const toastTexts = () => b.eval(`[...document.querySelectorAll('#toast-root .toast')].map((el) => (el.textContent || '').replace(/\\s+/g, ' ').trim())`);

  async function openTab(tab) {
    await b.click(`[data-action="set-tab"][data-tab="${tab}"]`);
    await b.waitFor(`!!document.querySelector('#stage .tab.is-active[data-tab="${tab}"]')`, 5000, `tab ${tab}`);
    await sleep(260);
  }
  async function setLangUi(lang) {
    await b.click(`[data-action="set-lang"][data-lang="${lang}"]`);
    await b.waitFor(`document.documentElement.dataset.lang === ${JSON.stringify(lang)}`, 5000, `lang ${lang}`);
    await sleep(320);
  }
  async function setSpeed(n) {
    await b.click(`[data-action="set-speed"][data-speed="${n}"]`);
    await b.waitFor(`(() => { const s = ${saveExpr}; return !!(s && s.settings && s.settings.speed === ${n}); })()`, 5000, `speed ${n}`);
    await sleep(180);
  }
  async function withSave(mutator) {
    const save = await getSave();
    const next = mutator(JSON.parse(JSON.stringify(save)));
    await b.goto(BASE.replace(/\?.*$/, '') + 'manifest.webmanifest');
    await b.eval(`(() => { try { localStorage.setItem(${JSON.stringify(SAVE_KEY)}, ${JSON.stringify(JSON.stringify(next))}); } catch { return false; } return true; })()`);
    await b.goto(BASE);
    await b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 15000, 'boot reload');
    await sleep(380);
    return next;
  }
  async function openCyber() {
    await openTab('warroom');
    const onCyber = await b.eval(`(() => { const v = document.querySelector('[data-b="cyberView"]'); return !!v && !v.classList.contains('hidden'); })()`);
    if (!onCyber) {
      await b.click('#tab-warroom .war-view-btn[data-view="cyber"]');
      await b.waitFor(`(() => { const v = document.querySelector('[data-b="cyberView"]'); return !!v && !v.classList.contains('hidden'); })()`, 5000, 'cyber view');
      await sleep(280);
    }
  }
  const audit = () => b.eval(`(() => {
    const de = document.documentElement;
    const active = document.querySelector('#stage .tab.is-active');
    const rect = (el) => { const r = el.getBoundingClientRect(); return { l: Math.round(r.left), t: Math.round(r.top), r: Math.round(r.right), b: Math.round(r.bottom) }; };
    const els = [...active.querySelectorAll('*')].filter((el) => {
      const cs = getComputedStyle(el); if (cs.display === 'none' || cs.visibility === 'hidden') return false;
      if (el.closest('.feed-list, .scroll-y, .alert-list, .ai-results, .plot-list, .ids-feed')) return false;
      const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0;
    });
    const label = (el) => (el.tagName.toLowerCase() + (typeof el.className === 'string' && el.className ? '.' + el.className.split(' ').slice(0, 2).join('.') : ''));
    const outViewport = els.filter((el) => { const r = el.getBoundingClientRect(); return r.right > innerWidth + 1 || r.bottom > innerHeight + 1 || r.left < -1 || r.top < -1; }).slice(0, 6).map(label);
    const overflowBad = [...active.querySelectorAll('*')].filter((el) => {
      const cs = getComputedStyle(el); if (cs.display === 'none') return false;
      if (el.closest('.feed-list, .scroll-y, .alert-list, .ai-results, .ids-feed')) return false;
      return el.scrollWidth > el.clientWidth + 2 && cs.overflowX === 'visible' && el.clientWidth > 0 && el.children.length <= 4;
    }).map((el) => el.tagName.toLowerCase() + '.' + (typeof el.className === 'string' ? el.className : ''));
    const clipped = [...active.querySelectorAll('*')].filter((el) => {
      const cs = getComputedStyle(el); if (cs.display === 'none') return false;
      if (el.closest('.feed-list, .scroll-y, .alert-list, .ai-results, .ids-feed')) return false;
      return (cs.overflowY === 'hidden' || cs.overflow === 'hidden') && el.scrollHeight > el.clientHeight + 4 && el.clientHeight > 0 && el.textContent.trim().length > 0;
    }).slice(0, 6).map(label);
    const clippedNew = ['.ai-payoff', '.act-preview', '.breach-explainer', '.ai-results'].map((sel) => {
      const el = active.querySelector(sel);
      if (!el || el.classList.contains('hidden') || getComputedStyle(el).display === 'none') return null;
      return { sel, sw: el.scrollWidth, cw: el.clientWidth, sh: el.scrollHeight, ch: el.clientHeight };
    }).filter(Boolean).filter((x) => x.sw > x.cw + 2 || (x.sel !== '.ai-results' && x.sh > x.ch + 3));
    return {
      tab: active ? active.dataset.tab : null,
      doc: { sw: de.scrollWidth, sh: de.scrollHeight, cw: de.clientWidth, ch: de.clientHeight },
      active: { sw: active.scrollWidth, sh: active.scrollHeight, cw: active.clientWidth, ch: active.clientHeight },
      outViewport, overflowBad, clipped, clippedNew, rect: rect(active),
    };
  })()`);
  const auditOk = (a, tab) => !!a && a.tab === tab && a.doc.sw <= a.doc.cw + 1 && a.doc.sh <= a.doc.ch + 1
    && a.active.sh <= a.active.ch + 4 && a.outViewport.length === 0 && a.overflowBad.length === 0 && a.clipped.length === 0 && a.clippedNew.length === 0;

  // ── A. fresh boot 1440×900, TH, paused ────────────────────────────────────────
  await b.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
  await b.viewport(1440, 900);
  await b.goto(BASE);
  await b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 15000, 'boot');
  await sleep(300);
  await setSpeed(0);
  await b.waitFor(saveExpr + ' !== null', 5000, 'first save');
  const s0 = await getSave();
  check('fresh boot: TH default, paused, 6 tabs present', s0.settings.lang === 'th' && s0.settings.speed === 0 && (await b.eval(`document.querySelectorAll('.rail-btn').length`)) === 6, JSON.stringify({ lang: s0.settings.lang, speed: s0.settings.speed }));

  // ── B. COMMAND forecast at 06:00 (day rows, NOW chip) ────────────────────────
  await openTab('command');
  const dayFc = await b.eval(`(() => {
    const rows = [...document.querySelectorAll('#tab-command .fc-day')];
    return { n: rows.length, daybreak: rows.filter((r) => r.classList.contains('is-daybreak')).length, labels: rows.map((r) => r.querySelector('.fc-daylabel')?.textContent || ''), now: document.querySelector('[data-b="fcNow"]')?.textContent || '', title: document.querySelector('[data-b="fcNow"]')?.title || '' };
  })()`);
  const nowExpected0 = L('th', 'cmd.forecast.now', { weather: L('th', `weather.${s0.weather.current}`), temp: Math.round(s0.weather.tempC) });
  check('06:00 forecast: 3 day columns, no DAYBREAK row, NOW chip reflects live weather + has hint title',
    dayFc.n === 3 && dayFc.daybreak === 0 && dayFc.now === nowExpected0 && dayFc.title === L('th', 'cmd.forecast.nowHint') && dayFc.labels[0].startsWith(L('th', 'cmd.forecast.tomorrow')),
    JSON.stringify(dayFc));

  // ── C. 05:00 on Day 2: DAYBREAK row is TODAY (D2), not skipped ───────────────
  const day2Five = await withSave((s) => {
    s.clockMin = 1440 + 300; // Day 2 05:00 (still weather block 0, calendar day already rolled)
    const ws = s.weather.weatherSeed;
    s.weather.days = [];
    for (let d = 1; d <= 8; d++) s.weather.days.push(genDayWeather(ws, d));
    const w = weatherAt(s, s.clockMin);
    s.weather.current = w.weather; s.weather.tempC = w.tempC; s.weather.main = w.main;
    s.weather.lastBlockKey = `${w.day}:${w.block}`;
    s.forecast = getForecast(s);
    s.settings.speed = 0;
    s.settings.lang = 'th';
    return s;
  });
  const fc0500 = await b.eval(`(() => {
    const rows = [...document.querySelectorAll('#tab-command .fc-day')];
    return {
      clock: document.querySelector('[data-b="day"]')?.textContent + ' ' + document.querySelector('[data-b="hm"]')?.textContent,
      n: rows.length,
      rows: rows.map((r) => ({ cls: r.className, label: r.querySelector('.fc-daylabel')?.textContent || '', name: r.querySelector('.fc-name')?.textContent || '', wx: r.querySelector('.fc-top span:last-child')?.className || '' })),
      now: document.querySelector('[data-b="fcNow"]')?.textContent || '',
    };
  })()`);
  const live2 = weatherAt(day2Five, day2Five.clockMin);
  const dbLabel = `${L('th', 'cmd.forecast.daybreak')} · D2`;
  check('05:00: topbar reads Day 02 05:00 and the forecast shows 3 rows starting with DAYBREAK · D2 (today\'s main weather), state.forecast untouched (starts D3)',
    fc0500.clock === `${L('th', 'top.dayN', { n: '02' })} 05:00` && fc0500.n === 3 && fc0500.rows[0].cls.includes('is-daybreak') && fc0500.rows[0].label === dbLabel && fc0500.rows[0].wx.includes(`wx-${day2Five.weather.days[1].main}`) && day2Five.forecast[0].day === 3,
    JSON.stringify({ clock: fc0500.clock, rows: fc0500.rows, stateForecast0: day2Five.forecast[0] }));
  check('05:00: rows 2–3 are TMRW · D3 and +2D · D4, and the NOW chip shows the live block-0 reading',
    fc0500.rows[1].label === `${L('th', 'cmd.forecast.tomorrow')} · D3` && fc0500.rows[2].label === `${L('th', 'cmd.forecast.inDays', { n: 2 })} · D4`
    && fc0500.now === L('th', 'cmd.forecast.now', { weather: L('th', `weather.${live2.weather}`), temp: Math.round(live2.tempC) }),
    JSON.stringify({ rows: fc0500.rows.map((r) => r.label), now: fc0500.now }));
  await b.shot('s15a-1440-command-0500-th');
  await setLangUi('en');
  await openTab('command');
  const fcEn = await b.eval(`(() => {
    const rows = [...document.querySelectorAll('#tab-command .fc-day')];
    return { labels: rows.map((r) => r.querySelector('.fc-daylabel')?.textContent || ''), now: document.querySelector('[data-b="fcNow"]')?.textContent || '', firstCls: rows[0]?.className || '' };
  })()`);
  check('EN at 05:00: labels read DAYBREAK · D2 / TMRW · D3 / +2D · D4 and the NOW chip is localised',
    fcEn.labels[0] === 'DAYBREAK · D2' && fcEn.labels[1] === 'TMRW · D3' && fcEn.labels[2] === '+2D · D4' && fcEn.firstCls.includes('is-daybreak')
    && fcEn.now === L('en', 'cmd.forecast.now', { weather: L('en', `weather.${live2.weather}`), temp: Math.round(live2.tempC) }),
    JSON.stringify(fcEn));
  await b.shot('s15a-1440-command-0500-en');
  await setLangUi('th');

  // ── D. LIFE & OPS: ghost-bar previews + achievement medals ────────────────────
  await openTab('life');
  const op0 = (await getSave()).operator;
  const pvOf = (action) => wellbeingPreview({ operator: { ...op0 } }, action);
  const readPreview = () => b.eval(`(() => {
    const q = (s) => document.querySelector(s);
    const gh = (n) => { const el = q('[data-b="' + n + '"]'); return el ? { w: el.style.width, cls: el.className } : null; };
    const pv = q('[data-b="actPreview"]');
    const card = pv ? pv.closest('.card').getBoundingClientRect() : null;
    const r = pv ? pv.getBoundingClientRect() : null;
    return {
      hidden: pv ? pv.classList.contains('hidden') : null,
      text: pv ? (pv.textContent || '').replace(/\\s+/g, ' ').trim() : '',
      hp: gh('ghostHp'), stam: gh('ghostStamina'), stress: gh('ghostStress'), sleep: gh('ghostSleep'),
      inCard: !!(r && card && r.left >= card.left - 1 && r.right <= card.right + 1 && r.top >= card.top - 1 && r.bottom <= card.bottom + 1),
      h: r ? Math.round(r.height) : 0,
    };
  })()`);
  const hover = (action, type) => b.eval(`(() => { const el = document.querySelector('#tab-life [data-preview="${action}"]'); if (!el) return false; el.dispatchEvent(new MouseEvent(${JSON.stringify(type)})); return true; })()`);
  const expectGhost = (pv, action) => {
    const o = op0;
    return {
      hp: pv.hpDelta !== 0 ? { w: clampPct((pv.hpAfter / o.maxHp) * 100), cls: `bar-ghost ${pv.hpDelta > 0 ? 'is-good' : 'is-cost'}` } : { w: '0%', cls: 'bar-ghost' },
      stam: pv.staminaDelta !== 0 ? { w: clampPct(pv.staminaAfter), cls: `bar-ghost ${pv.staminaDelta > 0 ? 'is-good' : 'is-cost'}` } : { w: '0%', cls: 'bar-ghost' },
      stress: pv.stressDelta !== 0 ? { w: clampPct(pv.stressAfter), cls: `bar-ghost ${pv.stressDelta < 0 ? 'is-good' : 'is-cost'}` } : { w: '0%', cls: 'bar-ghost' },
      sleep: pv.sleepDelta !== 0 ? { w: clampPct((pv.sleepAfter / 10) * 100), cls: `bar-ghost ${pv.sleepDelta < 0 ? 'is-good' : 'is-cost'}` } : { w: '0%', cls: 'bar-ghost' },
    };
  };
  const pvRest = pvOf('rest');
  await hover('rest', 'mouseenter');
  await sleep(160);
  const prRest = await readPreview();
  const exRest = expectGhost(pvRest, 'rest');
  const restText = L('th', 'life.preview.rest', { time: fmtHM(day2Five.clockMin + pvRest.minutes), stress: signed(pvRest.stressDelta), stamina: signed(pvRest.staminaDelta), hp: signed(pvRest.hpDelta), sleep: signed(pvRest.sleepDelta, 1) });
  check('hover REST: ghost bars land on the exact preview values (STRESS/STAMINA/HP good, sleep-debt cost) + tooltip shows time and deltas',
    prRest.hidden === false && prRest.text === restText && prRest.stress.w === exRest.stress.w && prRest.stress.cls === exRest.stress.cls && prRest.stam.w === exRest.stam.w && prRest.stam.cls === exRest.stam.cls
    && prRest.hp.w === exRest.hp.w && prRest.hp.cls === exRest.hp.cls && prRest.sleep.w === exRest.sleep.w && prRest.sleep.cls === exRest.sleep.cls && prRest.inCard,
    JSON.stringify({ got: prRest, exp: exRest, text: restText }));
  await b.shot('s15a-1440-life-preview-rest');

  await hover('rest', 'mouseleave');
  await sleep(120);
  const prOff = await readPreview();
  check('mouseleave clears the preview: tooltip hidden, every ghost bar collapsed to 0%', prOff.hidden === true && prOff.stress.w === '0%' && prOff.stam.w === '0%' && prOff.hp.w === '0%' && prOff.sleep.w === '0%' && !prOff.stress.cls.includes('is-'), JSON.stringify(prOff));

  const pvMed = pvOf('meditate');
  await hover('meditate', 'mouseenter');
  await sleep(160);
  const prMed = await readPreview();
  const exMed = expectGhost(pvMed, 'meditate');
  const medText = L('th', 'life.preview.meditate', { time: fmtHM(day2Five.clockMin + pvMed.minutes), stress: signed(pvMed.stressDelta), stamina: signed(pvMed.staminaDelta), hp: signed(pvMed.hpDelta) });
  check('hover MEDITATE: 20m preview (-12 STRESS / +4 STAMINA / +1 HP), sleep ghost stays empty, tooltip matches',
    prMed.text === medText && prMed.stress.w === exMed.stress.w && prMed.stress.cls === exMed.stress.cls && prMed.stam.w === exMed.stam.w && prMed.hp.w === exMed.hp.w && prMed.sleep.w === '0%' && prMed.sleep.cls === 'bar-ghost',
    JSON.stringify({ got: prMed, exp: exMed }));
  await hover('meditate', 'mouseleave');

  const pvStudy = pvOf('study');
  await hover('study', 'mouseenter');
  await sleep(160);
  const prStudy = await readPreview();
  const exStudy = expectGhost(pvStudy, 'study');
  const baseStudy = L('th', 'life.preview.study', { time: fmtHM(day2Five.clockMin + pvStudy.minutes), pts: pvStudy.skillPoints, xp: pvStudy.xp, stamina: signed(pvStudy.staminaDelta) });
  const studyText = pvStudy.ok ? baseStudy : `${baseStudy} · ${L('th', 'life.preview.locked')}`;
  check('hover STUDY: 45m preview shows +16 skill pts / +10 XP / -3 STAMINA cost ghost (crimson) and no stress ghost',
    prStudy.text === studyText && prStudy.stam.w === exStudy.stam.w && prStudy.stam.cls === 'bar-ghost is-cost' && prStudy.stress.w === '0%' && prStudy.stress.cls === 'bar-ghost' && prStudy.inCard && prStudy.text.includes('+16') && prStudy.text.includes('+10') && prStudy.text.includes('-3'),
    JSON.stringify({ got: prStudy, exp: exStudy }));
  const lifeAudit1440 = await audit();
  check('1440×900 LIFE with STUDY preview open: preview tooltip fits inside the card, no page scroll / clipped text anywhere', auditOk(lifeAudit1440, 'life') && prStudy.inCard, JSON.stringify({ doc: lifeAudit1440.doc, act: lifeAudit1440.active, out: lifeAudit1440.outViewport, ov: lifeAudit1440.overflowBad, cl: lifeAudit1440.clipped, cn: lifeAudit1440.clippedNew }));
  await b.shot('s15a-1440-life-preview-study');
  await hover('study', 'mouseleave');
  await sleep(100);
  // keyboard focus/blur drives the same preview
  await b.eval(`document.querySelector('#tab-life [data-preview="study"]').focus()`);
  await sleep(140);
  const prFocus = await readPreview();
  await b.eval(`document.querySelector('#tab-life [data-preview="study"]').blur()`);
  await sleep(120);
  const prBlur = await readPreview();
  check('keyboard focus opens the same preview for STUDY and blur hides it (accessible, not hover-only)', prFocus.hidden === false && prFocus.text === studyText && prBlur.hidden === true, JSON.stringify({ focus: prFocus.text, after: prBlur.hidden }));

  // achievement medals + stars
  const achDom = await b.eval(`(() => {
    const items = [...document.querySelectorAll('#tab-life .ach-item')];
    const first = items[0];
    const medal = first?.querySelector('.ach-medal');
    const cs = medal ? getComputedStyle(medal) : null;
    return {
      n: items.length,
      bad: items.filter((el) => { const s = el.querySelector('.ach-stars'); return !el.querySelector('.ach-medal') || !s || !['★', '★★', '★★★'].includes(s.textContent.trim()); }).map((el) => el.dataset.ach),
      tiers: Object.fromEntries(items.map((el) => [el.dataset.ach, (el.querySelector('.ach-stars')?.textContent || '').length])),
      medalW: cs ? cs.width : '', medalR: cs ? cs.borderRadius : '',
      unlockedCls: items.filter((el) => el.classList.contains('is-unlocked')).map((el) => ({ ach: el.dataset.ach, cls: el.className, medalBg: getComputedStyle(el.querySelector('.ach-medal')).backgroundImage })),
      title: first ? first.title : '',
    };
  })()`);
  check(`achievement cards carry a round medal + 1-3 tier stars for all ${achDom.n} achievements (gold/silver/bronze star counts, tooltip keeps tier)`,
    achDom.n === 20 && achDom.bad.length === 0 && achDom.medalW === '18px' && achDom.medalR === '50%' && achDom.tiers.victory === 3 && achDom.tiers.harvests_10 === 2 && achDom.tiers.first_harvest === 1 && achDom.title.endsWith(` ${L('th', 'ach.tier.bronze')}`),
    JSON.stringify({ n: achDom.n, bad: achDom.bad, victory: achDom.tiers.victory, harvests10: achDom.tiers.harvests_10, first: achDom.tiers.first_harvest, w: achDom.medalW, r: achDom.medalR }));

  // ── E. AI queue: reward previews, real job run, payoff banner, achievement toast ──
  await openTab('ai');
  const q0 = await b.eval(`(() => {
    const rows = [...document.querySelectorAll('#tab-ai .queue-row')];
    return {
      n: rows.length,
      rewards: rows.map((r) => (r.querySelector('.queue-reward')?.textContent || '').trim()),
      payoffHidden: document.querySelector('#tab-ai [data-b="aiPayoff"]')?.classList.contains('hidden'),
      results: (document.querySelector('#tab-ai [data-b="aiResults"]')?.textContent || '').replace(/\\s+/g, ' ').trim(),
    };
  })()`);
  const jobs = [['forecast', 8], ['diagnose', 10], ['ruleSuggest', 12], ['audit', 6]];
  const expRewards = jobs.map(([id, xp]) => L('th', 'ai.queue.reward', { xp, payoff: L('th', `ai.payoff.${id}`) }));
  check('AI queue: all 4 rows show an honest payoff line (real XP + real artefact), banner hidden and results empty before any job',
    q0.n === 4 && JSON.stringify(q0.rewards) === JSON.stringify(expRewards) && q0.payoffHidden === true && q0.results.includes(L('th', 'ai.results.empty')),
    JSON.stringify({ rewards: q0.rewards, exp: expRewards, hidden: q0.payoffHidden }));

  // AI_NODE on, RUN forecast while paused, record XP, then 4X until the job finishes
  if ((await getSave()).energy.relays.AI_NODE.on !== true) {
    await b.click('#tab-ai [data-action="toggle-relay"][data-key="AI_NODE"]');
    await b.waitFor(`(() => { const s = ${saveExpr}; return !!(s && s.energy.relays.AI_NODE.on === true); })()`, 5000, 'AI_NODE on');
  }
  await b.click('#tab-ai [data-action="ai-run-job"][data-id="forecast"]');
  await b.waitFor(`(() => { const s = ${saveExpr}; return !!(s && s.energy.relays.AI_NODE.on === true && s.ai && s.ai.active && s.ai.active.jobId === 'forecast'); })()`, 5000, 'forecast running');
  const sBeforeFc = await getSave();
  const xpBeforeFc = sBeforeFc.operator.xp;
  await setSpeed(4);
  await b.waitFor(`(() => { const el = document.querySelector('#tab-ai [data-b="aiPayoff"]'); return !!el && !el.classList.contains('hidden') && el.classList.contains('is-done'); })()`, 20000, 'forecast done + payoff banner');
  const achToast = await b.eval(`(() => { const el = document.querySelector('#toast-root .toast.has-medal'); if (!el) return null; const m = el.querySelector('.toast-medal'); return { cls: el.className, text: (el.textContent || '').replace(/\\s+/g, ' ').trim(), medalCls: m ? m.className : '', stars: m ? m.textContent : '' }; })()`);
  await setSpeed(0);
  await sleep(220);
  const sFc = await getSave();
  const pay1 = await b.eval(`(() => {
    const el = document.querySelector('#tab-ai [data-b="aiPayoff"]');
    const btn = el?.querySelector('button[data-action="goto-tab"]');
    return {
      hidden: el?.classList.contains('hidden'), cls: el?.className || '',
      k: (el?.querySelector('.ai-payoff-k')?.textContent || '').trim(), t: (el?.querySelector('.ai-payoff-t')?.textContent || '').trim(), s: (el?.querySelector('.ai-payoff-s')?.textContent || '').trim(),
      btn: btn ? { tab: btn.dataset.tab, text: (btn.textContent || '').trim() } : null,
      rows: [...document.querySelectorAll('#tab-ai .ai-res-row')].map((r) => ({ cls: r.className, text: (r.querySelector('span')?.textContent || '').trim(), tab: r.querySelector('button')?.dataset.tab || null })),
    };
  })()`);
  const fcName = L('th', 'ai.queue.forecast');
  const achName = L('th', 'ach.ai_first_job.name');
  check('RUN forecast → job completes with real XP (+8), stats.aiJobs=1 and results.forecast written',
    sFc.stats.aiJobs === 1 && sFc.ai.lastJob && sFc.ai.lastJob.jobId === 'forecast' && sFc.ai.lastJob.status === 'done' && sFc.operator.xp - xpBeforeFc === 8 && !!sFc.ai.results.forecast && sFc.ai.results.forecast.accuracy > 0,
    JSON.stringify({ xpBefore: xpBeforeFc, xpAfter: sFc.operator.xp, lastJob: sFc.ai.lastJob, res: sFc.ai.results.forecast }));
  check('payoff banner appears fresh (is-done is-fresh): LAST JOB title, done line + +8 XP, artefact summary and a quick action to COMMAND',
    pay1.hidden === false && pay1.cls.includes('is-done') && pay1.cls.includes('is-fresh') && pay1.k.includes(L('th', 'ai.last.title')) && pay1.k.includes('D2') && pay1.t.includes(L('th', 'ai.last.done', { job: fcName })) && pay1.t.includes(L('th', 'ai.last.reward', { xp: 8 })) && pay1.s === L('th', 'ai.payoff.forecast') && pay1.btn && pay1.btn.tab === 'command' && pay1.btn.text === L('th', 'ai.last.openForecast'),
    JSON.stringify(pay1));
  check('results list shows the forecast row with an OPEN quick action to COMMAND',
    pay1.rows.length === 1 && pay1.rows[0].cls.includes('is-emerald') && pay1.rows[0].text === L('th', 'ai.results.forecast', { day: sFc.ai.results.forecast.day, weather: L('th', `weather.${sFc.ai.results.forecast.weather}`), lo: sFc.ai.results.forecast.loC, hi: sFc.ai.results.forecast.hiC, acc: Math.round(sFc.ai.results.forecast.accuracy * 100) }) && pay1.rows[0].tab === 'command',
    JSON.stringify(pay1.rows));
  check('achievement toast fires on the first AI job: bronze medal badge (★), has-medal class and the unlock line',
    !!achToast && achToast.cls.includes('has-medal') && achToast.cls.includes('is-medal-bronze') && achToast.medalCls === 'toast-medal is-bronze' && achToast.stars === '★' && achToast.text.includes(L('th', 'ach.unlocked', { name: achName })),
    JSON.stringify(achToast));
  const aiAudit1440 = await audit();
  check('1440×900 AI tab with payoff banner + results row: queue card does not clip, no page scroll / overflow', auditOk(aiAudit1440, 'ai'), JSON.stringify({ doc: aiAudit1440.doc, act: aiAudit1440.active, out: aiAudit1440.outViewport, ov: aiAudit1440.overflowBad, cl: aiAudit1440.clipped, cn: aiAudit1440.clippedNew }));
  await b.shot('s15a-1440-ai-payoff');

  // quick action from the banner → COMMAND
  await b.click('#tab-ai [data-b="aiPayoff"] button[data-action="goto-tab"]');
  await b.waitFor(`!!document.querySelector('#stage .tab.is-active[data-tab="command"]')`, 4000, 'payoff action → command');
  await sleep(220);
  check('banner quick action jumps to COMMAND (real navigation, not a dead label)', (await b.eval(`document.querySelector('#stage .tab.is-active').dataset.tab`)) === 'command');

  // diagnose job → empty-result row ("all clear") + payoff to FARM
  await openTab('ai');
  await setSpeed(4);
  await b.click('#tab-ai [data-action="ai-run-job"][data-id="diagnose"]');
  await b.waitFor(`(() => { const rows = [...document.querySelectorAll('#tab-ai .queue-row')]; const a = document.querySelector('#tab-ai [data-b="aiPayoff"]'); return !!a && a.classList.contains('is-fresh') && !a.classList.contains('hidden') && (a.textContent || '').includes(${JSON.stringify(L('th', 'ai.queue.diagnose'))}); })()`, 25000, 'diagnose done + payoff banner');
  await setSpeed(0);
  await sleep(220);
  const sDiag = await getSave();
  const diagRows = sDiag.ai.results.diagnosis;
  const pay2 = await b.eval(`(() => {
    const el = document.querySelector('#tab-ai [data-b="aiPayoff"]');
    const btn = el?.querySelector('button[data-action="goto-tab"]');
    return {
      cls: el?.className || '', k: (el?.querySelector('.ai-payoff-k')?.textContent || '').trim(), t: (el?.querySelector('.ai-payoff-t')?.textContent || '').trim(), s: (el?.querySelector('.ai-payoff-s')?.textContent || '').trim(),
      btn: btn ? { tab: btn.dataset.tab, text: (btn.textContent || '').trim() } : null,
      rows: [...document.querySelectorAll('#tab-ai .ai-res-row')].map((r) => ({ cls: r.className, text: (r.querySelector('span')?.textContent || '').trim(), tab: r.querySelector('button')?.dataset.tab || null, btn: (r.querySelector('button')?.textContent || '').trim() })),
      empty: !!document.querySelector('#tab-ai .ai-res-empty'),
    };
  })()`);
  const diagName = L('th', 'ai.queue.diagnose');
  const diagRowsOk = diagRows.length === 0
    ? (pay2.rows.some((r) => r.cls.includes('is-emerald') && r.text === L('th', 'ai.results.diagNone') && r.tab === 'farm' && r.btn === L('th', 'ai.results.openFarm')) && pay2.empty === false)
    : (diagRows.every((p) => pay2.rows.some((r) => r.text.includes(`#${p.plotId}`) && r.tab === 'farm')) && pay2.rows.every((r) => r.tab !== 'farm' || r.btn === L('th', 'ai.results.openFarm')));
  check('diagnose completes (+10 XP real): payoff banner shows the flagged-bed count + OPEN FARM; results list either the at-risk beds or the explicit all-clear row (never "no results yet")',
    sDiag.stats.aiJobs === 2 && sDiag.ai.lastJob.jobId === 'diagnose' && sDiag.operator.xp - sFc.operator.xp === 10 && pay2.cls.includes('is-done') && pay2.cls.includes('is-fresh') && pay2.t.includes(L('th', 'ai.last.reward', { xp: 10 })) && pay2.s === L('th', 'ai.last.diagSub', { n: diagRows.length }) && pay2.btn && pay2.btn.tab === 'farm' && diagRowsOk,
    JSON.stringify({ diag: diagRows.length, pay: pay2, xp: sDiag.operator.xp - sFc.operator.xp, freshRows: sDiag.stats.aiJobs }));
  await b.shot('s15a-1440-ai-diagnose');
  await b.click('#tab-ai [data-b="aiPayoff"] button[data-action="goto-tab"]');
  await b.waitFor(`!!document.querySelector('#stage .tab.is-active[data-tab="farm"]')`, 4000, 'payoff action → farm');
  await sleep(220);
  check('diagnose banner quick action jumps to FARM', (await b.eval(`document.querySelector('#stage .tab.is-active').dataset.tab`)) === 'farm');

  // cancel flow → amber cancel banner, no XP, no fresh animation
  await openTab('ai');
  const xpBeforeCancel = (await getSave()).operator.xp;
  await b.click('#tab-ai [data-action="ai-run-job"][data-id="audit"]');
  await b.waitFor(`!!document.querySelector('#tab-ai [data-action="ai-cancel-job"]')`, 4000, 'audit running');
  await b.click('#tab-ai [data-action="ai-cancel-job"]');
  await b.waitFor(`(() => { const s = ${saveExpr}; return !!(s && s.ai.lastJob && s.ai.lastJob.jobId === 'audit' && s.ai.lastJob.status === 'cancelled'); })()`, 4000, 'audit cancelled');
  await sleep(240);
  const sCancel = await getSave();
  const pay3 = await b.eval(`(() => { const el = document.querySelector('#tab-ai [data-b="aiPayoff"]'); return { cls: el?.className || '', t: (el?.querySelector('.ai-payoff-t')?.textContent || '').trim(), btn: !!el?.querySelector('button') }; })()`);
  check('CANCEL audit: cancel banner (is-cancel, no reward button, no XP awarded) and operator XP untouched',
    pay3.cls.includes('is-cancel') && !pay3.cls.includes('is-done') && !pay3.btn && pay3.t === L('th', 'ai.last.cancelled', { job: L('th', 'ai.queue.audit') }) && sCancel.operator.xp === xpBeforeCancel && sCancel.ai.active === null,
    JSON.stringify({ pay3, xpBeforeCancel, xpAfter: sCancel.operator.xp }));

  // ── F. Cyber breach explainer (TH): cause, dismiss, one-click fix, alert feed ──
  await openCyber();
  const ex0 = await b.eval(`(() => { const v = document.querySelector('[data-b="cyberView"]'); return { hidden: document.querySelector('[data-b="breachExplain"]')?.classList.contains('hidden'), hasBreach: v?.classList.contains('has-breach') }; })()`);
  check('CYBER view with no breach: explainer strip hidden and layout has no has-breach class', ex0.hidden === true && ex0.hasBreach === false, JSON.stringify(ex0));

  const setDef = async (id, on) => {
    const s = await getSave();
    if (!!s.cyber.defenses[id] === !!on) return;
    await b.click(`#tab-warroom [data-action="cyber-toggle"][data-id="${id}"]`);
    await b.waitFor(`(() => { const s = ${saveExpr}; return !!(s && s.cyber && s.cyber.defenses[${JSON.stringify(id)}] === ${!!on}); })()`, 3000, `defense ${id}=${on}`);
    await sleep(180);
  };
  const sendPreset = async (id) => {
    await b.click('#tab-warroom [data-action="cyber-reset-rate"]');
    await sleep(100);
    await b.click(`#tab-warroom [data-action="cyber-preset"][data-id="${id}"]`);
    await sleep(70);
    const before = await getSave();
    const req0 = before.cyber.counters.requests;
    await b.click('#tab-warroom [data-action="cyber-send"]');
    await b.waitFor(`(() => { const s = ${saveExpr}; return !!(s && s.cyber && s.cyber.counters.requests > ${req0}); })()`, 5000, `request via ${id}`);
    await sleep(260);
    return getSave();
  };
  const readExplain = () => b.eval(`(() => {
    const box = document.querySelector('[data-b="cyberView"] [data-b="breachExplain"]');
    const view = document.querySelector('.war-view-cyber');
    if (!box) return null;
    const r = box.getBoundingClientRect();
    const vr = view.getBoundingClientRect();
    const fix = box.querySelector('[data-b="bxFix"]');
    const dis = box.querySelector('[data-b="bxDismiss"]');
    return {
      hidden: box.classList.contains('hidden'), hasB: view.classList.contains('has-breach'),
      title: (box.querySelector('[data-b="bxTitle"]')?.textContent || '').trim(), text: (box.querySelector('[data-b="bxText"]')?.textContent || '').trim(),
      fix: (fix?.textContent || '').trim(), dismiss: (dis?.textContent || '').trim(),
      inView: r.left >= vr.left - 1 && r.right <= vr.right + 1 && r.top >= vr.top - 1 && r.bottom <= vr.bottom + 1, h: Math.round(r.height),
    };
  })()`);

  await setDef('waf', false);
  await setDef('param', false);
  const sBr1 = await sendPreset('sqli');
  const log1 = sBr1.cyber.threat.log[0];
  const missing1 = ['waf', 'param'];
  const layers1 = layerNames('th', missing1);
  const sqliNameTh = L('th', 'cyber.kind.sqli');
  const effect1Th = (() => { setLang('th'); return cyberEffectText(log1.effect); })();
  const exTh = await readExplain();
  const expTitleTh = `${L('th', 'cyber.explain.title')} · ${sqliNameTh} · ${L('th', 'cyber.explain.time', { time: fmtHM(log1.atClock) })}`;
  const expTextTh = `${L('th', 'cyber.explain.bench')} ${L('th', 'cyber.explain.why', { layers: layers1, attack: sqliNameTh, effect: effect1Th })}`;
  const exThOk = exTh && exTh.hidden === false && exTh.hasB === true && exTh.title === expTitleTh && exTh.text === expTextTh && exTh.fix === L('th', 'cyber.explain.fix', { layers: layers1 }) && exTh.dismiss === L('th', 'cyber.explain.dismiss') && exTh.inView && exTh.h > 30;
  check('bench SQLi with WAF+PARAM off → breach explainer strip explains why it got through, names the missing layers, offers re-enable + dismiss',
    sBr1.cyber.threat.breaches === 1 && log1.breached === true && JSON.stringify(sBr1.alerts[0].titleParams.missing) === JSON.stringify(missing1) && !!exThOk && sBr1.cyber.defenses.waf === false && sBr1.cyber.defenses.param === false,
    JSON.stringify({ ex: exTh, expTitle: expTitleTh, expText: expTextTh, log: { at: log1.atClock, eff: log1.effect } }));
  const toast1 = await toastTexts();
  check('bench breach toast carries the cause: names SQL INJECTION and the OFF layers (WAF + PARAM)', toast1.some((x) => x.includes(L('th', 'toast.cyber_breach_cause', { attack: sqliNameTh, layers: layers1 }))), JSON.stringify(toast1));
  const cyberAudit1440 = await audit();
  check('1440×900 CYBER with explainer strip: strip + bento grid fit the stage, no page scroll / clipped text', auditOk(cyberAudit1440, 'warroom') && exTh.inView, JSON.stringify({ doc: cyberAudit1440.doc, act: cyberAudit1440.active, out: cyberAudit1440.outViewport, ov: cyberAudit1440.overflowBad, cl: cyberAudit1440.clipped, cn: cyberAudit1440.clippedNew }));
  await b.shot('s15a-1440-cyber-breach-th');

  // alert feed carries the same cause (COMMAND tab)
  await openTab('command');
  const feedRows = await b.eval(`[...document.querySelectorAll('#tab-command .alert-row')].map((r) => (r.querySelector('.alert-title')?.textContent || '').replace(/\\s+/g, ' ').trim()).slice(0, 3)`);
  const expAlertWhy = L('th', 'alert.cyber_breach.cause', { layers: layers1 });
  check('COMMAND alert feed shows the breach alert with its cause ("{layers} OFF — re-enable…") from the snapshot taken at breach time', feedRows[0] && feedRows[0].includes(expAlertWhy) && feedRows[0].includes(sqliNameTh), JSON.stringify(feedRows));
  await b.shot('s15a-1440-command-alert-cause');

  // dismiss hides the strip for this breach, persisted in-session
  await openCyber();
  await b.click('#tab-warroom [data-b="bxDismiss"]');
  await sleep(180);
  const exD = await readExplain();
  await openTab('command');
  await openCyber();
  const exD2 = await readExplain();
  check('GOT IT dismisses the explainer (hidden, grid returns to normal) and it stays dismissed when switching tabs', exD.hidden === true && exD.hasB === false && exD2.hidden === true && exD2.hasB === false, JSON.stringify({ exD, exD2 }));

  // second breach → explainer returns → one-click fix re-enables both layers + toast
  const sBr2 = await sendPreset('sqli');
  await sleep(200);
  const ex2 = await readExplain();
  check('a new breach re-opens the explainer even after an earlier dismissal (keyed per breach)', sBr2.cyber.threat.breaches === 2 && ex2.hidden === false && ex2.hasB === true, JSON.stringify({ breaches: sBr2.cyber.threat.breaches, ex2 }));
  await b.click('#tab-warroom [data-b="bxFix"]');
  await b.waitFor(`(() => { const s = ${saveExpr}; return !!(s && s.cyber.defenses.waf === true && s.cyber.defenses.param === true); })()`, 4000, 'one-click fix enables WAF+PARAM');
  await sleep(260);
  const ex3 = await readExplain();
  const toast2 = await toastTexts();
  check('one-click "RE-ENABLE WAF + PARAM" turns both layers back ON, hides the strip and confirms with a toast',
    (await getSave()).cyber.defenses.waf === true && (await getSave()).cyber.defenses.param === true && ex3.hidden === true && ex3.hasB === false && toast2.some((x) => x.includes(L('th', 'toast.cyber_fixes_on', { layers: layers1 }))),
    JSON.stringify({ ex3, toast2 }));

  // switching EN: explainer copy is English, and the 1280/1920 layouts hold with the strip visible
  await setLangUi('en');
  await openCyber();
  await setDef('waf', false);
  const sBr3 = await sendPreset('xss');
  await sleep(200);
  const log3 = sBr3.cyber.threat.log[0];
  const xssNameEn = L('en', 'cyber.kind.xss');
  const exEn = await readExplain();
  const expTitleEn = `${L('en', 'cyber.explain.title')} · ${xssNameEn} · ${L('en', 'cyber.explain.time', { time: fmtHM(log3.atClock) })}`;
  const expTextEn = `${L('en', 'cyber.explain.bench')} ${L('en', 'cyber.explain.why', { layers: 'WAF', attack: xssNameEn, effect: (setLang('en'), cyberEffectText(log3.effect)) })}`;
  check('EN: XSS with WAF off shows the English explainer (WHY THIS ATTACK GOT THROUGH · XSS, RE-ENABLE WAF) and only WAF is needed',
    sBr3.cyber.threat.breaches === 3 && exEn.hidden === false && exEn.hasB === true && exEn.title === expTitleEn && exEn.text === expTextEn && exEn.fix === L('en', 'cyber.explain.fix', { layers: 'WAF' }) && exEn.dismiss === 'GOT IT',
    JSON.stringify({ exEn, expTitleEn, expTextEn }));
  await openTab('command'); // hidden tabs are not re-rendered; open COMMAND so its feed refreshes in EN
  const feedEn = await b.eval(`(() => { const r = document.querySelector('#tab-command .alert-row .alert-title'); return r ? r.textContent.replace(/\\s+/g, ' ').trim() : ''; })()`);
  check('EN: the newest alert row in COMMAND reads the English cause line (WAF OFF — re-enable in WAR-ROOM ▸ CYBER DEFENSE)', feedEn.includes(L('en', 'alert.cyber_breach.cause', { layers: 'WAF' })) && feedEn.includes('XSS'), feedEn);
  await b.shot('s15a-1440-cyber-breach-en');

  for (const [w, h, tag] of [[1280, 800, '1280'], [1920, 1080, '1920']]) {
    await b.viewport(w, h);
    await sleep(360);
    await openCyber(); // the EN feed check left COMMAND active; measure the cyber view itself
    const exV = await readExplain();
    const aV = await audit();
    check(`${w}×${h} CYBER with explainer strip: fits the stage with no page scroll / clipping / strip overflow`, auditOk(aV, 'warroom') && exV.inView && exV.hidden === false, JSON.stringify({ doc: aV.doc, act: aV.active, out: aV.outViewport, ov: aV.overflowBad, cl: aV.clipped, cn: aV.clippedNew, ex: { inView: exV.inView, h: exV.h } }));
    await b.shot(`s15a-${tag}-cyber-breach-en`);
  }
  await b.viewport(1440, 900);
  await sleep(320);
  await b.click('#tab-warroom [data-b="bxFix"]');
  await b.waitFor(`(() => { const s = ${saveExpr}; return !!(s && s.cyber.defenses.waf === true); })()`, 4000, 'WAF re-enabled');
  await sleep(220);
  const exEnd = await readExplain();
  check('after fixing WAF the explainer is gone and its cause stays in the alert log (history not rewritten)', exEnd.hidden === true && (await getSave()).cyber.threat.log[0].breached === true, JSON.stringify(exEnd));
  await setLangUi('th');

  // ── G. other viewports with the S15a UI populated: LIFE preview + AI payoff/result ──
  for (const [w, h, tag] of [[1280, 800, '1280'], [1920, 1080, '1920']]) {
    await b.viewport(w, h);
    await sleep(340);
    await openTab('life');
    await hover('study', 'mouseenter');
    await sleep(180);
    const pr = await readPreview();
    const aLife = await audit();
    check(`${w}×${h} LIFE with STUDY preview: tooltip inside the card, no page scroll / clipping`, auditOk(aLife, 'life') && pr.hidden === false && pr.inCard === true, JSON.stringify({ doc: aLife.doc, act: aLife.active, out: aLife.outViewport, ov: aLife.overflowBad, cl: aLife.clipped, cn: aLife.clippedNew, inCard: pr.inCard }));
    await b.shot(`s15a-${tag}-life-preview`);
    await hover('study', 'mouseleave');
    await openTab('ai');
    const aAi = await audit();
    const payV = await b.eval(`(() => {
      const el = document.querySelector('#tab-ai [data-b="aiPayoff"]');
      const q = document.querySelector('#tab-ai .ai-queue-card');
      const r = el.getBoundingClientRect();
      const c = q.getBoundingClientRect();
      const res = document.querySelector('#tab-ai [data-b="aiResults"]');
      const row = res ? res.querySelector('.ai-res-row') : null;
      const br = res ? res.getBoundingClientRect() : null;
      const rr = row ? row.getBoundingClientRect() : null;
      return {
        hidden: el.classList.contains('hidden'), inCard: r.top >= c.top - 1 && r.bottom <= c.bottom + 2,
        rows: document.querySelectorAll('#tab-ai .queue-row').length,
        resH: res ? Math.round(br.height) : 0,
        resVisible: !!(rr && br && rr.top >= br.top - 1 && rr.bottom <= br.bottom + 2 && rr.left >= br.left - 1),
        queueScroll: (() => { const ql = document.querySelector('#tab-ai .ai-queue-list'); return ql ? ql.scrollHeight > ql.clientHeight + 2 : false; })(),
        queueClipped: (() => { const ql = document.querySelector('#tab-ai .ai-queue-list'); return ql ? ql.getBoundingClientRect().height < 40 : true; })(),
      };
    })()`);
    check(`${w}×${h} AI tab with payoff banner + results: no page scroll / clipped text, banner inside the queue card, LATEST RESULTS row fully visible (queue scrolls instead)`,
      auditOk(aAi, 'ai') && payV.hidden === false && payV.inCard === true && payV.rows === 4 && payV.resH >= 40 && payV.resVisible === true && !payV.queueClipped,
      JSON.stringify({ doc: aAi.doc, act: aAi.active, out: aAi.outViewport, ov: aAi.overflowBad, cl: aAi.clipped, cn: aAi.clippedNew, payV }));
    await b.shot(`s15a-${tag}-ai-payoff`);
  }
  await b.viewport(1440, 900);
  await sleep(300);

  // ── H. reduce motion collapses the new animations/transitions ────────────────
  await openTab('life');
  await hover('study', 'mouseenter');
  await sleep(120);
  await b.click('#tab-life [data-action="toggle-reduce-motion"]');
  await b.waitFor(`document.documentElement.dataset.reduceMotion === 'on'`, 4000, 'reduce motion on');
  await sleep(200);
  const rm = await b.eval(`(() => {
    const g = (sel) => { const el = document.querySelector(sel); return el ? getComputedStyle(el) : null; };
    return { ghostTrans: g('#tab-life [data-b="ghostStress"]')?.transitionDuration, ghostTrans2: g('#tab-life [data-b="ghostStamina"]')?.transitionDuration, payAnim: g('#tab-ai .ai-payoff')?.animationDuration };
  })()`);
  await b.click('#tab-life [data-action="toggle-reduce-motion"]');
  await b.waitFor(`document.documentElement.dataset.reduceMotion === 'off'`, 4000, 'reduce motion off');
  check('REDUCE MOTION: ghost-bar transitions and payoff-banner animation collapse (< 0.01s)', parseFloat(rm.ghostTrans) < 0.01 && parseFloat(rm.ghostTrans2) < 0.01 && (rm.payAnim === '0s' || parseFloat(rm.payAnim) < 0.01), JSON.stringify(rm));

  // ── I. errors ────────────────────────────────────────────────────────────────
  const appErrors = b.errors.filter((e) => !/favicon\.ico/.test(String(e)));
  check('no console errors / uncaught exceptions during the whole S15a run', appErrors.length === 0, JSON.stringify(appErrors).slice(0, 500));
} finally {
  await b.close();
}

const failed = results.filter((r) => !r.ok);
console.log(`\nS15a QA: ${results.length - failed.length}/${results.length} passed`);
if (failed.length) {
  console.log('FAILED:');
  for (const f of failed) console.log(` - ${f.name}${f.detail ? ` — ${String(f.detail).slice(0, 400)}` : ''}`);
  process.exitCode = 1;
}
