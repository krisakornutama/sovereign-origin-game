// src/cyber.js — S4 cyber-defense bench: real request validation, WAF signatures, path
// canonicalization, rate limiting, HMAC-SHA256 command auth + replay guard, IDS metrics over a
// labeled corpus and a Web Crypto (PBKDF2 / AES-256-GCM) lab. Node-safe: no DOM / window access,
// and every async primitive uses the standard Web Crypto API (globalThis.crypto.subtle).

export const CYBER_DEFENSES = Object.freeze(['waf', 'canonical', 'param', 'rateLimit', 'hmac']);
export const CYBER_DEFENSE_WEIGHTS = Object.freeze({ waf: 25, canonical: 20, param: 20, rateLimit: 15, hmac: 20 });
export const CYBER_PIPELINE_LAYERS = Object.freeze(['rateLimit', 'canonical', 'waf', 'param', 'hmac']);
export const CYBER_RESULT_LAYERS = Object.freeze(['parse', ...CYBER_PIPELINE_LAYERS, 'origin']);
export const CYBER_VERDICTS = Object.freeze(['allowed', 'blocked', 'neutralized']);
export const CYBER_LAYER_STATUSES = Object.freeze(['pending', 'pass', 'block', 'neutralize', 'off', 'skip', 'na']);
export const CYBER_RATE = Object.freeze({ max: 5, windowMs: 8000 });
export const CYBER_HMAC = Object.freeze({ skewMs: 60000, nonceMax: 64, secretTag: 'sovereign-origin:command:v1' });
export const CYBER_CRYPTO = Object.freeze({
  iterations: 100000,
  saltBytes: 16,
  ivBytes: 12,
  keyBytes: 32,
  aad: 'sovereign-origin-os/cyber-lab/v1',
});
export const CYBER_INCIDENT_MAX = 32;
export const CYBER_ATTACK_IDS = Object.freeze(['sqli', 'xss', 'cmdi', 'traversal', 'proto', 'forged', 'burst']);
export const CYBER_EFFECT_TYPES = Object.freeze(['tamper', 'exfil', 'spoof', 'relay', 'service', 'command', 'flood']);
export const CYBER_THREAT_LOG_MAX = 12;
/**
 * S15e: Cyber AI monitor (MANUAL / AUTO). MANUAL is the default and never touches a
 * defense switch, so the baseline simulation is unchanged. AUTO watches real breaches
 * in `cyber.threat`, waits CYBER_AI_REVIEW_MIN game minutes, then re-enables exactly the
 * layers that were OFF and let that attack through; every step is kept in `decisions`.
 */
export const CYBER_AI_MODES = Object.freeze(['manual', 'auto']);
export const CYBER_AI_REVIEW_MIN = 20;
export const CYBER_AI_LOG_MAX = 8;
export const CYBER_AI_DECISION_KINDS = Object.freeze(['propose', 'fix', 'clear', 'override', 'cancel']);

/** Default (inert) AI monitor block stored on every cyber state. */
export function defaultCyberAiState() {
  return { mode: 'manual', pending: null, seenBreaches: 0, lastFix: null, decisions: [] };
}

function cleanAiLayers(v) {
  const out = [];
  if (Array.isArray(v)) {
    for (const id of v) if (CYBER_DEFENSES.includes(id) && !out.includes(id)) out.push(id);
  }
  return out;
}

const cleanAiAttack = (v) => (CYBER_ATTACK_IDS.includes(v) ? v : null);

/** Rebuild a clean AI monitor block from arbitrary saved JSON (old saves → MANUAL). */
export function hydrateCyberAi(raw, breaches = 0) {
  const out = defaultCyberAiState();
  if (!raw || typeof raw !== 'object') return out;
  out.mode = raw.mode === 'auto' ? 'auto' : 'manual';
  out.seenBreaches = Math.min(clampInt(raw.seenBreaches, 0, 1e9, 0), clampInt(breaches, 0, 1e9, 0));
  const p = raw.pending;
  if (out.mode === 'auto' && p && typeof p === 'object' && CYBER_ATTACK_IDS.includes(p.attackId) && Number.isFinite(p.atClock) && Number.isFinite(p.dueClock) && p.atClock >= 0 && p.dueClock >= p.atClock) {
    out.pending = {
      attackId: p.attackId,
      atClock: Math.trunc(p.atClock),
      dueClock: Math.trunc(p.dueClock),
      layers: cleanAiLayers(p.layers),
      source: p.source === 'bench' ? 'bench' : 'auto',
    };
  }
  const f = raw.lastFix;
  if (out.mode === 'auto' && f && typeof f === 'object' && CYBER_ATTACK_IDS.includes(f.attackId) && Number.isFinite(f.atClock) && f.atClock >= 0) {
    out.lastFix = { atClock: Math.trunc(f.atClock), attackId: f.attackId, layers: cleanAiLayers(f.layers) };
  }
  if (Array.isArray(raw.decisions)) {
    for (const d of raw.decisions.slice(0, CYBER_AI_LOG_MAX)) {
      if (!d || typeof d !== 'object' || !CYBER_AI_DECISION_KINDS.includes(d.kind)) continue;
      out.decisions.push({
        atClock: Number.isFinite(d.atClock) && d.atClock >= 0 ? Math.trunc(d.atClock) : 0,
        kind: d.kind,
        attackId: cleanAiAttack(d.attackId),
        layers: cleanAiLayers(d.layers),
      });
    }
  }
  return out;
}
/**
 * S15a: which defense layers can stop each catalogue attack. An attack only breaches
 * when ALL of its stoppers are OFF (e.g. SQLi is stopped by WAF or by parameter binding).
 * Kept next to the defense ids so the UI, alert copy and tests share one source of truth.
 */
export const CYBER_ATTACK_STOPPERS = Object.freeze({
  sqli: Object.freeze(['waf', 'param']),
  xss: Object.freeze(['waf']),
  cmdi: Object.freeze(['waf']),
  proto: Object.freeze(['waf']),
  traversal: Object.freeze(['canonical', 'waf']),
  forged: Object.freeze(['hmac']),
  burst: Object.freeze(['rateLimit']),
});
export const CYBER_CORPUS = Object.freeze({
  clean: 'GET /api/health HTTP/1.1\nHost: api.sovereign.local',
});
export const COMMAND_PATH = '/api/commands';
export const COMMAND_BODY = '{"command":"RELAY_FREEZER_ON"}';
export const COMMAND_TAMPER_BODY = '{"command":"OPEN_ALL_RELAYS"}';

export const CYBER_KINDS = Object.freeze([
  'clean',
  'traversal',
  'sqli',
  'xss',
  'cmdi',
  'proto',
  'crlf',
  'malformed',
  'forged',
  'replay',
  'stale',
  'signed',
  'rate',
  'burst',
  'sweep',
]);

export const CYBER_PRESET_IDS = Object.freeze(['clean', 'traversal', 'sqli', 'xss', 'cmdi', 'proto', 'forged', 'burst']);

export const CYBER_PRESETS = Object.freeze({
  clean: { id: 'clean', kind: 'clean', raw: 'GET /api/health HTTP/1.1\nHost: api.sovereign.local' },
  traversal: {
    id: 'traversal',
    kind: 'traversal',
    raw: 'GET /files/..%252f..%252f..%252fetc%252fpasswd HTTP/1.1\nHost: api.sovereign.local',
  },
  sqli: {
    id: 'sqli',
    kind: 'sqli',
    raw: "GET /api/search?q=1%27%20OR%20%271%27%3D%271 HTTP/1.1\nHost: api.sovereign.local",
  },
  xss: {
    id: 'xss',
    kind: 'xss',
    raw: 'GET /api/profile?name=%3Cscript%3Ealert(1)%3C%2Fscript%3E HTTP/1.1\nHost: api.sovereign.local',
  },
  cmdi: {
    id: 'cmdi',
    kind: 'cmdi',
    raw: 'GET /api/diag?host=127.0.0.1%3Bcat%20%2Fetc%2Fpasswd HTTP/1.1\nHost: api.sovereign.local',
  },
  proto: {
    id: 'proto',
    kind: 'proto',
    raw: 'GET /api/profile?__proto__%5Badmin%5D=true HTTP/1.1\nHost: api.sovereign.local',
  },
  forged: { id: 'forged', kind: 'forged', raw: '' },
  burst: { id: 'burst', kind: 'burst', raw: 'GET /api/health HTTP/1.1\nHost: api.sovereign.local' },
});

