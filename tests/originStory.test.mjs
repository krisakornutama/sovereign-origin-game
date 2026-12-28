// tests/originStory.test.mjs — Scope M "The Origin Will": prologue frames, predecessor archive
// beats, context-aware knock / visitor narratives and short in-world causes for crop / spoilage loss.
// Pure logic only (no DOM); TH/EN copy is checked through src/i18n.js keys.

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  PROLOGUE_FRAMES,
  defaultOriginState,
  hydrateOrigin,
  ARCHIVE_BEATS,
  stepOriginStory,
  weatherKind,
  isBlackout,
  porchLightsOn,
  knockNarrative,
  visitorNarrative,
  visitorResultEchoKey,
  visitorMemory,
  knockMemory,
  DAY90_EPILOGUE_KEY,
  cropDeathCause,
  spoilageCause,
} from '../src/originStory.js';
import { setLang, t, tIn, hasKey, alertText } from '../src/i18n.js';
setLang('th');

const state = (over = {}) => ({
  status: 'playing',
  clockMin: 360,
  stats: { alertsSent: 0, crises: 0 },
  alerts: [],
  alertState: {},
  origin: defaultOriginState(),
  weather: { current: 'SUNNY', main: 'SUNNY' },
  energy: {
    inverter: { blackout: false },
    relays: { LIGHTS: { on: false }, FREEZER: { on: true } },
  },
  ...over,
});

const dayClock = (day) => (day - 1) * 1440 + 360;

test('prologue: exactly 4 refined frames with TH + EN copy for every slot and no rescue framing', () => {
  assert.equal(PROLOGUE_FRAMES.length, 4);
  assert.deepEqual(PROLOGUE_FRAMES.map((f) => f.id), ['day0', 'archive', 'mission', 'ready']);
  for (const f of PROLOGUE_FRAMES) {
    for (const k of [f.tagKey, f.titleKey, f.bodyKey]) {
      assert.ok(hasKey(k), `missing i18n key ${k}`);
      for (const lang of ['th', 'en']) assert.ok(tIn(lang, k).trim().length > 0, `${k} ${lang} empty`);
    }
  }
  const day90 = t('prologue.f2.body');
  assert.ok(day90.includes('DAY 90'), 'mission frame names DAY 90');
  assert.ok(/road opens|ถนนจะเปิด/.test(tIn('en', 'prologue.f2.body') + day90), 'Day 90 framing = the road opens');
  assert.ok(/ผู้ขอ|supplicant/i.test(day90 + tIn('en', 'prologue.f2.body')));
  assert.ok(/ผู้ที่ยืนได้ด้วยตัวเอง|stands on their own/i.test(day90 + tIn('en', 'prologue.f2.body')));
  assert.ok(PROLOGUE_FRAMES.every((f) => {
    const text = `${t(f.titleKey)} ${t(f.bodyKey)} ${tIn('en', f.titleKey)} ${tIn('en', f.bodyKey)}`;
    return !/รอการช่วยเหลือ|รอใครมาช่วย|will be rescued|someone will save|waiting to be saved/i.test(text);
  }), 'prologue never frames the goal as waiting for rescue');
  for (const k of ['prologue.kicker', 'prologue.aria', 'prologue.step', 'prologue.skipHint', 'prologue.skip', 'prologue.next', 'prologue.begin', 'title.btn.prologue', 'about.prologue.btn']) {
    assert.ok(hasKey(k), `missing prologue chrome key ${k}`);
  }
  assert.ok(t('prologue.step', { i: 2, n: 4 }).includes('2') && t('prologue.step', { i: 2, n: 4 }).includes('4'));
});

