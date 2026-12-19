'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const os = require('node:os');
const path = require('node:path');

test('build-env: buildEnv points electron/builder cache + TMP/TEMP under the build root', async () => {
  const { buildEnv, buildDirs, DEFAULT_BUILD_ROOT } = await import('../scripts/build-env.mjs');
  const dirs = buildDirs(DEFAULT_BUILD_ROOT);
  assert.equal(dirs.root, 'E:\\SovereignBuild');
  assert.equal(dirs.electronCache, path.join(DEFAULT_BUILD_ROOT, 'cache', 'electron'));
  assert.equal(dirs.builderCache, path.join(DEFAULT_BUILD_ROOT, 'cache', 'electron-builder'));
  assert.equal(dirs.tmp, path.join(DEFAULT_BUILD_ROOT, 'tmp'));

  const base = { PATH: 'x', TEMP: 'C:\\Temp', TMP: 'C:\\Temp', ELECTRON_CACHE: 'old' };
  const { env } = buildEnv(base, DEFAULT_BUILD_ROOT);
  assert.equal(env.PATH, 'x');
  assert.equal(env.ELECTRON_CACHE, dirs.electronCache);
  assert.equal(env.ELECTRON_BUILDER_CACHE, dirs.builderCache);
  assert.equal(env.TEMP, dirs.tmp);
  assert.equal(env.TMP, dirs.tmp);
  assert.equal(base.TEMP, 'C:\\Temp', 'input env is not mutated');
  assert.equal(base.ELECTRON_CACHE, 'old', 'input env is not mutated');
});

test('build-env: resolveBuildRoot prefers SOVEREIGN_BUILD_DIR, then E:\\SovereignBuild, then ~/.sovereign-build', async () => {
  const { resolveBuildRoot, DEFAULT_BUILD_ROOT } = await import('../scripts/build-env.mjs');
  assert.equal(resolveBuildRoot({ SOVEREIGN_BUILD_DIR: 'D:\\CustomBuild' }, 'win32', () => true), path.resolve('D:\\CustomBuild'));
  assert.equal(resolveBuildRoot({}, 'win32', (p) => p === 'E:\\'), DEFAULT_BUILD_ROOT);
  assert.equal(resolveBuildRoot({}, 'win32', () => false), path.join(os.homedir(), '.sovereign-build'));
  assert.equal(resolveBuildRoot({}, 'linux', () => true), path.join(os.homedir(), '.sovereign-build'));
});
