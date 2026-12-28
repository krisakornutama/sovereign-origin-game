// tests/s71Time.test.mjs — S71 remaining work: visitor / knock timing.
// Persona arrival offsets + rain rules (STORM cancels, HEAVY_RAIN delays 45 min) on the pure
// schedule helpers, the neutral probe override (seed.constants.s71TimeFx), and runtime stepping.
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadSeed } from '../src/seed.js';
import { mix32, dayOf } from '../src/util.js';
import { createInitialState } from '../src/state.js';
import { genDayWeather, worldWeatherSeed, worldWeatherAt, weatherDelay, WEATHER_DELAY_MIN } from '../src/weather.js';
import {
  camSchedule,
  VISITOR_TIME_SHIFT,
  VISITOR_LATEST_REGULAR_MIN,
  VISITOR_LATEST_RARE_MIN,
  regularVisitorId,
  s71TimeFx,
} from '../src/camera.js';
import { visitorSchedule, stepVisitors } from '../src/visitors.js';
import { homeSchedule, KNOCK_LATEST_MIN, HOME_START_DAY } from '../src/homeEvents.js';

const WS = 0x516c01;
const BASE = { weather: false, persona: false };
const seed = await loadSeed();
const cloneSeed = (s71TimeFx) => ({ ...seed, constants: { ...seed.constants, s71TimeFx } });

test('s71: weather helpers — world seed matches state weather seed and blocks match genDayWeather', () => {
  assert.equal(worldWeatherSeed(WS), mix32(WS >>> 0, 0x77));
  for (const d of [1, 12, 40, 90, 101]) {
    const day = genDayWeather(worldWeatherSeed(WS), d);
    for (let m = 0; m < 1440; m += 37) assert.equal(worldWeatherAt(WS, d, m), day.blocks[Math.floor(m / 360)]);
  }
  // negative / out-of-range minutes wrap into the day
  assert.equal(worldWeatherAt(WS, 5, -1), worldWeatherAt(WS, 5, 1439));
  assert.equal(worldWeatherAt(WS, 5, 1440 + 400), worldWeatherAt(WS, 5, 400));
});

test('s71: weatherDelay policy — storm cancels, heavy rain +45, cutoff / storm-after-shift cancels, dry unchanged', () => {
  assert.equal(WEATHER_DELAY_MIN, 45);
  const storm = weatherDelay(750, 1080, () => 'STORM');
  assert.equal(storm.cancelled, true);
  assert.equal(storm.startMin, null);
  assert.equal(storm.reason, 'storm');
  const heavy = weatherDelay(750, 1080, (m) => (m >= 795 ? 'SUNNY' : 'HEAVY_RAIN'));
  assert.equal(heavy.delayed, true);
  assert.equal(heavy.cancelled, false);
  assert.equal(heavy.startMin, 795);
  assert.equal(heavy.reason, 'heavy_rain');
  const past = weatherDelay(1060, 1080, () => 'HEAVY_RAIN');
  assert.equal(past.cancelled, true);
  assert.equal(past.reason, 'heavy_rain');
  const intoStorm = weatherDelay(750, 1080, (m) => (m >= 795 ? 'STORM' : 'HEAVY_RAIN'));
  assert.equal(intoStorm.cancelled, true);
  for (const w of ['SUNNY', 'CLOUDY']) {
    const r = weatherDelay(750, 1080, () => w);
    assert.equal(r.startMin, 750);
    assert.equal(r.delayed, false);
    assert.equal(r.cancelled, false);
    assert.equal(r.reason, null);
  }
});

