// tests/cyber.test.mjs — S4 cyber-defense bench: parser, canonicalization, WAF, rate limit,
// HMAC command auth + replay guard, Web Crypto lab (cross-checked against node:crypto),
// IDS metrics, posture and save hydration.

import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, createHmac, pbkdf2Sync, createDecipheriv } from 'node:crypto';
import {
  CYBER_CRYPTO,
  CYBER_HMAC,
  CYBER_PIPELINE_LAYERS,
  CYBER_RATE,
  COMMAND_PATH,
  IDS_CORPUS,
  canonicalizePath,
  checkRateLimit,
  commandSecret,
  commandSigningString,
  computeIdsMetrics,
  computePosture,
  createForgedCommand,
  createSignedCommand,
  defaultCyberState,
  detectRequest,
  hmacSha256Hex,
  hydrateCyber,
  parseRequest,
  presetRaw,
  processRequest,
  randomHex,
  recordIdsSweep,
  resetRateLimit,
  runBurst,
  runCryptoLab,
  setDefense,
  sqlMetaHit,
  storeCryptoResult,
  tamperSignedCommand,
  timingSafeEqualHex,
  verifyCommandAuth,
  wafScan,
} from '../src/cyber.js';
import { createInitialState, hydrateState, DEFAULT_SETTINGS } from '../src/state.js';
import { loadSeed } from '../src/seed.js';

const seed = await loadSeed();
const NOW = 1700000000000;
const SECRET = commandSecret(0x50c0a1);

function freshCyber(defenses) {
  const c = defaultCyberState();
  if (defenses) Object.assign(c.defenses, defenses);
  return c;
}

// ── request parser ────────────────────────────────────────────────────────────
test('parseRequest accepts valid HTTP/1.x requests and splits target/query/headers/body', () => {
  const req = parseRequest('POST /api/search?q=1&lang=th HTTP/1.1\r\nHost: api.sovereign.local\r\nContent-Type: application/json\r\n\r\n{"ok":true}');
  assert.equal(req.ok, true);
  assert.equal(req.method, 'POST');
  assert.equal(req.protocol, 'HTTP/1.1');
  assert.equal(req.pathRaw, '/api/search');
  assert.equal(req.queryRaw, 'q=1&lang=th');
  assert.equal(req.headers.host, 'api.sovereign.local');
  assert.equal(req.headers['content-type'], 'application/json');
  assert.equal(req.body, '{"ok":true}');
  const bare = parseRequest('GET /api/health HTTP/1.0');
  assert.equal(bare.ok, true);
  assert.equal(bare.body, '');
});

test('parseRequest rejects malformed, oversized, bad-encoding and header-abuse requests', () => {
  assert.equal(parseRequest('').code, 'parse_oversized');
  assert.equal(parseRequest(null).code, 'parse_malformed');
  assert.equal(parseRequest('GET / HTTP/2.0').code, 'parse_malformed');
  assert.equal(parseRequest('TRACE / HTTP/1.1').code, 'parse_malformed');
  assert.equal(parseRequest('get / HTTP/1.1').code, 'parse_malformed');
  assert.equal(parseRequest('GET relative HTTP/1.1').code, 'parse_malformed');
  assert.equal(parseRequest('GET /has space HTTP/1.1').code, 'parse_malformed');
  assert.equal(parseRequest('GET /x?q=%ZZ HTTP/1.1').code, 'parse_bad_encoding');
  assert.equal(parseRequest(`GET /${'a'.repeat(2100)} HTTP/1.1`).code, 'parse_malformed');
  assert.equal(parseRequest('GET / HTTP/1.1\nNoColonHeader').code, 'parse_malformed');
  const many = Array.from({ length: 30 }, (_, i) => `X-H${i}: v`).join('\n');
  assert.equal(parseRequest(`GET / HTTP/1.1\n${many}`).code, 'parse_oversized');
  const bigBody = `POST /api/x HTTP/1.1\n\n${'a'.repeat(5000)}`;
  assert.equal(parseRequest(bigBody).code, 'parse_oversized');
  const raw = parseRequest(`GET /${'a'.repeat(9000)} HTTP/1.1`);
  assert.equal(raw.ok, false);
  assert.equal(raw.code, 'parse_oversized');
});

// ── path canonicalization ─────────────────────────────────────────────────────
test('canonicalizePath iteratively decodes, resolves dot segments and detects escapes', () => {
  assert.deepEqual(canonicalizePath('/api/health'), { ok: true, code: 'ok', path: '/api/health', layers: 0, normalized: false });
  const dot = canonicalizePath('/api/reports/../public/readme.txt');
  assert.equal(dot.ok, true);
  assert.equal(dot.path, '/api/public/readme.txt');
  assert.equal(dot.normalized, true);
  const single = canonicalizePath('/files/..%2f..%2f..%2fetc%2fpasswd');
  assert.equal(single.ok, false);
  assert.equal(single.code, 'canonical_traversal');
  const double = canonicalizePath('/files/..%252f..%252f..%252fetc%252fpasswd');
  assert.equal(double.ok, false);
  assert.equal(double.code, 'canonical_traversal');
  assert.ok(double.layers >= 2);
  const utf = canonicalizePath('/files/%252e%252e%252f%252e%252e%252f%252e%252e%252fetc%252fpasswd');
  assert.equal(utf.ok, false);
  assert.equal(utf.code, 'canonical_traversal');
  assert.equal(canonicalizePath('/a%5c..%5c..%5cetc/passwd').code, 'canonical_traversal');
  assert.equal(canonicalizePath('/a/%00/b').code, 'canonical_control');
  assert.equal(canonicalizePath('/a/%c0%af').code, 'canonical_bad_encoding');
  assert.equal(canonicalizePath('/a/%252525252541').code, 'canonical_overlong');
  const spaces = canonicalizePath('/api/reports/Q4%20summary.pdf');
  assert.equal(spaces.ok, true);
  assert.equal(spaces.path, '/api/reports/Q4 summary.pdf');
  assert.equal(canonicalizePath('/').path, '/');
});

