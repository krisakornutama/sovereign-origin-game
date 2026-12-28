// scripts/qa/run-s17c.mjs — S17c browser QA: "why?" explainers in the real app (1440×900, then 1280×800).
// Covers:
//   - one <details class="why"> per card: LIFE & OPS (backup 03:00 + Restore Drill + watchdog),
//     FARM (watering + rule-02), AI (node power/RAM/VRAM), ENERGY (rule capacity) — all closed by default
//   - opening a card shows the same lines src/rationale.js produces from the live save (TH), with real numbers
//     from state/seed (rule-02 35/40/30, driest bed 17 %, tank 512/1000 L, RAM/VRAM, used/cap slots)
//   - a live change (AI_NODE relay off; watering the driest bed) refreshes the text while the details stays open
//   - switching TH → EN re-renders the open details in English and keeps it open
//   - opening every explainer never makes the page scroll (content scrolls inside the card body)
//   - layout 1440×900 and 1280×800, console errors: []
// Usage: start `npm run dev` (or set QA_URL), then `node scripts/qa/run-s17c.mjs`. Screenshots → .qa/s17c-*.png.
import { launch, sleep } from './cdp.mjs';
import { setLang, t } from '../../src/i18n.js';
import { whyTitle, whyLines } from '../../src/rationale.js';
import { loadSeed } from '../../src/seed.js';

const BASE = (process.env.QA_URL || 'http://localhost:5173/') + '?incident=0';
const SAVE_KEY = 'sovereign-origin-os.save.v1';
const seed = await loadSeed();
const results = [];
function check(name, cond, detail = '') {
  results.push({ name, ok: !!cond, detail });
  const text = detail ? String(detail).replace(/\s+/g, ' ') : '';
  console.log(`${cond ? 'ok  ' : 'FAIL'} ${name}${text ? ` — ${text.slice(0, 340)}` : ''}`);
}
const expected = (id, save, lang) => {
  setLang(lang);
  return { title: whyTitle(id), lines: whyLines(id, save, seed), summary: t('why.summary') };
};
setLang('th');

const CARDS = [
  { tab: 'life', slot: 'whyBackup', id: 'backup' },
  { tab: 'farm', slot: 'whyWater', id: 'water' },
  { tab: 'farm', slot: 'whySeason', id: 'season' },
  { tab: 'ai', slot: 'whyAinode', id: 'ainode' },
  { tab: 'energy', slot: 'whyRules', id: 'rules' },
];