test('origin state: default shape, defensive hydration and legacy save migration (no auto-show / no log burst)', () => {
  assert.deepEqual(defaultOriginState(), { prologueSeen: false, archiveSeen: [], crisisSurvived: false });
  assert.deepEqual(hydrateOrigin(undefined), defaultOriginState());
  assert.deepEqual(hydrateOrigin('garbage'), defaultOriginState());
  assert.equal(hydrateOrigin({ prologueSeen: true }).prologueSeen, true);
  assert.deepEqual(hydrateOrigin({ archiveSeen: ['day1', 'bogus', 'day1', 7, null] }).archiveSeen, ['day1']);
  assert.equal(hydrateOrigin({ crisisSurvived: 1 }).crisisSurvived, false);

  // Legacy save (no origin field): prologue must not auto-show; already-passed beats are marked seen.
  const legacy = hydrateOrigin(undefined, { legacy: true, clockMin: dayClock(30) + 5, crises: 1 });
  assert.equal(legacy.prologueSeen, true);
  assert.equal(legacy.crisisSurvived, true);
  assert.deepEqual([...legacy.archiveSeen].sort(), ['after_crisis', 'day1', 'day30', 'day7']);
  // Fresh save stays fresh even if hydrateOrigin is called with a non-legacy context.
  const fresh = hydrateOrigin(undefined, { legacy: false, clockMin: dayClock(60) });
  assert.equal(fresh.prologueSeen, false);
  assert.deepEqual(fresh.archiveSeen, []);
});

test('archive: 6 beats fire once each, at most one per tick, as quiet info alerts with no balance changes', () => {
  assert.equal(ARCHIVE_BEATS.length, 6);
  assert.deepEqual(ARCHIVE_BEATS.map((b) => b.id), ['day1', 'day7', 'day30', 'day60', 'after_crisis', 'day90']);
  assert.equal(ARCHIVE_BEATS[0].clock, 360);
  assert.equal(ARCHIVE_BEATS[1].clock, 9000);
  assert.equal(ARCHIVE_BEATS[2].clock, 42120);
  assert.equal(ARCHIVE_BEATS[3].clock, 85320);
  assert.equal(ARCHIVE_BEATS[5].clock, 128520);
  for (const b of ARCHIVE_BEATS) {
    const k = `alert.archive.${b.id}`;
    assert.ok(hasKey(k), `missing archive alert key ${k}`);
    assert.ok(t(k).length > 10 && tIn('en', k).length > 10);
  }

  const s = state();
  const before = JSON.stringify(s);
  const ev1 = [];
  assert.equal(stepOriginStory(s, 123, ev1), 'day1');
  assert.equal(ev1.length, 1);
  assert.equal(ev1[0].type, 'alert');
  assert.equal(ev1[0].alert.severity, 'info');
  assert.equal(ev1[0].alert.event_key, 'ARCHIVE:day1');
  assert.equal(ev1[0].alert.titleKey, 'alert.archive.day1');
  assert.equal(ev1[0].alert.source, 'archive');
  assert.equal(ev1[0].alert.sent, true);
  assert.equal(stepOriginStory(s, 123, []), null, 'already-seen beacon never fires twice');

  // Only the next due beat fires per tick (deterministic order).
  s.clockMin = dayClock(7);
  assert.equal(stepOriginStory(s, 123, []), 'day7');
  s.clockMin = dayClock(30);
  assert.equal(stepOriginStory(s, 123, []), 'day30');
  s.clockMin = dayClock(60);
  assert.equal(stepOriginStory(s, 123, []), 'day60');
  assert.equal(stepOriginStory(s, 123, []), null);
  // after_crisis has no fixed clock: it waits for stats.crises > 0.
  s.stats.crises = 1;
  assert.equal(stepOriginStory(s, 123, []), 'after_crisis');
  assert.equal(s.origin.crisisSurvived, true);
  assert.equal(stepOriginStory(s, 123, []), null);
  s.clockMin = dayClock(90);
  assert.equal(stepOriginStory(s, 123, []), 'day90');
  assert.equal(stepOriginStory(s, 123, []), null);
  assert.deepEqual([...s.origin.archiveSeen].sort(), ['after_crisis', 'day1', 'day30', 'day60', 'day7', 'day90']);

  // No balance mutation: only alerts / alertState / stats.alertsSent / origin counters change.
  const s2 = state();
  const snap = JSON.parse(before);
  stepOriginStory(s2, 1, []);
  for (const k of ['operator', 'food', 'farm', 'energy', 'weather', 'clockMin']) {
    assert.deepEqual(s2[k], snap[k], `${k} untouched by archive beat`);
  }
  assert.equal(s2.stats.crises, 0);

  // Not playing (victory/defeat) -> no archive beat.
  const ended = state({ status: 'victory', clockMin: dayClock(90) });
  assert.equal(stepOriginStory(ended, 1, []), null);
  assert.deepEqual(ended.alerts, []);
});