// ── WAF + residual SQL policy ─────────────────────────────────────────────────
test('WAF signatures catch classic payloads but miss double-encoded traversal', () => {
  const hit = (raw) => wafScan(parseRequest(raw))?.hit || null;
  assert.equal(hit(presetRaw('traversal')), null, 'double-encoded traversal evades the shallow WAF');
  assert.equal(hit('GET /files/..%2f..%2f..%2fetc%2fpasswd HTTP/1.1'), 'traversal');
  assert.equal(hit(presetRaw('sqli')), 'sqli');
  assert.equal(hit('GET /api/search?q=1%20UNION%20SELECT%20pw%20FROM%20users HTTP/1.1'), 'sqli');
  assert.equal(hit(presetRaw('xss')), 'xss');
  assert.equal(hit('GET /api/p?name=%3Csvg%2Fonload%3Dalert(1)%3E HTTP/1.1'), 'xss');
  assert.equal(hit(presetRaw('cmdi')), 'cmdi');
  assert.equal(hit('GET /api/ping?host=8.8.8.8%20%7C%20whoami HTTP/1.1'), 'cmdi');
  assert.equal(hit(presetRaw('proto')), 'proto');
  assert.equal(hit('GET /api/redirect?to=%0d%0aSet-Cookie:%20a=1 HTTP/1.1'), 'crlf');
  assert.equal(hit('GET /api/health HTTP/1.1'), null);
  assert.equal(hit("GET /api/search?q=O%27Brien HTTP/1.1"), null);
  assert.equal(hit('GET /api/search?q=union+station+coffee HTTP/1.1'), null);
  assert.equal(hit('GET /api/search?q=select+*+from+menu HTTP/1.1'), 'sqli', 'documented false-positive trap');
});

test('sqlMetaHit finds residual SQL metacharacters only when they look like SQL', () => {
  assert.equal(sqlMetaHit(parseRequest(presetRaw('sqli'))), 'sqli');
  assert.equal(sqlMetaHit(parseRequest('GET /api/search?q=select+box+cover HTTP/1.1')), null);
  assert.equal(sqlMetaHit(parseRequest('GET /api/search?q=union+station+coffee HTTP/1.1')), null);
  assert.equal(sqlMetaHit(parseRequest('GET /api/notes?sort=created_at&order=desc HTTP/1.1')), null);
});

// ── defense-in-depth pipeline ─────────────────────────────────────────────────
test('default pipeline allows clean traffic and blocks every canned attack at the right layer', async () => {
  const cyber = freshCyber();
  const run = (raw) => processRequest(cyber, raw, { now: NOW, clockMin: 360, secret: SECRET });
  let r = await run(presetRaw('clean'));
  assert.equal(r.verdict, 'allowed');
  assert.equal(r.status, 200);
  assert.equal(r.layer, 'origin');
  assert.deepEqual(r.layers.map((l) => l.status), ['pass', 'pass', 'pass', 'pass', 'na']);

  r = await run(presetRaw('traversal'));
  assert.equal(r.verdict, 'blocked');
  assert.equal(r.status, 403);
  assert.equal(r.layer, 'canonical');
  assert.equal(r.code, 'canonical_traversal');
  assert.equal(r.kind, 'traversal');
  assert.deepEqual(r.layers.map((l) => l.status), ['pass', 'block', 'skip', 'skip', 'skip']);

  r = await run(presetRaw('sqli'));
  assert.equal(r.layer, 'waf');
  assert.equal(r.code, 'waf_sqli');
  assert.equal(r.kind, 'sqli');
  assert.deepEqual(r.layers.map((l) => l.status), ['pass', 'pass', 'block', 'skip', 'skip']);

  r = await run(presetRaw('xss'));
  assert.equal(r.code, 'waf_xss');
  r = await run(presetRaw('cmdi'));
  assert.equal(r.code, 'waf_cmdi');
  resetRateLimit(cyber); // the bench shares one 5-per-8s limiter; keep this test focused on layers
  r = await run(presetRaw('proto'));
  assert.equal(r.layer, 'waf');
  assert.equal(r.code, 'waf_proto');

  resetRateLimit(cyber);
  r = await run(presetRaw('forged', { now: NOW }));
  assert.equal(r.status, 401);
  assert.equal(r.layer, 'hmac');
  assert.equal(r.code, 'auth_bad_signature');
  assert.equal(r.kind, 'forged');
  assert.deepEqual(r.layers.map((l) => l.status), ['pass', 'pass', 'pass', 'pass', 'block']);
});

