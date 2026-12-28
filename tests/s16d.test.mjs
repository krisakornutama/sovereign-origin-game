// tests/s16d.test.mjs — S16d closing pass: TH/EN completeness for the S16 copy, alert text in both
// languages, and balance invariants for the visitor cast (rewards trimmed, robbery spillover, clue
// informativeness, rare courier payout).

import test from 'node:test';
import assert from 'node:assert/strict';
import DICT, { setLang, t, alertText } from '../src/i18n.js';
import {
  VISITOR_CAST,
  RARE_VISITOR_CAST,
  VISITOR_CLUES,
  VISITOR_INTENTS,
  visitorCluesFor,
  visitorSchedule,
  defaultVisitorState,
} from '../src/visitors.js';

const S16_KEY = /^(home\.|visitor\.|alert\.home_|alert\.visitor_|toast\.home_|toast\.visitor_|war\.cctv\.(subVisitorClip|modeVisitorClip|clipDesc))/;
const THAI = /[\u0E00-\u0E7F]/;
// pure templates / broadcast tags that are intentionally identical in both languages (no words of their own)
const PURE_TEMPLATE = new Set(['alert.home_done', 'alert.visitor_done', 'war.cctv.subVisitorClip']);

test('s16d: every S16 home/visitor copy key exists in TH and EN — Thai has Thai script, EN has none, placeholders match', () => {
  const keys = Object.keys(DICT).filter((k) => S16_KEY.test(k));
  assert.ok(keys.length >= 70, `expected a full S16 dictionary (got ${keys.length} keys)`);
  const missing = [];
  for (const k of keys) {
    const pair = DICT[k];
    if (!Array.isArray(pair) || pair.length < 2) {
      missing.push(`${k}: not a [th, en] pair`);
      continue;
    }
    const [th, en] = pair;
    if (!th || !en) missing.push(`${k}: empty string`);
    if (th && !THAI.test(th) && !PURE_TEMPLATE.has(k)) missing.push(`${k}: TH has no Thai script (${th})`);
    if (en && THAI.test(en)) missing.push(`${k}: EN contains Thai script (${en})`);
    const ph = (s) => (String(s).match(/\{[a-zA-Z]+\}/g) || []).sort().join(',');
    if (ph(th) !== ph(en)) missing.push(`${k}: placeholder mismatch TH{${ph(th)}} vs EN{${ph(en)}}`);
  }
  assert.deepEqual(missing, [], missing.join(' | '));
});

test('s16d: alertText renders home + visitor alerts in TH and EN with localized names — no raw keys or placeholders left', () => {
  const cases = [
    ['alert.home_start', { event: 'knock' }],
    ['alert.home_done', { event: 'leak', choice: 'attend', effects: [{ k: 'waterL', v: -17 }, { k: 'parts', v: -1 }] }],
    ['alert.home_timeout', { event: 'knock', choice: 'timeout', effects: [{ k: 'parts', v: -2 }, { k: 'stress', v: 8 }] }],
    ['alert.visitor_start', { visitor: 'mae', trait: 'kind', rare: false }],
    ['alert.visitor_done', { visitor: 'mae', trait: 'kind', choice: 'greet', effects: [{ k: 'kcalFresh', v: 850 }, { k: 'kcalDry', v: 400 }, { k: 'stress', v: -4 }, { k: 'xp', v: 5 }] }],
    ['alert.visitor_done', { visitor: 'hood', trait: 'unknown', choice: 'greet', effects: [{ k: 'kcalDry', v: -2100 }, { k: 'kcalFresh', v: -700 }, { k: 'parts', v: -2 }, { k: 'hp', v: -5 }, { k: 'stress', v: 16 }] }],
    ['alert.visitor_turned', { visitor: 'fah', trait: 'needy', choice: 'turn_away' }],
    ['alert.visitor_timeout', { visitor: 'courier', trait: 'unknown', choice: 'ignore' }],
  ];
  for (const [titleKey, titleParams] of cases) {
    const alert = { event_key: `K:${titleKey}`, titleKey, titleParams };
    const out = {};
    for (const lang of ['th', 'en']) {
      setLang(lang);
      const s = alertText(alert, null);
      out[lang] = s;
      assert.ok(s && s.length > 4, `${lang} ${titleKey} produced text`);
      assert.ok(!s.includes(titleKey) && !/\{[a-zA-Z]+\}/.test(s), `${lang} ${titleKey} → ${s}`);
      if (titleParams.visitor) {
        const name = t(`visitor.persona.${titleParams.visitor}.name`);
        const trait = t(`visitor.trait.${titleParams.trait}`);
        assert.ok(s.includes(name) && s.includes(trait), `${lang} ${titleKey} names the persona ${name}/${trait} → ${s}`);
      }
      if (titleParams.event) {
        const evName = t(`home.${titleParams.event}.name`);
        assert.ok(s.includes(evName), `${lang} ${titleKey} names the event ${evName} → ${s}`);
      }
    }
    assert.notEqual(out.th, out.en, `${titleKey} speaks a different language in TH vs EN`);
  }
  setLang('th');
});

