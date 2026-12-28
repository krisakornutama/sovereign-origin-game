// tests/s17c.test.mjs — S17c "why?" rationale pass: explainers are pure, interpolate live facts
// (backup 03:00 / Restore Drill, watering + rule-02, AI node draw/RAM/VRAM, rule capacity),
// exist in TH and EN, and never show STALE placeholder text.

import test from 'node:test';
import assert from 'node:assert/strict';
import { loadSeed } from '../src/seed.js';
import { createInitialState } from '../src/state.js';
import { setLang, t, hasKey } from '../src/i18n.js';
import { WHY_IDS, whyFacts, whyTitle, whyLines } from '../src/rationale.js';
import { ruleCapacity } from '../src/rules.js';
import { aiUsage } from '../src/ai.js';

const seed = await loadSeed();
const clone = (x) => JSON.parse(JSON.stringify(x));
const mkState = () => createInitialState(seed, { seedInt: 0x517c01 });

test('s17c: every WHY id has a title, a summary, and TH/EN lines with no unfilled params or STALE text', () => {
  // S70 added 'season' (why season explainer on the FARM cold-chain card)
  assert.deepEqual(WHY_IDS, ['backup', 'water', 'ainode', 'rules', 'season']);
  const st = mkState();
  for (const id of WHY_IDS) {
    for (const lang of ['th', 'en']) {
      setLang(lang);
      assert.ok(hasKey(`why.${id === 'ainode' ? 'ai' : id}.title`), `why.${id === 'ainode' ? 'ai' : id}.title`);
      assert.ok(hasKey('why.summary'), 'why.summary');
      const title = whyTitle(id);
      const lines = whyLines(id, st, seed);
      assert.ok(title.length > 4, `${id} title`);
      assert.ok(lines.length >= 2, `${id} lines (${lang})`);
      for (const l of lines) {
        assert.ok(l.length > 10, `${id} line too short: ${l}`);
        assert.ok(!/[{}]/.test(l), `${id} has an unfilled param (${lang}): ${l}`);
        assert.ok(!/STALE/i.test(l), `${id} shows STALE text (${lang}): ${l}`);
      }
    }
  }
  setLang('th');
  assert.notDeepEqual(whyLines('backup', st, seed), (setLang('en'), whyLines('backup', st, seed)));
  setLang('th');
  assert.deepEqual(whyLines('water', st, seed), whyLines('water', st, seed), 'deterministic');
});

test('s17c: backup explainer interpolates the backup hour, watchdog cadence, and live drill/backup state', () => {
  const st = mkState();
  setLang('th');
  const s4 = clone(seed);
  s4.constants.backupHour = 4;
  s4.constants.watchdogEveryGameMin = 45;
  st.ops.watchdogChecks = 7;
  st.ops.lastWatchdogClock = 3 * 1440 + 5 * 60 + 30;
  st.ops.lastBackup = { day: 4, clock: 3 * 1440 + 3 * 60, status: 'OK' };
  st.ops.restoreDrill = { lastDrillDay: 0, verified: true, lastDrillClock: 0 };
  const okText = whyLines('backup', st, s4).join('\n');
  assert.match(okText, /4:00/);
  assert.match(okText, /45/);
  assert.match(okText, /\b7\b/);
  assert.match(okText, /D4 05:30/);
  assert.match(okText, /สำเร็จ/);
  assert.match(okText, /ผ่านแล้ว/);
  // default seed = 03:00 backup, every 60 game minutes; failed backup + unverified drill flip the wording
  const s3 = clone(seed);
  st.ops.lastBackup = { day: 4, clock: 3 * 1440 + 3 * 60, status: 'FAILED' };
  st.ops.restoreDrill = { lastDrillDay: 0, verified: false, lastDrillClock: 0 };
  const failText = whyLines('backup', st, s3).join('\n');
  assert.match(failText, /3:00/);
  assert.match(failText, /60/);
  assert.match(failText, /ล้มเหลว/);
  assert.match(failText, /ยังไม่ผ่าน/);
  assert.equal(whyFacts(st, s3).backupHour, 3);
  assert.equal(whyFacts(st, s3).watchdogMin, 60);
});

