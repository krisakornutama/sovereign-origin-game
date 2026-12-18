'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');

const {
  ACHIEVEMENT_IDS,
  STAT_NAMES,
  toSteamApiName,
  toSteamStatName,
  createPlatformAdapter,
} = require('../src/steam.cjs');

function fakeClient() {
  const calls = { activate: [], setInt: [], store: 0 };
  return {
    calls,
    client: {
      achievement: {
        activate(name) {
          calls.activate.push(name);
        },
      },
      stats: {
        setInt(name, value) {
          calls.setInt.push([name, value]);
        },
        store() {
          calls.store += 1;
        },
      },
    },
  };
}

test('steam: 20 unique achievement ids map to ACH_* API names; unknown ids return null', () => {
  assert.equal(ACHIEVEMENT_IDS.length, 20);
  assert.equal(new Set(ACHIEVEMENT_IDS).size, 20);
  for (const id of ACHIEVEMENT_IDS) {
    const api = toSteamApiName(id);
    assert.equal(api, `ACH_${id.toUpperCase()}`);
    assert.match(api, /^[A-Z0-9_]+$/);
    assert.ok(api.length <= 255);
  }
  assert.equal(toSteamApiName('victory'), 'ACH_VICTORY');
  assert.equal(toSteamApiName('blackout_free_30'), 'ACH_BLACKOUT_FREE_30');
  assert.equal(toSteamApiName('not_an_achievement'), null);
  assert.equal(toSteamApiName('__proto__'), null);
  assert.equal(toSteamApiName(null), null);
});

test('steam: progress stats map to STAT_* names; unknown keys return null', () => {
  assert.deepEqual(Object.keys(STAT_NAMES).sort(), [
    'ai_jobs',
    'blackouts',
    'crises',
    'days_completed',
    'harvests',
    'rule_fires',
    'spoiled_kcal',
    'victories',
  ]);
  for (const [key, name] of Object.entries(STAT_NAMES)) {
    assert.equal(toSteamStatName(key), name);
    assert.match(name, /^STAT_[A-Z0-9_]+$/);
  }
  assert.equal(toSteamStatName('toString'), null);
  assert.equal(toSteamStatName('unknown'), null);
});

test('steam: without an app id, SDK or running Steam client the adapter is a desktop no-op', () => {
  const { client } = fakeClient();
  let initCalls = 0;
  const sdk = { init: () => { initCalls += 1; return client; } };
  for (const opts of [{}, { appId: 0, sdk }, { appId: -5, sdk }, { appId: 1, sdk: null }, { appId: 1, sdk: {} }, { appId: 1, sdk: { init: () => null } }]) {
    const adapter = createPlatformAdapter(opts);
    assert.equal(adapter.active, false);
    assert.equal(adapter.name, 'desktop');
    assert.equal(adapter.unlockAchievement('victory'), false);
    assert.equal(adapter.setStat('harvests', 3), false);
    assert.equal(adapter.ready({ apiVersion: 1 }), true);
  }
  assert.equal(initCalls, 0, 'SDK is never initialised without a positive app id');

  const throwing = createPlatformAdapter({ appId: 123, sdk: { init: () => { throw new Error('steam not running'); } } });
  assert.equal(throwing.active, false);
  assert.equal(throwing.name, 'desktop');
});

test('steam: active adapter maps unlocks/stats, stores stats and rejects unknown or failing calls', () => {
  const { client, calls } = fakeClient();
  const logs = [];
  const adapter = createPlatformAdapter({ appId: 123, sdk: { init: (id) => (id === 123 ? client : null) }, log: (m) => logs.push(m) });
  assert.equal(adapter.active, true);
  assert.equal(adapter.name, 'steam');
  assert.equal(adapter.appId, 123);
  assert.equal(adapter.ready({ apiVersion: 1, saveVersion: 1, lang: 'th', runSeed: 7 }), true);
  assert.equal(calls.store, 1, 'ready flushes stats');

  assert.equal(adapter.unlockAchievement('first_harvest'), true);
  assert.deepEqual(calls.activate, ['ACH_FIRST_HARVEST']);
  assert.equal(calls.store, 2);
  assert.equal(adapter.unlockAchievement('nope'), false);
  assert.equal(adapter.unlockAchievement(null), false);
  assert.deepEqual(calls.activate, ['ACH_FIRST_HARVEST']);

  assert.equal(adapter.setStat('harvests', 12.6), true);
  assert.equal(adapter.setStat('spoiled_kcal', -40), true);
  assert.deepEqual(calls.setInt, [['STAT_HARVESTS', 13], ['STAT_SPOILED_KCAL', 0]]);
  assert.equal(adapter.setStat('harvests', Number.NaN), false);
  assert.equal(adapter.setStat('unknown', 1), false);
  assert.equal(adapter.setStat('harvests', Infinity), false);

  const failing = createPlatformAdapter({
    appId: 123,
    sdk: {
      init: () => ({
        achievement: { activate: () => { throw new Error('boom'); } },
        stats: { setInt: () => { throw new Error('boom'); }, store: () => { throw new Error('boom'); } },
      }),
    },
  });
  assert.equal(failing.unlockAchievement('victory'), false);
  assert.equal(failing.setStat('victories', 1), false);
  assert.equal(logs.length, 0);
});

test('steam: activate() returning false is reported as not accepted', () => {
  const adapter = createPlatformAdapter({
    appId: 5,
    sdk: { init: () => ({ achievement: { activate: () => false }, stats: { store() {} } }) },
  });
  assert.equal(adapter.unlockAchievement('victory'), false);
});