test('s16d: balance — friendly chains still grow, hostile robberies escalate, and a robbery can spill into fresh stores', () => {
  // Friendly / neutral: stage 2 must never be worse than the first gift (the trust chain has to pay off)
  for (const p of VISITOR_CAST.filter((x) => x.intent !== 'hostile')) {
    const value = (ops) => {
      const m = Object.fromEntries(ops);
      return (m.kcalFresh || 0) + (m.kcalDry || 0) + (m.parts || 0) * 500 + (m.xp || 0) * 20 + (m.stress || 0) * 10;
    };
    const first = value(p.outcomes[0]);
    const last = value(p.outcomes[p.outcomes.length - 1]);
    assert.ok(last > first, `${p.id}: later gift ${last} beats the first ${first}`);
    assert.ok(first > 0, `${p.id}: every friendly visit is a net gift`);
  }
  // Hostile: the emboldened second robbery takes strictly more than the first
  for (const p of VISITOR_CAST.filter((x) => x.intent === 'hostile')) {
    const rob = (ops) => {
      const m = Object.fromEntries(ops);
      return Math.abs(m.dryPct || 0) * 1000 + Math.abs(m.kcalDry || 0) + Math.abs(m.parts || 0) * 500 + Math.abs(m.hp || 0) * 100 + (m.stress || 0) * 10;
    };
    assert.ok(rob(p.outcomes[1]) > rob(p.outcomes[0]), `${p.id}: the return robbery hits harder`);
    const o0 = Object.fromEntries(p.outcomes[0]);
    assert.ok(o0.dryPct <= -8 && o0.kcalDry <= -600, `${p.id}: first robbery carries off real dry stores even from an empty pantry`);
  }
  // Rare courier stays a standout reward (better than any single regular gift)
  const courier = RARE_VISITOR_CAST[0].outcomes[0];
  const cVal = Object.fromEntries(courier);
  assert.ok(cVal.kcalDry >= 1200 && cVal.kcalFresh >= 500 && cVal.parts >= 2, 'rare courier is a big supply drop');
});

test('s16d: clue balance — feed is the friendly tell but not a guarantee, and hostiles can fake it', () => {
  const wsum = (p) => VISITOR_CLUES.reduce((a, c) => a + (p.clueWeights[c] || 0), 0);
  // independent expectation: feed on the primary roll, or as the 45 % second clue when the primary was something else
  const expectedFeed = (p) => {
    const tot = wsum(p);
    const wf = p.clueWeights.feed / tot;
    let e = wf;
    for (const c of VISITOR_CLUES) {
      if (c === 'feed') continue;
      const wc = p.clueWeights[c] / tot;
      e += wc * 0.45 * (wf / (1 - wc));
    }
    return e;
  };
  const rates = {};
  for (const p of VISITOR_CAST) {
    let sc = 0;
    let tot = 0;
    for (let d = 1; d <= 800; d++) {
      const clues = visitorCluesFor(p, 4242, d, 0);
      tot++;
      if (clues.some((c) => c.id === 'feed')) sc++;
    }
    rates[p.id] = sc / tot;
    const exp = expectedFeed(p);
    assert.ok(Math.abs(rates[p.id] - exp) < 0.06, `${p.id}: feed appears at its expected share (${rates[p.id].toFixed(2)} vs ${exp.toFixed(2)})`);
    if (p.intent === 'hostile') assert.ok(rates[p.id] > 0 && rates[p.id] < 0.12, `${p.id}: a hostile occasionally fakes feed, but rarely (${rates[p.id].toFixed(3)})`);
  }
  const hostileRate = VISITOR_CAST.filter((p) => p.intent === 'hostile').reduce((a, p) => a + rates[p.id], 0);
  const allRate = VISITOR_CAST.reduce((a, p) => a + rates[p.id], 0);
  const pHostileGivenFeed = hostileRate / allRate;
  assert.ok(pHostileGivenFeed > 0.02 && pHostileGivenFeed < 0.1, `greeting on feed is usually safe but not a sure thing (P(hostile|feed)=${pHostileGivenFeed.toFixed(3)})`);
  // feeding is far more common among friendly personas than hostile ones
  const benignRate = VISITOR_CAST.filter((p) => p.intent !== 'hostile').reduce((a, p) => a + rates[p.id], 0);
  assert.ok(benignRate > hostileRate * 8, 'feed points strongly — but not absolutely — toward a friendly visitor');
  setLang('th');
});

test('s16d: visitor intent spread and rare-day rate over a long horizon', () => {
  let rareDays = 0;
  const seen = new Set();
  const days = 365;
  // S71: neutral timing override — storm-cancelled days are covered by tests/s71Time.test.mjs.
  const BASE = { weather: false, persona: false };
  for (let d = 1; d <= days; d++) {
    const rows = visitorSchedule(0x516d00, d, BASE);
    assert.ok(rows.length >= 1 && rows.length <= 2, `day ${d} has 1–2 visitors`);
    for (const r of rows) {
      seen.add(r.visitorId);
      if (r.rare) rareDays++;
      assert.ok(VISITOR_INTENTS.includes(r.intent));
    }
    const regular = rows.filter((r) => !r.rare);
    assert.equal(regular.length, 1, `day ${d} has exactly one regular visitor`);
  }
  for (const p of VISITOR_CAST) assert.ok(seen.has(p.id), `${p.id} shows up within a year`);
  assert.ok(rareDays > days * 0.1 && rareDays < days * 0.3, `rare courier comes on roughly 1 day in 5 (got ${rareDays}/${days})`);
});

test('s16d: default visitor state shape is untouched by balance work (all stats zeroed, no trust/heat)', () => {
  const d = defaultVisitorState();
  assert.deepEqual(Object.keys(d).sort(), ['event', 'heat', 'log', 'met', 'refused', 'stats', 'trust']);
  assert.equal(d.event, null);
  assert.deepEqual(Object.values(d.stats), Object.values(d.stats).map(() => 0));
  assert.deepEqual(d.trust, {});
  assert.deepEqual(d.heat, {});
});