test('turning defenses off exposes exactly the matching weakness (honest toggles)', async () => {
  // WAF off, parameterization on → SQLi is neutralized (bound as data, 200)
  let cyber = freshCyber({ waf: false });
  let r = await processRequest(cyber, presetRaw('sqli'), { now: NOW, clockMin: 0, secret: SECRET });
  assert.equal(r.verdict, 'neutralized');
  assert.equal(r.status, 200);
  assert.equal(r.layer, 'param');
  assert.equal(r.code, 'param_bound');
  assert.equal(r.layers.find((l) => l.id === 'waf').status, 'off');
  assert.equal(r.layers.find((l) => l.id === 'param').status, 'neutralize');
  // WAF off + param off → SQLi passes
  cyber = freshCyber({ waf: false, param: false });
  r = await processRequest(cyber, presetRaw('sqli'), { now: NOW, clockMin: 0, secret: SECRET });
  assert.equal(r.verdict, 'allowed');
  assert.equal(cyber.counters.passed, 1);
  assert.equal(cyber.counters.neutralized, 0);
  // XSS has no fallback once WAF is off (honest: param does not stop XSS)
  cyber = freshCyber({ waf: false });
  r = await processRequest(cyber, presetRaw('xss'), { now: NOW, clockMin: 0, secret: SECRET });
  assert.equal(r.verdict, 'allowed');
  // Canonicalization off → double-encoded traversal also evades the shallow WAF
  cyber = freshCyber({ canonical: false });
  r = await processRequest(cyber, presetRaw('traversal'), { now: NOW, clockMin: 0, secret: SECRET });
  assert.equal(r.verdict, 'allowed');
  // ...but single-encoded traversal still hits the WAF
  r = await processRequest(cyber, 'GET /files/..%2f..%2f..%2fetc%2fpasswd HTTP/1.1', { now: NOW, clockMin: 0, secret: SECRET });
  assert.equal(r.verdict, 'blocked');
  assert.equal(r.layer, 'waf');
  // canonical on + WAF off still catches traversal
  cyber = freshCyber({ waf: false });
  r = await processRequest(cyber, presetRaw('traversal'), { now: NOW, clockMin: 0, secret: SECRET });
  assert.equal(r.verdict, 'blocked');
  assert.equal(r.layer, 'canonical');
});

test('malformed requests are rejected at parse before any defense layer runs', async () => {
  const cyber = freshCyber();
  const r = await processRequest(cyber, 'NOT A REQUEST', { now: NOW, clockMin: 0, secret: SECRET });
  assert.equal(r.verdict, 'blocked');
  assert.equal(r.status, 400);
  assert.equal(r.layer, 'parse');
  assert.equal(r.code, 'parse_malformed');
  assert.equal(r.kind, 'malformed');
  assert.ok(r.layers.every((l) => l.status === 'skip'));
  assert.equal(cyber.counters.byLayer.parse, 1);
  assert.equal(cyber.incidents[0].code, 'parse_malformed');
});

// ── rate limiter ──────────────────────────────────────────────────────────────
test('rate limiter: 5 requests per 8s window, 12-request burst → 5 pass + 7 rate-limited 429', async () => {
  const cyber = freshCyber();
  const { summary, results } = await runBurst(cyber, presetRaw('clean'), 12, { now: NOW, clockMin: 360, secret: SECRET });
  assert.equal(results.length, 12);
  assert.equal(results.filter((r) => r.verdict === 'allowed').length, 5);
  assert.equal(results.filter((r) => r.status === 429).length, 7);
  assert.ok(results.slice(5).every((r) => r.code === 'rate_limited' && r.layer === 'rateLimit'));
  assert.deepEqual(summary.burst, { total: 12, passed: 5, blocked: 7, rateLimited: 7 });
  assert.equal(summary.verdict, 'blocked');
  assert.equal(summary.status, 429);
  assert.equal(summary.code, 'rate_limited');
  assert.equal(summary.kind, 'burst');
  assert.equal(cyber.counters.requests, 12);
  assert.equal(cyber.counters.passed, 5);
  assert.equal(cyber.counters.blocked, 7);
  assert.equal(cyber.counters.byLayer.rateLimit, 7);
  assert.equal(cyber.incidents.length, 1, 'burst records one summary incident');
  assert.equal(cyber.incidents[0].kind, 'burst');
  assert.equal(cyber.lastResult.burst.total, 12);

  // still blocked inside the same window
  let r = await processRequest(cyber, presetRaw('clean'), { now: NOW + 1000, clockMin: 361, secret: SECRET });
  assert.equal(r.status, 429);
  // fresh window after 8s
  r = await processRequest(cyber, presetRaw('clean'), { now: NOW + CYBER_RATE.windowMs, clockMin: 362, secret: SECRET });
  assert.equal(r.verdict, 'allowed');
  // reset helper
  resetRateLimit(cyber);
  assert.deepEqual(cyber.rate, { windowStart: 0, count: 0 });
  // limiter off → all 12 pass
  const open = freshCyber({ rateLimit: false });
  const all = await runBurst(open, presetRaw('clean'), 12, { now: NOW, clockMin: 0, secret: SECRET });
  assert.equal(all.summary.burst.passed, 12);
  assert.equal(all.summary.burst.blocked, 0);
  assert.equal(all.summary.verdict, 'allowed');
  assert.equal(all.summary.code, 'burst_passed');
});

