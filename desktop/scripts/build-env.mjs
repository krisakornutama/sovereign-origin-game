// desktop/scripts/build-env.mjs — pure helpers that point electron-builder cache + temp at a
// chosen drive (default E:\SovereignBuild on Windows) so builds never fill the system drive.
// Used by run-builder.mjs; tests import the pure functions directly.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const DEFAULT_BUILD_ROOT = 'E:\\SovereignBuild';

/** Map a build root to the three directories electron-builder needs. */
export function buildDirs(buildRoot) {
  return {
    root: buildRoot,
    electronCache: path.join(buildRoot, 'cache', 'electron'),
    builderCache: path.join(buildRoot, 'cache', 'electron-builder'),
    tmp: path.join(buildRoot, 'tmp'),
  };
}

/** Env overrides for electron-builder (cache + TMP/TEMP) without mutating the input. */
export function buildEnv(baseEnv, buildRoot) {
  const dirs = buildDirs(buildRoot);
  return {
    dirs,
    env: {
      ...baseEnv,
      ELECTRON_CACHE: dirs.electronCache,
      ELECTRON_BUILDER_CACHE: dirs.builderCache,
      TMP: dirs.tmp,
      TEMP: dirs.tmp,
    },
  };
}

/**
 * Pick the build root: SOVEREIGN_BUILD_DIR → E:\SovereignBuild (Windows, when E:\ exists) →
 * ~/.sovereign-build fallback.
 */
export function resolveBuildRoot(env = process.env, platform = process.platform, existsSync = fs.existsSync) {
  if (env.SOVEREIGN_BUILD_DIR) return path.resolve(env.SOVEREIGN_BUILD_DIR);
  if (platform === 'win32' && existsSync('E:\\')) return DEFAULT_BUILD_ROOT;
  return path.join(os.homedir(), '.sovereign-build');
}