const b = await launch({ port: 9381, profile: 'profile-s17c' });
try {
  const saveExpr = `(() => { try { return JSON.parse(localStorage.getItem(${JSON.stringify(SAVE_KEY)}) || 'null'); } catch { return null; } })()`;
  const getSave = () => b.eval(saveExpr);

  async function unlockAudio() {
    await b.key('Shift', 'ShiftLeft');
    await sleep(150);
  }
  async function openTab(tab) {
    await b.click(`[data-action="set-tab"][data-tab="${tab}"]`);
    await b.waitFor(`!!document.querySelector('#stage .tab.is-active[data-tab="${tab}"]')`, 5000, `tab ${tab}`);
    await sleep(300);
  }
  let base = null;
  async function withSave(mutator) {
    const next = mutator(JSON.parse(JSON.stringify(base)));
    await b.goto(BASE.replace(/\?.*$/, '') + 'manifest.webmanifest');
    await b.eval(`(() => { try { localStorage.setItem(${JSON.stringify(SAVE_KEY)}, ${JSON.stringify(JSON.stringify(next))}); } catch { return false; } return true; })()`);
    await b.goto(BASE);
    await b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 15000, 'boot reload');
    await sleep(240);
    await unlockAudio();
    await sleep(120);
    return next;
  }
  const pauseSave = (extra = {}) => (s) => {
    s.clockMin = (5 - 1) * 1440 + 12 * 60;
    s.settings.speed = 0;
    s.settings.lang = 'th';
    s.settings.reduceMotion = false;
    s.weather.current = 'SUNNY';
    if (s.crisis) { s.crisis.active = null; s.crisis.queue = []; }
    s.energy.inverter.blackout = false;
    s.energy.relays.AI_NODE.on = true;
    if (s.operator) { s.operator.stamina = 90; s.operator.stress = 20; }
    return Object.assign(s, extra);
  };

  // Reads one explainer in the active tab. `openDetails` clicks the summary like a user first.
  const readWhy = (slot, id, openDetails) => b.eval(`(() => {
    const slot = document.querySelector('#stage .tab.is-active [data-b="${slot}"]');
    const d = slot ? slot.querySelector('details.why[data-why="${id}"]') : null;
    if (!d) return { found: false };
    if (${openDetails ? 'true' : 'false'} && !d.open) d.querySelector('summary').click();
    const card = d.closest('.card-body');
    const de = document.documentElement;
    d.scrollIntoView({ block: 'nearest' });
    const sum = d.querySelector('summary');
    const body = d.querySelector('.why-body');
    return {
      found: true,
      open: d.open,
      summary: sum ? sum.textContent.trim() : '',
      summaryCursor: sum ? getComputedStyle(sum).cursor : '',
      summaryBefore: sum ? getComputedStyle(sum, '::before').content : '',
      title: d.querySelector('.why-title') ? d.querySelector('.why-title').textContent.trim() : '',
      lines: [...d.querySelectorAll('.why-body li')].map((x) => x.textContent.trim()),
      bodyVisible: d.open && !!(body && body.getBoundingClientRect().height > 20),
      slotCount: document.querySelectorAll('#stage .tab.is-active details.why').length,
      doc: { sw: de.scrollWidth, sh: de.scrollHeight, cw: de.clientWidth, ch: de.clientHeight },
      cardScrolls: !!(card && card.scrollHeight > card.clientHeight),
    };
  })()`);
  const sameLines = (got, exp) => got.length === exp.length && got.every((l, i) => l === exp[i]);
  const fits = (doc) => doc.sw <= doc.cw + 1 && doc.sh <= doc.ch + 1;

  // ── A. boot → base save ──────────────────────────────────────────────────────
  await b.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
  await b.viewport(1440, 900);
  await b.goto(BASE);
  await b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 15000, 'boot');
  await sleep(300);
  await unlockAudio();
  await b.click('[data-action="set-speed"][data-speed="0"]');
  await b.waitFor(saveExpr + ' !== null', 5000, 'first save');
  await sleep(200);
  base = JSON.parse(JSON.stringify(await getSave()));
  const stA = await withSave(pauseSave());
  check('fresh save loaded (S17c 4 explainers + S70 season explainer on FARM)', CARDS.length === 5 && Array.isArray(stA.rules) && !!stA.ops && !!stA.ai, JSON.stringify({ rules: stA.rules.length, rulesOn: stA.rules.filter((r) => r.on).length }));

  // ── B. each card: closed → open → matches rationale.js (TH), real numbers, no page scroll ──
  for (const c of CARDS) {
    await openTab(c.tab);
    const closed = await readWhy(c.slot, c.id, false);
    const exp = expected(c.id, stA, 'th');
    check(`${c.tab}: explainer "${c.id}" exists, closed by default, labelled "${exp.summary}"`,
      closed.found && closed.open === false && closed.summary === exp.summary && closed.summaryCursor === 'pointer' && closed.bodyVisible === false,
      JSON.stringify({ found: closed.found, open: closed.open, summary: closed.summary, cursor: closed.summaryCursor }));
    check(`${c.tab}: closed explainer adds no page scroll at 1440×900`, fits(closed.doc), JSON.stringify(closed.doc));
    const opened = await readWhy(c.slot, c.id, true);
    await sleep(120);
    const after = await readWhy(c.slot, c.id, false);
    check(`${c.tab}: opening "${c.id}" shows the rationale lines for the live save (TH)`,
      after.open === true && after.bodyVisible === true && after.title === exp.title && sameLines(after.lines, exp.lines),
      JSON.stringify({ open: after.open, got: after.lines, want: sameLines(after.lines, exp.lines) ? 'match' : exp.lines }));
    check(`${c.tab}: opened explainer is ${exp.lines.length} lines, no STALE, no page scroll at 1440×900`,
      after.lines.length === exp.lines.length && after.lines.every((l) => l.length > 10 && !/STALE/i.test(l) && !/[{}]/.test(l)) && fits(after.doc),
      JSON.stringify({ lines: after.lines.length, doc: after.doc, cardScrolls: after.cardScrolls }));
    await b.shot(`s17c-1440-${c.tab}`);
  }

  // ── C. TH → EN keeps the open details open and swaps the text ───────────────
  await openTab('life');
  await readWhy('whyBackup', 'backup', true);
  await b.click('[data-action="set-lang"][data-lang="en"]');
  await sleep(320);
  const en = await readWhy('whyBackup', 'backup', false);
  const expEn = expected('backup', stA, 'en');
  check('LIFE: switching TH → EN keeps the explainer open and shows English lines',
    en.open === true && en.summary === expEn.summary && en.title === expEn.title && sameLines(en.lines, expEn.lines),
    JSON.stringify({ open: en.open, summary: en.summary, got: en.lines }));
  await b.click('[data-action="set-lang"][data-lang="th"]');
  await sleep(320);

  // ── D. live numbers: FARM (driest bed + tank + rule-02) — watering refreshes while open ──
  const stD = await withSave((s) => {
    pauseSave()(s);
    s.farm.plots.forEach((p, i) => { p.status = 'growing'; p.dead = false; p.moisture = 60 + i; });
    s.farm.plots[0].moisture = 17;
    s.farm.water.tankL = 512;
    s.operator.stamina = 90;
    return s;
  });
  await openTab('farm');
  await readWhy('whyWater', 'water', true);
  await sleep(80);
  const w1 = await readWhy('whyWater', 'water', false);
  const wText = w1.lines.join('\n');
  check('FARM: water explainer shows live numbers (17 % driest bed, 512/1000 L tank, rule-02 35 % / 40 % / 30 min)',
    /17 %/.test(wText) && /512\/1000 L/.test(wText) && /35 %/.test(wText) && /40 %/.test(wText) && /30 นาที/.test(wText) && sameLines(w1.lines, expected('water', stD, 'th').lines),
    wText);
  const plotId = stD.farm.plots[0].id;
  await b.click(`#stage .tab.is-active .plot-row[data-plot="${plotId}"] [data-action="water"]`);
  await sleep(500);
  const stAfter = await getSave();
  const w2 = await readWhy('whyWater', 'water', false);
  check('FARM: watering the driest bed refreshes the open explainer (new driest + 6 L less in the tank)',
    w2.open === true && w2.lines[2] !== w1.lines[2] && !/512\/1000 L/.test(w2.lines[2]) && sameLines(w2.lines, expected('water', stAfter, 'th').lines),
    JSON.stringify({ before: w1.lines[2], after: w2.lines[2], tank: stAfter.farm.water.tankL, want: expected('water', stAfter, 'th').lines[2] }));

  // ── E. AI node: relay off → 0 W + paused wording, still open ─────────────────
  const stE = await withSave(pauseSave());
  await openTab('ai');
  await readWhy('whyAinode', 'ainode', true);
  await sleep(80);
  const a1 = await readWhy('whyAinode', 'ainode', false);
  check('AI: node explainer shows tier power, draw W, RAM/VRAM and "running" while the relay is on',
    /กำลังทำงาน/.test(a1.lines[0]) && /W/.test(a1.lines[0]) && /\/12 GB/.test(a1.lines[1]) && /\/8\.0 GB|\/8 GB/.test(a1.lines[1]) && sameLines(a1.lines, expected('ainode', stE, 'th').lines),
    a1.lines.join(' | '));
  await b.click('#stage .tab.is-active [data-action="toggle-relay"][data-key="AI_NODE"]');
  await sleep(420);
  const stE2 = await getSave();
  const a2 = await readWhy('whyAinode', 'ainode', false);
  check('AI: turning AI_NODE off keeps the explainer open and updates it to 0 W + paused',
    a2.open === true && /รวม 0 W/.test(a2.lines[0]) && /พักอยู่/.test(a2.lines[0]) && stE2.energy.relays.AI_NODE.on === false && sameLines(a2.lines, expected('ainode', stE2, 'th').lines),
    a2.lines[0]);

  // ── F. ENERGY rules capacity at SOLAR Lv 6 → 12 slots ────────────────────────
  const stF = await withSave((s) => {
    pauseSave()(s);
    s.operator.skills.solar.lv = 6;
    return s;
  });
  await openTab('energy');
  await readWhy('whyRules', 'rules', true);
  await sleep(80);
  const r1 = await readWhy('whyRules', 'rules', false);
  const capText = `${stF.rules.length}/12 ช่อง`;
  check('ENERGY: rules explainer reads SOLAR Lv 6 and used/12 slots from state',
    r1.open === true && r1.lines.join('\n').includes('SOLAR Lv 6') && r1.lines.join('\n').includes(capText) && sameLines(r1.lines, expected('rules', stF, 'th').lines),
    r1.lines.join(' | '));

  // ── F2. S70: season explainer on a heat_wave day (day 64) shows the live multipliers, TH → EN ──
  const stH = await withSave((s) => {
    pauseSave()(s);
    s.clockMin = 63 * 1440 + 12 * 60; // day 64 12:00 → heat_wave
    return s;
  });
  await openTab('farm');
  await readWhy('whySeason', 'season', true);
  await sleep(80);
  const h1 = await readWhy('whySeason', 'season', false);
  const hExp = expected('season', stH, 'th');
  const hText = h1.lines.join('\n');
  check('FARM season explainer on day 64 heat_wave: live multipliers (solar ×1.05, ambient +2.0 °C, load ×1.1, soil ×1.15)',
    h1.open === true && /คลื่นความร้อน/.test(hText) && /โซลาร์ ×1\.05 \(105%/.test(hText) && /\+2\.0 °C/.test(hText) && /คอมเพรสเซอร์กินไฟ ×1\.1/.test(hText) && /ดินแห้งเร็ว ×1\.15/.test(hText) && sameLines(h1.lines, hExp.lines),
    hText);
  await b.shot('s17c-1440-season-heatwave');
  await b.click('[data-action="set-lang"][data-lang="en"]');
  await sleep(320);
  const hEn = await readWhy('whySeason', 'season', false);
  check('FARM season explainer stays open on TH → EN and shows English season wording',
    hEn.open === true && /Heat wave — day 64 of the 90-day loop · solar ×1\.05 \(105% of normal yield\)/.test(hEn.lines[0]) && /\+2\.0 °C/.test(hEn.lines[1]) && sameLines(hEn.lines, expected('season', stH, 'en').lines),
    hEn.lines.join(' | '));
  await b.click('[data-action="set-lang"][data-lang="th"]');
  await sleep(320);

  // ── G. 1280×800: closed and opened explainers never scroll the page ──────────
  await b.viewport(1280, 800);
  await sleep(300);
  await b.shot('s17c-1280-energy');
  for (const c of CARDS) {
    await openTab(c.tab);
    const closed = await readWhy(c.slot, c.id, false);
    const opened = await readWhy(c.slot, c.id, true);
    await sleep(100);
    const settled = await readWhy(c.slot, c.id, false);
    check(`1280×800 ${c.tab}: explainer closed + opened keeps the page at 0 scroll`,
      fits(closed.doc) && fits(settled.doc) && opened.open === true && opened.bodyVisible === true,
      JSON.stringify({ closed: closed.doc, open: settled.doc }));
  }
  await openTab('life');
  await b.shot('s17c-1280-life');
  await openTab('energy');

  const errs = b.errors.filter((e) => !/favicon\.ico/.test(String(e)));
  check('no console errors / uncaught exceptions during the whole S17c run', errs.length === 0, JSON.stringify(errs.slice(0, 3)));
} finally {
  await b.close();
}
const passed = results.filter((r) => r.ok).length;
console.log(`\nqa:s17c ${passed}/${results.length} passed`);
if (passed !== results.length) process.exit(1);