test('checkRateLimit is deterministic with injected time and reports remaining quota', () => {
  const cyber = freshCyber();
  for (let i = 0; i < 5; i++) {
    const r = checkRateLimit(cyber, NOW + i);
    assert.equal(r.allowed, true);
    assert.equal(r.remaining, 4 - i);
  }
  const blocked = checkRateLimit(cyber, NOW + 100);
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.retryMs, CYBER_RATE.windowMs - 100);
  assert.equal(checkRateLimit(cyber, NOW + CYBER_RATE.windowMs + 1).allowed, true);
  // clock moving backwards starts a fresh window instead of locking forever
  assert.equal(checkRateLimit(cyber, NOW).allowed, true);
});

// ── HMAC command auth + replay guard ──────────────────────────────────────────
test('HMAC-SHA256 matches node:crypto for command signing strings', async () => {
  const msg = commandSigningString({ method: 'POST', path: COMMAND_PATH, ts: NOW, nonce: 'abcdef123456', body: '{"command":"RELAY_FREEZER_ON"}' });
  assert.equal(msg, 'POST\n/api/commands\n1700000000000\nabcdef123456\n{"command":"RELAY_FREEZER_ON"}');
  const got = await hmacSha256Hex(SECRET, msg);
  const want = createHmac('sha256', SECRET).update(msg).digest('hex');
  assert.equal(got.ok, true);
  assert.equal(got.hex, want);
  assert.match(got.hex, /^[0-9a-f]{64}$/);
  assert.equal(timingSafeEqualHex(got.hex, want), true);
  assert.equal(timingSafeEqualHex(got.hex, `${want.slice(0, 63)}0`), false);
  assert.equal(timingSafeEqualHex(got.hex, want.slice(0, 63)), false);
  assert.equal((await hmacSha256Hex(SECRET, msg, {})).code, 'crypto_unavailable');
});

test('signed command verifies once; replay, tamper, stale and missing auth are rejected', async () => {
  const cyber = freshCyber({ rateLimit: false });
  const signed = await createSignedCommand({ secret: SECRET, now: NOW, nonce: 'nonce-abc-12345' });
  assert.equal(signed.ok, true);
  assert.equal(signed.path, COMMAND_PATH);
  assert.equal(signed.body, '{"command":"RELAY_FREEZER_ON"}');
  assert.equal(signed.sig, createHmac('sha256', SECRET).update(commandSigningString(signed)).digest('hex'));

  let r = await processRequest(cyber, signed.raw, { now: NOW, clockMin: 10, secret: SECRET });
  assert.equal(r.verdict, 'allowed');
  assert.equal(r.status, 200);
  assert.equal(r.code, 'auth_ok');
  assert.equal(r.kind, 'signed');
  assert.equal(r.layer, 'origin');
  assert.equal(r.layers.find((l) => l.id === 'hmac').status, 'pass');
  assert.equal(cyber.nonces.length, 1);
  assert.equal(cyber.nonces[0].n, 'nonce-abc-12345');
  assert.equal(cyber.nonces[0].exp, NOW + CYBER_HMAC.skewMs);

  // replay of the same signed request → 401 auth_replay
  r = await processRequest(cyber, signed.raw, { now: NOW + 1500, clockMin: 11, secret: SECRET });
  assert.equal(r.verdict, 'blocked');
  assert.equal(r.status, 401);
  assert.equal(r.layer, 'hmac');
  assert.equal(r.code, 'auth_replay');
  assert.equal(r.kind, 'replay');

  // tampered body with original signature → 401 auth_bad_signature
  const tamperedRaw = tamperSignedCommand(signed);
  assert.ok(tamperedRaw.endsWith('{"command":"OPEN_ALL_RELAYS"}'));
  assert.ok(tamperedRaw.includes(signed.sig));
  r = await processRequest(cyber, tamperedRaw, { now: NOW + 2000, clockMin: 12, secret: SECRET });
  assert.equal(r.verdict, 'blocked');
  assert.equal(r.code, 'auth_bad_signature');
  assert.equal(r.kind, 'forged');

  // stale timestamp (> 60s skew) → 401 auth_stale
  const old = await createSignedCommand({ secret: SECRET, now: NOW - CYBER_HMAC.skewMs - 5000, nonce: 'nonce-old-12345' });
  r = await processRequest(cyber, old.raw, { now: NOW, clockMin: 13, secret: SECRET });
  assert.equal(r.code, 'auth_stale');
  assert.equal(r.kind, 'stale');

  // missing auth headers → 401 auth_missing
  r = await processRequest(cyber, 'POST /api/commands HTTP/1.1\n\n{"command":"RELAY_FREEZER_ON"}', { now: NOW, clockMin: 14, secret: SECRET });
  assert.equal(r.code, 'auth_missing');
  assert.equal(r.kind, 'forged');

  // wrong signing secret → bad signature
  const foreign = await createSignedCommand({ secret: 'some-other-key', now: NOW, nonce: 'nonce-foreign-1' });
  r = await processRequest(cyber, foreign.raw, { now: NOW, clockMin: 15, secret: SECRET });
  assert.equal(r.code, 'auth_bad_signature');
  // a failed attempt never consumes/stores its nonce
  assert.ok(!cyber.nonces.some((n) => n.n === 'nonce-foreign-1'));
});