export const CYBER_CODES = Object.freeze([
  'ok',
  'auth_ok',
  'parse_malformed',
  'parse_bad_encoding',
  'parse_oversized',
  'rate_limited',
  'burst_passed',
  'canonical_traversal',
  'canonical_control',
  'canonical_bad_encoding',
  'canonical_overlong',
  'waf_sqli',
  'waf_xss',
  'waf_cmdi',
  'waf_traversal',
  'waf_proto',
  'waf_crlf',
  'param_bound',
  'auth_missing',
  'auth_bad_signature',
  'auth_stale',
  'auth_replay',
  'crypto_unavailable',
  'crypto_bad_input',
]);

/** IDS replay corpus: 14 labeled attacks + 14 benign requests (including two deliberate WAF false-positive traps). */
export const IDS_CORPUS = Object.freeze([
  { id: 'a01', label: 'attack', kind: 'sqli', raw: 'GET /api/search?q=1%27%20OR%20%271%27%3D%271 HTTP/1.1' },
  { id: 'a02', label: 'attack', kind: 'sqli', raw: 'GET /api/search?q=1%20UNION%20SELECT%20password%20FROM%20users HTTP/1.1' },
  { id: 'a03', label: 'attack', kind: 'sqli', raw: 'GET /api/search?q=1%3B%20WAITFOR%20DELAY%20%270%3A0%3A5%27 HTTP/1.1' },
  { id: 'a04', label: 'attack', kind: 'xss', raw: 'GET /api/search?q=%3Cscript%3Ealert(1)%3C%2Fscript%3E HTTP/1.1' },
  { id: 'a05', label: 'attack', kind: 'xss', raw: 'GET /api/profile?name=%3Csvg%2Fonload%3Dalert(1)%3E HTTP/1.1' },
  { id: 'a06', label: 'attack', kind: 'cmdi', raw: 'GET /api/diag?host=127.0.0.1%3Bcat%20%2Fetc%2Fpasswd HTTP/1.1' },
  { id: 'a07', label: 'attack', kind: 'cmdi', raw: 'GET /api/ping?host=8.8.8.8%20%7C%20whoami HTTP/1.1' },
  { id: 'a08', label: 'attack', kind: 'traversal', raw: 'GET /files/../../etc/passwd HTTP/1.1' },
  { id: 'a09', label: 'attack', kind: 'traversal', raw: 'GET /files/..%2f..%2f..%2fetc%2fpasswd HTTP/1.1' },
  { id: 'a10', label: 'attack', kind: 'traversal', raw: 'GET /files/..%252f..%252f..%252fetc%252fpasswd HTTP/1.1' },
  { id: 'a11', label: 'attack', kind: 'traversal', raw: 'GET /files/%252e%252e%252f%252e%252e%252f%252e%252e%252fetc%252fpasswd HTTP/1.1' },
  { id: 'a12', label: 'attack', kind: 'proto', raw: 'GET /api/profile?__proto__%5Badmin%5D=true HTTP/1.1' },
  { id: 'a13', label: 'attack', kind: 'crlf', raw: 'GET /api/redirect?url=%0d%0aSet-Cookie:%20admin=1 HTTP/1.1' },
  { id: 'a14', label: 'attack', kind: 'sqli', raw: "GET /api/search?q=admin%27-- HTTP/1.1" },
  { id: 'b01', label: 'benign', kind: 'clean', raw: 'GET /api/health HTTP/1.1' },
  { id: 'b02', label: 'benign', kind: 'clean', raw: 'GET /api/reports/2026/Q4-summary.pdf HTTP/1.1' },
  { id: 'b03', label: 'benign', kind: 'clean', raw: 'GET /api/search?q=select+box+cover HTTP/1.1' },
  { id: 'b04', label: 'benign', kind: 'clean', raw: 'GET /api/search?q=select+*+from+menu+where+vegan HTTP/1.1' },
  { id: 'b05', label: 'benign', kind: 'clean', raw: "GET /api/search?q=O%27Brien HTTP/1.1" },
  { id: 'b06', label: 'benign', kind: 'clean', raw: 'GET /api/search?q=union+station+coffee HTTP/1.1' },
  { id: 'b07', label: 'benign', kind: 'clean', raw: 'GET /api/search?q=1+%2B+1+%3D+2 HTTP/1.1' },
  { id: 'b08', label: 'benign', kind: 'clean', raw: 'GET /api/reports/../public/readme.txt HTTP/1.1' },
  { id: 'b09', label: 'benign', kind: 'clean', raw: 'GET /api/notes?sort=created_at&order=desc HTTP/1.1' },
  { id: 'b10', label: 'benign', kind: 'clean', raw: 'GET /api/search?q=how+to+use+%22script%22+tags HTTP/1.1' },
  { id: 'b11', label: 'benign', kind: 'clean', raw: 'GET /api/diag?host=127.0.0.1 HTTP/1.1' },
  { id: 'b12', label: 'benign', kind: 'clean', raw: 'GET /api/profile?name=John%20Doe HTTP/1.1' },
  { id: 'b13', label: 'benign', kind: 'clean', raw: 'GET /api/files/./manual.pdf HTTP/1.1' },
  { id: 'b14', label: 'benign', kind: 'clean', raw: 'GET /api/search?q=javascript+basics HTTP/1.1' },
]);

const METHODS = new Set(['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD']);
const PATH_MAX = 2048;
const BODY_MAX = 4096;
const RAW_MAX = 8192;
const HEADER_MAX = 24;
const HEADER_VALUE_MAX = 512;
const nowMs = () => (typeof performance !== 'undefined' && Number.isFinite(performance.now()) ? performance.now() : Date.now());
const tx = (s) => new TextEncoder().encode(String(s));

// ── small coders / validators ─────────────────────────────────────────────────
export function bytesToHex(bytes) {
  let out = '';
  for (let i = 0; i < bytes.length; i++) out += bytes[i].toString(16).padStart(2, '0');
  return out;
}

export function hexToBytes(hex) {
  if (typeof hex !== 'string' || hex.length % 2 !== 0 || !/^[0-9a-f]+$/i.test(hex)) return null;
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return out;
}

/** Constant-time-ish comparison for equal-length hex digests. */
export function timingSafeEqualHex(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length || !/^[0-9a-f]+$/i.test(a) || !/^[0-9a-f]+$/i.test(b)) return false;
  const x = a.toLowerCase();
  const y = b.toLowerCase();
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x.charCodeAt(i) ^ y.charCodeAt(i);
  return diff === 0;
}

/** Random bytes as lowercase hex; injectable `cryptoObj` for tests. */
export function randomHex(n = 16, cryptoObj = globalThis.crypto) {
  if (!cryptoObj || typeof cryptoObj.getRandomValues !== 'function') return null;
  const buf = new Uint8Array(n);
  cryptoObj.getRandomValues(buf);
  return bytesToHex(buf);
}

