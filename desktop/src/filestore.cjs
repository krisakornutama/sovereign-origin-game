// desktop/src/filestore.cjs — synchronous JSON file store for desktop saves (pure Node, no Electron).
//
// The game core keeps using `storage.getItem/setItem/removeItem`; the preload shim forwards those
// calls here. One JSON file lives under Electron's `userData` folder:
//
//   { "version": 1, "updatedAt": 1766000000000, "values": { "sovereign-origin-os.save.v1": "{...}" } }
//
// Values are the same raw strings `localStorage` would hold, so `src/state.js` hydration/repair
// and `src/saveio.js` export/import keep working unchanged. A corrupt file is preserved as
// `<file>.corrupt-<ts>` and replaced; on first run, allowed legacy keys from the renderer's
// `localStorage` are migrated (filled only when missing).
'use strict';

const fs = require('node:fs');
const path = require('node:path');

const STORE_VERSION = 1;
const KEY_PREFIX = 'sovereign-origin-os.';
const SAVE_KEY = `${KEY_PREFIX}save.v1`;
const ACHIEVEMENT_KEY = `${KEY_PREFIX}achievements.v1`;
const ALLOWED_KEYS = Object.freeze([SAVE_KEY, ACHIEVEMENT_KEY]);

function isAllowedKey(key) {
  return typeof key === 'string' && key.startsWith(KEY_PREFIX) && key.length <= 160;
}

function isStoredValue(value) {
  return typeof value === 'string';
}

/** Parse store JSON. Never throws; `recovered` is true when the input was not a valid store. */
function parseStore(raw) {
  try {
    const obj = JSON.parse(raw);
    if (obj && typeof obj === 'object' && obj.values && typeof obj.values === 'object' && !Array.isArray(obj.values)) {
      const values = {};
      for (const [k, v] of Object.entries(obj.values)) {
        if (isAllowedKey(k) && isStoredValue(v)) values[k] = v;
      }
      return { values, recovered: false };
    }
  } catch {
    /* corrupt JSON falls through */
  }
  return { values: {}, recovered: true };
}

function serializeStore(values, now = Date.now()) {
  return `${JSON.stringify({ version: STORE_VERSION, updatedAt: now, values }, null, 2)}\n`;
}

/**
 * Create a file-backed store.
 * @param {string} filePath absolute path of the JSON store
 * @param {{legacy?: Record<string,string>, fsImpl?: typeof fs, now?: () => number, backup?: boolean}} [opts]
 */
function createFileStore(filePath, opts = {}) {
  const fsi = opts.fsImpl || fs;
  const now = opts.now || Date.now;
  const backupCorrupt = opts.backup !== false;
  let values = {};
  let migrated = 0;
  let recovered = false;
  let existed = false;
  let dirty = false;

  const backupFile = () => {
    if (!backupCorrupt) return;
    try {
      fsi.renameSync(filePath, `${filePath}.corrupt-${now()}`);
      dirty = true;
    } catch {
      /* nothing to preserve */
    }
  };

  try {
    const raw = fsi.readFileSync(filePath, 'utf8');
    existed = true;
    const parsed = parseStore(raw);
    values = parsed.values;
    if (parsed.recovered) {
      recovered = true;
      backupFile();
    }
  } catch (err) {
    if (err && err.code !== 'ENOENT') {
      recovered = true;
      backupFile();
    }
  }

  function persist() {
    try {
      fsi.mkdirSync(path.dirname(filePath), { recursive: true });
      const tmp = `${filePath}.tmp-${process.pid}`;
      fsi.writeFileSync(tmp, serializeStore(values, now()), 'utf8');
      fsi.renameSync(tmp, filePath);
      dirty = false;
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Fill missing allowed keys from a legacy snapshot (renderer localStorage). Only called on
   * first run / after recovery, and only for keys not already present in memory.
   */
  function migrateLegacy(legacy) {
    if (!legacy || typeof legacy !== 'object') return 0;
    let added = 0;
    for (const [k, v] of Object.entries(legacy)) {
      if (isAllowedKey(k) && isStoredValue(v) && values[k] === undefined) {
        values[k] = v;
        added += 1;
        dirty = true;
      }
    }
    if (dirty) persist();
    migrated += added;
    return added;
  }

  if (!existed || recovered) migrateLegacy(opts.legacy);
  else if (dirty) persist();

  return {
    filePath,
    get(key) {
      return isAllowedKey(key) && Object.prototype.hasOwnProperty.call(values, key) ? values[key] : null;
    },
    set(key, value) {
      if (!isAllowedKey(key) || !isStoredValue(value)) return false;
      values[key] = value;
      return persist();
    },
    remove(key) {
      if (!isAllowedKey(key)) return false;
      if (!Object.prototype.hasOwnProperty.call(values, key)) return true;
      delete values[key];
      return persist();
    },
    migrateLegacy,
    keys() {
      return Object.keys(values);
    },
    snapshot() {
      return { ...values };
    },
    stats() {
      return { migrated, recovered, existed, version: STORE_VERSION };
    },
  };
}

module.exports = {
  STORE_VERSION,
  KEY_PREFIX,
  SAVE_KEY,
  ACHIEVEMENT_KEY,
  ALLOWED_KEYS,
  isAllowedKey,
  isStoredValue,
  parseStore,
  serializeStore,
  createFileStore,
};