test('HMAC toggle off accepts forged and replayed commands; non-command requests mark hmac n/a', async () => {
  const cyber = freshCyber({ hmac: false });
  const signed = await createSignedCommand({ secret: SECRET, now: NOW, nonce: 'nonce-off-12345' });
  let r = await processRequest(cyber, signed.raw, { now: NOW, clockMin: 0, secret: SECRET });
  assert.equal(r.verdict, 'allowed');
  assert.equal(r.code, 'ok');
  assert.equal(r.layers.find((l) => l.id === 'hmac').status, 'off');
  // replay is also accepted because the replay guard is part of the disabled HMAC layer
  r = await processRequest(cyber, signed.raw, { now: NOW + 500, clockMin: 0, secret: SECRET });
  assert.equal(r.verdict, 'allowed');
  assert.equal(cyber.nonces.length, 0);
  r = await processRequest(cyber, presetRaw('forged', { now: NOW }), { now: NOW, clockMin: 0, secret: SECRET });
  assert.equal(r.verdict, 'allowed');

  const normal = freshCyber();
  r = await processRequest(normal, presetRaw('clean'), { now: NOW, clockMin: 0, secret: SECRET });
  assert.equal(r.layers.find((l) => l.id === 'hmac').status, 'na');
});

test('verifyCommandAuth consumes nonces only when asked and keeps the nonce store capped', async () => {
  const cyber = freshCyber();
  const signed = await createSignedCommand({ secret: SECRET, now: NOW, nonce: 'nonce-consume-1' });
  const req = parseRequest(signed.raw);
  const dry = await verifyCommandAuth(req, cyber, { now: NOW, secret: SECRET, consume: false });
  assert.equal(dry.ok, true);
  assert.equal(cyber.nonces.length, 0);
  const real = await verifyCommandAuth(req, cyber, { now: NOW, secret: SECRET });
  assert.equal(real.ok, true);
  assert.equal((await verifyCommandAuth(req, cyber, { now: NOW + 1, secret: SECRET })).code, 'auth_replay');
  cyber.nonces = Array.from({ length: CYBER_HMAC.nonceMax + 10 }, (_, i) => ({ n: `old-${i}`, exp: NOW - 1 }));
  const fresh = await createSignedCommand({ secret: SECRET, now: NOW, nonce: 'nonce-still-ok-1' });
  assert.equal((await verifyCommandAuth(parseRequest(fresh.raw), cyber, { now: NOW, secret: SECRET })).ok, true);
  assert.ok(cyber.nonces.length <= CYBER_HMAC.nonceMax);
  assert.ok(cyber.nonces.some((n) => n.n === 'nonce-still-ok-1'));
  assert.ok(!cyber.nonces.some((n) => n.n === 'old-0'), 'expired nonces are pruned');
});

test('commandSecret is deterministic per world seed; forged preset carries a zeroed 64-hex signature', () => {
  assert.equal(commandSecret(0x50c0a1), 'sovereign-origin:command:v1:50c0a1');
  assert.notEqual(commandSecret(1), commandSecret(2));
  const forged = createForgedCommand(NOW);
  assert.equal(forged.sig, '0'.repeat(64));
  assert.ok(presetRaw('forged', { now: NOW }).includes(`X-Sovereign-Signature: ${'0'.repeat(64)}`));
});

// ── Web Crypto lab ────────────────────────────────────────────────────────────
test('runCryptoLab uses real PBKDF2-HMAC-SHA256 + AES-256-GCM (cross-checked against node:crypto)', async () => {
  const salt = '000102030405060708090a0b0c0d0e0f';
  const iv = '0f0e0d0c0b0a090807060504';
  const password = 'sovereign-origin';
  const plaintext = 'cold-chain:sealed:4.0C';
  const iterations = 2000;
  const res = await runCryptoLab({ password, plaintext, iterations, salt, iv });
  assert.equal(res.ok, true);
  assert.equal(res.iterations, iterations);
  assert.equal(res.saltHex, salt);
  assert.equal(res.ivHex, iv);
  // PBKDF2 reference (independent implementation)
  const derived = pbkdf2Sync(password, Buffer.from(salt, 'hex'), iterations, 32, 'sha256');
  assert.equal(res.derivedHex, derived.toString('hex'));
  // AES-256-GCM reference decrypt with AAD + auth tag
  const decipher = createDecipheriv('aes-256-gcm', derived, Buffer.from(iv, 'hex'));
  decipher.setAAD(Buffer.from(CYBER_CRYPTO.aad, 'utf8'));
  decipher.setAuthTag(Buffer.from(res.tagHex, 'hex'));
  const opened = Buffer.concat([decipher.update(Buffer.from(res.cipherHex, 'hex')), decipher.final()]).toString('utf8');
  assert.equal(opened, plaintext);
  assert.equal(res.decryptOk, true);
  assert.equal(res.tamperRejected, true);
  assert.equal(res.tagHex.length, 32);
  assert.equal(res.cipherHex.length, Buffer.byteLength(plaintext, 'utf8') * 2);
  assert.match(res.fingerprintHex, /^[0-9a-f]{64}$/);
  assert.equal(res.fingerprintHex, createHash('sha256').update(derived).digest('hex'));
  assert.ok(res.elapsedMs >= 0 && res.pbkdf2Ms >= 0);
});

