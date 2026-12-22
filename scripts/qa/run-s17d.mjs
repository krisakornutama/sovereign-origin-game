// scripts/qa/run-s17d.mjs — S17d browser QA: rule preset library in the real app (1440×900, then 1280×800).
// Covers:
//   - AUTOMATION RULES card: PRESETS button next to + ADD RULE; panel closed by default, opens inside the card
//   - panel: 4 categories, 9 presets, each with name + plain-language desc + IF → THEN tokens + ADD
//   - clicking ADD adds a normal rule row (PRESET tag, name), increments RULES chip/slots, saves presetId,
//     marks the row "เพิ่มแล้ว" and removes its ADD button (no duplicate path)
//   - the added preset toggles off/on, survives reload (presetId persisted, panel re-opens), deletes, and can be re-added
//   - slots full: with SOLAR Lv 6 (cap 12) adding presets until 12 rules turns the rest into "ช่องเต็ม" (no ADD)
//   - TH → EN panel labels; 1440×900 + 1280×800 no page scroll; console errors: []
// Usage: start `npm run dev` (or set QA_URL), then `node scripts/qa/run-s17d.mjs`. Screenshots → .qa/s17d-*.png.
import { launch, sleep } from './cdp.mjs';
import { setLang, t } from '../../src/i18n.js';
import { RULE_PRESETS } from '../../src/rules.js';

const BASE = (process.env.QA_URL || 'http://localhost:5173/') + '?incident=0';
const SAVE_KEY = 'sovereign-origin-os.save.v1';
const results = [];
function check(name, cond, detail = '') {
  results.push({ name, ok: !!cond, detail });
  const text = detail ? String(detail).replace(/\s+/g, ' ') : '';
  console.log(`${cond ? 'ok  ' : 'FAIL'} ${name}${text ? ` — ${text.slice(0, 320)}` : ''}`);
}
const L = (lang, key, params) => { setLang(lang); return t(key, params); };
setLang('th');