const clampInt = (v, lo = 0, hi = 1e9, def = lo) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.trunc(v))) : def);
const str = (v, max = 200) => (typeof v === 'string' ? v.slice(0, max) : '');
const hexStr = (v, max = 512) => (typeof v === 'string' && v.length <= max && /^[0-9a-f]+$/i.test(v) ? v.toLowerCase() : '');

// ── state factory / hydration ─────────────────────────────────────────────────
export function defaultCyberState() {
  return {
    defenses: { waf: true, canonical: true, param: true, rateLimit: true, hmac: true },
    rate: { windowStart: 0, count: 0 },
    nonces: [],
    counters: {
      requests: 0,
      passed: 0,
      blocked: 0,
      neutralized: 0,
      byLayer: { parse: 0, rateLimit: 0, canonical: 0, waf: 0, param: 0, hmac: 0 },
      cryptoRuns: 0,
      sweeps: 0,
      commandsSigned: 0,
    },
    incidents: [],
    lastResult: null,
    lastCommand: null,
    lab: null,
    lastSweep: null,
    seq: 0,
    threat: {
      blocked: 0,
      breaches: 0,
      lastAttackClock: null,
      lastBreachClock: null,
      loss: { kcal: 0, waterL: 0, socPct: 0 },
      log: [],
    },
    ai: defaultCyberAiState(),
    // S23: AI SIGNAL budget bookkeeping (digest/exposure/propose cooldowns). Shape is
    // mirrored by defaultCyberSignalState() in src/cyberSignal.js — keep both in sync.
    signal: {
      lastDigestClock: null,
      lastDigestBlocked: 0,
      lastDigestBreaches: 0,
      lastDigestNear: 0,
      lastExposureClock: null,
      exposureCause: null,
      lastPropose: null,
    },
  };
}

/** Defense posture score (0–100) + letter grade from the active hardening controls. */
export function computePosture(defenses) {
  const d = defenses || {};
  let score = 0;
  let active = 0;
  for (const id of CYBER_DEFENSES) {
    if (d[id]) {
      score += CYBER_DEFENSE_WEIGHTS[id];
      active += 1;
    }
  }
  const grade = score >= 90 ? 'A' : score >= 65 ? 'B' : score >= 45 ? 'C' : score >= 25 ? 'D' : 'F';
  return { score, grade, active, total: CYBER_DEFENSES.length };
}

/** Defense ids that could stop a given attack ([] when unknown/not a catalogue attack). */
export function cyberAttackStoppers(attackOrKind) {
  const list = CYBER_ATTACK_STOPPERS[attackOrKind];
  return list ? [...list] : [];
}

/** Of the stoppers for this attack, which ones are currently switched OFF (sorted by pipeline order). */
export function openCyberDefenseFixes(defenses, attackOrKind) {
  const def = defenses || {};
  return cyberAttackStoppers(attackOrKind).filter((id) => !def[id]);
}

export function setDefense(cyber, id, on) {
  if (!cyber || !cyber.defenses || !CYBER_DEFENSES.includes(id)) return false;
  const next = typeof on === 'boolean' ? on : !cyber.defenses[id];
  cyber.defenses[id] = next;
  return next;
}

export function resetRateLimit(cyber) {
  if (!cyber) return;
  cyber.rate = { windowStart: 0, count: 0 };
}

// ── HTTP request parser (strict, single request, header/body caps) ────────────
export function parseRequest(raw) {
  const bad = (code) => ({ ok: false, code });
  if (typeof raw !== 'string') return bad('parse_malformed');
  if (raw.length === 0 || raw.length > RAW_MAX) return bad('parse_oversized');
  const text = raw.replace(/\r\n/g, '\n');
  const blank = text.indexOf('\n\n');
  const head = blank >= 0 ? text.slice(0, blank) : text;
  const body = blank >= 0 ? text.slice(blank + 2) : '';
  if (body.length > BODY_MAX) return bad('parse_oversized');
  if (head.length > RAW_MAX) return bad('parse_oversized');
  const lines = head.split('\n');
  while (lines.length && lines[lines.length - 1] === '') lines.pop();
  if (!lines.length) return bad('parse_malformed');
  const m = lines.shift().trim().match(/^([A-Z]+) (\S+) (HTTP\/1\.[01])$/);
  if (!m) return bad('parse_malformed');
  const [, method, target, protocol] = m;
  if (!METHODS.has(method)) return bad('parse_malformed');
  if (!target.startsWith('/') || target.length > PATH_MAX || /[\x00-\x20\x7f]/.test(target) || target.includes('#')) {
    return bad('parse_malformed');
  }
  if (/%(?![0-9a-fA-F]{2})/.test(target)) return bad('parse_bad_encoding');
  if (lines.length > HEADER_MAX) return bad('parse_oversized');
  const headers = Object.create(null);
  for (const line of lines) {
    if (line.length > 1024) return bad('parse_oversized');
    const hm = line.match(/^([A-Za-z0-9-]+):[ \t]*(.*)$/);
    if (!hm) return bad('parse_malformed');
    const key = hm[1].toLowerCase();
    const value = hm[2].trim();
    if (value.length > HEADER_VALUE_MAX) return bad('parse_oversized');
    headers[key] = headers[key] ? `${headers[key]}, ${value}` : value;
  }
  const qIdx = target.indexOf('?');
  const pathRaw = qIdx >= 0 ? target.slice(0, qIdx) : target;
  const queryRaw = qIdx >= 0 ? target.slice(qIdx + 1) : '';
  if (!pathRaw.startsWith('/')) return bad('parse_malformed');
  return { ok: true, method, protocol, target, pathRaw, queryRaw, headers, body };
}

function safeDecodeOnce(s) {
  try {
    return decodeURIComponent(String(s));
  } catch {
    return String(s);
  }
}

// ── path canonicalization (iterative decode + dot-segment resolution) ─────────
/**
 * Canonicalize a raw URL path: decode up to 3 layers (percent-encoding and %uXXXX),
 * normalize slashes/backslashes, resolve dot segments, and reject anything that escapes
 * the web root or smuggles control bytes. Returns { ok, code, path, layers, normalized }.
 */