test('runCryptoLab uses fresh random salt/IV by default and validates inputs', async () => {
  const a = await runCryptoLab({ password: 'pw', plaintext: 'msg' });
  const b = await runCryptoLab({ password: 'pw', plaintext: 'msg' });
  assert.equal(a.ok, true);
  assert.equal(a.iterations, CYBER_CRYPTO.iterations);
  assert.equal(a.decryptOk, true);
  assert.equal(a.tamperRejected, true);
  assert.notEqual(a.saltHex, b.saltHex);
  assert.notEqual(a.ivHex, b.ivHex);
  assert.notEqual(a.cipherHex, b.cipherHex);
  assert.equal(a.saltHex.length, CYBER_CRYPTO.saltBytes * 2);
  assert.equal(a.ivHex.length, CYBER_CRYPTO.ivBytes * 2);
  assert.equal((await runCryptoLab({ password: '', plaintext: 'x' })).code, 'crypto_bad_input');
  assert.equal((await runCryptoLab({ password: 'x', plaintext: '' })).code, 'crypto_bad_input');
  assert.equal((await runCryptoLab({ password: 'x', plaintext: 'y', iterations: 10 })).code, 'crypto_bad_input');
  assert.equal((await runCryptoLab({ password: 'x', plaintext: 'y', cryptoObj: {} })).code, 'crypto_unavailable');
  // distinct passwords → distinct derived keys even with identical salt/iv
  const c = await runCryptoLab({ password: 'one', plaintext: 'm', iterations: 1000, salt: '00'.repeat(16), iv: '00'.repeat(12) });
  const d = await runCryptoLab({ password: 'two', plaintext: 'm', iterations: 1000, salt: '00'.repeat(16), iv: '00'.repeat(12) });
  assert.notEqual(c.derivedHex, d.derivedHex);
  assert.notEqual(c.cipherHex, d.cipherHex);
});

test('storeCryptoResult persists only the sanitized summary and counts runs', async () => {
  const cyber = freshCyber();
  const res = await runCryptoLab({ password: 'pw', plaintext: 'msg', iterations: 1000 });
  storeCryptoResult(cyber, res, 360);
  assert.equal(cyber.counters.cryptoRuns, 1);
  assert.equal(cyber.lab.iterations, 1000);
  assert.equal(cyber.lab.decryptOk, true);
  assert.equal(cyber.lab.tamperRejected, true);
  assert.equal(cyber.lab.atClock, 360);
  assert.equal(cyber.lab.password, undefined);
  assert.equal(cyber.lab.plaintext, undefined);
  storeCryptoResult(cyber, { ok: false, code: 'crypto_unavailable' }, 361);
  assert.equal(cyber.counters.cryptoRuns, 1);
  assert.equal(cyber.lab.iterations, 1000);
});

// ── posture ───────────────────────────────────────────────────────────────────
test('posture score and grade reflect exactly which defenses are active', () => {
  assert.deepEqual(computePosture(defaultCyberState().defenses), { score: 100, grade: 'A', active: 5, total: 5 });
  assert.equal(computePosture({ waf: false, canonical: true, param: true, rateLimit: true, hmac: true }).score, 75);
  assert.equal(computePosture({ waf: false, canonical: true, param: true, rateLimit: true, hmac: true }).grade, 'B');
  assert.equal(computePosture({ waf: true, canonical: false, param: true, rateLimit: true, hmac: true }).score, 80);
  assert.equal(computePosture({ waf: true, canonical: false, param: true, rateLimit: true, hmac: true }).grade, 'B');
  // exact score table
  const scoreOf = (d) => computePosture(d).score;
  assert.equal(scoreOf({}), 0);
  assert.equal(scoreOf({ hmac: true }), 20);
  assert.equal(scoreOf({ waf: true, canonical: true }), 45);
  assert.equal(scoreOf({ waf: true, canonical: true, param: true }), 65);
  assert.equal(scoreOf({ waf: true, canonical: true, param: true, rateLimit: true }), 80);
  assert.equal(computePosture({}).grade, 'F');
  assert.equal(computePosture({ hmac: true }).grade, 'F');
  assert.equal(computePosture({ waf: true }).grade, 'D');
  assert.equal(computePosture({ waf: true, canonical: true }).grade, 'C');
  assert.equal(computePosture({ waf: true, canonical: true, param: true }).grade, 'B');
  const cyber = freshCyber();
  assert.equal(setDefense(cyber, 'waf', false), false);
  assert.equal(cyber.defenses.waf, false);
  assert.equal(setDefense(cyber, 'waf'), true);
  assert.equal(setDefense(cyber, 'nope', false), false);
});

// ── IDS replay metrics ────────────────────────────────────────────────────────
test('IDS corpus has 28 labeled requests and full defense yields real precision/recall/F1/FPR', () => {
  assert.equal(IDS_CORPUS.length, 28);
  assert.equal(IDS_CORPUS.filter((x) => x.label === 'attack').length, 14);
  assert.equal(IDS_CORPUS.filter((x) => x.label === 'benign').length, 14);
  const full = computeIdsMetrics(defaultCyberState().defenses);
  assert.equal(full.tp, 14);
  assert.equal(full.fn, 0);
  assert.equal(full.fp, 2, 'two benign requests trip the shallow WAF (menu SQL phrase + dot-dot legacy path)');
  assert.equal(full.tn, 12);
  assert.equal(full.recall, 1);
  assert.equal(full.precision, 14 / 16);
  assert.ok(Math.abs(full.f1 - 0.9333333333) < 1e-6);
  assert.equal(full.fpr, 2 / 14);
  assert.equal(full.accuracy, 26 / 28);
  const fpIds = full.rows.filter((r) => r.label === 'benign' && r.detected).map((r) => r.id);
  assert.deepEqual(fpIds, ['b04', 'b08']);
  assert.equal(full.rows.find((r) => r.id === 'b04').layer, 'waf');
  assert.equal(full.rows.find((r) => r.id === 'b08').layer, 'waf');
});

