'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

test('release-manifest: sha256File matches known SHA-256 and renderSha256Sums uses two spaces', async () => {
  const { sha256File, renderSha256Sums } = await import('../scripts/release-manifest.mjs');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sovereign-manifest-'));
  try {
    const file = path.join(dir, 'abc.txt');
    fs.writeFileSync(file, 'abc');
    assert.equal(sha256File(file), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
    const sums = renderSha256Sums([
      { name: 'a.exe', sha256: 'aa' },
      { name: 'b.exe', sha256: 'bb' },
    ]);
    assert.equal(sums, 'aa  a.exe\nbb  b.exe\n');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('release-manifest: picks only setup/portable exe artifacts', async () => {
  const { pickReleaseArtifacts } = await import('../scripts/release-manifest.mjs');
  const picked = pickReleaseArtifacts([
    'Sovereign-Origin-OS-0.1.0-win-x64-setup.exe',
    'Sovereign-Origin-OS-0.1.0-win-x64-portable.exe',
    'Sovereign-Origin-OS-0.1.0-win-x64-setup.exe.blockmap',
    'latest.yml',
    'builder-debug.yml',
    'win-unpacked',
    'Sovereign-Origin-OS-0.1.0-win-x64-portable.zip',
  ]);
  assert.deepEqual(picked, [
    'Sovereign-Origin-OS-0.1.0-win-x64-portable.exe',
    'Sovereign-Origin-OS-0.1.0-win-x64-setup.exe',
  ]);
});

test('release-manifest: buildManifest has format, version, commit, dirty flag, toolchain and artifacts', async () => {
  const { buildManifest } = await import('../scripts/release-manifest.mjs');
  const manifest = buildManifest({
    version: '0.1.0',
    commit: 'abc123',
    dirty: 1,
    node: 'v24.0.0',
    electron: '45.8.2',
    electronBuilder: '26.18.0',
    builtAt: '2026-12-19T00:00:00.000Z',
    entries: [{ name: 'x.exe', size: 10, sha256: 'ff' }],
  });
  assert.equal(manifest.format, 'sovereign-origin-release-manifest');
  assert.equal(manifest.formatVersion, 1);
  assert.equal(manifest.productName, 'Sovereign Origin OS');
  assert.equal(manifest.version, '0.1.0');
  assert.equal(manifest.commit, 'abc123');
  assert.equal(manifest.dirty, true);
  assert.equal(manifest.builtAt, '2026-12-19T00:00:00.000Z');
  assert.deepEqual(manifest.toolchain, { node: 'v24.0.0', electron: '45.8.2', electronBuilder: '26.18.0' });
  assert.deepEqual(manifest.artifacts, [{ name: 'x.exe', size: 10, sha256: 'ff' }]);
});
