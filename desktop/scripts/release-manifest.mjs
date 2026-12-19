#!/usr/bin/env node
// desktop/scripts/release-manifest.mjs — write release/SHA256SUMS.txt + release-manifest.json
// for the built Windows x64 artifacts (setup + portable exe) with version, commit and toolchain.
//
//   npm run manifest
//
// Artifacts stay in desktop/release/ (gitignored); the manifest is a local release record.
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync, statSync, writeFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DESKTOP = path.resolve(HERE, '..');
const ROOT = path.resolve(DESKTOP, '..');

export function sha256File(file) {
  return createHash('sha256').update(readFileSync(file)).digest('hex');
}

/** Only the shipping installers: Sovereign-Origin-OS-<ver>-win-x64-setup.exe / -portable.exe */
export function pickReleaseArtifacts(names) {
  return names
    .filter((name) => /^Sovereign-Origin-OS-.*-win-x64-(setup|portable)\.exe$/i.test(name))
    .sort();
}

export function renderSha256Sums(entries) {
  return entries.map((e) => `${e.sha256}  ${e.name}`).join('\n') + '\n';
}

export function buildManifest({ version, commit, dirty, node, electron, electronBuilder, builtAt, entries }) {
  return {
    format: 'sovereign-origin-release-manifest',
    formatVersion: 1,
    productName: 'Sovereign Origin OS',
    version,
    commit,
    dirty: !!dirty,
    builtAt,
    toolchain: { node, electron, electronBuilder },
    artifacts: entries,
  };
}

function git(args) {
  try {
    return execFileSync('git', args, { cwd: ROOT, encoding: 'utf8' }).trim();
  } catch {
    return '';
  }
}

function main() {
  const releaseDir = path.join(DESKTOP, 'release');
  if (!existsSync(releaseDir)) throw new Error(`missing ${releaseDir} — run npm run package first`);
  const names = pickReleaseArtifacts(readdirSync(releaseDir));
  if (names.length === 0) throw new Error('no setup/portable exe found in desktop/release — run npm run package first');
  const entries = names.map((name) => {
    const file = path.join(releaseDir, name);
    return { name, size: statSync(file).size, sha256: sha256File(file) };
  });
  const pkg = JSON.parse(readFileSync(path.join(DESKTOP, 'package.json'), 'utf8'));
  const commit = git(['rev-parse', 'HEAD']);
  const dirty = git(['status', '--porcelain']).length > 0;
  const manifest = buildManifest({
    version: pkg.version,
    commit,
    dirty,
    node: process.version,
    electron: pkg.devDependencies.electron,
    electronBuilder: pkg.devDependencies['electron-builder'],
    builtAt: new Date().toISOString(),
    entries,
  });
  writeFileSync(path.join(releaseDir, 'SHA256SUMS.txt'), renderSha256Sums(entries));
  writeFileSync(path.join(releaseDir, 'release-manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
  console.log(`MANIFEST_OK ${names.length} artifacts · commit ${commit || 'unknown'}${dirty ? ' (dirty)' : ''}`);
  for (const e of entries) console.log(`  ${e.sha256}  ${e.name}  (${e.size} bytes)`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    main();
  } catch (err) {
    console.error('MANIFEST_FAIL', String((err && err.message) || err));
    process.exit(1);
  }
}