test('IDS metrics change truthfully as prevention sensors are toggled', () => {
  const noWaf = computeIdsMetrics({ waf: false, canonical: true, param: true, rateLimit: true, hmac: true });
  assert.equal(noWaf.tp, 4, 'canonicalization alone catches the four path-traversal probes (a08–a11)');
  assert.equal(noWaf.fn, 10);
  assert.equal(noWaf.fp, 0);
  assert.equal(noWaf.tn, 14);
  assert.equal(noWaf.precision, 1);
  assert.equal(noWaf.fpr, 0);
  assert.ok(Math.abs(noWaf.recall - 4 / 14) < 1e-9);

  const noCanon = computeIdsMetrics({ waf: true, canonical: false, param: true, rateLimit: true, hmac: true });
  assert.equal(noCanon.tp, 12);
  assert.equal(noCanon.fn, 2, 'double-encoded traversal evades the shallow WAF');
  assert.equal(noCanon.fp, 2);
  const fnIds = noCanon.rows.filter((r) => r.label === 'attack' && !r.detected).map((r) => r.id);
  assert.deepEqual(fnIds, ['a10', 'a11']);

  const none = computeIdsMetrics({ waf: false, canonical: false, param: true, rateLimit: true, hmac: true });
  assert.equal(none.tp, 0);
  assert.equal(none.fn, 14);
  assert.equal(none.fp, 0);
  assert.equal(none.tn, 14);
  assert.equal(none.precision, 0);
  assert.equal(none.recall, 0);
  assert.equal(none.f1, 0);
  assert.equal(none.fpr, 0);
  assert.equal(none.accuracy, 0.5);

  assert.equal(detectRequest(IDS_CORPUS[0].raw, { waf: false }).detected, false);
  assert.equal(detectRequest('not-http', {}).detected, true);
});

test('recordIdsSweep increments the sweep counter and stores the last summary', () => {
  const cyber = freshCyber();
  const m = recordIdsSweep(cyber, 420);
  assert.equal(m.tp, 14);
  assert.equal(cyber.counters.sweeps, 1);
  assert.equal(cyber.lastSweep.tp, 14);
  assert.equal(cyber.lastSweep.fp, 2);
  assert.equal(cyber.lastSweep.total, 28);
  assert.equal(cyber.lastSweep.atClock, 420);
  assert.equal(cyber.lastSweep.recall, 1);
  cyber.defenses.waf = false;
  recordIdsSweep(cyber, 421);
  assert.equal(cyber.counters.sweeps, 2);
  assert.equal(cyber.lastSweep.tp, 4);
  assert.equal(cyber.lastSweep.fn, 10);
});

// ── state integration + hydration ─────────────────────────────────────────────
test('createInitialState ships a default cyber bench; hydrateState repairs older and tampered saves', () => {
  const state = createInitialState(seed);
  assert.deepEqual(state.cyber.defenses, { waf: true, canonical: true, param: true, rateLimit: true, hmac: true });
  assert.equal(state.cyber.counters.requests, 0);
  assert.equal(DEFAULT_SETTINGS.warView, 'ops');
  assert.equal(state.settings.warView, 'ops');
  assert.deepEqual(hydrateCyber(undefined), defaultCyberState());
  assert.deepEqual(hydrateCyber('garbage'), defaultCyberState());
  const state2 = createInitialState(seed);
  assert.deepEqual(hydrateCyber(state2.cyber), state2.cyber);
  // optional warView hydration
  const raw = JSON.parse(JSON.stringify(state));
  raw.cyber = undefined;
  raw.settings.warView = 'nope';
  const old = hydrateState(raw, seed);
  assert.equal(old.cyber.counters.requests, 0);
  assert.equal(old.cyber.defenses.waf, true);
  assert.equal(old.settings.warView, 'ops');
  raw.settings.warView = 'cyber';
  assert.equal(hydrateState(raw, seed).settings.warView, 'cyber');
  // round-trip through JSON keeps tuned defenses and last result
  const tuned = createInitialState(seed);
  tuned.cyber.defenses.waf = false;
  tuned.cyber.counters.sweeps = 3;
  assert.equal(hydrateCyber(JSON.parse(JSON.stringify(tuned.cyber))).defenses.waf, false);
  assert.equal(hydrateCyber(JSON.parse(JSON.stringify(tuned.cyber))).counters.sweeps, 3);
});