test('s71: neutral override — s71TimeFx defaults on, false / null / explicit neutral restore base timing', () => {
  const live = s71TimeFx(seed);
  assert.deepEqual(live, { weather: true, persona: true });
  for (const v of [false, null, { weather: false, persona: false }, {} && { weather: false, persona: false }]) {
    assert.deepEqual(s71TimeFx(cloneSeed(v)), { weather: false, persona: false });
  }
  assert.deepEqual(s71TimeFx(cloneSeed({ weather: false })), { weather: false, persona: true });
  assert.deepEqual(s71TimeFx(cloneSeed({ persona: false })), { weather: true, persona: false });
  // base rows: startMin === base window, no persona shift, no rain shift/cancel
  for (let d = 1; d <= 60; d++) {
    const rows = visitorSchedule(WS, d, BASE);
    const cam = camSchedule(WS, d, BASE).filter((e) => e.kind === 'visitor');
    assert.equal(rows.length, cam.length);
    for (const r of rows) {
      assert.equal(r.startMin, r.baseStartMin);
      assert.equal(r.personaShiftMin, 0);
      assert.equal(r.weatherShift, null);
      assert.equal(r.id, `visitor:${d}:${r.startMin}`);
    }
  }
});

test('s71: persona arrival offsets — regular visitor time = base + VISITOR_TIME_SHIFT[persona]; courier keeps 08:00 window', () => {
  const shifts = Object.entries(VISITOR_TIME_SHIFT).filter(([id]) => id !== 'courier').map(([, v]) => v);
  assert.equal(Object.keys(VISITOR_TIME_SHIFT).length, 7);
  assert.equal(new Set(shifts).size, 6, 'six distinct regular offsets');
  assert.equal(VISITOR_TIME_SHIFT.courier, 0);
  for (const ws of [WS, 424242, 0x51c0de]) {
    for (let d = 1; d <= 45; d++) {
      assert.equal(regularVisitorId(ws, d), visitorSchedule(ws, d, BASE).find((r) => !r.rare).visitorId);
      for (const r of visitorSchedule(ws, d)) {
        const base = visitorSchedule(ws, d, BASE).find((b) => b.rare === r.rare);
        assert.ok(base, 'row has a base window');
        const shift = VISITOR_TIME_SHIFT[r.visitorId];
        assert.equal(r.personaShiftMin, shift);
        const delay = r.weatherShift === 'heavy_rain' ? WEATHER_DELAY_MIN : 0;
        assert.equal(r.startMin, base.startMin + shift + delay);
        assert.equal(r.durMin, base.durMin);
        assert.equal(r.startAbs, (d - 1) * 1440 + r.startMin);
        assert.ok(r.startMin <= (r.rare ? VISITOR_LATEST_RARE_MIN : VISITOR_LATEST_REGULAR_MIN));
      }
    }
  }
});

test('s71: rain rules on the visitor schedule — storm cancels rows, heavy rain delays +45, dry days unaffected', () => {
  let stormCancel = 0;
  let heavyDelay = 0;
  let drySame = 0;
  for (let d = 1; d <= 120; d++) {
    const base = visitorSchedule(WS, d, BASE);
    const live = visitorSchedule(WS, d);
    for (const b of base) {
      const row = live.find((r) => r.rare === b.rare);
      const w = worldWeatherAt(WS, d, b.startMin);
      if (w === 'STORM') {
        assert.equal(row, undefined, `day ${d}: storm cancels the ${b.rare ? 'courier' : 'regular'} visit`);
        stormCancel++;
      } else if (!row) {
        assert.equal(w, 'HEAVY_RAIN');
        heavyDelay++;
      } else {
        assert.equal(row.startMin, b.startMin + VISITOR_TIME_SHIFT[row.visitorId] + (row.weatherShift === 'heavy_rain' ? 45 : 0));
        if (w === 'SUNNY' || w === 'CLOUDY') {
          assert.equal(row.weatherShift, null);
          drySame++;
        } else if (row.weatherShift === 'heavy_rain') heavyDelay++;
      }
    }
  }
  assert.ok(stormCancel >= 1, `had storm cancellations (${stormCancel})`);
  assert.ok(heavyDelay >= 1, `had heavy-rain delays (${heavyDelay})`);
  assert.ok(drySame >= 1, `had dry days (${drySame})`);
});