test('world context helpers: weather family, blackout and real porch light state', () => {
  assert.equal(weatherKind(state({ weather: { current: 'HEAVY_RAIN' } })), 'rain');
  assert.equal(weatherKind(state({ weather: { current: 'STORM' } })), 'storm');
  assert.equal(weatherKind(state({ weather: { current: 'CLOUDY' } })), 'cloudy');
  assert.equal(weatherKind(state({ weather: { current: 'SUNNY' } })), 'sunny');
  assert.equal(isBlackout(state({ energy: { inverter: { blackout: true }, relays: { LIGHTS: { on: true } } } })), true);
  assert.equal(porchLightsOn(state({ energy: { inverter: { blackout: false }, relays: { LIGHTS: { on: true } } } })), true);
  assert.equal(porchLightsOn(state({ energy: { inverter: { blackout: false }, relays: { LIGHTS: { on: false } } } })), false);
  assert.equal(porchLightsOn(state({ energy: { inverter: { blackout: true }, relays: { LIGHTS: { on: true } } } })), false);
});

test('knock narrative: lights ON vs dark/blackout/rain matches real state, every key resolves, hidden variant never named', () => {
  const lightsOn = state({ energy: { inverter: { blackout: false }, relays: { LIGHTS: { on: true } } } });
  const dark = state();
  const blackout = state({ energy: { inverter: { blackout: true }, relays: { LIGHTS: { on: false } } } });
  const rainy = state({ weather: { current: 'HEAVY_RAIN' }, energy: { inverter: { blackout: false }, relays: { LIGHTS: { on: true } } } });
  const darkRain = state({ weather: { current: 'STORM' } });

  assert.equal(knockNarrative(lightsOn, {}).lightsOn, true);
  assert.equal(knockNarrative(dark, {}).lightsOn, false);
  assert.notEqual(knockNarrative(lightsOn, {}).signalKey, knockNarrative(dark, {}).signalKey);
  assert.equal(knockNarrative(rainy, {}).signalKey, 'home.knock.narr.signal.lightsOnRain');
  assert.equal(knockNarrative(blackout, {}).signalKey, 'home.knock.narr.signal.blackout');
  assert.equal(knockNarrative(darkRain, {}).signalKey, 'home.knock.narr.signal.darkRain');
  assert.equal(knockNarrative(lightsOn, {}).motiveKey, 'home.knock.narr.motive.lightsOn');
  assert.equal(knockNarrative(dark, {}).motiveKey, 'home.knock.narr.motive.dark');
  assert.equal(knockNarrative(lightsOn, {}).priceKey, null, 'no price before a choice is made');

  // Price keys follow the real choice + light state.
  assert.equal(knockNarrative(lightsOn, {}, 'open').priceKey, 'home.knock.narr.price.openLightsOn');
  assert.equal(knockNarrative(dark, {}, 'open').priceKey, 'home.knock.narr.price.openDark');
  assert.equal(knockNarrative(lightsOn, {}, 'talk').priceKey, 'home.knock.narr.price.talk');
  assert.equal(knockNarrative(lightsOn, {}, 'ignore').priceKey, 'home.knock.narr.price.ignore');

  // Every narrative key for every combination resolves in TH + EN and never leaks the hidden variant.
  for (const s of [lightsOn, dark, blackout, rainy, darkRain]) {
    for (const choice of [null, 'open', 'talk', 'ignore']) {
      const n = knockNarrative(s, { variant: 'thief' }, choice);
      for (const k of [n.signalKey, n.motiveKey, n.echoKey, n.priceKey].filter(Boolean)) {
        assert.ok(hasKey(k), `missing knock narrative key ${k}`);
        const th = tIn('th', k);
        const en = tIn('en', k);
        assert.ok(th.length > 5 && en.length > 5, `${k} copy missing`);
        if (/thief|thieves|ขโมย/i.test(en)) {
          assert.ok(/if it is a thief|thieves/i.test(en), `${k} must phrase a thief conditionally, never assert the hidden variant`);
        }
      }
    }
  }
  // Lights ON price must be lighter than the dark price (matches the real thief HP/stress numbers).
  assert.match(tIn('en', 'home.knock.narr.price.openLightsOn'), /shove|small knock|nothing stolen/i);
  assert.match(tIn('en', 'home.knock.narr.price.openDark'), /heavy beating|lose supplies/i);
  assert.match(tIn('th', 'home.knock.narr.price.openLightsOn'), /เจ็บเล็กน้อย/);
});