test('hydrateCyber clamps counters, drops unsafe fields, caps logs and sanitizes nested blocks', () => {
  const evil = {
    defenses: { waf: 'yes', canonical: false, param: 0, rateLimit: null, hmac: true },
    rate: { windowStart: -5, count: 1e12 },
    nonces: [{ n: 'ok-nonce-123', exp: 123 }, { n: '', exp: 1 }, 'junk', { n: 'x'.repeat(200), exp: 1 }, ...Array.from({ length: 100 }, (_, i) => ({ n: `n${i}`, exp: 5 }))],
    counters: { requests: -20, passed: 3.9, blocked: 1e15, neutralized: 'x', cryptoRuns: 2, sweeps: 4, commandsSigned: 1, byLayer: { waf: -1, hmac: 5, bogus: 9 }, extra: 99 },
    incidents: Array.from({ length: 80 }, (_, i) => ({
      seq: i + 1,
      atClock: i,
      method: 'GET',
      path: 'x'.repeat(400),
      kind: i === 0 ? 'bogus' : 'sqli',
      verdict: i === 0 ? 'weird' : 'blocked',
      layer: i === 0 ? 'nope' : 'waf',
      code: i === 0 ? 'nope' : 'waf_sqli',
      status: 403,
      payload: '<script>',
    })),
    lastResult: { verdict: 'blocked', status: 403, layer: 'waf', code: 'waf_xss', kind: 'xss', method: 'GET', path: '/x'.repeat(200), canonicalPath: '/ok', layers: [{ id: 'waf', status: 'block' }, { id: 'evil', status: 'block' }, { id: 'hmac', status: 'wat' }], burst: { total: 999, passed: -2, blocked: 7, rateLimited: 7 }, atClock: 5, elapsedMs: -1, extra: 'drop me' },
    lastCommand: { raw: 'POST /api/commands HTTP/1.1\n\n{}', sig: 'a'.repeat(64), nonce: 'nonce-ok-1', ts: 1700000000000, body: '{}', command: 'X', extra: 'drop' },
    lab: { iterations: 50, saltHex: 'zz', ivHex: '0'.repeat(24), derivedHex: 'a'.repeat(64), cipherHex: 'nothex', tagHex: 'b'.repeat(32), fingerprintHex: 'c'.repeat(64), decryptOk: 1, tamperRejected: 0, atClock: 2, password: 'leak' },
    lastSweep: { tp: 9.9, fp: -1, fn: 0, tn: 14, total: 28, precision: 5, recall: -1, f1: 'x', fpr: 0.2, accuracy: 0.9, atClock: 3, secret: 'leak' },
    seq: 5,
    extraTop: 'drop me',
  };
  const clean = hydrateCyber(evil);
  assert.deepEqual(clean.defenses, { waf: true, canonical: false, param: true, rateLimit: true, hmac: true }, 'non-boolean defenses fall back to safe defaults');
  assert.deepEqual(clean.rate, { windowStart: 0, count: 100000 });
  assert.equal(clean.nonces.length, CYBER_HMAC.nonceMax);
  assert.ok(!clean.nonces.some((n) => n.n === '' || n.n.length > 80));
  assert.equal(clean.counters.requests, 0);
  assert.equal(clean.counters.passed, 3);
  assert.equal(clean.counters.blocked, 1e9);
  assert.equal(clean.counters.neutralized, 0);
  assert.equal(clean.counters.byLayer.waf, 0);
  assert.equal(clean.counters.byLayer.hmac, 5);
  assert.equal(clean.counters.byLayer.bogus, undefined);
  assert.equal(clean.counters.extra, undefined);
  assert.equal(clean.incidents.length, 32);
  assert.ok(clean.incidents.every((i) => i.kind !== 'bogus' && i.verdict !== 'weird' && i.layer !== 'nope' && i.code !== 'nope'));
  assert.equal(clean.incidents[0].kind, 'clean');
  assert.equal(clean.incidents[0].verdict, 'allowed');
  assert.equal(clean.incidents[0].layer, 'origin');
  assert.equal(clean.incidents[0].path.length <= 96, true);
  assert.equal(clean.incidents.every((i) => i.payload === undefined), true);
  assert.equal(clean.lastResult.verdict, 'blocked');
  assert.equal(clean.lastResult.burst.total, 100);
  assert.equal(clean.lastResult.burst.passed, 0);
  assert.equal(clean.lastResult.burst.blocked, 7);
  assert.equal(clean.lastResult.path.length <= 96, true);
  assert.equal(clean.lastResult.elapsedMs, 0);
  assert.equal(clean.lastResult.extra, undefined);
  assert.deepEqual(clean.lastResult.layers, [{ id: 'rateLimit', status: 'skip' }, { id: 'canonical', status: 'skip' }, { id: 'waf', status: 'block' }, { id: 'param', status: 'skip' }, { id: 'hmac', status: 'skip' }]);
  assert.equal(clean.lastCommand.extra, undefined);
  assert.equal(clean.lastCommand.sig.length, 64);
  assert.equal(clean.lab.password, undefined);
  assert.equal(clean.lab.saltHex, '');
  assert.equal(clean.lab.cipherHex, '');
  assert.equal(clean.lab.iterations, 1000);
  assert.equal(clean.lab.decryptOk, true);
  assert.equal(clean.lab.tamperRejected, false);
  assert.equal(clean.lastSweep.secret, undefined);
  assert.equal(clean.lastSweep.tp, 9);
  assert.equal(clean.lastSweep.fp, 0);
  assert.equal(clean.lastSweep.precision, 1);
  assert.equal(clean.lastSweep.recall, 0);
  assert.equal(clean.lastSweep.f1, 0);
  assert.equal(clean.seq, 32, 'sequence counter follows the retained incident window');
  assert.equal(clean.extraTop, undefined);
  assert.equal(hydrateCyber({ lastResult: { verdict: 'bogus' } }).lastResult, null);
  assert.equal(hydrateCyber({ lastCommand: { raw: 'no-separator', sig: 'a'.repeat(64), nonce: 'n', ts: 1, body: '{}' } }).lastCommand, null);
});

test('randomHex returns lowercase hex of the requested byte length', () => {
  const hex = randomHex(16);
  assert.match(hex, /^[0-9a-f]{32}$/);
  assert.notEqual(randomHex(16), randomHex(16));
  assert.equal(randomHex(4, {}), null);
  assert.equal(CYBER_PIPELINE_LAYERS.length, 5);
});
