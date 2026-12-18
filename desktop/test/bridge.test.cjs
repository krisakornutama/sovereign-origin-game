'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { createFileStore, SAVE_KEY, ACHIEVEMENT_KEY } = require('../src/filestore.cjs');
const { createHandlers, bindIpc, SYNC_CHANNELS, PLATFORM_API_VERSION } = require('../src/bridge.cjs');
const { APP_URL, mimeFor, resolveAppPath } = require('../src/protocol.cjs');

function fakePlatform() {
  const state = { ready: [], unlocked: [], stats: [] };
  return {
    state,
    name: 'steam',
    ready(info) { state.ready.push(info); },
    unlockAchievement(id) { state.unlocked.push(id); return id === 'victory'; },
    setStat(key, value) { state.stats.push([key, value]); return key === 'harvests' && Number.isFinite(value); },
  };
}

test('bridge: handlers wire store, platform, quit and sync/async channel lists', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sovereign-bridge-'));
  try {
    const store = createFileStore(path.join(dir, 'store.json'));
    const platform = fakePlatform();
    let quit = 0;
    const handlers = createHandlers({ store, platform, onQuit: () => { quit += 1; }, version: '9.9.9' });
    assert.equal(handlers['sovereign:store:init']({ [ACHIEVEMENT_KEY]: '{"unlocked":{}}' }).migrated, 1);
    assert.equal(handlers['sovereign:store:init']('not-an-object').ok, true);
    assert.equal(handlers['sovereign:store:set']({ key: SAVE_KEY, value: '{"clockMin":360}' }), true);
    assert.equal(handlers['sovereign:store:set'](null), false);
    assert.equal(handlers['sovereign:store:set']({ key: 'other', value: 'x' }), false);
    assert.equal(handlers['sovereign:store:get'](SAVE_KEY), '{"clockMin":360}');
    assert.equal(handlers['sovereign:store:get'](ACHIEVEMENT_KEY), '{"unlocked":{}}');
    assert.equal(handlers['sovereign:store:get']('other'), null);
    assert.equal(handlers['sovereign:store:remove'](SAVE_KEY), true);
    assert.equal(handlers['sovereign:store:get'](SAVE_KEY), null);

    assert.deepEqual(handlers['sovereign:platform:init'](), { name: 'steam', apiVersion: PLATFORM_API_VERSION, version: '9.9.9' });
    assert.equal(PLATFORM_API_VERSION, 1);
    assert.equal(handlers['sovereign:platform:ready']({ apiVersion: 1, saveVersion: 1, runSeed: 7, lang: 'th' }), true);
    assert.deepEqual(platform.state.ready, [{ apiVersion: 1, saveVersion: 1, runSeed: 7, lang: 'th' }]);
    assert.equal(handlers['sovereign:platform:unlock']('victory'), true);
    assert.equal(handlers['sovereign:platform:unlock']('defeat'), false);
    assert.deepEqual(platform.state.unlocked, ['victory', 'defeat']);
    assert.equal(handlers['sovereign:platform:stat']({ key: 'harvests', value: 4 }), true);
    assert.equal(handlers['sovereign:platform:stat']({ key: 'harvests', value: 'x' }), false);
    assert.equal(handlers['sovereign:platform:stat'](null), false);
    assert.equal(handlers['sovereign:platform:quit'](), true);
    assert.equal(quit, 1);
    assert.equal(SYNC_CHANNELS.length, 7);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('bridge: bindIpc sets returnValue for sync channels and survives handler exceptions', () => {
  const listeners = new Map();
  const ipcMain = { on: (channel, fn) => listeners.set(channel, fn) };
  const logs = [];
  const broken = {
    name: 'desktop',
    ready() { throw new Error('ready boom'); },
    unlockAchievement() { throw new Error('unlock boom'); },
    setStat() { throw new Error('stat boom'); },
  };
  const handlers = createHandlers({
    store: {
      migrateLegacy: () => { throw new Error('legacy boom'); },
      get: (key) => (key === SAVE_KEY ? '{"ok":1}' : null),
      set: () => true,
      remove: () => true,
    },
    platform: broken,
    onQuit: () => { throw new Error('quit boom'); },
  });
  bindIpc(ipcMain, handlers, (m) => logs.push(m));
  assert.equal(listeners.size, Object.keys(handlers).length);

  const callSync = (channel, payload) => {
    const event = { returnValue: 'unset' };
    listeners.get(channel)(event, payload);
    return event.returnValue;
  };
  assert.equal(callSync('sovereign:store:get', SAVE_KEY), '{"ok":1}');
  assert.equal(callSync('sovereign:store:get', 'other'), null);
  assert.equal(callSync('sovereign:store:set', { key: SAVE_KEY, value: 'x' }), true);
  assert.equal(callSync('sovereign:store:remove', SAVE_KEY), true);
  assert.equal(callSync('sovereign:platform:init', null).name, 'desktop');
  assert.equal(callSync('sovereign:platform:unlock', 'victory'), false);
  assert.equal(callSync('sovereign:platform:stat', { key: 'harvests', value: 1 }), false);
  assert.equal(callSync('sovereign:store:init', {}), null, 'throwing init falls back to null');
  // Handlers already swallow platform exceptions; bindIpc logs only what escapes a handler.
  assert.equal(logs.length, 1, 'store:init exception was logged by bindIpc and fell back to null');

  // Async channels: no returnValue contract; exceptions never reach Electron.
  const asyncEvent = { returnValue: 'unset' };
  assert.doesNotThrow(() => listeners.get('sovereign:platform:ready')(asyncEvent, { apiVersion: 1 }));
  assert.equal(asyncEvent.returnValue, 'unset');
  assert.doesNotThrow(() => listeners.get('sovereign:platform:quit')(asyncEvent, null));
  assert.equal(logs.length, 1);
});

test('protocol: app:// URL resolves inside the web root only', () => {
  const root = path.resolve('/srv/sovereign');
  assert.equal(resolveAppPath(root, 'app://sovereign-origin/'), path.join(root, 'index.html'));
  assert.equal(resolveAppPath(root, 'app://sovereign-origin/index.html'), path.join(root, 'index.html'));
  assert.equal(resolveAppPath(root, 'app://sovereign-origin/src/main.js?v=2'), path.join(root, 'src', 'main.js'));
  assert.equal(resolveAppPath(root, 'app://sovereign-origin/assets/icon.svg#x'), path.join(root, 'assets', 'icon.svg'));
  assert.equal(resolveAppPath(root, 'app://sovereign-origin/data/seed/sovereign-origin.seed.json'), path.join(root, 'data', 'seed', 'sovereign-origin.seed.json'));
  // The URL parser clamps literal/encoded `..` segments at the origin root, so these stay inside.
  assert.equal(resolveAppPath(root, 'app://sovereign-origin/../secret.txt'), path.join(root, 'secret.txt'));
  assert.equal(resolveAppPath(root, 'app://sovereign-origin/src/%2e%2e/%2e%2e/secret.txt'), path.join(root, 'secret.txt'));
  // `%2f` is not treated as a delimiter by the URL parser, so decodeURIComponent produces the
  // traversal — the root containment check has to reject it.
  for (const bad of [
    'https://sovereign-origin/index.html',
    'app://evil/index.html',
    'file:///etc/passwd',
    'app://sovereign-origin/%2e%2e%2fsecret.txt',
    'app://sovereign-origin/src/..%2f..%2fsecret.txt',
    'app://sovereign-origin/..%5csecret.txt',
    'app://sovereign-origin/src%00.js',
    'app://sovereign-origin/%E0%A4%A',
    'not a url',
  ]) {
    assert.equal(resolveAppPath(root, bad), null, `rejects ${bad}`);
  }
  assert.equal(APP_URL, 'app://sovereign-origin/index.html');
  assert.equal(mimeFor('a.html'), 'text/html; charset=utf-8');
  assert.equal(mimeFor('a.js'), 'text/javascript; charset=utf-8');
  assert.equal(mimeFor('a.css'), 'text/css; charset=utf-8');
  assert.equal(mimeFor('a.webmanifest'), 'application/manifest+json; charset=utf-8');
  assert.equal(mimeFor('a.json'), 'application/json; charset=utf-8');
  assert.equal(mimeFor('a.svg'), 'image/svg+xml');
  assert.equal(mimeFor('a.bin'), 'application/octet-stream');
});