const b = await launch({ port: 9382, profile: 'profile-s17d' });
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
    await sleep(280);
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
    s.settings.ruleEditorOpen = false;
    s.settings.presetsOpen = false;
    s.weather.current = 'SUNNY';
    if (s.crisis) { s.crisis.active = null; s.crisis.queue = []; }
    s.energy.inverter.blackout = false;
    return Object.assign(s, extra);
  };
  const readPanel = () => b.eval(`(() => {
    const tab = document.querySelector('#stage .tab.is-active');
    const card = tab ? tab.querySelector('.rules-card') : null;
    const panel = tab ? tab.querySelector('[data-b="rulePresets"]') : null;
    const btn = tab ? tab.querySelector('[data-b="presetsBtn"]') : null;
    const addBtn = tab ? tab.querySelector('[data-action="toggle-rule-editor"]') : null;
    const de = document.documentElement;
    if (!panel || !card) return { found: false };
    const cr = card.getBoundingClientRect();
    const pr = panel.getBoundingClientRect();
    return {
      found: true,
      hidden: panel.hidden,
      display: getComputedStyle(panel).display,
      hasBtn: !!btn,
      btnText: btn ? btn.textContent.trim() : '',
      btnExpanded: btn ? btn.getAttribute('aria-expanded') : '',
      hasAddRule: !!addBtn,
      cats: [...panel.querySelectorAll('.preset-group')].map((g) => g.getAttribute('data-cat')),
      rows: [...panel.querySelectorAll('.preset-row')].map((r) => ({
        id: r.getAttribute('data-preset'),
        name: r.querySelector('.preset-name')?.textContent.trim() || '',
        desc: r.querySelector('.preset-desc')?.textContent.trim() || '',
        expr: r.querySelector('.rule-expr')?.textContent.trim() || '',
        add: !!r.querySelector('[data-action="add-preset"]'),
        status: r.querySelector('.preset-status')?.textContent.trim() || '',
      })),
      cardBg: getComputedStyle(card).backgroundColor,
      panelInCard: pr.left >= cr.left - 1 && pr.right <= cr.right + 1 && pr.top >= cr.top - 1 && pr.bottom <= cr.bottom + 1,
      panelVisible: pr.width > 50 && pr.height > 30,
      doc: { sw: de.scrollWidth, sh: de.scrollHeight, cw: de.clientWidth, ch: de.clientHeight },
      rules: [...tab.querySelectorAll('.rules-list .rule-row')].map((r) => ({
        name: r.querySelector('.rule-name')?.textContent.trim() || '',
        tag: r.querySelector('.rule-custom-tag')?.textContent.trim() || '',
        id: r.querySelector('[data-action="toggle-rule"]')?.getAttribute('data-id') || '',
        on: !!r.querySelector('.toggle.is-on'),
      })),
      slots: tab.querySelector('[data-b="ruleSlots"]')?.textContent.trim() || '',
      chip: tab.querySelector('[data-b="rulesChip"]')?.textContent.trim() || '',
    };
  })()`);
  const clickAdd = async (id) => {
    await b.click(`#stage .tab.is-active .preset-row[data-preset="${id}"] [data-action="add-preset"]`);
    await sleep(320);
  };
  const fits = (doc) => doc.sw <= doc.cw + 1 && doc.sh <= doc.ch + 1;

  // ── A. boot → base save (SOLAR Lv 3 → cap 8 so 4 preset slots are free) ──────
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
  await withSave((s) => { pauseSave()(s); s.operator.skills.solar.lv = 3; return s; });
  await openTab('energy');

  // ── B. panel closed by default; PRESETS opens it next to + ADD RULE ──────────
  const closed = await readPanel();
  check('ENERGY: PRESETS button sits next to + ADD RULE; preset panel is closed by default',
    closed.found && closed.hasBtn && closed.btnText === L('th', 'rule.presets.btn') && closed.btnExpanded === 'false' && closed.hasAddRule && closed.hidden === true && closed.display === 'none',
    JSON.stringify({ btn: closed.btnText, expanded: closed.btnExpanded, hidden: closed.hidden }));
  await b.click('#stage .tab.is-active [data-b="presetsBtn"]');
  await sleep(280);
  const open = await readPanel();
  const addedAtOpen = open.rules.length;
  check('ENERGY: clicking PRESETS opens the panel inside the rules card (no modal)',
    open.hidden === false && open.display !== 'none' && open.panelVisible && open.panelInCard && open.btnExpanded === 'true',
    JSON.stringify({ visible: open.panelVisible, inCard: open.panelInCard, expanded: open.btnExpanded }));
  check(`ENERGY: panel lists all ${RULE_PRESETS.length} presets in 4 categories, each with name, desc, IF → THEN and ADD`,
    open.cats.join(',') === 'power,farm,cold,operator' && open.rows.length === RULE_PRESETS.length &&
      open.rows.every((r) => r.name.length > 3 && r.desc.length > 10 && /\bIF\b/.test(r.expr) && /\bTHEN\b/.test(r.expr) && (r.add || r.status)),
    JSON.stringify({ cats: open.cats, rows: open.rows.length, first: open.rows[0] }));
  check('ENERGY: presets are opt-in — fresh 4 seed rules, no preset row added, panel does not scroll the page at 1440×900',
    addedAtOpen === 4 && open.rules.every((r) => r.tag !== L('th', 'rule.presets.tag')) && open.rows.every((r) => r.add && r.id !== '') && fits(open.doc) && open.slots === L('th', 'rule.slots', { n: 4, max: 8 }),
    JSON.stringify({ rules: addedAtOpen, slots: open.slots, doc: open.doc }));
  await b.shot('s17d-1440-presets');

  // ── C. ADD a preset → new rule row (PRESET tag) + saved presetId + ADDED chip ──
  await clickAdd('preset-night-lights');
  let st = await getSave();
  const afterAdd = await readPanel();
  const newRule = st.rules.find((r) => r.presetId === 'preset-night-lights');
  const addedRow = afterAdd.rules.find((r) => r.name.includes(L('th', 'preset.nightLights.name')));
  const addedPresetRow = afterAdd.rows.find((r) => r.id === 'preset-night-lights');
  check('ADD preset-night-lights: state gains a custom rule with presetId, bilingual name and enabled=true',
    st.rules.length === 5 && !!newRule && newRule.custom === true && newRule.enabled === true && newRule.name.th === L('th', 'preset.nightLights.name') && newRule.name.en === L('en', 'preset.nightLights.name') && newRule.conditions.length === 2 && newRule.actions[0].target === 'LIGHTS',
    JSON.stringify(newRule && { id: newRule.id, presetId: newRule.presetId, name: newRule.name, join: newRule.join }));
  const chip5 = `${st.rules.filter((r) => r.enabled).length}/5`;
  check('UI shows the new rule row tagged PRESET, 5 rules, slots 5/8, and the preset row switches to "เพิ่มแล้ว" without ADD',
    !!addedRow && addedRow.tag === L('th', 'rule.presets.tag') && addedRow.on === true && afterAdd.rules.length === 5 && afterAdd.slots === L('th', 'rule.slots', { n: 5, max: 8 }) && afterAdd.chip === chip5 &&
      addedPresetRow.add === false && addedPresetRow.status === L('th', 'rule.presets.added') && afterAdd.rows.filter((r) => r.id !== 'preset-night-lights').every((r) => r.add),
    JSON.stringify({ row: addedRow, slots: afterAdd.slots, presetRow: addedPresetRow }));
  check('panel stays open and the page does not scroll after adding a preset at 1440×900', afterAdd.hidden === false && fits(afterAdd.doc), JSON.stringify(afterAdd.doc));

  // ── D. toggle off/on the added preset (normal custom-rule controls) ──────────
  const ruleId = newRule.id;
  await b.click(`#stage .tab.is-active [data-action="toggle-rule"][data-id="${ruleId}"]`);
  await sleep(300);
  st = await getSave();
  const offRow = (await readPanel()).rules.find((r) => r.id === ruleId);
  check('toggling the preset rule off persists enabled=false and dims the row',
    st.rules.find((r) => r.id === ruleId).enabled === false && !!offRow && offRow.on === false, JSON.stringify(offRow));
  await b.click(`#stage .tab.is-active [data-action="toggle-rule"][data-id="${ruleId}"]`);
  await sleep(300);
  st = await getSave();
  check('toggling it back on persists enabled=true', st.rules.find((r) => r.id === ruleId).enabled === true, '');

  // ── E. reload: preset rule + open panel persist ───────────────────────────────
  const savedAfter = JSON.parse(JSON.stringify(st));
  await withSave((s) => { pauseSave()(s); s.operator.skills.solar.lv = 3; s.rules = savedAfter.rules.map((r) => ({ ...r })); s.settings.presetsOpen = true; return s; });
  await openTab('energy');
  const re = await readPanel();
  const reRule = re.rules.find((r) => r.name.includes(L('th', 'preset.nightLights.name')));
  const rePreset = re.rows.find((r) => r.id === 'preset-night-lights');
  check('reload: the preset rule is still there (PRESET tag), the panel remembers it was open, and the row still shows "เพิ่มแล้ว"',
    !!reRule && reRule.tag === L('th', 'rule.presets.tag') && re.hidden === false && rePreset.add === false && rePreset.status === L('th', 'rule.presets.added') && re.rules.length === 5,
    JSON.stringify({ rule: reRule, hidden: re.hidden, preset: rePreset && rePreset.status }));

  // ── F. EN labels in the open panel ────────────────────────────────────────────
  await b.click('[data-action="set-lang"][data-lang="en"]');
  await sleep(320);
  const en = await readPanel();
  const enRow = en.rows.find((r) => r.id === 'preset-night-lights');
  check('EN: panel labels and preset rows switch to English (ADDED chip stays, other rows show ADD)',
    en.hidden === false && en.btnText === L('en', 'rule.presets.btn') && en.rows.length === RULE_PRESETS.length && enRow.name === L('en', 'preset.nightLights.name') && enRow.status === L('en', 'rule.presets.added') && en.rows.filter((r) => r.id !== 'preset-night-lights').every((r) => r.add),
    JSON.stringify({ name: enRow.name, status: enRow.status }));
  await b.click('[data-action="set-lang"][data-lang="th"]');
  await sleep(320);

  // ── G. delete the preset rule → row returns to ADD ───────────────────────────
  await b.click(`#stage .tab.is-active [data-action="delete-rule"][data-id="${ruleId}"]`);
  await sleep(160);
  await b.waitFor(`document.querySelectorAll('#stage .tab.is-active .rules-list .rule-row').length === 4`, 3000, 'rules list back to 4 rows').catch(() => {});
  await sleep(160);
  st = await getSave();
  const afterDel = await readPanel();
  const delRow = afterDel.rows.find((r) => r.id === 'preset-night-lights');
  check('deleting the preset rule removes it from state, slots drop to 4/8, and the preset row shows ADD again',
    st.rules.length === 4 && !st.rules.some((r) => r.presetId === 'preset-night-lights') && afterDel.rules.length === 4 && afterDel.slots === L('th', 'rule.slots', { n: 4, max: 8 }) && delRow.add === true && delRow.status === '',
    JSON.stringify({ rules: st.rules.length, slots: afterDel.slots, presetRow: delRow }));

  // ── H. slots full: SOLAR Lv 6 (cap 12) — add 8 presets, the 9th becomes "ช่องเต็ม" ──
  await withSave((s) => { pauseSave()(s); s.operator.skills.solar.lv = 6; s.settings.presetsOpen = true; return s; });
  await openTab('energy');
  const order = ['preset-night-lights', 'preset-low-sun-ai', 'preset-crit-batt-cameras', 'preset-surplus-diversion', 'preset-sun-water', 'preset-dawn-water', 'preset-freezer-warm', 'preset-batt-low-alert'];
  for (const id of order) await clickAdd(id);
  const full = await readPanel();
  st = await getSave();
  const last = full.rows.find((r) => r.id === 'preset-stress-alert');
  const chip12 = `${st.rules.filter((r) => r.enabled).length}/12`;
  check('slots full: after 8 adds (12/12) the remaining preset shows "ช่องเต็ม" with no ADD button, and state has 12 rules (8 with presetId)',
    st.rules.length === 12 && st.rules.filter((r) => r.presetId).length === 8 && full.rules.length === 12 && full.slots === L('th', 'rule.slots', { n: 12, max: 12 }) && full.chip === chip12 &&
      last.add === false && last.status === L('th', 'rule.presets.full') && full.rows.filter((r) => r.id !== 'preset-stress-alert').every((r) => r.add === false && r.status === L('th', 'rule.presets.added')) && fits(full.doc),
    JSON.stringify({ rules: st.rules.length, presets: st.rules.filter((r) => r.presetId).length, slots: full.slots, last: last && last.status, doc: full.doc }));
  await b.shot('s17d-1440-full');

  // ── I. 1280×800 with the panel open ───────────────────────────────────────────
  await b.viewport(1280, 800);
  await sleep(320);
  const small = await readPanel();
  check('1280×800: panel open inside the rules card, no page scroll, panel reachable inside the card',
    small.hidden === false && small.panelInCard && small.panelVisible && fits(small.doc),
    JSON.stringify({ inCard: small.panelInCard, doc: small.doc }));
  await b.shot('s17d-1280-presets');
  await openTab('farm');
  const errs = b.errors.filter((e) => !/favicon\.ico/.test(String(e)));
  check('no console errors / uncaught exceptions during the whole S17d run', errs.length === 0, JSON.stringify(errs.slice(0, 3)));
} finally {
  await b.close();
}
const passed = results.filter((r) => r.ok).length;
console.log(`\nqa:s17d ${passed}/${results.length} passed`);
if (passed !== results.length) process.exit(1);