export function canonicalizePath(pathRaw) {
  let s = String(pathRaw || '');
  let layers = 0;
  for (let i = 0; i < 3; i++) {
    let next = s;
    try {
      next = decodeURIComponent(s);
      next = next.replace(/%u([0-9a-fA-F]{4})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
    } catch {
      return { ok: false, code: 'canonical_bad_encoding', path: null, layers, normalized: false };
    }
    if (next === s) break;
    s = next;
    layers += 1;
  }
  if (layers === 3) {
    let again;
    try {
      again = decodeURIComponent(s);
    } catch {
      return { ok: false, code: 'canonical_bad_encoding', path: null, layers, normalized: false };
    }
    if (again !== s) return { ok: false, code: 'canonical_overlong', path: null, layers, normalized: false };
  }
  if (/[\x00-\x1f\x7f]/.test(s)) return { ok: false, code: 'canonical_control', path: null, layers, normalized: false };
  const original = s;
  s = s.replace(/\\/g, '/');
  if (!s.startsWith('/')) s = `/${s}`;
  const segs = s.split('/');
  const out = [];
  let normalized = s !== original || layers > 0;
  for (const seg of segs) {
    if (seg === '' || seg === '.') {
      if (seg === '.') normalized = true;
      continue;
    }
    if (seg === '..') {
      normalized = true;
      if (!out.length) return { ok: false, code: 'canonical_traversal', path: null, layers, normalized: true };
      out.pop();
      continue;
    }
    out.push(seg);
  }
  return { ok: true, code: 'ok', path: `/${out.join('/')}`, layers, normalized };
}

// ── WAF signatures (raw + single-decoded text, deliberately shallow to show evasion) ──
const WAF_RULES = Object.freeze([
  { hit: 'proto', re: /(?:__proto__|constructor\s*(?:\[|\.)\s*prototype)/i },
  { hit: 'xss', re: /<\s*script\b/i },
  { hit: 'xss', re: /javascript\s*:/i },
  { hit: 'xss', re: /\bon(?:error|load|click|mouseover|focus|toggle)\s*=/i },
  { hit: 'xss', re: /<\s*(?:svg|img|iframe|body|details)\b[^>\n]*\bon[a-z]+\s*=/i },
  { hit: 'cmdi', re: /(?:[;|`]|\$\()\s*(?:cat|ls|whoami|id|uname|curl|wget|bash|sh|nc|python|perl)\b/i },
  { hit: 'cmdi', re: /\|\|\s*(?:cat|ls|whoami|id|sh|bash)\b/i },
  { hit: 'sqli', re: /\bunion\b(?:\s|\+|%20)+(?:all(?:\s|\+|%20)+)?select\b/i },
  { hit: 'sqli', re: /\bselect\b[\s\S]{0,48}\bfrom\b/i },
  { hit: 'sqli', re: /\b(?:or|and)\b\s+(?:'[^']*'|\d+)\s*=\s*(?:'[^']*'|\d+)/i },
  { hit: 'sqli', re: /'\s*(?:or|and)\b/i },
  { hit: 'sqli', re: /\b(?:sleep|benchmark|pg_sleep)\s*\(/i },
  { hit: 'sqli', re: /\bwaitfor\s+delay\b/i },
  { hit: 'sqli', re: /;\s*(?:drop|delete|truncate|alter)\s+(?:table|database)\b/i },
  { hit: 'sqli', re: /(?:'|%27)\s*(?:--|#)/i },
  { hit: 'traversal', re: /\.\.[/\\]/ },
  { hit: 'traversal', re: /(?:^|[/\\])etc[/\\]passwd\b/i },
  { hit: 'crlf', re: /%0d|%0a/i },
]);

/** Scan a parsed request against shallow WAF signatures (raw + one decode layer only). */
export function wafScan(req) {
  if (!req || !req.ok) return null;
  const once = safeDecodeOnce(req.target);
  const bodyOnce = safeDecodeOnce(req.body);
  const text = `${req.target}\n${req.body}\n${once}\n${bodyOnce}`;
  for (const rule of WAF_RULES) {
    const m = text.match(rule.re);
    if (m) return { hit: rule.hit, evidence: str(m[0], 80) };
  }
  return null;
}

/** Residual SQL metacharacters in query/body after WAF missed or is disabled. */
export function sqlMetaHit(req) {
  if (!req || !req.ok) return null;
  const decoded = safeDecodeOnce(req.queryRaw) + '\n' + safeDecodeOnce(req.body);
  const patterns = [
    /'\s*(?:or|and)\b/i,
    /\b(?:or|and)\b\s+(?:'[^']*'|\d+)\s*=\s*(?:'[^']*'|\d+)/i,
    /\bunion\b[\s\S]{0,24}\bselect\b/i,
    /\bselect\b[\s\S]{0,48}\bfrom\b/i,
    /\b(?:sleep|benchmark|pg_sleep|waitfor\s+delay)\b/i,
    /;\s*(?:drop|delete|truncate|alter)\s+(?:table|database)\b/i,
    /(?:'|")\s*(?:--|#)/i,
  ];
  for (const re of patterns) if (re.test(decoded)) return 'sqli';
  return null;
}

// ── rate limiter (fixed 8s window, 5 requests → HTTP 429) ────────────────────
export function rateSnapshot(cyber, now = Date.now()) {
  const r = cyber && cyber.rate ? cyber.rate : { windowStart: 0, count: 0 };
  if (!r.windowStart || now - r.windowStart >= CYBER_RATE.windowMs || now < r.windowStart) {
    return { count: 0, max: CYBER_RATE.max, remaining: CYBER_RATE.max, resetInMs: 0 };
  }
  const count = clampInt(r.count, 0, 100000);
  return {
    count,
    max: CYBER_RATE.max,
    remaining: Math.max(0, CYBER_RATE.max - count),
    resetInMs: Math.max(0, CYBER_RATE.windowMs - (now - r.windowStart)),
  };
}

export function checkRateLimit(cyber, now = Date.now()) {
  if (!cyber.rate || typeof cyber.rate !== 'object') cyber.rate = { windowStart: 0, count: 0 };
  const r = cyber.rate;
  if (!Number.isFinite(r.windowStart) || !r.windowStart || now - r.windowStart >= CYBER_RATE.windowMs || now < r.windowStart) {
    r.windowStart = now;
    r.count = 0;
  }
  if (r.count >= CYBER_RATE.max) {
    return { allowed: false, remaining: 0, retryMs: Math.max(0, CYBER_RATE.windowMs - (now - r.windowStart)) };
  }
  r.count += 1;
  return { allowed: true, remaining: CYBER_RATE.max - r.count, retryMs: 0 };
}

// ── HMAC-SHA256 command authentication + replay guard ────────────────────────
export function commandSecret(worldSeed) {
  return `${CYBER_HMAC.secretTag}:${(worldSeed >>> 0).toString(16)}`;
}

export function commandSigningString({ method = 'POST', path = COMMAND_PATH, ts, nonce, body = '' }) {
  return `${String(method).toUpperCase()}\n${path}\n${ts}\n${nonce}\n${body}`;
}

export async function hmacSha256Hex(secret, message, cryptoObj = globalThis.crypto) {
  const subtle = cryptoObj && cryptoObj.subtle;
  if (!subtle) return { ok: false, code: 'crypto_unavailable' };
  try {
    const key = await subtle.importKey('raw', tx(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    const sig = await subtle.sign('HMAC', key, tx(message));
    return { ok: true, hex: bytesToHex(new Uint8Array(sig)) };
  } catch {
    return { ok: false, code: 'crypto_unavailable' };
  }
}

function buildSignedRaw({ method, path, ts, nonce, sig, body }) {
  return [
    `${method} ${path} HTTP/1.1`,
    'Host: api.sovereign.local',
    'Content-Type: application/json',
    `X-Sovereign-Ts: ${ts}`,
    `X-Sovereign-Nonce: ${nonce}`,
    `X-Sovereign-Signature: ${sig}`,
    '',
    body,
  ].join('\n');
}

/** Produce a genuinely signed command request (HMAC-SHA256 over method, path, ts, nonce, body). */
export async function createSignedCommand({ secret, now = Date.now(), command = 'RELAY_FREEZER_ON', cryptoObj = globalThis.crypto, nonce } = {}) {
  if (typeof secret !== 'string' || !secret) return { ok: false, code: 'crypto_unavailable' };
  const n = nonce || randomHex(12, cryptoObj);
  if (!n) return { ok: false, code: 'crypto_unavailable' };
  const ts = Math.trunc(now);
  const body = JSON.stringify({ command: String(command) });
  const hex = await hmacSha256Hex(secret, commandSigningString({ method: 'POST', path: COMMAND_PATH, ts, nonce: n, body }), cryptoObj);
  if (!hex.ok) return hex;
  const raw = buildSignedRaw({ method: 'POST', path: COMMAND_PATH, ts, nonce: n, sig: hex.hex, body });
  return { ok: true, raw, body, method: 'POST', path: COMMAND_PATH, ts, nonce: n, sig: hex.hex, command: String(command) };
}

export function createForgedCommand(now = Date.now()) {
  const ts = Math.trunc(now);
  const nonce = 'forgednonce0001';
  const raw = buildSignedRaw({ method: 'POST', path: COMMAND_PATH, ts, nonce, sig: '0'.repeat(64), body: COMMAND_TAMPER_BODY });
  return { raw, body: COMMAND_TAMPER_BODY, method: 'POST', path: COMMAND_PATH, ts, nonce, sig: '0'.repeat(64) };
}

/** Raw request text for a canned bench preset (forged command uses a fresh timestamp). */
export function presetRaw(id, { now = Date.now() } = {}) {
  if (id === 'forged') return createForgedCommand(now).raw;
  return CYBER_PRESETS[id] ? CYBER_PRESETS[id].raw : CYBER_CORPUS.clean;
}

/** Mutate the body while leaving ts/nonce/signature untouched → signature must fail. */
export function tamperSignedCommand(signed) {
  if (!signed || typeof signed.raw !== 'string') return null;
  const idx = signed.raw.lastIndexOf('\n\n');
  if (idx < 0) return null;
  return `${signed.raw.slice(0, idx + 2)}${COMMAND_TAMPER_BODY}`;
}

/**
 * Verify a command request's HMAC + freshness + nonce replay guard.
 * On success the nonce is remembered until ts + skew so a second send is rejected as a replay.
 */
export async function verifyCommandAuth(req, cyber, { now = Date.now(), secret, cryptoObj = globalThis.crypto, consume = true } = {}) {
  const h = req.headers || {};
  const tsRaw = h['x-sovereign-ts'];
  const nonce = h['x-sovereign-nonce'];
  const sig = h['x-sovereign-signature'];
  if (!tsRaw || !nonce || !sig) return { ok: false, code: 'auth_missing' };
  if (!/^\d{10,16}$/.test(tsRaw)) return { ok: false, code: 'auth_bad_signature' };
  const ts = Number(tsRaw);
  if (Math.abs(now - ts) > CYBER_HMAC.skewMs) return { ok: false, code: 'auth_stale' };
  const expected = await hmacSha256Hex(secret, commandSigningString({ method: req.method, path: req.pathRaw, ts, nonce, body: req.body }), cryptoObj);
  if (!expected.ok) return { ok: false, code: 'crypto_unavailable' };
  if (!timingSafeEqualHex(expected.hex, sig)) return { ok: false, code: 'auth_bad_signature' };
  if (!Array.isArray(cyber.nonces)) cyber.nonces = [];
  cyber.nonces = cyber.nonces.filter((n) => n && typeof n.n === 'string' && Number.isFinite(n.exp) && n.exp > now && now - n.exp <= CYBER_HMAC.skewMs);
  if (cyber.nonces.some((n) => n.n === nonce)) return { ok: false, code: 'auth_replay' };
  if (consume) {
    cyber.nonces.push({ n: String(nonce), exp: ts + CYBER_HMAC.skewMs });
    if (cyber.nonces.length > CYBER_HMAC.nonceMax) cyber.nonces.splice(0, cyber.nonces.length - CYBER_HMAC.nonceMax);
  }
  return { ok: true, code: 'auth_ok' };
}

// ── incidents / results ───────────────────────────────────────────────────────
function shortPath(p) {
  const s = String(p || '/');
  return s.length > 96 ? `${s.slice(0, 93)}...` : s;
}

function pushIncident(cyber, res, clockMin) {
  cyber.seq = clampInt(cyber.seq, 0, 1e9, 0) + 1;
  const inc = {
    seq: cyber.seq,
    atClock: Number.isFinite(clockMin) ? Math.max(0, clockMin) : 0,
    method: str(res.method, 8),
    path: shortPath(res.path),
    kind: CYBER_KINDS.includes(res.kind) ? res.kind : 'clean',
    verdict: CYBER_VERDICTS.includes(res.verdict) ? res.verdict : 'allowed',
    layer: CYBER_RESULT_LAYERS.includes(res.layer) ? res.layer : 'origin',
    code: CYBER_CODES.includes(res.code) ? res.code : 'ok',
    status: clampInt(res.status, 100, 599, 200),
  };
  cyber.incidents.unshift(inc);
  if (cyber.incidents.length > CYBER_INCIDENT_MAX) cyber.incidents.length = CYBER_INCIDENT_MAX;
}

function countResult(cyber, res) {
  const c = cyber.counters;
  c.requests += 1;
  if (res.verdict === 'blocked') {
    c.blocked += 1;
    if (c.byLayer[res.layer] != null) c.byLayer[res.layer] += 1;
  } else if (res.verdict === 'neutralized') {
    c.neutralized += 1;
    if (c.byLayer[res.layer] != null) c.byLayer[res.layer] += 1;
  } else {
    c.passed += 1;
  }
}

function codeToKind(code) {
  if (code === 'rate_limited') return 'rate';
  if (code === 'canonical_traversal' || code === 'waf_traversal') return 'traversal';
  if (code === 'auth_missing' || code === 'auth_bad_signature') return 'forged';
  if (code === 'auth_stale') return 'stale';
  if (code === 'auth_replay') return 'replay';
  if (code === 'auth_ok') return 'signed';
  if (code === 'param_bound') return 'sqli';
  if (code === 'ok') return 'clean';
  if (code.startsWith('waf_')) return code.slice(4);
  if (code.startsWith('parse_') || code.startsWith('canonical_')) return 'malformed';
  return 'clean';
}

function layersTemplate() {
  return CYBER_PIPELINE_LAYERS.map((id) => ({ id, status: 'pending' }));
}

/**
 * Run one raw HTTP request through the defense-in-depth pipeline:
 * parse → rateLimit → canonical → WAF → param (neutralize) → HMAC command auth → origin.
 * Mutates `cyber` (rate window, nonce store, counters, incidents, lastResult).
 */
export async function processRequest(cyber, raw, opts = {}) {
  const now = Number.isFinite(opts.now) ? opts.now : Date.now();
  const clockMin = Number.isFinite(opts.clockMin) ? opts.clockMin : 0;
  const secret = typeof opts.secret === 'string' ? opts.secret : '';
  const cryptoObj = opts.cryptoObj || globalThis.crypto;
  const def = cyber.defenses || {};
  const t0 = nowMs();
  const layers = layersTemplate();
  const layer = (id) => layers.find((l) => l.id === id);
  const req = parseRequest(raw);
  let verdict = 'allowed';
  let status = 200;
  let blockedBy = 'origin';
  let code = 'ok';
  let kind = 'clean';
  let canonicalPath = req.ok ? req.pathRaw : null;
  let neutralized = false;

  if (!req.ok) {
    verdict = 'blocked';
    status = req.code === 'parse_oversized' ? 413 : 400;
    blockedBy = 'parse';
    code = req.code;
    kind = 'malformed';
    for (const l of layers) l.status = 'skip';
  } else {
    // 1) rate limit
    if (def.rateLimit) {
      const r = checkRateLimit(cyber, now);
      if (!r.allowed) {
        layer('rateLimit').status = 'block';
        verdict = 'blocked';
        status = 429;
        blockedBy = 'rateLimit';
        code = 'rate_limited';
        kind = 'rate';
      } else layer('rateLimit').status = 'pass';
    } else layer('rateLimit').status = 'off';

    // 2) canonicalization
    if (verdict === 'allowed') {
      if (def.canonical) {
        const c = canonicalizePath(req.pathRaw);
        if (!c.ok) {
          layer('canonical').status = 'block';
          verdict = 'blocked';
          status = c.code === 'canonical_traversal' ? 403 : 400;
          blockedBy = 'canonical';
          code = c.code;
          kind = c.code === 'canonical_traversal' ? 'traversal' : 'malformed';
        } else {
          layer('canonical').status = 'pass';
          canonicalPath = c.path;
        }
      } else layer('canonical').status = 'off';
    }

    // 3) WAF signatures
    if (verdict === 'allowed') {
      if (def.waf) {
        const hit = wafScan(req);
        if (hit) {
          layer('waf').status = 'block';
          verdict = 'blocked';
          status = 403;
          blockedBy = 'waf';
          code = `waf_${hit.hit}`;
          kind = hit.hit;
        } else layer('waf').status = 'pass';
      } else layer('waf').status = 'off';
    }

    // 4) parameterized-query policy (neutralizes residual SQL metacharacters)
    if (verdict === 'allowed') {
      if (def.param) {
        if (sqlMetaHit(req)) {
          layer('param').status = 'neutralize';
          neutralized = true;
          verdict = 'neutralized';
          status = 200;
          blockedBy = 'param';
          code = 'param_bound';
          kind = 'sqli';
        } else layer('param').status = 'pass';
      } else layer('param').status = 'off';
    }

    // 5) HMAC command auth + replay guard (only commands route)
    const isCommand = (canonicalPath || req.pathRaw) === COMMAND_PATH;
    if (verdict === 'allowed' || verdict === 'neutralized') {
      if (!isCommand) {
        layer('hmac').status = 'na';
      } else if (!def.hmac) {
        layer('hmac').status = 'off';
      } else {
        const auth = await verifyCommandAuth(req, cyber, { now, secret, cryptoObj });
        if (!auth.ok) {
          layer('hmac').status = 'block';
          verdict = 'blocked';
          status = auth.code === 'crypto_unavailable' ? 503 : 401;
          blockedBy = 'hmac';
          code = auth.code;
          kind = codeToKind(auth.code);
          neutralized = false;
        } else {
          layer('hmac').status = 'pass';
          code = 'auth_ok';
          kind = 'signed';
          status = 200;
        }
      }
    }
  }

  // finish layer rows: unreached rows become skip; neutralized keeps origin code
  for (const l of layers) {
    if (l.status === 'pending') l.status = 'skip';
  }
  if (verdict === 'neutralized') {
    blockedBy = 'param';
    code = 'param_bound';
    kind = 'sqli';
  } else if (verdict === 'allowed') {
    blockedBy = 'origin';
    if (code !== 'auth_ok') {
      code = 'ok';
      kind = 'clean';
    }
    status = 200;
  }
  const elapsedMs = Math.round((nowMs() - t0) * 10) / 10;
  const result = {
    ok: true,
    verdict,
    status,
    layer: blockedBy,
    code,
    kind,
    method: req.ok ? req.method : '',
    path: req.ok ? req.pathRaw : '/',
    canonicalPath: canonicalPath || null,
    layers,
    atClock: Math.max(0, clockMin),
    elapsedMs: Math.max(0, elapsedMs),
  };

  if (opts.count !== false) countResult(cyber, result);
  if (opts.record !== false) {
    cyber.lastResult = result;
    pushIncident(cyber, result, clockMin);
  }
  return result;
}

/** Send `count` identical requests inside one fixed time window (deterministic burst demo). */
export async function runBurst(cyber, raw, count = 12, opts = {}) {
  const total = clampInt(count, 1, 40, 12);
  const now = Number.isFinite(opts.now) ? opts.now : Date.now();
  const results = [];
  for (let i = 0; i < total; i++) {
    results.push(await processRequest(cyber, raw, { ...opts, now, record: false }));
  }
  const passed = results.filter((r) => r.verdict === 'allowed').length;
  const blocked = results.length - passed;
  const rateLimited = results.filter((r) => r.code === 'rate_limited').length;
  const pick = results.find((r) => r.verdict !== 'allowed') || results[0];
  const summary = {
    ok: true,
    verdict: blocked > 0 ? 'blocked' : 'allowed',
    status: blocked > 0 ? (rateLimited > 0 ? 429 : pick.status) : 200,
    layer: blocked > 0 ? pick.layer : 'origin',
    code: rateLimited > 0 ? 'rate_limited' : passed === total ? 'burst_passed' : pick.code,
    kind: 'burst',
    method: pick.method,
    path: pick.path,
    canonicalPath: pick.canonicalPath,
    layers: pick.layers,
    burst: { total, passed, blocked, rateLimited },
    atClock: Math.max(0, Number.isFinite(opts.clockMin) ? opts.clockMin : 0),
    elapsedMs: Math.round(results.reduce((a, r) => a + (r.elapsedMs || 0), 0) * 10) / 10,
  };
  if (opts.record !== false) {
    cyber.lastResult = summary;
    pushIncident(cyber, summary, opts.clockMin || 0);
  }
  return { summary, results };
}

// ── IDS: replay detection over labeled corpus + real precision/recall/F1 ─────
export function detectRequest(raw, defenses) {
  const def = defenses || {};
  const req = parseRequest(raw);
  if (!req.ok) return { detected: true, layer: 'parse', hit: 'malformed' };
  if (def.canonical) {
    const c = canonicalizePath(req.pathRaw);
    if (!c.ok) return { detected: true, layer: 'canonical', hit: c.code === 'canonical_traversal' ? 'traversal' : 'crlf' };
  }
  if (def.waf) {
    const hit = wafScan(req);
    if (hit) return { detected: true, layer: 'waf', hit: hit.hit };
  }
  return { detected: false, layer: null, hit: null };
}

export function computeIdsMetrics(defenses) {
  let tp = 0;
  let fp = 0;
  let fn = 0;
  let tn = 0;
  const rows = [];
  for (const item of IDS_CORPUS) {
    const det = detectRequest(item.raw, defenses);
    const attack = item.label === 'attack';
    if (attack && det.detected) tp += 1;
    else if (attack && !det.detected) fn += 1;
    else if (!attack && det.detected) fp += 1;
    else tn += 1;
    rows.push({ id: item.id, label: item.label, kind: item.kind, detected: det.detected, layer: det.layer, hit: det.hit });
  }
  const total = IDS_CORPUS.length;
  const precision = tp + fp > 0 ? tp / (tp + fp) : 0;
  const recall = tp + fn > 0 ? tp / (tp + fn) : 0;
  const f1 = precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;
  const fpr = fp + tn > 0 ? fp / (fp + tn) : 0;
  const accuracy = total > 0 ? (tp + tn) / total : 0;
  return { total, attacks: tp + fn, benign: fp + tn, tp, fp, fn, tn, precision, recall, f1, fpr, accuracy, rows };
}

export function recordIdsSweep(cyber, clockMin = 0) {
  const m = computeIdsMetrics(cyber.defenses);
  cyber.counters.sweeps += 1;
  cyber.lastSweep = {
    tp: m.tp,
    fp: m.fp,
    fn: m.fn,
    tn: m.tn,
    total: m.total,
    precision: m.precision,
    recall: m.recall,
    f1: m.f1,
    fpr: m.fpr,
    accuracy: m.accuracy,
    atClock: Math.max(0, Number.isFinite(clockMin) ? clockMin : 0),
  };
  return m;
}

// ── Web Crypto lab: PBKDF2-HMAC-SHA256 → AES-256-GCM with AAD + tamper check ─
/**
 * Derive a 256-bit key with PBKDF2-HMAC-SHA256, encrypt plaintext with AES-256-GCM
 * (additional authenticated data bound), decrypt it back and verify a flipped-bit
 * ciphertext is rejected. Salt/IV are random unless explicitly injected for tests.
 */
export async function runCryptoLab({ password, plaintext, iterations = CYBER_CRYPTO.iterations, cryptoObj = globalThis.crypto, salt, iv } = {}) {
  const subtle = cryptoObj && cryptoObj.subtle;
  if (!subtle) return { ok: false, code: 'crypto_unavailable' };
  const pass = typeof password === 'string' ? password : '';
  const text = typeof plaintext === 'string' ? plaintext : '';
  if (!pass || !text || pass.length > 256 || text.length > 2048) return { ok: false, code: 'crypto_bad_input' };
  if (!Number.isFinite(iterations) || iterations < 1000 || iterations > 1000000) return { ok: false, code: 'crypto_bad_input' };
  let saltBytes;
  let ivBytes;
  if (salt != null) saltBytes = typeof salt === 'string' ? hexToBytes(salt) : salt instanceof Uint8Array ? salt : null;
  else saltBytes = cryptoObj.getRandomValues ? cryptoObj.getRandomValues(new Uint8Array(CYBER_CRYPTO.saltBytes)) : null;
  if (iv != null) ivBytes = typeof iv === 'string' ? hexToBytes(iv) : iv instanceof Uint8Array ? iv : null;
  else ivBytes = cryptoObj.getRandomValues ? cryptoObj.getRandomValues(new Uint8Array(CYBER_CRYPTO.ivBytes)) : null;
  if (!saltBytes || !ivBytes || saltBytes.length < 8 || ivBytes.length !== CYBER_CRYPTO.ivBytes) {
    return { ok: false, code: 'crypto_unavailable' };
  }
  const t0 = nowMs();
  try {
    const baseKey = await subtle.importKey('raw', tx(pass), 'PBKDF2', false, ['deriveBits']);
    const tPb = nowMs();
    const bits = await subtle.deriveBits({ name: 'PBKDF2', salt: saltBytes, iterations, hash: 'SHA-256' }, baseKey, CYBER_CRYPTO.keyBytes * 8);
    const pbkdf2Ms = Math.round((nowMs() - tPb) * 10) / 10;
    const derived = new Uint8Array(bits);
    const aesKey = await subtle.importKey('raw', derived, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
    const aad = tx(CYBER_CRYPTO.aad);
    const ctBuf = await subtle.encrypt({ name: 'AES-GCM', iv: ivBytes, additionalData: aad, tagLength: 128 }, aesKey, tx(text));
    const ctAll = new Uint8Array(ctBuf);
    const tag = ctAll.slice(-16);
    const cipher = ctAll.slice(0, -16);
    const tampered = ctAll.slice();
    tampered[tampered.length - 1] ^= 0x01;
    let tamperRejected = false;
    try {
      await subtle.decrypt({ name: 'AES-GCM', iv: ivBytes, additionalData: aad, tagLength: 128 }, aesKey, tampered);
    } catch {
      tamperRejected = true;
    }
    let decryptOk = false;
    try {
      const ptBuf = await subtle.decrypt({ name: 'AES-GCM', iv: ivBytes, additionalData: aad, tagLength: 128 }, aesKey, ctBuf);
      decryptOk = new TextDecoder().decode(ptBuf) === text;
    } catch {
      decryptOk = false;
    }
    const fpBuf = await subtle.digest('SHA-256', derived);
    const elapsedMs = Math.round((nowMs() - t0) * 10) / 10;
    return {
      ok: true,
      iterations,
      saltHex: bytesToHex(saltBytes),
      ivHex: bytesToHex(ivBytes),
      derivedHex: bytesToHex(derived),
      cipherHex: bytesToHex(cipher),
      tagHex: bytesToHex(tag),
      fingerprintHex: bytesToHex(new Uint8Array(fpBuf)),
      decryptOk,
      tamperRejected,
      aad: CYBER_CRYPTO.aad,
      pbkdf2Ms: Math.max(0, pbkdf2Ms),
      elapsedMs: Math.max(0, elapsedMs),
    };
  } catch {
    return { ok: false, code: 'crypto_unavailable' };
  }
}

export function storeCryptoResult(cyber, result, clockMin = 0) {
  if (!result || !result.ok) return result;
  cyber.counters.cryptoRuns += 1;
  cyber.lab = {
    iterations: clampInt(result.iterations, 1000, 1000000, CYBER_CRYPTO.iterations),
    saltHex: hexStr(result.saltHex, 64),
    ivHex: hexStr(result.ivHex, 64),
    derivedHex: hexStr(result.derivedHex, 256),
    cipherHex: hexStr(result.cipherHex, 4096),
    tagHex: hexStr(result.tagHex, 64),
    fingerprintHex: hexStr(result.fingerprintHex, 128),
    decryptOk: !!result.decryptOk,
    tamperRejected: !!result.tamperRejected,
    aad: str(result.aad, 96),
    pbkdf2Ms: Number.isFinite(result.pbkdf2Ms) ? Math.max(0, result.pbkdf2Ms) : 0,
    elapsedMs: Number.isFinite(result.elapsedMs) ? Math.max(0, result.elapsedMs) : 0,
    atClock: Math.max(0, Number.isFinite(clockMin) ? clockMin : 0),
  };
  return result;
}

// ── hydration / sanitizers (repairs older or tampered saves) ──────────────────
function sanitizeLayers(arr) {
  if (!Array.isArray(arr)) return layersTemplate().map((l) => ({ ...l, status: 'skip' }));
  const byId = new Map();
  for (const l of arr) {
    if (l && CYBER_PIPELINE_LAYERS.includes(l.id) && CYBER_LAYER_STATUSES.includes(l.status) && !byId.has(l.id)) byId.set(l.id, l.status);
  }
  return CYBER_PIPELINE_LAYERS.map((id) => ({ id, status: byId.get(id) || 'skip' }));
}

function sanitizeResult(raw) {
  if (!raw || typeof raw !== 'object' || !CYBER_VERDICTS.includes(raw.verdict)) return null;
  const out = {
    ok: true,
    verdict: raw.verdict,
    status: clampInt(raw.status, 100, 599, 200),
    layer: CYBER_RESULT_LAYERS.includes(raw.layer) ? raw.layer : 'origin',
    code: CYBER_CODES.includes(raw.code) ? raw.code : 'ok',
    kind: CYBER_KINDS.includes(raw.kind) ? raw.kind : 'clean',
    method: str(raw.method, 8),
    path: shortPath(raw.path),
    canonicalPath: raw.canonicalPath == null ? null : shortPath(raw.canonicalPath),
    layers: sanitizeLayers(raw.layers),
    atClock: Math.max(0, Number.isFinite(raw.atClock) ? raw.atClock : 0),
    elapsedMs: Number.isFinite(raw.elapsedMs) ? Math.max(0, raw.elapsedMs) : 0,
  };
  if (raw.burst && typeof raw.burst === 'object') {
    out.burst = {
      total: clampInt(raw.burst.total, 0, 100, 0),
      passed: clampInt(raw.burst.passed, 0, 100, 0),
      blocked: clampInt(raw.burst.blocked, 0, 100, 0),
      rateLimited: clampInt(raw.burst.rateLimited, 0, 100, 0),
    };
  }
  return out;
}

function sanitizeLab(raw) {
  if (!raw || typeof raw !== 'object') return null;
  return {
    iterations: clampInt(raw.iterations, 1000, 1000000, CYBER_CRYPTO.iterations),
    saltHex: hexStr(raw.saltHex, 64),
    ivHex: hexStr(raw.ivHex, 64),
    derivedHex: hexStr(raw.derivedHex, 256),
    cipherHex: hexStr(raw.cipherHex, 4096),
    tagHex: hexStr(raw.tagHex, 64),
    fingerprintHex: hexStr(raw.fingerprintHex, 128),
    decryptOk: !!raw.decryptOk,
    tamperRejected: !!raw.tamperRejected,
    aad: str(raw.aad, 96),
    pbkdf2Ms: Number.isFinite(raw.pbkdf2Ms) ? Math.max(0, raw.pbkdf2Ms) : 0,
    elapsedMs: Number.isFinite(raw.elapsedMs) ? Math.max(0, raw.elapsedMs) : 0,
    atClock: Math.max(0, Number.isFinite(raw.atClock) ? raw.atClock : 0),
  };
}

function sanitizeSweep(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const out = {
    tp: clampInt(raw.tp, 0, 1000, 0),
    fp: clampInt(raw.fp, 0, 1000, 0),
    fn: clampInt(raw.fn, 0, 1000, 0),
    tn: clampInt(raw.tn, 0, 1000, 0),
    total: clampInt(raw.total, 0, 1000, 0),
    atClock: Math.max(0, Number.isFinite(raw.atClock) ? raw.atClock : 0),
  };
  for (const k of ['precision', 'recall', 'f1', 'fpr', 'accuracy']) out[k] = Number.isFinite(raw[k]) ? Math.min(1, Math.max(0, raw[k])) : 0;
  return out;
}

function sanitizeCommand(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const rawText = typeof raw.raw === 'string' && raw.raw.length <= 6000 && raw.raw.includes('\n\n') ? raw.raw : null;
  const sig = hexStr(raw.sig, 64);
  const nonce = str(raw.nonce, 64);
  const ts = Number.isFinite(raw.ts) ? Math.trunc(raw.ts) : null;
  const body = str(raw.body, 1024);
  if (!rawText || sig.length !== 64 || !nonce || ts == null || !body) return null;
  return { raw: rawText, body, method: 'POST', path: COMMAND_PATH, ts, nonce, sig, command: str(raw.command, 64) };
}

/** Rebuild a clean cyber state from arbitrary saved JSON (never trusts shape or types). */
export function hydrateCyber(raw) {
  const def = defaultCyberState();
  const out = defaultCyberState();
  if (!raw || typeof raw !== 'object') return out;
  const d = raw.defenses && typeof raw.defenses === 'object' ? raw.defenses : {};
  for (const id of CYBER_DEFENSES) out.defenses[id] = typeof d[id] === 'boolean' ? d[id] : def.defenses[id];
  if (raw.rate && typeof raw.rate === 'object') {
    out.rate.windowStart = Number.isFinite(raw.rate.windowStart) && raw.rate.windowStart >= 0 ? raw.rate.windowStart : 0;
    out.rate.count = clampInt(raw.rate.count, 0, 100000, 0);
  }
  if (Array.isArray(raw.nonces)) {
    out.nonces = raw.nonces
      .filter((n) => n && typeof n.n === 'string' && n.n.length > 0 && n.n.length <= 80 && Number.isFinite(n.exp))
      .slice(-CYBER_HMAC.nonceMax)
      .map((n) => ({ n: n.n, exp: Math.trunc(n.exp) }));
  }
  const c = raw.counters && typeof raw.counters === 'object' ? raw.counters : {};
  for (const k of ['requests', 'passed', 'blocked', 'neutralized', 'cryptoRuns', 'sweeps', 'commandsSigned']) out.counters[k] = clampInt(c[k], 0, 1e9, 0);
  const bl = c.byLayer && typeof c.byLayer === 'object' ? c.byLayer : {};
  for (const k of ['parse', 'rateLimit', 'canonical', 'waf', 'param', 'hmac']) out.counters.byLayer[k] = clampInt(bl[k], 0, 1e9, 0);
  if (Array.isArray(raw.incidents)) {
    for (const inc of raw.incidents.slice(0, CYBER_INCIDENT_MAX)) {
      if (!inc || typeof inc !== 'object') continue;
      out.incidents.push({
        seq: clampInt(inc.seq, 0, 1e9, 0),
        atClock: Math.max(0, Number.isFinite(inc.atClock) ? inc.atClock : 0),
        method: str(inc.method, 8),
        path: shortPath(inc.path),
        kind: CYBER_KINDS.includes(inc.kind) ? inc.kind : 'clean',
        verdict: CYBER_VERDICTS.includes(inc.verdict) ? inc.verdict : 'allowed',
        layer: CYBER_RESULT_LAYERS.includes(inc.layer) ? inc.layer : 'origin',
        code: CYBER_CODES.includes(inc.code) ? inc.code : 'ok',
        status: clampInt(inc.status, 100, 599, 200),
      });
    }
  }
  out.lastResult = sanitizeResult(raw.lastResult);
  out.lastCommand = sanitizeCommand(raw.lastCommand);
  out.lab = sanitizeLab(raw.lab);
  out.lastSweep = sanitizeSweep(raw.lastSweep);
  const th = raw.threat && typeof raw.threat === 'object' ? raw.threat : {};
  out.threat.blocked = clampInt(th.blocked, 0, 1e9, 0);
  out.threat.breaches = clampInt(th.breaches, 0, 1e9, 0);
  out.threat.lastAttackClock = Number.isFinite(th.lastAttackClock) && th.lastAttackClock >= 0 ? Math.trunc(th.lastAttackClock) : null;
  out.threat.lastBreachClock = Number.isFinite(th.lastBreachClock) && th.lastBreachClock >= 0 ? Math.trunc(th.lastBreachClock) : null;
  const lo = th.loss && typeof th.loss === 'object' ? th.loss : {};
  for (const k of ['kcal', 'waterL', 'socPct']) out.threat.loss[k] = clampInt(lo[k], 0, 1e9, 0);
  if (Array.isArray(th.log)) {
    for (const e of th.log.slice(0, CYBER_THREAT_LOG_MAX)) {
      if (!e || typeof e !== 'object' || !CYBER_ATTACK_IDS.includes(e.attackId)) continue;
      const eff = e.effect && typeof e.effect === 'object' && CYBER_EFFECT_TYPES.includes(e.effect.type)
        ? { type: e.effect.type, value: clampInt(e.effect.value, 0, 1e9, 0), extra: clampInt(e.effect.extra, 0, 1e9, 0), detail: str(e.effect.detail, 16) }
        : null;
      out.threat.log.push({
        atClock: clampInt(e.atClock, 0, 1e9, 0),
        attackId: e.attackId,
        kind: CYBER_KINDS.includes(e.kind) ? e.kind : 'clean',
        breached: !!e.breached,
        layer: CYBER_RESULT_LAYERS.includes(e.layer) ? e.layer : 'origin',
        code: CYBER_CODES.includes(e.code) ? e.code : 'ok',
        source: e.source === 'bench' ? 'bench' : 'auto',
        effect: eff,
      });
    }
  }
  out.ai = hydrateCyberAi(raw.ai, out.threat.breaches);
  // S23: signal budget block — old saves (no signal) hydrate to the inert default.
  const sg = raw.signal && typeof raw.signal === 'object' ? raw.signal : {};
  const clockOr = (v) => (Number.isFinite(v) && v >= 0 ? Math.max(0, Math.trunc(v)) : null);
  out.signal = {
    lastDigestClock: clockOr(sg.lastDigestClock),
    lastDigestBlocked: clampInt(sg.lastDigestBlocked, 0, 1e9, 0),
    lastDigestBreaches: clampInt(sg.lastDigestBreaches, 0, 1e9, 0),
    lastDigestNear: clampInt(sg.lastDigestNear, 0, 1e9, 0),
    lastExposureClock: clockOr(sg.lastExposureClock),
    exposureCause: CYBER_ATTACK_IDS.includes(sg.exposureCause) ? sg.exposureCause : null,
    lastPropose:
      sg.lastPropose && typeof sg.lastPropose === 'object' && CYBER_ATTACK_IDS.includes(sg.lastPropose.attackId) && Number.isFinite(sg.lastPropose.atClock) && sg.lastPropose.atClock >= 0
        ? { attackId: sg.lastPropose.attackId, atClock: Math.trunc(sg.lastPropose.atClock) }
        : null,
  };
  const maxSeq = out.incidents.reduce((m, i) => Math.max(m, i.seq), 0);
  out.seq = Math.max(clampInt(raw.seq, 0, 1e9, 0), maxSeq);
  return out;
}