test('visitor narrative: signal/motive/price/echo follow persona trait + real weather/blackout; no hidden intent leak', () => {
  const sunny = state();
  const rainy = state({ weather: { current: 'HEAVY_RAIN' } });
  const stormy = state({ weather: { current: 'STORM' } });
  const blackout = state({ energy: { inverter: { blackout: true }, relays: { LIGHTS: { on: false } } } });

  const maeSunny = visitorNarrative(sunny, { visitorId: 'mae', trait: 'kind' });
  assert.equal(maeSunny.signalKey, 'visitor.narr.mae.signal.normal');
  assert.equal(maeSunny.motiveKey, 'visitor.narr.motive.mae');
  assert.equal(maeSunny.priceKey, 'visitor.narr.price.kind');
  assert.equal(maeSunny.echoKey, 'visitor.narr.echo.kind');
  assert.equal(visitorNarrative(rainy, { visitorId: 'mae', trait: 'kind' }).signalKey, 'visitor.narr.mae.signal.rain');
  assert.equal(visitorNarrative(blackout, { visitorId: 'mae', trait: 'kind' }).signalKey, 'visitor.narr.mae.signal.blackout');
  assert.equal(visitorNarrative(sunny, { visitorId: 'mae', trait: 'kind', return: true }).signalKey, 'visitor.narr.mae.signal.return');
  assert.equal(visitorNarrative(stormy, { visitorId: 'somsak', trait: 'kind' }).signalKey, 'visitor.narr.signal.storm');
  assert.equal(visitorNarrative(rainy, { visitorId: 'somsak', trait: 'kind' }).signalKey, 'visitor.narr.signal.rain');
  assert.equal(visitorNarrative(blackout, { visitorId: 'somsak', trait: 'kind' }).signalKey, 'visitor.narr.signal.blackout');
  assert.equal(visitorNarrative(sunny, { visitorId: 'somsak', trait: 'kind', return: true }).signalKey, 'visitor.narr.signal.return');
  assert.equal(visitorNarrative(sunny, { visitorId: 'somsak', trait: 'kind', rare: true }).signalKey, 'visitor.narr.signal.rare');
  assert.equal(visitorNarrative(sunny, { visitorId: 'hood', trait: 'unknown' }).motiveKey, 'visitor.narr.motive.hood');
  assert.equal(visitorNarrative(sunny, { visitorId: 'courier', trait: 'unknown' }).motiveKey, 'visitor.narr.motive.courier');
  assert.equal(visitorNarrative(sunny, { visitorId: 'hood', trait: 'unknown' }).priceKey, 'visitor.narr.price.unknown');
  assert.equal(visitorNarrative(sunny, { visitorId: 'fah', trait: 'needy' }).priceKey, 'visitor.narr.price.needy');

  for (const id of ['mae', 'somsak', 'tao', 'fah', 'kosin', 'hood', 'courier']) {
    for (const trait of ['kind', 'needy', 'unknown']) {
      for (const s of [sunny, rainy, stormy, blackout]) {
        const n = visitorNarrative(s, { visitorId: id, trait });
        for (const k of [n.signalKey, n.motiveKey, n.priceKey, n.echoKey]) {
          assert.ok(hasKey(k), `missing visitor narrative key ${k}`);
          assert.ok(tIn('th', k).length > 5 && tIn('en', k).length > 5, `${k} copy missing`);
        }
        // Signal lines carry a {name} placeholder that must resolve when interpolated.
        const sig = tIn('en', n.signalKey, { name: 'X' });
        assert.ok(!sig.includes('{name}'), `${n.signalKey} leaves no raw {name}`);
        assert.ok(sig.includes('X') || /Auntie Nuan/.test(sig), `${n.signalKey} names the visitor`);
      }
    }
  }

  // Post-decision echo matches the real outcome.
  assert.equal(visitorResultEchoKey({ intent: 'hostile' }, 'greet', false, false), 'visitor.narr.result.greetHostile');
  assert.equal(visitorResultEchoKey({ intent: 'friendly' }, 'greet', false, false), 'visitor.narr.result.greetKind');
  assert.equal(visitorResultEchoKey({ intent: 'friendly' }, 'greet', false, true), 'visitor.narr.result.greetKindChain');
  assert.equal(visitorResultEchoKey({ intent: 'hostile' }, 'turn_away', false, false), 'visitor.narr.result.turnHostile');
  assert.equal(visitorResultEchoKey({ intent: 'friendly' }, 'turn_away', false, false), 'visitor.narr.result.turnKind');
  assert.equal(visitorResultEchoKey({ intent: 'hostile' }, 'ignore', true, false), 'visitor.narr.result.ignore');
  for (const k of ['greetHostile', 'greetKind', 'greetKindChain', 'turnHostile', 'turnKind', 'ignore']) {
    assert.ok(hasKey(`visitor.narr.result.${k}`), `missing result echo ${k}`);
  }
});

