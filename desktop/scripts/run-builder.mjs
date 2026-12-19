#!/usr/bin/env node
// desktop/scripts/run-builder.mjs — electron-builder launcher that keeps cache/temp on drive E.
//
//   node scripts/run-builder.mjs --win --x64
//
// Build root: SOVEREIGN_BUILD_DIR, else E:\SovereignBuild on Windows (when E:\ exists), else
// ~/.sovereign-build. Downloads (Electron zip, NSIS, winCodeSign) and extraction temp go there
// instead of %LOCALAPPDATA% / %TEMP% on the system drive.
import { mkdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildEnv, resolveBuildRoot } from './build-env.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DESKTOP = path.resolve(HERE, '..');
const CLI = path.join(DESKTOP, 'node_modules', 'electron-builder', 'cli.js');

const root = resolveBuildRoot();
const { dirs, env } = buildEnv(process.env, root);
for (const dir of [dirs.electronCache, dirs.builderCache, dirs.tmp]) mkdirSync(dir, { recursive: true });

console.log(`[build] cache/temp root: ${dirs.root}`);
console.log(`[build]   electron cache: ${dirs.electronCache}`);
console.log(`[build]   builder cache : ${dirs.builderCache}`);
console.log(`[build]   temp          : ${dirs.tmp}`);

// electron-builder resolves the Electron zip via @electron/get (default %LOCALAPPDATA%\electron\Cache),
// so pass the E: cache root explicitly; ELECTRON_CACHE/ELECTRON_BUILDER_CACHE cover the rest.
const result = spawnSync(
  process.execPath,
  [CLI, `--config.electronDownload.cache=${dirs.electronCache}`, ...process.argv.slice(2)],
  {
    cwd: DESKTOP,
    env,
    stdio: 'inherit',
  }
);
if (result.error) console.error('[build] failed to start electron-builder:', result.error.message);
process.exit(result.status === null ? 1 : result.status);