test('s17c: water explainer reads rule-02 thresholds/duration/on-state, the driest bed and the tank from state', () => {
  const st = mkState();
  setLang('th');
  const r2 = st.rules.find((r) => r.id === 'rule-02');
  assert.ok(r2, 'rule-02 exists in the seed rules');
  st.farm.plots.forEach((p, i) => { p.moisture = 60 + i; });
  st.farm.plots[2].moisture = 17;
  st.farm.water.tankL = 512;
  r2.on = true;
  const text = whyLines('water', st, seed).join('\n');
  assert.match(text, /\+12 %/);
  assert.match(text, /84 %/);
  assert.match(text, /6 ลิตร/);
  assert.match(text, /17 %/);
  assert.match(text, /512\/1000 L/);
  // thresholds come from rule-02 itself (35 %, 40 %, 30 min in the seed) — mutate them and the text follows
  r2.conditions.find((c) => c.metric === 'SOIL_MOISTURE').value = 42;
  r2.conditions.find((c) => c.metric === 'BATT_SOC').value = 55;
  r2.actions.find((a) => a.target === 'WATER_PUMP').durationMin = 25;
  r2.on = false;
  const changed = whyLines('water', st, seed).join('\n');
  assert.match(changed, /42 %/);
  assert.match(changed, /55 %/);
  assert.match(changed, /25 นาที/);
  assert.match(changed, /ปิดอยู่/);
  assert.equal(whyFacts(st, seed).soilBelow, 42);
});

test('s17c: AI node explainer matches aiUsage (idle W, draw W, RAM/VRAM) and the paused wording when the node is off', () => {
  const st = mkState();
  setLang('th');
  st.energy.relays.AI_NODE.on = true;
  st.energy.inverter.blackout = false;
  const on = aiUsage(st, seed);
  assert.equal(on.running, true);
  const onText = whyLines('ainode', st, seed).join('\n');
  assert.match(onText, new RegExp(`${on.basePowerW} W`));
  assert.match(onText, new RegExp(`รวม ${on.drawW} W`));
  assert.match(onText, new RegExp(`${on.ramGB.toFixed(1)}/${on.ramMaxGB} GB`));
  assert.match(onText, new RegExp(`${on.vramGB.toFixed(1)}/${on.vramMaxGB} GB`));
  assert.match(onText, /กำลังทำงาน/);
  // relay off → 0 W, paused wording, RAM/VRAM 0
  st.energy.relays.AI_NODE.on = false;
  const off = aiUsage(st, seed);
  assert.equal(off.drawW, 0);
  const offText = whyLines('ainode', st, seed).join('\n');
  assert.match(offText, /รวม 0 W/);
  assert.match(offText, /พักอยู่/);
  assert.match(offText, /0\.0\/12 GB/);
});

test('s17c: rules explainer reports live solar level and used/capacity slots (4 → 8 → 12)', () => {
  const st = mkState();
  setLang('th');
  st.rules = st.rules.slice(0, 4);
  for (const [lv, cap] of [[1, 4], [2, 4], [3, 8], [5, 8], [6, 12], [9, 12]]) {
    st.operator.skills.solar.lv = lv;
    assert.equal(ruleCapacity(st), cap, `capacity at lv ${lv}`);
    const text = whyLines('rules', st, seed).join('\n');
    assert.match(text, new RegExp(`SOLAR Lv ${lv}`));
    assert.match(text, new RegExp(`4/${cap} ช่อง`));
  }
  st.operator.skills.solar.lv = 6;
  st.rules = st.rules.concat([{ id: 'rule-custom-1', on: true }, { id: 'rule-custom-2', on: true }]);
  assert.match(whyLines('rules', st, seed).join('\n'), /6\/12 ช่อง/);
  assert.equal(whyFacts(st, seed).rulesUsed, 6);
});