test('Day-90 epilogue and loss causes: crop death + spoilage causes match the real state', () => {
  assert.equal(DAY90_EPILOGUE_KEY, 'modal.victory.epilogue');
  assert.ok(/DAY 90/.test(t(DAY90_EPILOGUE_KEY)));
  const ep = `${t(DAY90_EPILOGUE_KEY)} ${tIn('en', DAY90_EPILOGUE_KEY)}`;
  assert.ok(/ถนนจะเปิด|the road opens/i.test(ep));
  assert.ok(/ผู้ขอ|supplicant/i.test(ep) && /ผู้ที่ยืนได้ด้วยตัวเอง|stands on their own/i.test(ep));

  // cropDeathCause: real plot condition at the minute of death.
  const dryPlot = { id: 'plot-1', status: 'growing', growth: 40, moisture: 12, n: 40, p: 40, k: 40 };
  const wetPlot = { id: 'plot-2', status: 'growing', growth: 40, moisture: 96, n: 40, p: 40, k: 40 };
  const hungryPlot = { id: 'plot-3', status: 'growing', growth: 40, moisture: 55, n: 6, p: 40, k: 40 };
  const readyPlot = { id: 'plot-4', status: 'ready', growth: 100, moisture: 95, n: 40, p: 40, k: 40 };
  const readyDry = { id: 'plot-5', status: 'ready', growth: 100, moisture: 40, n: 40, p: 40, k: 40 };
  const blightState = state({ crisis: { active: { id: 'blight_outbreak', meta: { plotId: 'plot-2' } } } });
  assert.equal(cropDeathCause(dryPlot, state()), 'drought');
  assert.equal(cropDeathCause(wetPlot, state()), 'waterlogged');
  assert.equal(cropDeathCause(wetPlot, blightState), 'blight');
  assert.equal(cropDeathCause(hungryPlot, state()), 'nutrient');
  assert.equal(cropDeathCause(readyPlot, state()), 'ready_rot');
  assert.equal(cropDeathCause(readyDry, state()), 'ready_dry');
  assert.equal(cropDeathCause(null, state()), 'weak');
  for (const id of ['drought', 'waterlogged', 'blight', 'nutrient', 'ready_rot', 'ready_dry', 'weak']) {
    assert.ok(hasKey(`alert.crop_died.cause.${id}`), `missing crop cause ${id}`);
  }

  // spoilageCause: blackout > relay off > thermal crisis > hot day > warm freezer.
  assert.equal(spoilageCause(state({ energy: { inverter: { blackout: true }, relays: { FREEZER: { on: true } } } })), 'blackout');
  assert.equal(spoilageCause(state({ energy: { inverter: { blackout: false }, relays: { FREEZER: { on: false } } } })), 'relay_off');
  assert.equal(spoilageCause(state({ crisis: { active: { id: 'thermal_spike' } } })), 'thermal');
  assert.equal(spoilageCause(state({ weather: { current: 'SUNNY', tempC: 35 } })), 'heat');
  assert.equal(spoilageCause(state({ weather: { current: 'CLOUDY', tempC: 24 } })), 'warm');
  for (const id of ['blackout', 'relay_off', 'thermal', 'heat', 'warm']) {
    assert.ok(hasKey(`alert.spoil.cause.${id}`), `missing spoil cause ${id}`);
  }

  // alertText resolves the cause id to the localized sentence (not the raw id).
  const spoilState = state({ energy: { inverter: { blackout: true }, relays: { FREEZER: { on: true } } } });
  const spoilText = alertText({ titleKey: 'alert.freezer_warn', titleParams: { temp: -6, cause: spoilageCause(spoilState) } }, spoilState);
  assert.ok(spoilText.includes(tIn('th', 'alert.spoil.cause.blackout')), 'freezer alert carries the blackout cause');
  assert.ok(!spoilText.includes('{cause}') && !spoilText.includes('blackout'));
  const farmState = state({ farm: { plots: [{ id: 'plot-1', name: 'แปลง 1', nameEn: 'Bed 1' }] } });
  const cropText = alertText({ titleKey: 'alert.crop_died', titleParams: { plot: 'plot-1', cause: cropDeathCause(dryPlot, state()) } }, farmState);
  assert.ok(cropText.includes(tIn('th', 'alert.crop_died.cause.drought')), 'crop alert carries the drought cause');
  assert.ok(cropText.includes('แปลง 1') && !cropText.includes('{cause}') && !cropText.includes('{plot}'));
});