test('s71: knock timing — storm cancels, heavy rain delays within the 02:30 window, leaks untouched', () => {
  let storm = 0;
  let delayed = 0;
  let same = 0;
  for (let ws = WS; ws < WS + 20; ws++) {
    for (let d = 1; d <= 120; d++) {
      const baseAll = homeSchedule(ws, d, { weather: false });
      const liveAll = homeSchedule(ws, d);
      assert.deepEqual(
        liveAll.filter((r) => r.kind === 'leak'),
        baseAll.filter((r) => r.kind === 'leak'),
        'leaks are not weather-timed'
      );
      if (d < HOME_START_DAY) {
        assert.equal(liveAll.length, 0);
        continue;
      }
      const base = baseAll.find((r) => r.kind === 'knock');
      const live = liveAll.find((r) => r.kind === 'knock');
      if (!base) {
        assert.equal(live, undefined);
        continue;
      }
      const w = worldWeatherAt(ws, d, base.startMin);
      if (w === 'STORM') {
        assert.equal(live, undefined, `day ${d}: storm knocks are cancelled`);
        storm++;
      } else if (live) {
        assert.ok(live.startMin <= KNOCK_LATEST_MIN);
        assert.equal(live.variant, base.variant);
        assert.equal(live.startMin, base.startMin + (w === 'HEAVY_RAIN' ? 45 : 0));
        if (w === 'HEAVY_RAIN') delayed++;
        else same++;
      } else {
        assert.equal(w, 'HEAVY_RAIN', 'only a delayed knock past the window is cancelled');
      }
    }
  }
  assert.ok(storm >= 1 && same >= 1, `storm ${storm} / same ${same}`);
  assert.ok(delayed >= 1 || storm >= 1);
});

test('s71: runtime — stepVisitors follows the neutral override vs default timing', () => {
  const stFor = (ws) => {
    const st = createInitialState(seed, { seedInt: ws });
    st.meta.worldSeed = ws;
    st.energy.relays.CAMERAS.on = true;
    st.energy.inverter.blackout = false;
    st.crisis.active = null;
    if (st.crisis.queue) st.crisis.queue = [];
    st.home.event = null;
    return st;
  };
  // find a day where the default visitor starts later than the base window (persona offset / rain)
  let found = null;
  for (let ws = WS; ws < WS + 30 && !found; ws++) {
    for (let d = 1; d <= 20; d++) {
      const base = visitorSchedule(ws, d, BASE).find((r) => !r.rare);
      const live = visitorSchedule(ws, d).find((r) => !r.rare);
      if (base && live && live.startMin > base.startMin) {
        found = { ws, d, base, live };
        break;
      }
    }
  }
  assert.ok(found, 'a shifted regular visit exists');
  const neutral = cloneSeed({ weather: false, persona: false });

  // neutral seed: no visitor at the shifted minute, visitor starts at the base minute
  const stA = stFor(found.ws);
  stA.clockMin = found.live.startAbs;
  assert.equal(dayOf(stA.clockMin), found.d);
  stepVisitors(stA, neutral, []);
  assert.equal(stA.visitors.event, null, 'neutral override: nothing starts at the shifted minute');
  stA.clockMin = found.base.startAbs;
  stepVisitors(stA, neutral, []);
  assert.ok(stA.visitors.event, 'neutral override: visitor starts at the base window');
  assert.equal(stA.visitors.event.rowId || stA.visitors.event.id, found.base.id);

  // default seed: the visitor starts at the shifted minute
  const stB = stFor(found.ws);
  stB.clockMin = found.live.startAbs;
  stepVisitors(stB, seed, []);
  assert.ok(stB.visitors.event, 'default: visitor starts at the shifted minute');
  assert.equal(stB.visitors.event.personaId || stB.visitors.event.visitorId, found.live.visitorId);
});
