// tests/desktopStorage.test.mjs — desktop wrapper storage shim selection (window.SovereignStorage)
// The web build keeps using localStorage; inside desktop/ the preload injects a synchronous shim
// backed by a JSON file in userData. Both store.js and achievements.js must route through it.

import test from 'node:test';
import assert from 'node:assert/strict';
import { loadSeed } from '../src/seed.js';
import { SAVE_KEY, createInitialState, hydrateState } from '../src/state.js';
import { defaultStorage, loadRaw, saveState, clearSave } from '../src/store.js';
import {
  ACHIEVEMENT_KEY,
  emptyAchievements,
  loadAchievements,
  saveAchievements,
} from '../src/achievements.js';

const seed = await loadSeed();

function memStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    map,
    getItem(k) {
      return map.has(k) ? map.get(k) : null;
    },
    setItem(k, v) {
      map.set(k, String(v));
    },
    removeItem(k) {
      map.delete(k);
    },
  };
}

/** Run `fn` with temporary globalThis.window / globalThis.localStorage values, then restore. */
function withGlobals({ win, ls }, fn) {
  const hadWin = Object.prototype.hasOwnProperty.call(globalThis, 'window');
  const hadLs = Object.prototype.hasOwnProperty.call(globalThis, 'localStorage');
  const prevWin = hadWin ? Object.getOwnPropertyDescriptor(globalThis, 'window') : null;
  const prevLs = hadLs ? Object.getOwnPropertyDescriptor(globalThis, 'localStorage') : null;
  if (win === undefined) delete globalThis.window;
  else Object.defineProperty(globalThis, 'window', { value: win, configurable: true, writable: true });
  if (ls === undefined) delete globalThis.localStorage;
  else Object.defineProperty(globalThis, 'localStorage', { value: ls, configurable: true, writable: true });
  try {
    return fn();
  } finally {
    if (prevWin) Object.defineProperty(globalThis, 'window', prevWin);
    else delete globalThis.window;
    if (prevLs) Object.defineProperty(globalThis, 'localStorage', prevLs);
    else delete globalThis.localStorage;
  }
}

test('desktop storage: window.SovereignStorage wins over localStorage for saves', () => {
  const shim = memStorage();
  const web = memStorage();
  withGlobals({ win: { SovereignStorage: shim }, ls: web }, () => {
    assert.equal(defaultStorage(), shim);
    const state = createInitialState(seed, { seedInt: 0x1234 });
    state.clockMin = 777;
    state.settings.lang = 'en';
    assert.equal(saveState(state), true);
    assert.equal(web.map.size, 0, 'web localStorage is untouched');
    assert.equal(shim.map.has(SAVE_KEY), true);
    const loaded = loadRaw();
    assert.equal(loaded.clockMin, 777);
    assert.equal(hydrateState(loaded, seed).settings.lang, 'en');
    clearSave();
    assert.equal(shim.map.has(SAVE_KEY), false);
    assert.equal(loadRaw(), null);
  });
});

test('desktop storage: achievements use the same shim and survive independently of the run save', () => {
  const shim = memStorage();
  const web = memStorage();
  withGlobals({ win: { SovereignStorage: shim }, ls: web }, () => {
    const ach = emptyAchievements();
    ach.unlocked.first_harvest = 360;
    ach.unlocked.victory = 5000;
    assert.equal(saveAchievements(ach), true);
    assert.equal(web.map.has(ACHIEVEMENT_KEY), false);
    assert.equal(shim.map.has(ACHIEVEMENT_KEY), true);

    const state = createInitialState(seed, { seedInt: 7 });
    saveState(state);
    clearSave();
    const loaded = loadAchievements();
    assert.deepEqual(loaded.unlocked, { first_harvest: 360, victory: 5000 });
    assert.equal(loadAchievements().unlocked.victory, 5000, 'global unlocks survive clearing the run save');
  });
});

test('desktop storage: falls back to localStorage when no shim is present or the shim is incomplete', () => {
  const web = memStorage();
  withGlobals({ win: undefined, ls: web }, () => {
    assert.equal(defaultStorage(), web);
    assert.equal(saveState(createInitialState(seed, { seedInt: 9 })), true);
    assert.equal(web.map.has(SAVE_KEY), true);
    assert.equal(saveAchievements({ unlocked: { day_7: 20 } }), true);
    assert.equal(web.map.has(ACHIEVEMENT_KEY), true);
    assert.equal(loadAchievements().unlocked.day_7, 20);
  });
  const web2 = memStorage();
  const partial = { getItem: () => 'x', setItem: () => {} };
  withGlobals({ win: { SovereignStorage: partial }, ls: web2 }, () => {
    assert.equal(defaultStorage(), web2, 'shim without removeItem is ignored');
  });
  const web3 = memStorage();
  const brokenWindow = {};
  Object.defineProperty(brokenWindow, 'SovereignStorage', {
    get() {
      throw new Error('denied');
    },
  });
  withGlobals({ win: brokenWindow, ls: web3 }, () => {
    assert.equal(defaultStorage(), web3, 'throwing getter falls back to localStorage');
  });
});

test('desktop storage: failing shim degrades safely (null load, false save, empty achievements)', () => {
  const failing = {
    getItem() {
      throw new Error('ipc down');
    },
    setItem() {
      throw new Error('ipc down');
    },
    removeItem() {
      throw new Error('ipc down');
    },
  };
  withGlobals({ win: { SovereignStorage: failing }, ls: memStorage() }, () => {
    assert.equal(defaultStorage(), failing);
    assert.equal(loadRaw(), null);
    assert.equal(saveState(createInitialState(seed, { seedInt: 11 })), false);
    assert.doesNotThrow(() => clearSave());
    assert.equal(saveAchievements({ unlocked: { day_7: 1 } }), false);
    assert.deepEqual(loadAchievements(), emptyAchievements());
  });
});