test('wiring: body text never hardcoded in UI modules, narrative reaches the real UI cards, SW precaches new files', () => {
  const mainSrc = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
  const wrSrc = readFileSync(new URL('../src/ui/warRoom.js', import.meta.url), 'utf8');
  const kdSrc = readFileSync(new URL('../src/ui/knockDecision.js', import.meta.url), 'utf8');
  const swSrc = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const prologueSrc = readFileSync(new URL('../src/ui/prologue.js', import.meta.url), 'utf8');
  for (const f of ['src/originStory.js', 'src/ui/prologue.js', 'styles/prologue.css']) {
    assert.ok(swSrc.includes(`'./${f}'`), `sw.js precaches ${f}`);
  }
  assert.ok(html.includes('id="prologue"') && html.includes('data-b="prologuePanel"') && html.includes('data-action="open-prologue"'));
  assert.ok(!/[\u0E00-\u0E7F]/.test(prologueSrc) && !/[\u0E00-\u0E7F]/.test(mainSrc), 'no Thai copy hardcoded outside i18n');
  // Prologue controller contract.
  for (const fn of ['open(', 'close(', 'advance(', 'skipAll(', 'completeLine(', 'isOpen:', 'state(']) {
    assert.ok(prologueSrc.includes(fn), `prologue controller exports ${fn}`);
  }
  assert.ok(/PROLOGUE_REVEAL_MS/.test(prologueSrc) && /prefers-reduced-motion/.test(prologueSrc));
  // Main.js wiring: guards, quiet archive branch, pause, keys, gamepad, victory epilogue.
  assert.ok(/!prologue\.isOpen\(\)/.test(mainSrc), 'auto-open guards check prologue');
  assert.ok(mainSrc.includes("key.startsWith('ARCHIVE:')") && /shell\.toast\(alertText\(ev\.alert, state\), 'info', 6000\)/.test(mainSrc), 'archive beats are quiet info toasts');
  assert.ok(mainSrc.includes('prologue.isOpen()') && /modalPaused = [^\n]*prologue\.isOpen\(\)/.test(mainSrc), 'loop pauses while prologue is open');
  assert.ok(/if \(prologue\.isOpen\(\)\) \{[\s\S]{0,400}prologue\.skipAll\(\)/.test(mainSrc), 'Esc skips the prologue');
  assert.ok(mainSrc.includes('enterRunIntro(freshRun)') && mainSrc.includes('enterRunIntro(true)'), 'fresh runs enter through the prologue gate');
  assert.ok(mainSrc.includes('DAY90_EPILOGUE_KEY') && /t\(DAY90_EPILOGUE_KEY\)/.test(mainSrc), 'victory modal appends the Day-90 epilogue');
  // Narrative rendering in the live cards / popup uses real state.
  assert.ok(wrSrc.includes('knockNarrative(state, h)') && wrSrc.includes('visitorNarrative(state, stay)'), 'WAR-ROOM cards render the context narratives');
  assert.ok(kdSrc.includes('knockNarrative(state, ev)') && kdSrc.includes('t(narr.signalKey)') && !kdSrc.includes('priceKey'), 'knock popup shows signal/motive/echo without pre-choice price');
  assert.ok(!/price|variant/i.test(kdSrc.slice(kdSrc.indexOf('const narr = knockNarrative'), kdSrc.indexOf('const choices = CHOICES'))), 'knock popup narrative never exposes price/variant');
});

test('S63 memory: visitorMemory reads met / refused / trust only, never leaks intent, never writes state', () => {
  const st = state({
    visitors: {
      met: { mae: 2, hood: 1 },
      refused: { mae: 1, kosin: 2 },
      trust: { mae: 2 },
      heat: { hood: 1 },
    },
  });
  const snap = JSON.stringify(st);
  assert.deepEqual(visitorMemory(st, 'mae'), { id: 'mae', met: 2, refused: 1, trust: 2, key: 'visitor.memory.both', params: { met: 2, refused: 1, trust: 2 } });
  assert.deepEqual(visitorMemory(st, 'hood'), { id: 'hood', met: 1, refused: 0, trust: 0, key: 'visitor.memory.helped', params: { met: 1, refused: 0, trust: 0 } });
  assert.deepEqual(visitorMemory(st, 'kosin'), { id: 'kosin', met: 0, refused: 2, trust: 0, key: 'visitor.memory.refused', params: { met: 0, refused: 2, trust: 0 } });
  // Met 2 + trust 2 → the bonded line; met without trust → the plain helped line.
  assert.equal(visitorMemory({ visitors: { met: { fah: 2 }, trust: { fah: 2 } } }, 'fah').key, 'visitor.memory.trusted');
  assert.equal(visitorMemory({ visitors: { met: { fah: 1 }, trust: { fah: 1 } } }, 'fah').key, 'visitor.memory.helped');
  // No history yet → null key (the card shows no memory line).
  assert.equal(visitorMemory(st, 'tao').key, null);
  assert.equal(visitorMemory(st, 'tao').met, 0);
  assert.equal(visitorMemory(st, '').key, null);
  assert.equal(visitorMemory(null, 'mae').key, null);
  assert.equal(visitorMemory({ visitors: { met: { mae: 'x' }, refused: { mae: -3 } } }, 'mae').key, null, 'bad values are ignored');
  assert.equal(visitorMemory({ visitors: { met: { mae: 500 } } }, 'mae').met, 99, 'display count is capped');
  assert.equal(JSON.stringify(st), snap, 'visitorMemory never writes state');
  assert.equal(/intent|hostile|benign/i.test(JSON.stringify(visitorMemory(st, 'mae'))), false, 'no hidden intent in the memory model');
  // TH + EN copy for every memory key (no leftover placeholders).
  for (const lang of ['th', 'en']) {
    for (const k of ['memory.label', 'visitor.memory.helped', 'visitor.memory.trusted', 'visitor.memory.refused', 'visitor.memory.both'])
      assert.ok(hasKey(k) && tIn(lang, k).length > 0 && !tIn(lang, k).includes(k), `${k} has ${lang} copy`);
    for (const k of ['visitor.memory.helped', 'visitor.memory.trusted', 'visitor.memory.refused', 'visitor.memory.both']) {
      setLang(lang);
      const txt = t(k, { met: 2, refused: 1, trust: 2 });
      assert.ok(txt.length > 0 && !txt.includes('{'), `${k} (${lang}) fills its params`);
    }
  }
  setLang('th');
});

test('S63 memory: knockMemory counts earlier knock log entries only (answered vs not answered), no variant leak', () => {
  const base = state({ home: { log: [] } });
  assert.equal(knockMemory(base).key, null);
  assert.equal(knockMemory(base).knocks, 0);
  const one = state({ home: { log: [{ kind: 'knock', choice: 'open', variant: 'thief', outcome: 'repelled_injured' }] } });
  const m1 = knockMemory(one);
  assert.deepEqual({ knocks: m1.knocks, answered: m1.answered, ignored: m1.ignored, key: m1.key }, { knocks: 1, answered: 1, ignored: 0, key: 'home.knock.memory.answered' });
  assert.equal(/thief|variant|outcome/.test(JSON.stringify(m1)), false, 'hidden variant / outcome is not in the memory model');
  const mixed = state({
    home: {
      log: [
        { kind: 'knock', choice: 'open', variant: 'neighbor' },
        { kind: 'leak', choice: 'patch', task: 'patch' },
        { kind: 'knock', choice: 'ignore', timeout: true, variant: 'stranger' },
        { kind: 'knock', choice: 'talk', variant: 'stranger', timeout: false },
        { kind: 'knock', choice: 'ignore', timeout: false, variant: 'thief' },
      ],
    },
  });
  const snap = JSON.stringify(mixed);
  const m2 = knockMemory(mixed);
  assert.deepEqual({ knocks: m2.knocks, answered: m2.answered, ignored: m2.ignored, key: m2.key }, { knocks: 4, answered: 2, ignored: 2, key: 'home.knock.memory.both' });
  assert.deepEqual(m2.params, { n: 4, a: 2, i: 2 });
  assert.equal(JSON.stringify(mixed), snap, 'knockMemory never writes state');
  const ignored = state({ home: { log: [{ kind: 'knock', choice: 'ignore', timeout: true }, { kind: 'knock', choice: 'ignore' }] } });
  assert.equal(knockMemory(ignored).key, 'home.knock.memory.ignored');
  assert.equal(knockMemory(null).key, null);
  for (const lang of ['th', 'en']) {
    setLang(lang);
    for (const k of ['home.knock.memory.answered', 'home.knock.memory.ignored', 'home.knock.memory.both']) {
      assert.ok(hasKey(k) && tIn(lang, k).length > 0 && !tIn(lang, k).includes(k), `${k} has ${lang} copy`);
      assert.ok(!t(k, { n: 4, a: 2, i: 2 }).includes('{'), `${k} fills params`);
    }
  }
  setLang('th');
});

test('S63 wiring: memory lines render on the visitor card, the visitor popup and the knock card; no choice/balance change', () => {
  const wr = readFileSync(new URL('../src/ui/warRoom.js', import.meta.url), 'utf8');
  const kd = readFileSync(new URL('../src/ui/knockDecision.js', import.meta.url), 'utf8');
  const dm = readFileSync(new URL('../src/decisionMatrix.js', import.meta.url), 'utf8');
  const dp = readFileSync(new URL('../src/ui/decisionPopup.js', import.meta.url), 'utf8');
  const os = readFileSync(new URL('../src/originStory.js', import.meta.url), 'utf8');
  const css = readFileSync(new URL('../styles/prologue.css', import.meta.url), 'utf8');
  assert.ok(wr.includes("knockMemory, visitorMemory } from '../originStory.js'"));
  assert.ok(wr.includes('const vmem = visitorMemory(state, stay.visitorId)') && wr.includes('data-b="dmMemory"') && wr.includes('${vmemHtml}'));
  assert.ok(wr.includes('const kmem = h.kind === \'knock\' && h.step === \'decide\' ? knockMemory(state) : null') && wr.includes('${memHtml}'));
  assert.ok(wr.includes("icon('user')") && !/[\u0E00-\u0E7F]/.test(wr), 'WAR-ROOM uses an icon + i18n, no hardcoded Thai');
  assert.ok(kd.includes("import { knockNarrative, knockMemory } from '../originStory.js'") && kd.includes('const kmem = knockMemory(state)') && kd.includes('data-b="knockMemory"'));
  assert.ok(dm.includes("import { visitorMemory } from './originStory.js'") && dm.includes('memoryKey: vmem.key') && dm.includes('memoryParams: vmem.params'));
  assert.ok(dp.includes("const memText = dec.memoryKey ? t(dec.memoryKey, dec.memoryParams || {}) : ''") && dp.includes('data-b="decisionMemory"'));
  assert.ok(css.includes('.dm-memory {') && css.includes('.knock-memory {'));
  // Pure narrative layer: memory helpers read state only (no DOM / timers / writes).
  assert.ok(os.includes('export function visitorMemory(state, visitorId)') && os.includes('export function knockMemory(state)'));
  const memSlice = os.slice(os.indexOf('export function visitorMemory'), os.indexOf('// ── 6. Day-90 framing'));
  assert.ok(!/state\.[A-Za-z.\[\]]+\s*=[^=]|\.sort\(|\.splice\(|\.unshift\(|\.push\(/.test(memSlice), 'memory helpers never write state');
  assert.ok(!/document|window|setTimeout|Math\.random/.test(memSlice.replace(/\/\/.*$/gm, '')), 'memory helpers stay pure');
  // The choice systems themselves are untouched (same options, same outcomes).
  const vis = readFileSync(new URL('../src/visitors.js', import.meta.url), 'utf8');
  const home = readFileSync(new URL('../src/homeEvents.js', import.meta.url), 'utf8');
  assert.ok(!/visitorMemory|knockMemory|visitor\.memory|home\.knock\.memory/.test(vis), 'visitors.js untouched');
  assert.ok(!/visitorMemory|knockMemory|visitor\.memory|home\.knock\.memory/.test(home), 'homeEvents.js untouched');
  const sim = readFileSync(new URL('../src/simulation.js', import.meta.url), 'utf8');
  assert.ok(!/visitorMemory|knockMemory/.test(sim), 'simulation.js untouched');
});
