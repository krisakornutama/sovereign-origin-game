'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const {
  STORE_VERSION,
  SAVE_KEY,
  ACHIEVEMENT_KEY,
  ALLOWED_KEYS,
  isAllowedKey,
  parseStore,
  serializeStore,
  createFileStore,
} = require('../src/filestore.cjs');

function tmpDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'sovereign-filestore-'));
}

test('filestore: saves, reloads and removes raw string values in one JSON file', () => {
  const dir = tmpDir();
  try {
    const file = path.join(dir, 'nested', 'sovereign-origin-save.json');
    const store = createFileStore(file);
    assert.deepEqual(store.keys(), []);
    assert.equal(store.set(SAVE_KEY, '{"clockMin":360}'), true);
    assert.equal(store.set(ACHIEVEMENT_KEY, '{"unlocked":{"victory":10}}'), true);
    assert.equal(store.get(SAVE_KEY), '{"clockMin":360}');
    const onDisk = JSON.parse(fs.readFileSync(file, 'utf8'));
    assert.equal(onDisk.version, STORE_VERSION);
    assert.equal(typeof onDisk.updatedAt, 'number');
    assert.equal(onDisk.values[SAVE_KEY], '{"clockMin":360}');
    assert.deepEqual(Object.keys(onDisk.values).sort(), [...ALLOWED_KEYS].sort());

    const reloaded = createFileStore(file);
    assert.equal(reloaded.get(SAVE_KEY), '{"clockMin":360}');
    assert.equal(reloaded.get(ACHIEVEMENT_KEY), '{"unlocked":{"victory":10}}');
    reloaded.remove(SAVE_KEY);
    assert.equal(reloaded.get(SAVE_KEY), null);
    assert.equal(createFileStore(file).get(SAVE_KEY), null);
    assert.equal(fs.readdirSync(path.dirname(file)).filter((n) => n.includes('.tmp-')).length, 0);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('filestore: first run migrates allowed legacy localStorage keys only', () => {
  const dir = tmpDir();
  try {
    const file = path.join(dir, 'store.json');
    const store = createFileStore(file, {
      legacy: {
        [SAVE_KEY]: '{"seed":1}',
        [ACHIEVEMENT_KEY]: '{"unlocked":{}}',
        'unrelated.key': 'nope',
        'sovereign-origin-os.number': 42,
      },
    });
    assert.equal(store.get(SAVE_KEY), '{"seed":1}');
    assert.equal(store.get(ACHIEVEMENT_KEY), '{"unlocked":{}}');
    assert.equal(store.get('unrelated.key'), null);
    assert.equal(store.get('sovereign-origin-os.number'), null);
    assert.deepEqual(store.stats(), { migrated: 2, recovered: false, existed: false, version: 1 });
    assert.equal(JSON.parse(fs.readFileSync(file, 'utf8')).values[SAVE_KEY], '{"seed":1}');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('filestore: existing store wins over legacy; late migrate only fills missing keys', () => {
  const dir = tmpDir();
  try {
    const file = path.join(dir, 'store.json');
    const first = createFileStore(file, { legacy: { [SAVE_KEY]: '{"clockMin":100}' } });
    assert.equal(first.get(SAVE_KEY), '{"clockMin":100}');

    const second = createFileStore(file, {
      legacy: { [SAVE_KEY]: '{"clockMin":999}', [ACHIEVEMENT_KEY]: '{"unlocked":{"day_7":5}}' },
    });
    assert.equal(second.get(SAVE_KEY), '{"clockMin":100}', 'file value is kept, legacy save is ignored');
    assert.equal(second.get(ACHIEVEMENT_KEY), null, 'legacy is not consulted when the file exists');
    assert.equal(second.stats().existed, true);
    assert.equal(second.migrateLegacy({ [SAVE_KEY]: '{"clockMin":999}', [ACHIEVEMENT_KEY]: '{"unlocked":{"day_7":5}}', bad: 'x' }), 1);
    assert.equal(second.get(SAVE_KEY), '{"clockMin":100}');
    assert.equal(second.get(ACHIEVEMENT_KEY), '{"unlocked":{"day_7":5}}');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('filestore: corrupt file is preserved as .corrupt-<ts> and replaced cleanly', () => {
  const dir = tmpDir();
  try {
    const file = path.join(dir, 'store.json');
    fs.writeFileSync(file, '{not valid json', 'utf8');
    let clock = 1700000000000;
    const store = createFileStore(file, { now: () => (clock += 1), legacy: { [SAVE_KEY]: '{"clockMin":42}' } });
    assert.equal(store.stats().recovered, true);
    assert.equal(store.get(SAVE_KEY), '{"clockMin":42}');
    const backups = fs.readdirSync(dir).filter((n) => n.startsWith('store.json.corrupt-'));
    assert.equal(backups.length, 1);
    assert.equal(fs.readFileSync(path.join(dir, backups[0]), 'utf8'), '{not valid json');
    assert.equal(JSON.parse(fs.readFileSync(file, 'utf8')).values[SAVE_KEY], '{"clockMin":42}');

    // Wrong-shaped JSON (array / missing values) is treated as corrupt too.
    fs.writeFileSync(file, JSON.stringify([1, 2, 3]), 'utf8');
    const again = createFileStore(file, { now: () => 1800000000000 });
    assert.equal(again.stats().recovered, true);
    assert.deepEqual(again.keys(), []);
    assert.equal(fs.readdirSync(dir).filter((n) => n.startsWith('store.json.corrupt-')).length, 2);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('filestore: allowlist rejects foreign keys, non-strings and oversized keys', () => {
  const dir = tmpDir();
  try {
    const store = createFileStore(path.join(dir, 'store.json'));
    assert.equal(isAllowedKey(SAVE_KEY), true);
    assert.equal(isAllowedKey('localStorage'), false);
    assert.equal(isAllowedKey(`sovereign-origin-os.${'x'.repeat(200)}`), false);
    assert.equal(isAllowedKey(null), false);
    assert.equal(store.set('other.key', 'x'), false);
    assert.equal(store.set(SAVE_KEY, 123), false);
    assert.equal(store.set(SAVE_KEY, null), false);
    assert.equal(store.get('other.key'), null);
    assert.equal(store.remove('other.key'), false);
    assert.equal(store.remove(SAVE_KEY), true, 'removing an absent allowed key is a no-op success');
    assert.deepEqual(store.keys(), []);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('filestore: parse/serialize round-trip drops unknown keys and reports recovery', () => {
  const raw = serializeStore({ [SAVE_KEY]: '{"a":1}', bad: 'x', [ACHIEVEMENT_KEY]: 7 }, 123);
  assert.equal(JSON.parse(raw).updatedAt, 123);
  assert.deepEqual(parseStore(raw), { values: { [SAVE_KEY]: '{"a":1}' }, recovered: false });
  assert.deepEqual(parseStore('garbage'), { values: {}, recovered: true });
});
