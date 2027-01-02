#!/usr/bin/env node
// scripts/check.mjs — structure + constraint checks, run in CI (GitHub Actions) and locally.
//
// Groups:
//   1. required files (spec-mandated shell, styles, sim, UI, tests, docs)
//   2. zero runtime dependencies (package.json)
//   3. no external raster images / <img> / remote url() in shipped code
//   4. i18n: every DICT entry is well-formed TH/EN; every literal t()/titleKey/nameKey key exists;
//      every dynamic key family resolves for the values the seed can produce
//   5. seed snapshot sanity (5 relays, 5 plots, 4 rules, 5 knowledge articles, 3 AI tiers)
//   6. HTML wiring (module script, styles, required mounts)
//   7. unit tests (node --test)
//   8. headless balance sanity (`balance-sim.mjs --quick --json`: finite state, no exceptions)
//   9. web release (PWA manifest + icon, service worker precache coverage, CSP, S2 wiring)
//  10. desktop wrapper (Electron skeleton, hardened preload, save adapter, Steamworks mapping)
//
// Exit code 0 only when every group passes.

import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { extname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const rel = (p) => relative(ROOT, p).replace(/\\/g, '/');

const failures = [];
let checks = 0;
function ok(cond, label, detail = '') {
  checks += 1;
  if (cond) {
    console.log(`  ok   ${label}`);
  } else {
    console.log(`  FAIL ${label}${detail ? ` — ${detail}` : ''}`);
    failures.push(`${label}${detail ? ` — ${detail}` : ''}`);
  }
}

const read = (p) => readFileSync(join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');

function walk(dir, out = []) {
  const abs = join(ROOT, dir);
  if (!existsSync(abs)) return out;
  for (const name of readdirSync(abs)) {
    if (name === '.git' || name === 'node_modules' || name === '.qa' || name === 'screenshots') continue;
    const p = join(abs, name);
    const st = statSync(p);
    if (st.isDirectory()) walk(relative(ROOT, p), out);
    else out.push(rel(p));
  }
  return out;
}

// ── 1. Required files ─────────────────────────────────────────────────────────
console.log('\n[1] required files');
const REQUIRED = [
  'index.html',
  'README.md',
  'LICENSE',
  'QUEUE.md',
  'STATUS.md',
  'AGENTS.md',
  'package.json',
  '.github/workflows/pages.yml',
  '.gitignore',
  'styles/tokens.css',
  'styles/layout.css',
  'styles/components.css',
  'styles/crisis.css',
  'src/main.js',
  'src/state.js',
  'src/simulation.js',
  'src/rules.js',
  'src/weather.js',
  'src/events.js',
  'src/ops.js',
  'src/audio.js',
  'src/weatherAudio.js',
  'src/camera.js',
  'src/directives.js',
  'src/milestones.js',
  'src/homeEvents.js',
  'src/originStory.js',
  'src/outpostEvents.js',
  'src/visitors.js',
  'src/i18n.js',
  'src/store.js',
  'src/seed.js',
  'src/alerts.js',
  'src/util.js',
  'src/ui/dom.js',
  'src/ui/charts.js',
  'src/ui/shell.js',
  'src/ui/command.js',
  'src/ui/energy.js',
  'src/ui/farm.js',
  'src/ui/warRoom.js',
  'src/ui/ai.js',
  'src/ui/lifeOps.js',
  'src/ui/prologue.js',
  'data/seed/sovereign-origin.seed.json',
  'data/seed/README.md',
  'scripts/serve.mjs',
  'scripts/balance-sim.mjs',
  'scripts/check.mjs',
  'src/ai.js',
  'src/rulePreview.js',
  'src/achievements.js',
  'src/platform.js',
  'src/version.js',
  'src/saveio.js',
  'src/gamepad.js',
  'src/cyber.js',
  'src/cyberImpact.js',
  'src/cyberAi.js',
  'src/incidentZero.js',
  'src/ui/about.js',
  'src/ui/cyber.js',
  'src/ui/sentinel.js',
  'src/ui/cyberDepth.js',
  'src/ui/motion.js',
  'src/ui/dataviz.js',
  'styles/cyber.css',
  'styles/fx.css',
  'styles/holo.css',
  'styles/title.css',
  'styles/tutorial.css',
  'styles/mood.css',
  'styles/prologue.css',
  'styles/polish.css',
  'src/ui/bootIntro.js',
  'src/ui/title.js',
  'tests/intro.test.mjs',
  'scripts/qa/run-title.mjs',
  'tests/cyber.test.mjs',
  'tests/cyberImpact.test.mjs',
  'scripts/qa/run-cyber-impact.mjs',
  'tests/incidentZero.test.mjs',
  'scripts/qa/run-incident-zero.mjs',
  'scripts/qa/run-cyber-depth.mjs',
  'scripts/qa/run-motion.mjs',
  'scripts/qa/run-cam.mjs',
  'scripts/qa/run-holo.mjs',
  'scripts/qa/run-tutorial.mjs',
  'src/difficulty.js',
  'src/tutorial.js',
  'src/ui/tutorial.js',
  'tests/tutorial.test.mjs',
  'manifest.webmanifest',
  'assets/icon.svg',
  'sw.js',
  'DEVLOG.md',
  'docs/steam/STEAM_PLAN.md',
  'tests/simulation.test.mjs',
  'tests/rules.test.mjs',
  'tests/state.test.mjs',
  'tests/events.test.mjs',
  'tests/ai.test.mjs',
  'tests/ruleEditor.test.mjs',
  'tests/audio.test.mjs',
  'tests/achievements.test.mjs',
  'tests/saveio.test.mjs',
  'tests/gamepad.test.mjs',
  'tests/desktopStorage.test.mjs',
  'desktop/package.json',
  'desktop/README.md',
  'desktop/scripts/sync-web.mjs',
  'desktop/scripts/icon-pack.cjs',
  'desktop/scripts/make-icon.cjs',
  'desktop/scripts/build-env.mjs',
  'desktop/scripts/run-builder.mjs',
  'desktop/scripts/release-manifest.mjs',
  'desktop/scripts/steampipe.mjs',
  'desktop/electron-builder.yml',
  'docs/steam/STEAMWORKS_ONBOARDING_TH.md',
  'docs/steam/steampipe/app_build.vdf.template',
  'docs/steam/steampipe/depot_build.vdf.template',
  'docs/steam/steampipe/upload.ps1.template',
  'docs/steam/store/README.md',
  'scripts/store/art.mjs',
  'scripts/store/build-assets.mjs',
  'scripts/qa/shots.mjs',
  'scripts/qa/store-state.mjs',
  'privacy.html',
  'desktop/src/main.cjs',
  'desktop/src/preload.cjs',
  'desktop/src/filestore.cjs',
  'desktop/src/steam.cjs',
  'desktop/src/bridge.cjs',
  'desktop/src/protocol.cjs',
  'desktop/test/filestore.test.cjs',
  'desktop/test/steam.test.cjs',
  'desktop/test/bridge.test.cjs',
  'desktop/test/icon.test.cjs',
  'desktop/test/buildEnv.test.cjs',
  'desktop/test/releaseManifest.test.cjs',
  'desktop/test/steampipe.test.cjs',
  'src/platformStats.js',
  'tests/platformStats.test.mjs',
  'src/homeEvents.js',
  'src/outpostEvents.js',
  'tests/s16b.test.mjs',
  'tests/s20.test.mjs',
  'scripts/qa/run-s16b.mjs',
  'scripts/qa/run-s20.mjs',
  'scripts/qa/run-s17a.mjs',
  'scripts/qa/run-s17b.mjs',
  'src/rationale.js',
  'src/ui/why.js',
  'tests/s17c.test.mjs',
  'scripts/qa/run-s17c.mjs',
  'tests/s17d.test.mjs',
  'scripts/qa/run-s17d.mjs',
  'src/ui/aiReport.js',
  'tests/s17e.test.mjs',
  'scripts/qa/run-s17e.mjs',
  'tests/s17f.test.mjs',
  'scripts/qa/run-s17f.mjs',
  'src/ui/knockDecision.js',
  'tests/s18a.test.mjs',
  'scripts/qa/run-s18a.mjs',
];
for (const f of REQUIRED) ok(existsSync(join(ROOT, f)), f);

// ── 2. Zero runtime dependencies ──────────────────────────────────────────────
console.log('\n[2] zero dependencies');
const pkg = JSON.parse(read('package.json'));
const depCount = Object.keys(pkg.dependencies || {}).length + Object.keys(pkg.devDependencies || {}).length;
ok(depCount === 0, 'package.json has no dependencies / devDependencies', `found ${depCount}`);
ok(pkg.type === 'module', 'package.json type=module');
for (const s of ['dev', 'test', 'sim', 'check']) ok(!!(pkg.scripts && pkg.scripts[s]), `npm script "${s}" exists`);
ok(pkg.license === 'AGPL-3.0-only', 'license AGPL-3.0-only');

// ── 3. No external images / raster assets ────────────────────────────────────
console.log('\n[3] no external raster images');
const shipped = ['index.html', 'sw.js', 'manifest.webmanifest', ...walk('styles'), ...walk('src')].filter((f) =>
  ['.html', '.css', '.js', '.mjs', '.webmanifest'].includes(extname(f))
);
ok(shipped.length > 10, `scanned ${shipped.length} shipped files`);
const imgPatterns = [
  { re: /<img\b/i, label: '<img> tag' },
  { re: /https?:\/\/[^\s'"()]+\.(?:png|jpe?g|gif|webp|bmp|avif|ico)\b/i, label: 'remote image URL' },
  { re: /url\(\s*['"]?https?:/i, label: 'remote CSS url()' },
];
for (const f of shipped) {
  const text = read(f);
  for (const { re, label } of imgPatterns) {
    const m = text.match(re);
    if (m) ok(false, `no ${label} in ${f}`, m[0].slice(0, 80));
  }
}
ok(true, 'no <img> / remote image URL / remote CSS url() in shipped files');
const cssUrl = [];
for (const f of walk('styles').filter((x) => x.endsWith('.css'))) {
  const text = read(f);
  for (const m of text.matchAll(/url\(\s*(['"]?)([^)'"]+)\1\s*\)/g)) {
    if (!m[2].startsWith('data:')) cssUrl.push(`${f}: ${m[2]}`);
  }
}
ok(cssUrl.length === 0, 'CSS url() only uses data: URIs', cssUrl.slice(0, 5).join(', '));
const GENERATED_PREFIXES = ['.qa/', 'screenshots/', 'store-assets/', 'dist/', 'node_modules/', 'desktop/node_modules/', 'desktop/web/', 'desktop/build/', 'desktop/release/'];
// Owner-approved single exception (P4I, 2027-01-02): the real 3D stilt-house sprite from the original Sovereign
// project (E:\SovereignOS\p42-review\assets34\house.png) is the only raster game graphic allowed in the repo.
const RASTER_ALLOW = new Set(['assets/art/house.png']);
const raster = walk('.').filter((f) => /\.(png|jpe?g|gif|webp|bmp|avif)$/i.test(f) && !GENERATED_PREFIXES.some((p) => f.startsWith(p)) && !RASTER_ALLOW.has(f));
ok(raster.length === 0, 'no raster image files shipped in the repo (single owner-approved exception: assets/art/house.png)', raster.slice(0, 5).join(', '));

// ── 4. i18n ───────────────────────────────────────────────────────────────────
console.log('\n[4] i18n coverage');
const i18nSrc = read('src/i18n.js');
const dictStart = i18nSrc.indexOf('const DICT = {');
const dictEnd = i18nSrc.indexOf('\n};', dictStart);
ok(dictStart > 0 && dictEnd > dictStart, 'DICT block found in src/i18n.js');
const dictBody = i18nSrc.slice(dictStart, dictEnd);
const DICT = new Map();
let malformed = 0;
const lineRe = /^\s*'([^']+)':\s*\[\s*'((?:[^'\\]|\\.)*)'\s*,\s*'((?:[^'\\]|\\.)*)'\s*\],?\s*$/;
for (const raw of dictBody.split('\n').slice(1)) {
  const line = raw.replace(/\r$/, '');
  if (!line.trim() || line.trim().startsWith('//')) continue;
  const m = line.match(lineRe);
  if (!m) {
    malformed += 1;
    console.log(`       malformed DICT line: ${line.trim().slice(0, 90)}`);
    continue;
  }
  DICT.set(m[1], [m[2], m[3]]);
}
ok(malformed === 0, `all ${DICT.size} DICT entries are well-formed (single-line [th, en])`);
ok(DICT.size >= 380, `dictionary is substantial (${DICT.size} keys)`);
let emptyVal = 0;
for (const [k, [th, en]] of DICT) if (!th.trim() || !en.trim()) emptyVal += 1;
ok(emptyVal === 0, 'no empty TH/EN strings');
// Placeholder parity: {name} tokens must match between TH and EN.
const placeholderMismatch = [];
for (const [k, [th, en]] of DICT) {
  const names = (s) => [...s.matchAll(/\{([a-zA-Z0-9_]+)\}/g)].map((m) => m[1]).sort().join(',');
  if (names(th) !== names(en)) placeholderMismatch.push(k);
}
ok(placeholderMismatch.length === 0, 'TH/EN placeholders match for every key', placeholderMismatch.slice(0, 8).join(', '));
// Hardcoded Thai text is only allowed in the dictionary and seeded data files (events/ai suggestions).
const thaiLeak = [];
for (const f of [...walk('src'), 'index.html']) {
  if (!['.js', '.html'].includes(extname(f))) continue;
  if (['src/i18n.js', 'src/events.js', 'src/ai.js'].includes(f)) continue;
  const m = read(f).match(/[\u0E00-\u0E7F]+/g);
  if (m) thaiLeak.push(`${f}: ${m[0].slice(0, 20)}`);
}
ok(thaiLeak.length === 0, 'no hardcoded Thai outside i18n.js / seeded data', thaiLeak.slice(0, 8).join(' | '));
const dupes = [];
{
  const seen = new Map();
  for (const raw of dictBody.split('\n').slice(1)) {
    const m = raw.match(/^\s*'([^']+)':\s*\[/);
    if (!m) continue;
    if (seen.has(m[1])) dupes.push(m[1]);
    seen.set(m[1], true);
  }
}
ok(dupes.length === 0, 'no duplicate DICT keys', dupes.join(', '));

// Every literal key referenced from code must exist in DICT.
const codeFiles = [...walk('src'), ...walk('scripts'), 'index.html'].filter(
  (f) => ['.js', '.mjs', '.html'].includes(extname(f))
);
const refs = [];
const literalPatterns = [
  { re: /(?<![\w.])t\(\s*'([^']+)'/g, kind: 't()' },
  { re: /\bhasKey\(\s*'([^']+)'/g, kind: 'hasKey()' },
  { re: /\b(?:titleKey|nameKey|subKey)\s*:\s*'([^']+)'/g, kind: 'key prop' },
];
for (const f of codeFiles) {
  const text = read(f);
  for (const { re, kind } of literalPatterns) {
    for (const m of text.matchAll(re)) refs.push({ key: m[1], file: f, kind });
  }
}
const missingRefs = refs.filter((r) => !DICT.has(r.key));
ok(refs.length > 80, `found ${refs.length} literal i18n key references in code`);
ok(
  missingRefs.length === 0,
  'every literal t() / hasKey() / titleKey reference exists in DICT',
  missingRefs.slice(0, 8).map((r) => `${r.file}:${r.kind} ${r.key}`).join(' | ')
);

// Dynamic families: values the seed / simulation can produce.
const seed = JSON.parse(read('data/seed/sovereign-origin.seed.json'));
const relayKeys = seed.relays.map((r) => r.relayKey);
const families = [
  ['tab', ['command', 'energy', 'farm', 'warroom', 'ai', 'life']],
  ['weather', ['SUNNY', 'CLOUDY', 'HEAVY_RAIN', 'STORM']],
  ['status', ['OK', 'WARN', 'DOWN', 'ACTIVE', 'IDLE', 'NONE', 'FAILED']],
  ['common', ['ready', 'growing', 'fallow', 'dead', 'on', 'off', 'cooling', 'idle', 'charging', 'discharging', 'float', 'sent', 'suppressed']],
  ['skill', ['solar', 'soil', 'cold', 'crisis']],
  ['action', ['SHED_LOAD', 'SET_RELAY', 'SEND_ALERT', 'ENABLE_DIVERSION_LOAD', 'RUN_BACKUP_NOW', 'RESTART_CONTAINER']],
  ['metric', ['BATT_SOC', 'SOIL_MOISTURE', 'FREEZER_TEMP', 'SOLAR_W', 'TIME_HOUR', 'WEATHER', 'STRESS', 'CONTAINER_STATUS']],
  ['target', ['WATER_HEATER']],
  ['defeat', ['STARVATION', 'COLLAPSED', 'BURNOUT', 'SYSTEM_COLLAPSE']],
  ['ai.tierDesc', seed.aiTiers.map((t) => t.id)],
  ['farm.compost', ['stActive', 'stCuring', 'stReady']],
  ['toast', ['relay_cooldown', 'relay_locked', 'relay_unknown', 'phase2', 'phase3', 'drill_today', 'compost_not_ready', 'compost_busy', 'compost_no_waste', 'feed_full', 'no_food_to_trade', 'level_up', 'operator_level_up', 'study_cooldown', 'study_stamina', 'study_focus', 'study_maxed', 'water_full', 'water_no_water', 'ai_node_off', 'ai_full', 'ai_unknown', 'ai_cancelled', 'ai_job_queued', 'ai_suggestion_added', 'ai_suggestion_missing', 'rule_added', 'rule_deleted', 'rule_slots_full', 'rule_not_custom', 'rule_bad', 'rule_oscillation']],
  ['ai.queue', ['forecast', 'diagnose', 'ruleSuggest', 'audit']],
  ['ai.issue', ['dry', 'wet', 'nutrient', 'health']],
  ['rule.sev', ['info', 'warn', 'critical']],
];
// S4 cyber-defense bench: key maps in src/ui/cyber.js resolve through these dynamic families.
const cyberSpec = await import('../src/cyber.js');
families.push(
  ['cyber.grade', ['A', 'B', 'C', 'D', 'F']],
  ['cyber.verdict', cyberSpec.CYBER_VERDICTS],
  ['cyber.kind', cyberSpec.CYBER_KINDS],
  ['cyber.code', cyberSpec.CYBER_CODES],
  ['cyber.layer', cyberSpec.CYBER_RESULT_LAYERS],
  ['cyber.status', cyberSpec.CYBER_LAYER_STATUSES],
  ['cyber.defenseName', cyberSpec.CYBER_DEFENSES],
  ['cyber.defenseEffect', cyberSpec.CYBER_DEFENSES],
  ['cyber.preset', cyberSpec.CYBER_PRESET_IDS]
);
// S15d: Base Directives — every directive id needs name + goal keys, every effect key needs a label.
const directivesSpec = await import('../src/directives.js');
families.push(
  ['directive.result', ['completed', 'failed', 'declined', 'expired']],
  ['fx', ['xp', 'hp', 'stress', 'stamina', 'focus', 'kcalDry', 'kcalFresh', 'feedKg', 'batterySoc', 'batteryTemp', 'freezerTemp',
    'relays_off', 'override_on', 'cool_boost', 'container_ok', 'container_restore', 'charge_throttle', 'relay_on', 'sensor_fixed',
    'diet', 'plot_isolated', 'compost_used', 'plot_burned']]
);
for (const d of directivesSpec.DIRECTIVE_DEFS) families.push([`directive.${d.id}`, ['name', 'goal']]);
for (const k of relayKeys) families.push(['energy.relay', [k]], ['energy.relaySub', [k]]);
// Rule names: `ruleName(id)` looks up `rule.<id>.name` for every seed rule.
const RULE_IDS = seed.automationRules.map((r) => r.id);
// P1: story layer — 14 beat alerts (`alert.story.<id>`) + evidence labels (`story.evidence.<id>`,
// plus one clue label per visitor clue: clue_feed / clue_help / clue_scout).
const storySpec = await import('../src/storyBeats.js');
families.push(
  ['alert.story', storySpec.STORY_BEAT_IDS],
  ['story.evidence', [...storySpec.STORY_BEAT_IDS, 'clue_feed', 'clue_help', 'clue_scout']]
);
const missingFam = [];
for (const [fam, vals] of families) {
  for (const v of vals) if (!DICT.has(`${fam}.${v}`)) missingFam.push(`${fam}.${v}`);
}
for (const id of RULE_IDS) if (!DICT.has(`rule.${id}.name`)) missingFam.push(`rule.${id}.name`);
// Achievements: every catalogue id needs a name + description key.
const achMod = await import('../src/achievements.js');
ok(achMod.ACHIEVEMENTS.length >= 20, `achievement catalogue has ${achMod.ACHIEVEMENTS.length} entries (>= 20)`);
const achIds = new Set();
for (const a of achMod.ACHIEVEMENTS) {
  if (achIds.has(a.id)) missingFam.push(`duplicate achievement id ${a.id}`);
  achIds.add(a.id);
  for (const suffix of ['name', 'desc']) if (!DICT.has(`ach.${a.id}.${suffix}`)) missingFam.push(`ach.${a.id}.${suffix}`);
}
ok(missingFam.length === 0, 'every dynamic key family covers all runtime values (incl. achievements)', missingFam.join(', '));

// Both languages actually render (spot check the module in Node).
const i18nMod = await import('../src/i18n.js');
const sampleKeys = [...DICT.keys()].filter((k) => !k.startsWith('rule.'));
const untranslated = [];
for (const k of sampleKeys) {
  i18nMod.setLang('th');
  const th = i18nMod.t(k);
  i18nMod.setLang('en');
  const en = i18nMod.t(k);
  if (!th || !en || th === k || en === k) untranslated.push(k);
}
i18nMod.setLang('th');
ok(untranslated.length === 0, 't() resolves every DICT key in both TH and EN', untranslated.slice(0, 8).join(', '));

// ── 5. Seed sanity ────────────────────────────────────────────────────────────
console.log('\n[5] seed snapshot');
ok(Array.isArray(seed.relays) && seed.relays.length === 5, 'seed has 5 relays');
ok(Array.isArray(seed.farmPlots) && seed.farmPlots.length === 5, 'seed has 5 farm plots');
ok(Array.isArray(seed.automationRules) && seed.automationRules.length === 4, 'seed has 4 automation rules');
ok(Array.isArray(seed.knowledge) && seed.knowledge.length === 5, 'seed has 5 knowledge articles');
ok(Array.isArray(seed.aiTiers) && seed.aiTiers.length === 3, 'seed has 3 AI tiers');
ok(seed.schema && Object.keys(seed.schema).length >= 10, 'seed carries the schema field map');
ok(seed.meta && /@[0-9a-f]{40}$/.test(seed.meta.sourceRef || ''), 'seed meta.sourceRef pins the upstream commit');
const fr = seed.constants.freezer;
ok(
  fr && ['idleStopC', 'idleStartC', 'spoilC', 'criticalC', 'kLossPerMin', 'coolRatePerMin', 'coolTowardC', 'spoilageLambdaPerMinPerC'].every((k) => Number.isFinite(fr[k])),
  'freezer constants are finite'
);
ok(fr.idleStopC < fr.targetC && fr.targetC < fr.idleStartC && fr.idleStartC < fr.spoilC && fr.spoilC < fr.criticalC, 'freezer thermostat bands are ordered (stop < target < start < spoil < critical)');
ok(seed.farmPlots.every((p) => Number.isFinite(p.gameYieldKcal) && p.gameYieldKcal > 0), 'all plots have a positive gameYieldKcal');
ok(seed.relays.every((r) => Number.isFinite(r.gameWatts) && r.gameWatts > 0), 'all relays have gameWatts');
ok(seed.constants.relayGuard && seed.constants.relayGuard.lockThreshold === 10, 'relay-guard anti-chatter constants present');

// ── 6. HTML wiring ────────────────────────────────────────────────────────────
console.log('\n[6] HTML wiring');
const html = read('index.html');
ok(/<script\s+type="module"\s+src="\.\/src\/main\.js">/.test(html), 'module entry ./src/main.js');
for (const id of ['topbar', 'rail', 'stage', 'bottombar', 'toast-root', 'modal-root']) {
  ok(new RegExp(`id="${id}"`).test(html), `mount #${id} exists`);
}
for (const tab of ['command', 'energy', 'farm', 'warroom', 'ai', 'life']) {
  ok(new RegExp(`data-tab="${tab}"`).test(html) && new RegExp(`id="tab-${tab}"`).test(html), `tab section for ${tab}`);
}
for (const m of html.matchAll(/<link\s+rel="stylesheet"\s+href="\.\/([^"]+)"/g)) {
  ok(existsSync(join(ROOT, m[1])), `stylesheet ${m[1]} exists`);
}
ok(!/https?:\/\//.test(html.replace(/xmlns='http:\/\/www\.w3\.org\/2000\/svg'/g, '')), 'index.html loads no external resources (offline-first)');

// ── 7. Unit tests ─────────────────────────────────────────────────────────────
console.log('\n[7] unit tests');
const testFiles = readdirSync(join(ROOT, 'tests')).filter((f) => f.endsWith('.test.mjs')).sort().map((f) => `tests/${f}`);
const testRun = spawnSync(process.execPath, ['--test', ...testFiles], { cwd: ROOT, encoding: 'utf8' });
// Node's default reporter depends on TTY/version: spec prints "ℹ pass N", TAP prints "# pass N".
const passM = (testRun.stdout || '').match(/(?:ℹ|#)\s*pass\s+(\d+)/);
const failM = (testRun.stdout || '').match(/(?:ℹ|#)\s*fail\s+(\d+)/);
ok(testRun.status === 0, `node --test: ${passM ? passM[1] : '?'} passed, ${failM ? failM[1] : '?'} failed`, testRun.status === 0 ? '' : (testRun.stdout || testRun.stderr || '').split('\n').slice(-12).join(' / '));

// ── 8. Headless balance sanity ────────────────────────────────────────────────
console.log('\n[8] headless balance sanity (--quick)');
const simRun = spawnSync(process.execPath, ['scripts/balance-sim.mjs', '--quick', '--json'], { cwd: ROOT, encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 });
let sim = null;
try {
  sim = JSON.parse(simRun.stdout);
} catch {
  sim = null;
}
ok(simRun.status === 0 && sim && sim.ok === true, 'balance-sim --quick exits 0', simRun.status === 0 ? '' : (simRun.stderr || '').slice(0, 300));
if (sim && Array.isArray(sim.results)) {
  ok(sim.results.length === 4, 'four strategies ran (idle, steward, farmer, careless)');
  for (const r of sim.results) {
    ok(!r.error, `strategy ${r.strategy}: no exception`);
    ok(Array.isArray(r.nan) && r.nan.length === 0, `strategy ${r.strategy}: all simulated numbers finite`);
    ok(r.daysLived > 0.5, `strategy ${r.strategy}: simulation advanced (${r.daysLived}d)`);
  }
  const steward = sim.results.find((r) => r.strategy === 'steward');
  const farmer = sim.results.find((r) => r.strategy === 'farmer');
  const careless = sim.results.find((r) => r.strategy === 'careless');
  ok(steward && steward.status === 'playing' && steward.blackouts === 0, 'steward survives 10 days with zero blackouts');
  ok(farmer && farmer.daysLived > 5, 'farmer (no load discipline) survives 10-day smoke');
  ok(careless && careless.maxFreezerC > seed.constants.freezer.criticalC, 'careless (freezer off) breaches the 12°C cold-chain limit');
  ok(careless && careless.spoiledKcal > 0, 'careless run spoils fresh food');
} else {
  ok(false, 'balance-sim --json output parses');
}

// ── 9. Web release (PWA / offline / CSP / S2 wiring) ──────────────────────────
console.log('\n[9] web release (PWA, offline cache, CSP, S2 wiring)');
const manifestRaw = read('manifest.webmanifest');
let manifest = null;
try {
  manifest = JSON.parse(manifestRaw);
} catch {
  manifest = null;
}
ok(!!manifest && typeof manifest.name === 'string' && manifest.name.length > 0, 'manifest.webmanifest parses with a name');
ok(!!manifest && typeof manifest.short_name === 'string' && manifest.short_name.length > 0 && manifest.short_name.length <= 24, 'manifest short_name fits launcher');
ok(!!manifest && manifest.display === 'standalone', 'manifest display=standalone');
ok(!!manifest && typeof manifest.start_url === 'string' && manifest.start_url.startsWith('./'), 'manifest start_url is relative (sub-path deploy safe)');
ok(!!manifest && typeof manifest.scope === 'string' && manifest.scope.startsWith('./'), 'manifest scope is relative');
ok(!/https?:\/\//.test(manifestRaw), 'manifest references no remote URLs');
const mIcons = manifest && Array.isArray(manifest.icons) ? manifest.icons : [];
ok(mIcons.length > 0, `manifest lists ${mIcons.length} icon(s)`);
const svgIcon = mIcons.find((ic) => ic && /image\/svg\+xml/.test(ic.type || '') && ic.sizes === 'any');
ok(!!svgIcon, 'manifest has an SVG vector icon (sizes:"any")');
let iconsOk = true;
for (const ic of mIcons) {
  const p = String((ic && ic.src) || '').replace(/^\.\//, '');
  const exists = !!p && existsSync(join(ROOT, p));
  if (!exists) {
    iconsOk = false;
    ok(false, `manifest icon exists: ${p}`);
  }
}
if (iconsOk && mIcons.length) ok(true, 'every manifest icon exists on disk');
const svgIconSrc = read('assets/icon.svg');
ok(/<svg\b[^>]*viewBox=/i.test(svgIconSrc) && !/<image\b/i.test(svgIconSrc), 'assets/icon.svg is vector-only (no embedded raster)');
ok(!/\.(png|jpe?g|gif|webp|bmp|avif|ico)\b/i.test(svgIconSrc), 'assets/icon.svg embeds no raster reference');

const sw = read('sw.js');
const preM = sw.match(/const\s+PRECACHE\s*=\s*\[([\s\S]*?)\];/);
const precache = preM ? [...preM[1].matchAll(/'([^']+)'/g)].map((m) => m[1]) : [];
ok(precache.length > 20, `sw.js declares ${precache.length} PRECACHE entries`);
const precacheSet = new Set(precache);
const preMissing = [];
for (const entry of precache) {
  if (!entry.startsWith('./')) {
    preMissing.push(`${entry} (not relative)`);
    continue;
  }
  const p = entry === './' ? 'index.html' : entry.slice(2);
  if (!existsSync(join(ROOT, p))) preMissing.push(entry);
}
ok(preMissing.length === 0, 'every PRECACHE entry exists on disk', preMissing.slice(0, 8).join(', '));
const styleFiles = walk('styles').filter((f) => f.endsWith('.css'));
const srcFiles = walk('src').filter((f) => f.endsWith('.js'));
const mustCache = [
  './index.html',
  './manifest.webmanifest',
  './assets/icon.svg',
  './data/seed/sovereign-origin.seed.json',
  ...styleFiles.map((f) => `./${f}`),
  ...srcFiles.map((f) => `./${f}`),
];
const notCached = mustCache.filter((e) => !precacheSet.has(e));
ok(notCached.length === 0, `PRECACHE covers index, manifest, icon, seed, ${styleFiles.length} CSS + ${srcFiles.length} JS modules`, notCached.slice(0, 8).join(', '));
ok(/addEventListener\(\s*'install'/.test(sw) && /addEventListener\(\s*'activate'/.test(sw) && /addEventListener\(\s*'fetch'/.test(sw), 'sw.js handles install / activate / fetch');
ok(/cache\.addAll\(\s*PRECACHE\s*\)/.test(sw) && /caches\.open\(\s*CACHE\s*\)/.test(sw), 'sw.js precaches PRECACHE and serves from the named cache');
ok(/self\.skipWaiting\(\)/.test(sw) && /clients\.claim\(\)/.test(sw), 'sw.js takes over open tabs on update');

const htmlS2 = read('index.html');
ok(/<link\s+rel="manifest"\s+href="\.\/manifest\.webmanifest"\s*\/?>/.test(htmlS2), 'index.html links ./manifest.webmanifest');
const cspM = htmlS2.match(/http-equiv="Content-Security-Policy"\s+content="([^"]+)"/);
const csp = cspM ? cspM[1] : '';
ok(!!csp, 'index.html sets a Content-Security-Policy meta tag');
for (const directive of [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self'",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "manifest-src 'self'",
  "worker-src 'self'",
]) {
  ok(csp.includes(directive), `CSP has ${directive}`);
}
ok(/<meta\s+name="theme-color"\s+content="#[0-9a-fA-F]{6}"/.test(htmlS2), 'index.html sets theme-color');

const mainSrc = read('src/main.js');
const lifeSrc = read('src/ui/lifeOps.js');
const shellSrc = read('src/ui/shell.js');
const aboutSrc = read('src/ui/about.js');
const versionSrc = read('src/version.js');
ok(/serviceWorker\.register\(\s*'\.\/sw\.js'\s*\)/.test(mainSrc), 'main.js registers ./sw.js');
ok(/data-action="export-save"/.test(lifeSrc) && /data-action="import-save"/.test(lifeSrc) && /data-input="import-save"/.test(lifeSrc), 'LIFE settings card has export/import controls + file input');
ok(/\bserializeExport\b/.test(mainSrc) && /\bparseImport\b/.test(mainSrc) && /\bmergeAchievements\b/.test(mainSrc) && /\bexportFileName\b/.test(mainSrc), 'main.js wires save export/import helpers');
ok(/case 'export-save'/.test(mainSrc) && /case 'import-save'/.test(mainSrc), 'delegated click handles export-save / import-save');
ok(/data-action="open-about"/.test(shellSrc) && /case 'open-about'/.test(mainSrc) && /aboutHtml/.test(mainSrc), 'About modal is wired (topbar button + action)');
ok(/SOURCE_URL/.test(aboutSrc) && /LICENSE_URL/.test(versionSrc) && /UPSTREAM_URL/.test(versionSrc), 'About modal links source / license / upstream');
ok(new RegExp(`APP_VERSION\\s*=\\s*'${pkg.version.replace(/\./g, '\\.')}'`).test(versionSrc), `APP_VERSION matches package.json (${pkg.version})`);
ok(/\bcreateGamepadNav\b/.test(mainSrc) && /navigator\.getGamepads/.test(mainSrc) && /gamepadconnected/.test(mainSrc), 'main.js polls standard gamepads + handles gamepadconnected');
const gpSrc = read('src/gamepad.js');
ok(/export function readGamepadActions/.test(gpSrc) && /export function createGamepadNav/.test(gpSrc), 'gamepad.js exports pure mapping + poller');
ok(/https:\/\/github\.com\/krisakornutama\/sovereign-origin-game/.test(versionSrc), 'version.js points at the public source repository');

// ── 10. Desktop wrapper (Electron skeleton, save adapter, platform bridge) ─────
console.log('\n[10] desktop wrapper (Electron, save adapter, platform bridge)');
const { createRequire } = await import('node:module');
const requireFromCheck = createRequire(import.meta.url);
const desktopPkg = JSON.parse(read('desktop/package.json'));
const desktopRuntimeDeps = Object.keys(desktopPkg.dependencies || {});
const desktopDevDeps = Object.keys(desktopPkg.devDependencies || {});
ok(desktopPkg.private === true, 'desktop/package.json is private (wrapper package, not published)');
ok(desktopRuntimeDeps.length === 0 && desktopDevDeps.length === 2 && desktopDevDeps.includes('electron') && desktopDevDeps.includes('electron-builder'), 'desktop wrapper declares only Electron + electron-builder as devDependencies (no runtime dependencies)', [...desktopRuntimeDeps, ...desktopDevDeps].join(', '));
ok(/^\d+\.\d+\.\d+$/.test(String(desktopPkg.devDependencies.electron)) && /^\d+\.\d+\.\d+$/.test(String(desktopPkg.devDependencies['electron-builder'])), `desktop wrapper pins exact Electron (${desktopPkg.devDependencies.electron}) + electron-builder (${desktopPkg.devDependencies['electron-builder']}) versions`);
ok(typeof desktopPkg.author === 'string' && desktopPkg.author.length > 0 && /Copyright/.test(String(desktopPkg.copyright)) && desktopPkg.productName === 'OUTPOST 90', 'desktop package carries app metadata (productName, author, copyright)');
ok(desktopPkg.license === 'AGPL-3.0-only' && desktopPkg.version === pkg.version, 'desktop wrapper shares the game license + version');
ok(typeof desktopPkg.main === 'string' && existsSync(join(ROOT, 'desktop', desktopPkg.main)), 'desktop main entry exists');
for (const s of ['start', 'sync', 'icon', 'prep', 'test', 'smoke', 'package', 'package:dir', 'package:portable', 'package:nsis', 'manifest', 'steampipe']) ok(!!(desktopPkg.scripts && desktopPkg.scripts[s]), `desktop script "${s}" exists`);
ok(/npm run icon && npm run sync/.test(desktopPkg.scripts.prep) && /node scripts\/run-builder\.mjs --win --x64/.test(desktopPkg.scripts.package) && /release-manifest\.mjs/.test(desktopPkg.scripts.package), 'desktop package script generates icon + web, builds through run-builder (E: cache), then writes the release manifest');
ok(['package:dir', 'package:portable', 'package:nsis'].every((s) => /run-builder\.mjs/.test(desktopPkg.scripts[s])), 'every package:* script routes electron-builder through run-builder.mjs');
const buildEnvSrc = read('desktop/scripts/build-env.mjs');
ok(/DEFAULT_BUILD_ROOT = 'E:\\\\SovereignBuild'/.test(buildEnvSrc) && /ELECTRON_CACHE/.test(buildEnvSrc) && /ELECTRON_BUILDER_CACHE/.test(buildEnvSrc) && /TMP: dirs\.tmp/.test(buildEnvSrc) && /TEMP: dirs\.tmp/.test(buildEnvSrc), 'build-env.mjs defaults cache/temp to E:\\SovereignBuild (electron cache, builder cache, TMP/TEMP)');
const runBuilderSrc = read('desktop/scripts/run-builder.mjs');
ok(/resolveBuildRoot\(/.test(runBuilderSrc) && /ELECTRON_CACHE|buildEnv\(/.test(runBuilderSrc) && /electron-builder/.test(runBuilderSrc), 'run-builder.mjs launches electron-builder with the E: build environment');
const manifestSrc = read('desktop/scripts/release-manifest.mjs');
ok(/SHA256SUMS\.txt/.test(manifestSrc) && /release-manifest\.json/.test(manifestSrc) && /createHash\('sha256'\)/.test(manifestSrc) && /sovereign-origin-release-manifest/.test(manifestSrc), 'release-manifest.mjs writes SHA256SUMS.txt + release-manifest.json with SHA-256 hashes');
const steampipeSrc = read('desktop/scripts/steampipe.mjs');
ok(/renderTemplate\(/.test(steampipeSrc) && /app_build\.vdf/.test(steampipeSrc) && /depot_build\.vdf/.test(steampipeSrc) && /upload\.ps1/.test(steampipeSrc) && /win-unpacked/.test(steampipeSrc), 'steampipe.mjs stages app_build.vdf + depot_build.vdf + upload.ps1 from release/win-unpacked');
ok(/app_build\.vdf\.template/.test(readdirSync(join(ROOT, 'docs', 'steam', 'steampipe')).join(' ')) && /<APP_ID>/.test(read('docs/steam/steampipe/app_build.vdf.template')) && /<DEPOT_ID>/.test(read('docs/steam/steampipe/depot_build.vdf.template')) && /<STEAM_USERNAME>/.test(read('docs/steam/steampipe/upload.ps1.template')), 'SteamPipe templates keep <APP_ID>/<DEPOT_ID>/<STEAM_USERNAME> placeholders (no real IDs committed)');
ok(/Steamworks/.test(read('docs/steam/STEAMWORKS_ONBOARDING_TH.md')) && /App ID/.test(read('docs/steam/STEAMWORKS_ONBOARDING_TH.md')) && /Depot/.test(read('docs/steam/STEAMWORKS_ONBOARDING_TH.md')), 'Thai Steamworks onboarding guide is present');
ok(/desktop\/test\/\*\.test\.cjs/.test(pkg.scripts.test), 'root npm test also runs the desktop unit tests');
const mainC = read('desktop/src/main.cjs');
ok(/contextIsolation:\s*true/.test(mainC), 'main.cjs sets contextIsolation: true');
ok(/sandbox:\s*true/.test(mainC), 'main.cjs sets sandbox: true');
ok(/nodeIntegration:\s*false/.test(mainC), 'main.cjs sets nodeIntegration: false');
ok(/preload:\s*path\.join\(__dirname,\s*'preload\.cjs'\)/.test(mainC), 'main.cjs loads desktop/src/preload.cjs');
ok(/registerSchemesAsPrivileged/.test(mainC) && /standard:\s*true/.test(mainC) && /secure:\s*true/.test(mainC), 'main.cjs registers the app:// scheme as standard + secure');
ok(/protocol\.handle\(\s*APP_SCHEME/.test(mainC) && /resolveAppPath\(/.test(mainC), 'main.cjs serves files only through resolveAppPath()');
ok(/setWindowOpenHandler/.test(mainC) && /action:\s*'deny'/.test(mainC) && /shell\.openExternal/.test(mainC), 'external links open in the system browser; no child windows');
ok(/will-navigate/.test(mainC) && /preventDefault\(\)/.test(mainC), 'in-app navigation is restricted to the app origin');
ok(/requestSingleInstanceLock/.test(mainC), 'main.cjs uses a single instance lock');
ok(/SOVEREIGN_STEAM_APP_ID/.test(mainC) && /createPlatformAdapter/.test(mainC), 'main.cjs wires the opt-in Steamworks adapter');
ok(/function windowIconPath\(/.test(mainC) && /icon:\s*windowIconPath\(\)/.test(mainC) && /build', 'icon\.ico'/.test(mainC), 'main.cjs sets the BrowserWindow icon from the generated build/icon.ico when present');
ok(/process\.resourcesPath.*'web'/.test(mainC), 'main.cjs resolves the packaged extraResources web root');
ok(/SOVEREIGN_SMOKE_OUT/.test(mainC) && /writeFileSync\(SMOKE_OUT/.test(mainC), 'main.cjs can write the smoke result to SOVEREIGN_SMOKE_OUT (packaged GUI runs)');
const builderYml = read('desktop/electron-builder.yml');
ok(/appId:\s*com\.outpost90\.game/.test(builderYml) && /productName:\s*OUTPOST 90/.test(builderYml) && /copyright:/.test(builderYml), 'electron-builder.yml pins appId, productName and copyright');
ok(/target:\s*\n\s*-\s*target:\s*nsis[\s\S]*?-\s*target:\s*portable/.test(builderYml) && /- x64/.test(builderYml) && /icon:\s*build\/icon\.ico/.test(builderYml), 'electron-builder.yml builds Windows x64 NSIS installer + portable exe from build/icon.ico');
ok(/from:\s*\.\.\/LICENSE/.test(builderYml) && /to:\s*LICENSE/.test(builderYml) && /LICENSES\.chromium\.html/.test(builderYml) && /from:\s*web/.test(builderYml) && /to:\s*web/.test(builderYml), 'electron-builder.yml bundles LICENSE, LICENSES.chromium.html and the synced web game as extraResources');
ok(/oneClick:\s*false/.test(builderYml) && /allowToChangeInstallationDirectory:\s*true/.test(builderYml) && /deleteAppDataOnUninstall:\s*false/.test(builderYml), 'NSIS installer is a guided installer that keeps save data on uninstall');
const iconSrc = read('desktop/scripts/make-icon.cjs');
const iconPackSrc = read('desktop/scripts/icon-pack.cjs');
ok(/path\.join\(ROOT, 'assets', 'icon\.svg'\)/.test(iconSrc) && /createElement\("canvas"\)/.test(iconSrc) && /packIco\(/.test(iconSrc) && /icon\.ico/.test(iconSrc) && /LICENSES\.chromium\.html/.test(iconSrc), 'make-icon.cjs rasterizes assets/icon.svg with Electron canvas and writes build/icon.ico at build time');
ok(/function packIco\(/.test(iconPackSrc) && !/url\(/.test(iconPackSrc) && !/require\(\s*['"](?!node:)/.test(iconPackSrc), 'icon-pack.cjs is a pure zero-dependency ICO container packer');
ok(/^build\/$/m.test(read('desktop/.gitignore')), 'desktop/.gitignore excludes generated build/ raster assets');
ok(/createFileStore\(/.test(mainC) && /sovereign-origin-save\.json/.test(mainC), 'main.cjs stores saves in userData/sovereign-origin-save.json');
const preloadC = read('desktop/src/preload.cjs');
ok(/contextBridge\.exposeInMainWorld\(\s*'SovereignStorage'/.test(preloadC), 'preload exposes window.SovereignStorage');
ok(/contextBridge\.exposeInMainWorld\(\s*'SovereignPlatform'/.test(preloadC) && /unlockAchievement\(/.test(preloadC) && /setStat\(/.test(preloadC) && /quit\(\)/.test(preloadC), 'preload exposes window.SovereignPlatform v1 (ready/unlockAchievement/setStat/quit)');
ok(/sovereign:store:init/.test(preloadC) && /LEGACY_KEYS/.test(preloadC), 'preload hands legacy localStorage save/achievement keys to the store on first run');
ok(!/require\(\s*['"]node:fs['"]\s*\)/.test(preloadC) && !/require\(\s*['"](?:node:)?child_process['"]\s*\)/.test(preloadC), 'preload has no direct fs / child_process access (sandbox-safe)');
ok(/window\.SovereignStorage/.test(read('src/store.js')), 'store.js prefers window.SovereignStorage when injected');
const achSrc10 = read('src/achievements.js');
ok(/defaultStorage/.test(achSrc10) && !/globalThis\.localStorage/.test(achSrc10) && /export function loadAchievements/.test(achSrc10), 'achievements.js routes through defaultStorage() (same shim)');
const steamC = requireFromCheck(join(ROOT, 'desktop', 'src', 'steam.cjs'));
const achCatalogue = achMod.ACHIEVEMENTS.map((a) => a.id);
ok(steamC.ACHIEVEMENT_IDS.length === achCatalogue.length && achCatalogue.every((id) => steamC.ACHIEVEMENT_IDS.includes(id)), `steam.cjs achievement table matches src/achievements.js (${achCatalogue.length} ids)`);
ok(achCatalogue.every((id) => steamC.toSteamApiName(id) === `ACH_${id.toUpperCase()}`), 'steam.cjs maps every achievement id to its ACH_* API name');
ok(steamC.toSteamApiName('not_an_achievement') === null && steamC.toSteamApiName(null) === null, 'steam.cjs rejects unknown achievement ids');
ok(!desktopRuntimeDeps.includes('steamworks.js') && !desktopDevDeps.includes('steamworks.js'), 'Steamworks SDK is not a declared dependency (opt-in after legal consult)');
const statSpec = await import('../src/platformStats.js');
ok(JSON.stringify(statSpec.PLATFORM_STAT_FIELDS.map((f) => f.key).sort()) === JSON.stringify(Object.keys(steamC.STAT_NAMES).sort()), 'platformStats.js keys match steam.cjs STAT_NAMES');
ok(/import \{ platformReady, platformSetStat, platformUnlockAchievement, platformName \} from '\.\/platform\.js'/.test(mainSrc) && /function syncPlatformStats\(/.test(mainSrc) && /platformSetStat\(key, value\)/.test(mainSrc) && /platformStatSignature\(state\)/.test(mainSrc) && /syncPlatformStats\(\);/.test(mainSrc) && /syncPlatformStats\(true\);/.test(mainSrc), 'main.js mirrors progress stats through platformSetStat (boot + refresh, only when changed)');
const desktopTestFiles = readdirSync(join(ROOT, 'desktop', 'test')).filter((f) => f.endsWith('.test.cjs')).sort().map((f) => `desktop/test/${f}`);
const deskTestRun = spawnSync(process.execPath, ['--test', ...desktopTestFiles], { cwd: ROOT, encoding: 'utf8' });
const dPass = (deskTestRun.stdout || '').match(/(?:ℹ|#)\s*pass\s+(\d+)/);
const dFail = (deskTestRun.stdout || '').match(/(?:ℹ|#)\s*fail\s+(\d+)/);
ok(deskTestRun.status === 0 && dPass && dFail && Number(dFail[1]) === 0, `desktop node --test: ${dPass ? dPass[1] : '?'} passed, ${dFail ? dFail[1] : '?'} failed`, deskTestRun.status === 0 ? '' : (deskTestRun.stdout || deskTestRun.stderr || '').split('\n').slice(-12).join(' / '));

// ── 11. Cyber-defense module (S4: real pipeline, IDS, Web Crypto, WAR-ROOM sub-view) ─
console.log('\n[11] cyber-defense bench (S4 wiring)');
const cyberCore = read('src/cyber.js');
const warSrc = read('src/ui/warRoom.js');
const cyberUiSrc = read('src/ui/cyber.js');
const sentinelSrc = read('src/ui/sentinel.js');
const cyberCss = read('styles/cyber.css');
ok(/export async function processRequest/.test(cyberCore) && /export async function verifyCommandAuth/.test(cyberCore), 'cyber.js exposes the real request pipeline + HMAC verifier');
ok(/export async function runCryptoLab/.test(cyberCore) && /export async function runBurst/.test(cyberCore) && /export function computeIdsMetrics/.test(cyberCore), 'cyber.js exposes burst, IDS metrics and the Web Crypto lab');
const cyberNoComments = cyberCore.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
ok(!/\bdocument\b|\bwindow\b|\blocalStorage\b/.test(cyberNoComments), 'cyber.js is Node-safe (no DOM / window / localStorage)');
ok(/\bcreateCyber\b/.test(warSrc) && /set-war-view/.test(warSrc) && /warView === 'cyber'/.test(warSrc), 'WAR-ROOM hosts the cyber view behind settings.warView + sub-view switch');
ok(/data-action="cyber-burst"/.test(cyberUiSrc) && /data-action="cyber-send-signed"/.test(cyberUiSrc) && /createCyber\(/.test(warSrc), 'cyber view renders the live-fire and signed-command controls and is mounted by WAR-ROOM');
for (const act of ['set-war-view', 'cyber-toggle', 'cyber-preset', 'cyber-send', 'cyber-burst', 'cyber-sign', 'cyber-send-signed', 'cyber-tamper', 'cyber-replay', 'cyber-run-lab', 'cyber-sweep']) {
  ok(new RegExp(`case '${act}':`).test(mainSrc), `main.js dispatch handles ${act}`);
}
ok(/processRequest\(/.test(mainSrc) && /createSignedCommand\(/.test(mainSrc) && /runCryptoLab\(/.test(mainSrc) && /recordIdsSweep\(/.test(mainSrc), 'main.js calls the real cyber core for every bench action');
ok(/drawSentinelGrid/.test(sentinelSrc) && /getContext\('2d'\)/.test(sentinelSrc) && !/\.(png|jpe?g|gif|webp)\b/i.test(sentinelSrc), 'sentinel.js draws the Canvas 2D grid without raster assets');
ok(/\.tab\[data-tab='warroom'\]/.test(cyberCss) && /\.war-view-cyber/.test(cyberCss) && /\.sentinel-wrap/.test(cyberCss), 'styles/cyber.css styles the sub-view switch + cyber bento');
ok(/<link\s+rel="stylesheet"\s+href="\.\/styles\/cyber\.css"/.test(htmlS2), 'index.html links ./styles/cyber.css');
ok(/warView:\s*'ops'/.test(read('src/state.js')) && /warView !== 'cyber'/.test(read('src/state.js')), 'state.js defaults + repairs settings.warView');
ok(cyberSpec.CYBER_DEFENSES.length === 5 && cyberSpec.CYBER_PIPELINE_LAYERS.length === 5 && cyberSpec.IDS_CORPUS.length === 28, 'cyber catalogue: 5 defenses, 5 pipeline layers, 28-request IDS corpus');
const idsFull = cyberSpec.computeIdsMetrics({ waf: true, canonical: true, param: true, rateLimit: true, hmac: true });
ok(idsFull.tp === 14 && idsFull.fp === 2 && idsFull.fn === 0 && idsFull.tn === 12, `full-defense IDS metrics are deterministic (TP ${idsFull.tp} / FP ${idsFull.fp} / FN ${idsFull.fn} / TN ${idsFull.tn})`);

// ── S5: cyber defense consequences ──
console.log('\n[12] cyber-defense game consequences (S5 wiring)');
const impactSrc = read('src/cyberImpact.js');
ok(/export function stepCyberThreat/.test(impactSrc) && /export function applyCyberBreach/.test(impactSrc) && /export function applyBenchBreach/.test(impactSrc) && /export function simulateAttack/.test(impactSrc), 'cyberImpact.js exposes hourly attacks, bench breaches and penalties');
const impactNoComments = impactSrc.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
ok(!/\bdocument\b|\bwindow\b|\blocalStorage\b/.test(impactNoComments), 'cyberImpact.js is Node-safe (no DOM / window / localStorage)');
ok(/import \{ stepCyberThreat \} from '\.\/cyberImpact\.js'/.test(read('src/simulation.js')) && /stepCyberThreat\(state, seed, events\)/.test(read('src/simulation.js')), 'simulation.js runs stepCyberThreat every minute (hourly roll inside)');
ok(/import \{ applyBenchBreach \} from '\.\/cyberImpact\.js'/.test(mainSrc) && /function applyBenchImpact/.test(mainSrc) && /applyBenchImpact\(res(?:, [^)]+)?\)/.test(mainSrc) && /applyBenchImpact\(summary, raw\)/.test(mainSrc), 'main.js punishes bench requests that reach the origin (send / burst / signed / tamper)');
ok(/threat: \{/.test(cyberCore) && /out\.threat\.blocked = clampInt/.test(cyberCore) && /CYBER_THREAT_LOG_MAX/.test(cyberCore), 'cyber.js defaults + hydrates state.cyber.threat');
ok(/data-b="impactLine"/.test(cyberUiSrc) && /data-b="breachChip"/.test(cyberUiSrc) && /cyberEffectText\(res\.effect\)/.test(cyberUiSrc), 'cyber UI shows the real-impact line, breach chip and effect line');
ok(/\[data-b="impactLine"\]|cyber\.impact\.line/.test(cyberUiSrc + cyberCss), 'cyber CSS/UI wires the impact line');
ok(/cyber\.impact\.line/.test(read('src/i18n.js')) && /cyber\.effect\.tamper/.test(read('src/i18n.js')) && /alert\.cyber_breach/.test(read('src/i18n.js')) && /export function cyberEffectText/.test(read('src/i18n.js')), 'i18n has impact, effect and alert copy (TH/EN)');
ok(/cyberBlocked: 0/.test(read('src/state.js')) && /cyberBreaches: 0/.test(read('src/state.js')), 'stats carry cyberBlocked / cyberBreaches / cyberLossKcal');

// ── S6: Incident Zero opening demo ──
console.log('\n[13] Incident Zero opening demo (S6 wiring)');
const izSrc = read('src/incidentZero.js');
const izSpec = await import('../src/incidentZero.js');
ok(/export function armIncidentZero/.test(izSrc) && /export function resolveIncidentZero/.test(izSrc) && /export function stepIncidentZero/.test(izSrc) && /export function skipIncidentZero/.test(izSrc) && /export function hydrateIncident/.test(izSrc), 'incidentZero.js exposes arm / resolve / step / skip / hydrate');
const izNoComments = izSrc.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
ok(!/\bdocument\b|\bwindow\b|\blocalStorage\b/.test(izNoComments), 'incidentZero.js is Node-safe (no DOM / window / localStorage)');
ok(izSpec.INCIDENT_ZERO_WAVES.length === 4 && izSpec.INCIDENT_ZERO_DURATION_MIN === 240 && izSpec.defaultIncidentState().status === 'idle', 'incident catalogue: 4 waves, 240-minute deadline, idle default');
ok(/hydrateIncident/.test(izSpec ? '' : izSrc) === false && /import \{ defaultIncidentState, hydrateIncident, armIncidentZero \} from '\.\/incidentZero\.js'/.test(read('src/state.js')) && /incident: defaultIncidentState\(\)/.test(read('src/state.js')) && /raw\.incident = hydrateIncident\(raw\.incident\)/.test(read('src/state.js')), 'state.js defaults + hydrates state.incident');
ok(/if \(opts\.incidentZero === true\) armIncidentZero\(state, seed, null\)/.test(read('src/state.js')), 'createInitialState arms Incident Zero only when opts.incidentZero is true');
ok(/stepIncidentZero\(state, seed, events\)/.test(read('src/simulation.js')) && /state\.incident && state\.incident\.status === 'active'/.test(read('src/cyberImpact.js')), 'simulation.js ticks the incident deadline and pauses random hourly attacks while it is live');
ok(/import \{ CYBER_ATTACKS, applyCyberBreach, simulateAttack \} from '\.\/cyberImpact\.js'/.test(izSrc) && /applyCyberBreach\(state, attack/.test(izSrc) && /simulateAttack\(def, wave\.attackId\)/.test(izSrc), 'incident waves reuse simulateAttack + applyCyberBreach (S5 penalties)');
ok(/function incidentIntercept|incidentIntercept\(\)/.test(mainSrc) && /incidentSkip\(\)/.test(mainSrc) && /case 'incident-intercept':/.test(mainSrc) && /case 'incident-skip':/.test(mainSrc), 'main.js dispatches the incident intercept / skip actions');
ok(/INCIDENT_ZERO_ON/.test(mainSrc) && /incidentZero: INCIDENT_ZERO_ON/.test(mainSrc) && /toast\.incident_zero_start/.test(mainSrc), 'new-game flow arms Incident Zero and announces it (?incident=0 bypasses it)');
ok(/data-b="incidentStrip"/.test(cyberUiSrc) && /data-action="incident-intercept"/.test(cyberUiSrc) && /data-action="incident-skip"/.test(cyberUiSrc) && /renderIncidentWaves\(/.test(cyberUiSrc) && /tickIncident\(/.test(cyberUiSrc), 'cyber UI renders the Incident Zero strip (wave chips, countdown, intercept / skip)');
ok(/\.incident-strip/.test(cyberCss) && /\.incident-wave/.test(cyberCss), 'styles/cyber.css styles the Incident Zero strip + wave chips');

// ── S7: Obsidian Depth visual layer (global futuristic graphics pass) ──
console.log('\n[14] Obsidian Depth visual layer (S7 graphics)');
const fxCss = read('styles/fx.css');
const sentinelS7 = read('src/ui/sentinel.js');
ok(/<link\s+rel="stylesheet"\s+href="\.\/styles\/fx\.css"\s*\/>/.test(read('index.html')), 'index.html links ./styles/fx.css (after cyber.css)');
ok(read('index.html').indexOf('styles/cyber.css') < read('index.html').indexOf('styles/fx.css'), 'fx.css loads after cyber.css so the depth layer overrides cleanly');
ok(/body::before/.test(fxCss) && /radial-gradient/.test(fxCss) && /repeating-linear-gradient/.test(fxCss), 'fx.css paints the ambient grid + glow backdrop behind the stage');
ok(/backdrop-filter: blur/.test(fxCss) && /#topbar::after/.test(fxCss) && /\.rail-btn\.is-active::before/.test(fxCss), 'fx.css gives top bar / rail / bottom bar translucent depth and a luminous active tab');
ok(/\.card:hover/.test(fxCss) && /box-shadow/.test(fxCss) && /#stage \.card::after/.test(fxCss) && /#stage \.war-view-cyber \.card::after/.test(fxCss), 'fx.css adds card depth, corner light and hover glow without touching cyber corners');
ok(/#boot::before/.test(fxCss) && /\.boot-spinner/.test(fxCss), 'fx.css upgrades the boot overlay with a grid backdrop and glowing spinner');
ok(/\.card-head::after/.test(fxCss) && /fx-sweep/.test(fxCss) && /prefers-reduced-motion/.test(fxCss) && /data-reduce-motion/.test(fxCss), 'cyber header light sweep respects reduced-motion (system + in-game setting)');
ok(!/url\(/.test(fxCss), 'fx.css uses no url() assets (pure gradients/shadows)');
ok(/deep-space backdrop/.test(sentinelS7) && /vanishing-point deck/.test(sentinelS7) && /hex data streams/.test(sentinelS7) && /tilted orbital arcs/.test(sentinelS7), 'sentinel.js draws perspective deck + hex data streams + tilted orbital arcs around the core');
ok(/T\.cyberViolet/.test(sentinelS7) && /setLineDash/.test(sentinelS7), 'sentinel depth layer uses theme tokens + dashed orbit motion');

ok(/'incident\.won':/.test(read('src/i18n.js')) && /'alert\.incident_zero_start':/.test(read('src/i18n.js')) && /'toast\.incident_zero_won':/.test(read('src/i18n.js')) && /'incident\.waveBreach':/.test(read('src/i18n.js')), 'i18n has Incident Zero copy (TH/EN)');

// ── S8: 3D depth layer for the CYBER DEFENSE view ──
console.log('\n[15] Cyber depth layer (S8 pseudo-3D)');
const depthSrc = read('src/ui/cyberDepth.js');
const depthUi = read('src/ui/cyber.js');
const depthSpec = await import('../src/ui/cyberDepth.js');
ok(/export function drawCyberDepth/.test(depthSrc) && /export function projectDepth/.test(depthSrc) && typeof depthSpec.drawCyberDepth === 'function' && typeof depthSpec.projectDepth === 'function', 'cyberDepth.js exports drawCyberDepth + projectDepth');
ok(depthSpec.DEPTH_GATES.length === 5 && depthSpec.DEPTH_GATES.map((g) => g.id).join(',') === 'rateLimit,canonical,waf,param,hmac', 'five depth gates follow the real pipeline order (rateLimit→canonical→waf→param→hmac)');
ok(!/WebGL|webgl|getContext\(['"]webgl/.test(depthSrc) && /getContext\('2d'\)/.test(depthSrc), 'depth layer is Canvas 2D only (no WebGL dependency)');
ok(/import \{ drawCyberDepth \} from '\.\/cyberDepth\.js'/.test(depthUi) && /data-b="cyberDepth"/.test(depthUi) && /class="cyber-depth"/.test(depthUi) && /drawCyberDepth\(refs\.depth/.test(depthUi), 'cyber.js mounts the depth canvas and draws it in frame()');
ok(/container\.onpointermove/.test(depthUi) && /container\.onpointerleave/.test(depthUi) && /pointer: depthPointer/.test(depthUi), 'pointer parallax is wired without touching state');
ok(/const defs = model\.defenses/.test(depthSrc) && /gate\.id/.test(depthSrc) && /incident/.test(depthSrc) && /pulse/.test(depthSrc), 'gates read the real defense toggles and real live-fire verdicts');
ok(/\.cyber-depth/.test(cyberCss) && /\.war-view-cyber \{[^}]*position: relative/s.test(cyberCss) && /isolation: isolate/.test(cyberCss) && /z-index: 1/.test(cyberCss), 'styles/cyber.css layers the depth canvas behind the cards');
ok(/model\.motion !== false/.test(depthSrc) && /motion: state\.settings\.reduceMotion !== true/.test(depthUi), 'depth animation respects the reduce-motion setting');
const prec8 = [...read('sw.js').match(/const\s+PRECACHE\s*=\s*\[([\s\S]*?)\];/)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
ok(prec8.includes('./src/ui/cyberDepth.js'), 'sw.js PRECACHE includes ./src/ui/cyberDepth.js');

// ── S9: Motion System ──
console.log('\n[16] Motion System (S9 value-bound animation + reduce-motion)');
const motionSrc = read('src/ui/motion.js');
const motionSpec = await import('../src/ui/motion.js');
ok(/export function animateNumber/.test(motionSrc) && /export function easeOutCubic/.test(motionSrc) && /export function reducedMotion/.test(motionSrc) && typeof motionSpec.animateNumber === 'function', 'motion.js exports animateNumber / easeOutCubic / reducedMotion');
ok(motionSpec.easeOutCubic(0) === 0 && Math.abs(motionSpec.easeOutCubic(1) - 1) < 1e-9 && motionSpec.easeOutCubic(0.5) > 0.5 && motionSpec.easeOutCubic(0.5) < 1, 'easeOutCubic is a proper ease-out in [0,1]');
ok(Math.abs(motionSpec.tweenValue(0, 100, 0)) < 1e-9 && Math.abs(motionSpec.tweenValue(0, 100, 1) - 100) < 1e-9 && motionSpec.tweenValue(0, 100, 0.5) > 50, 'tweenValue interpolates from → to (pure)');
ok(/dataset\.motionTarget/.test(motionSrc) && /dataset\.motionState/.test(motionSrc) && /dataset\.motionValue/.test(motionSrc), 'animateNumber exposes motion target/value/state for QA against real state');
ok(/dataset\.reduceMotion === 'on'/.test(motionSrc) && /prefers-reduced-motion: reduce/.test(motionSrc), 'reducedMotion() honours both the in-game setting and the OS preference');
ok(!/querySelector|getElementById|localStorage/.test(motionSrc), 'motion.js is a small helper (no DOM queries, no storage)');
const tokSrc = read('styles/tokens.css');
ok(/--m-fast:\s*120ms/.test(tokSrc) && /--m-base:\s*220ms/.test(tokSrc) && /--m-slow:\s*420ms/.test(tokSrc) && /--ease-out:\s*cubic-bezier/.test(tokSrc), 'tokens.css defines the shared motion tokens (--m-fast/base/slow + --ease-out)');
ok(/\.bar-fill \{[^}]*transition: width var\(--m-slow\) var\(--ease-out\)/.test(read('styles/components.css')), 'progress bars use the shared motion tokens');
const shellUi = read('src/ui/shell.js'), cmdUi = read('src/ui/command.js'), cyberUi9 = read('src/ui/cyber.js'), chartsUi = read('src/ui/charts.js');
ok(/animateNumber\(refs\.runway/.test(shellUi) && /animateNumber\(refs\.batt/.test(shellUi) && /animateNumber\(refs\.hp/.test(shellUi) && /animateNumber\(refs\.stress/.test(shellUi), 'top bar numbers tween toward real runway/battery/HP/stress');
ok(/animateNumber\(refs\.kpiRunwayVal/.test(cmdUi) && /animateNumber\(refs\.kpiBattVal/.test(cmdUi) && /animateNumber\(refs\.kpiFreezerVal/.test(cmdUi) && /animateNumber\(refs\.kpiContVal/.test(cmdUi), 'COMMAND KPI numbers tween toward real state values');
ok(/animateNumber\(refs\.postureScore/.test(cyberUi9) && /animateNumber\(refs\.hudScore/.test(cyberUi9), 'CYBER DEFENSE posture + HUD score tween toward the computed posture');
ok(/import \{ easeOutCubic, reducedMotion \} from '\.\/motion\.js'/.test(chartsUi) && /function revealFor\(canvas\)/.test(chartsUi) && /pw \* rev\.p/.test(chartsUi) && /scheduleReveal\(canvas/.test(chartsUi) && /drawRevealHead\(ctx/.test(chartsUi), 'charts.js draw-in reveal clips the series and schedules frames until done');
ok((chartsUi.match(/ctx\.rect\(padL, padT, pw \* rev\.p, ph\)/g) || []).length === 2 && (chartsUi.match(/if \(!rev\.done\) scheduleReveal/g) || []).length === 2, 'both 24h charts (COMMAND + ENERGY) share the reveal behavior');
const prec9 = [...read('sw.js').match(/const\s+PRECACHE\s*=\s*\[([\s\S]*?)\];/)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
ok(prec9.includes('./src/ui/motion.js'), 'sw.js PRECACHE includes ./src/ui/motion.js');

// ── S10: CAM-01 Layered World ──
console.log('\n[17] CAM-01 Layered World (S10 pseudo-3D multi-layer scene + 3 camera modes)');
const camSrc = read('src/ui/charts.js');
const camSpec = await import('../src/ui/charts.js');
ok(Array.isArray(camSpec.CAM_MODES) && camSpec.CAM_MODES.join(',') === 'AUTO,DAY,NV,THERMAL,PATROL', 'charts.js exports CAM_MODES (AUTO / DAY / NV / THERMAL / PATROL)');
ok(camSpec.nextCamMode('AUTO') === 'DAY' && camSpec.nextCamMode('DAY') === 'NV' && camSpec.nextCamMode('NV') === 'THERMAL' && camSpec.nextCamMode('THERMAL') === 'PATROL' && camSpec.nextCamMode('PATROL') === 'AUTO', 'nextCamMode cycles AUTO → DAY → NV → THERMAL → PATROL → AUTO');
ok(camSpec.effectiveCamMode('AUTO', true) === 'DAY' && camSpec.effectiveCamMode('AUTO', false) === 'NV' && camSpec.effectiveCamMode('THERMAL', true) === 'THERMAL' && camSpec.effectiveCamMode('NV', true) === 'NV' && camSpec.effectiveCamMode('PATROL', false) === 'PATROL', 'effectiveCamMode resolves AUTO by real daylight and keeps forced modes (including PATROL)');
const skyNoon = camSpec.camSky(720), skyMidnight = camSpec.camSky(0), skyDawn = camSpec.camSky(6 * 60 + 20);
ok(skyNoon.daylight === true && skyNoon.sunEl > 0.95 && skyMidnight.daylight === false && skyMidnight.sunEl === 0 && skyDawn.daylight === true && skyDawn.twilight > 0.5, 'camSky derives daylight / sun elevation / twilight from the real clock');
const camSceneSrc = existsSync(join(ROOT, 'src/ui/camScene.js')) ? read('src/ui/camScene.js') : '';
ok(/function paintCamStatic\(/.test(camSrc) && /function getCamStatic\(/.test(camSrc) && /CAM_CACHE = new WeakMap\(\)/.test(camSrc) && /ctx\.drawImage\(off, 0, 0, w, h\)/.test(camSrc) && /paintCamStatic\(c, w, h, P, sky, \{ effMode/.test(camSrc), 'static layers are cached offscreen and blitted per frame (CAM_CACHE)');
// P4G: every camera is based on the one 3D isometric homestead model (src/ui/camIso.js, with the farmhouse).
// The P3R perspective backdrop (src/ui/camScene.js) stays in the repo as legacy code but is no longer imported.
const camIsoSrc = existsSync(join(ROOT, 'src/ui/camIso.js')) ? read('src/ui/camIso.js') : '';
ok(/import \{ paintIsoHomestead, paintIsoLights, isoCover, ISO_PUDDLES \} from '\.\/camIso\.js';/.test(camSrc) && /paintIsoHomestead\(mc, w, h\)/.test(camSrc) && /const CAM_MASTER = new WeakMap\(\);/.test(camSrc) && /function paintIsoWet\(/.test(camSrc) && /camPuddles\(w, h\)/.test(camSrc) && /function drawHouse\(\)/.test(camIsoSrc) && /export function isoCover\(cw, ch\)/.test(camIsoSrc) && /if \(eff === 'NV'\)/.test(camSrc) && /else if \(eff === 'THERMAL'\)/.test(camSrc) && /paintIsoLights\(c, w, h, lights\)/.test(camSrc) && !/from '\.\/camScene\.js'/.test(camSrc) && /canvas\.dataset\.camScene = 'iso'/.test(camSrc), 'P4G charts.js: every camera paints the shared isometric homestead master (camIso.js, has the farmhouse) and grades it per mode / time of day / weather; camScene.js is no longer imported');
ok(/export function camRoadHalf\(w, horizon, span, y\)/.test(camSceneSrc) && /export function camPuddles\(w, horizon, span\)/.test(camSceneSrc) && /export function paintCamScene\(c, w, h, P, sky, opt\)/.test(camSceneSrc) && /const horizon = h \* 0\.52;/.test(camSceneSrc) && /three mountain ridges, aerial perspective|three ridges, aerial perspective|distant mountains/.test(camSceneSrc) && /dirt road converging at the vanishing point/.test(camSceneSrc) && /arched greenhouse|greenhouse/.test(camSceneSrc) && /water tank/.test(camSceneSrc) && /guard shed/.test(camSceneSrc) && /perimeter fence/.test(camSceneSrc) && /crop beds/.test(camSceneSrc) && !/^import\s/m.test(camSceneSrc) && !/(?<![.\w])\b(document|window|localStorage)\b/.test(camSceneSrc.replace(/\/\/[^\n]*/g, '')), 'P3R camScene.js layers exist: sky/mountains/depth fog, perspective road with ruts + puddles, crop beds, greenhouse, water tank, guard shed, receding fence (pure Canvas 2D, zero imports)');
ok(/moving shadows from the real sun position/.test(camSrc) && /light shafts/.test(camSrc) && /clouds \(density from real weather\)/.test(camSrc) && /rain streaks \+ storm lightning/.test(camSrc) && /driving fog band|drifting fog band/.test(camSrc), 'dynamic layers exist: sun shadows, light shafts, weather clouds, rain + lightning, drifting fog');
ok(/effectiveCamMode\(mode, sky\.daylight\)/.test(camSrc) && /effMode === 'NV'/.test(camSrc) && /effMode === 'THERMAL'/.test(camSrc) && /thermalBg/.test(camSrc), 'three camera palettes (DAY / NV / THERMAL) are wired to the real clock');
ok(/canvas\.dataset\.camMode = effMode/.test(camSrc) && /canvas\.dataset\.camPhase =/.test(camSrc) && /canvas\.dataset\.camWeather =/.test(camSrc) && /canvas\.dataset\.camCrisis =/.test(camSrc) && /canvas\.dataset\.camMsAvg/.test(camSrc), 'canvas exposes camMode / camPhase / camWeather / camCrisis / camMsAvg for QA');
ok(/const rm = reducedMotion\(\)/.test(camSrc) && /const t = rm \? 0\.6 : nowMs \/ 1000/.test(camSrc) && /const frameIdx = rm \? 0 :/.test(camSrc) && /canvas\.dataset\.camReduced = rm/.test(camSrc), 'reduce motion freezes time, weather frames and noise (static scene)');
const camTok = read('styles/tokens.css');
ok(['--cam-dawn-sky-top','--cam-dusk-sky-top','--cam-dark-sky-top','--cam-mtn-far','--cam-fog','--cam-cloud','--cam-sun','--cam-greenhouse','--cam-tank','--cam-shadow','--cam-shaft','--cam-thermal-bg','--cam-thermal-warm','--cam-thermal-hot'].every((v) => camTok.includes(v + ':')), 'tokens.css defines the S10 CAM-01 palette tokens (sky phases, mountains, buildings, thermal)');
ok(/paintCamStatic/.test(camSrc) && !/getContext\(['"](webgl|experimental-webgl)|WebGLRenderingContext/.test(camSrc.slice(camSrc.indexOf('S10: CAM-01'), camSrc.indexOf('drawCrisisOverlay'))), 'CAM-01 remains Canvas 2D only (no WebGL context or API)');
const warUi = read('src/ui/warRoom.js'), mainUi = read('src/main.js'), i18nUi = read('src/i18n.js');
ok(/data-action="cam-mode"/.test(warUi) && /cycleCamMode\(\)/.test(warUi) && /effectiveCamMode\(camMode, daylight\)/.test(warUi) && /drawCctv\(refs\.cctv, state, nowMs, getCanvasTheme\(\), camMode, opt\)/.test(warUi), 'warRoom.js has the cam-mode button, mode state, HUD mode text and passes the mode to drawCctv');
ok(/case 'cam-mode'/.test(mainUi) && /cycleCamMode\(\)/.test(mainUi), 'main.js handles the cam-mode action without touching game state or save');
ok(['auto','day','nv','thermal','patrol'].every((m) => i18nUi.includes('war.cctv.camMode.' + m)) && i18nUi.includes('war.cctv.modeThermal') && i18nUi.includes('war.cctv.subThermal') && i18nUi.includes('war.cctv.subPatrol'), 'i18n has TH/EN strings for all camera modes');

// ── P4C: multi-camera CCTV around the homestead ──
const camRegSrc = existsSync(join(ROOT, 'src/cameras.js')) ? read('src/cameras.js') : '';
ok(/export const CAMERAS = Object\.freeze\(\[/.test(camRegSrc) && (camRegSrc.match(/id: 'CAM-0\d'/g) || []).length === 8 && /export function cameraById\(/.test(camRegSrc) && /export function cameraBase\(/.test(camRegSrc) && /export function cameraWindow\(/.test(camRegSrc) && /export function applyCamBase\(/.test(camRegSrc) && !/^import\s/m.test(camRegSrc) && !/(?<![.\w])\b(document|window|localStorage)\b/.test(camRegSrc.replace(/\/\/[^\n]*/g, '')), 'P4C cameras.js: six perimeter cameras around the homestead (pure registry, zero imports, no DOM)');
ok(/P4G\/P4H/.test(camRegSrc) && /isometric homestead model/.test(camRegSrc) && (camRegSrc.match(/fx: 0\.\d+, fy: 0\.\d+, zoom: [\d.]+/g) || []).length === 8 && /CAM-02[^\n]*coop[^\n]*fx: 0\.2766, fy: 0\.6165/.test(camRegSrc) && /CAM-04[^\n]*zone: 'tank', fx: 0\.5625, fy: 0\.5228, zoom: 1\.75[^\n]*roof solar/.test(camRegSrc) && /CAM-05[^\n]*zone: 'beds', fx: 0\.4594, fy: 0\.8253, zoom: 2\.00 \}\),[^\n]*rice field/.test(camRegSrc) && /CAM-06[^\n]*zone: 'road', fx: 0\.5031, fy: 0\.8053, zoom: 1\.80 \}\),[^\n]*entry lane/.test(camRegSrc) && /CAM-08[^\n]*zone: 'gate', fx: 0\.5031, fy: 0\.9073, zoom: 1\.35 \}\),[^\n]*gate on the south face/.test(camRegSrc), 'P4G/P4H cameras.js: eight cameras on the 3-rai model — by the house (CAM-01/02/03/04/07), the rice field (CAM-05) and the entry lane / gate (CAM-06/08)');
// P4H: 3-rai eight-direction land, natural route walkers, roof-only solar
const camWalkSrc = existsSync(join(ROOT, 'src/ui/camWalk.js')) ? read('src/ui/camWalk.js') : '';
const p4hMod = await import('../src/ui/camIso.js');
const p4hArea = 2 * Math.SQRT2 * p4hMod.ISO_LAND.R ** 2 * p4hMod.ISO_LAND.mPerUnit ** 2;
ok(p4hMod.ISO_LAND.sides === 8 && p4hMod.ISO_LAND.rai === 3 && Math.abs(p4hArea - 4800) < 1 && /octScreen\(LAND\.R\)/.test(camIsoSrc) && /const pts = octScreen\(LAND\.roadR\);/.test(camIsoSrc) && /for \(let k = 0; k < 8; k\+\+\) \{[\s\S]{0,220}addFenceRun\(a\[0\]/.test(camIsoSrc), 'P4H camIso.js: the land is a regular 3-rai octagon (8 sides, 4,800 m² = 3 rai); lawn, fence and loop road follow its 8 faces');
ok(!/drawSolarArray|solarPanel\(/.test(camIsoSrc) && /roof-top solar array: 3 cols × 2 rows/.test(camIsoSrc), 'P4H camIso.js: solar panels are only on the farmhouse roof (ground array removed)');
ok(/const PADDIES = \[/.test(camIsoSrc) && /function drawPaddy\(p\)/.test(camIsoSrc) && /const LANE_DIRS = \[0, 90, 135, 180, 225, 270, 315\]/.test(camIsoSrc) && /const ENTRY_LANE = \[/.test(camIsoSrc), 'P4H camIso.js: 8-direction lanes from the house + two flooded rice paddies flanking the entry lane');
ok(/export const WALK_ROUTES = Object\.freeze/.test(camWalkSrc) && /export const CAM01_WORKER_ROUTE = Object\.freeze/.test(camWalkSrc) && /export function walkerAt\(pts, opt = \{\}\)/.test(camWalkSrc) && /const smooth = \(u\) =>/.test(camWalkSrc) && /import \{ WALK_ROUTES, CAM01_WORKER_ROUTE, walkerAt, isoOnCanvas \} from '\.\/camWalk\.js';/.test(camSrc) && (camSrc.slice(camSrc.indexOf('const CAM_WALKERS = {'), camSrc.indexOf('function paintCamWalkers(')).match(/route: '/g) || []).length >= 9 && /const sp = walkerAt\(pts, \{ t: rm \? 0 : tt, ph: wl\.ph, v: stridePx \* wl\.cad, pause: wl\.pause \}\);/.test(camSrc) && /canvas\.dataset\.camLand = '3rai-octagon-8dir'/.test(camSrc), 'P4H camWalk.js + charts.js: every walker and the CAM-01 worker follow a real route on the land with ease-in/out, a stand at each end and a foot locked to the distance walked');
ok(read('sw.js').includes('./src/ui/camWalk.js'), 'P4H sw.js precaches camWalk.js');
ok(/export function paintCamZone\(c, w, h, P, sky, opt\)/.test(camSceneSrc) && ['coop', 'greenhouse', 'tank', 'beds', 'road', 'yard', 'gate'].every((z) => camSceneSrc.includes("zone === '" + z + "'")), 'P4C camScene.js paints a distinct foreground for each auxiliary camera zone (coop / greenhouse / tank / beds / road)');
ok(/paintIsoHomestead\(mc, w, h\)/.test(camSrc) && /cameraById\(opt && opt\.cam/.test(camSrc) && /applyCamBase\(motion, camBase\)/.test(camSrc) && /canvas\.dataset\.camId = cam\.id/.test(camSrc) && camSrc.includes('|${cam.id}`;') && /cameraWindow\(cam\)/.test(camSrc) && /canvas \}\)/.test(camSrc), 'P4C/P4G charts.js: drawCctv paints the selected camera vantage (opt.cam → camId / camZone / base zoom), static cache keyed per camera');
ok(/data-b="camPicker"/.test(warUi) && /data-action="pick-camera"/.test(warUi) && /pickCamera\(id\)/.test(warUi) && /cam: camId/.test(warUi) && warUi.includes('camCur.id') && /cam\.zone\./.test(warUi), 'P4C warRoom.js: six-camera picker row, HUD clock + zone label follow the selected camera, frame passes opt.cam');
ok(/case 'pick-camera'/.test(mainUi) && /actions\.pickCamera\(el\.dataset\.cam\)/.test(mainUi) && /pickCamera\(id\) \{/.test(mainUi), 'P4C main.js handles the pick-camera action (view-only, never touches state or save)');
ok(['north', 'coop', 'greenhouse', 'tank', 'beds', 'road', 'yard', 'gate'].every((z) => i18nUi.includes("'cam.zone." + z + "'")) && i18nUi.includes("'war.cam.pick'"), 'P4C/P4D i18n has TH/EN names for all eight camera zones + picker label');
const cr4c = read('styles/crisis.css');
ok(/\.cam-picker \{/.test(cr4c) && /\.cam-pick-btn \{/.test(cr4c) && /\.cam-pick-btn\.is-active \{/.test(cr4c) && /\.cctv-hud\.bc \{/.test(cr4c), 'P4C CSS: camera picker row + active chip + centre zone readout styled in the HUD language');
const pkg4c = JSON.parse(read('package.json'));
ok(pkg4c.scripts['qa:cam-multi'] === 'node scripts/qa/run-cam-multi.mjs' && existsSync(join(ROOT, 'scripts/qa/run-cam-multi.mjs')) && existsSync(join(ROOT, 'tests/cameras.test.mjs')) && read('sw.js').includes('./src/cameras.js'), 'P4C QA wiring: npm run qa:cam-multi + tests/cameras.test.mjs exist and sw.js precaches src/cameras.js');
// P4D: ambient farm life per camera zone (animals + extra walkers)
const camLifeSrc = existsSync(join(ROOT, 'src/ui/camLife.js')) ? read('src/ui/camLife.js') : '';
ok(/export function paintCamLife\(/.test(camLifeSrc) && /function paintHen\(/.test(camLifeSrc) && /function paintDog\(/.test(camLifeSrc) && /function paintGoat\(/.test(camLifeSrc) && /function paintBird\(/.test(camLifeSrc) && /export const LIFE_ZONES = Object\.freeze\(Object\.keys\(LIFE\)\)/.test(camLifeSrc) && !/^import\s/m.test(camLifeSrc) && !/(?<![.\w])\b(document|window|localStorage)\b/.test(camLifeSrc.replace(/\/\/[^\n]*/g, '').replace(/\/\*[\s\S]*?\*\//g, '')), 'P4D camLife.js: ambient animal painters (hens/rooster, dog, goats, birds) for all eight zones (pure Canvas 2D, zero imports)');
ok(/import \{ paintCamLife \} from '\.\/camLife\.js';/.test(camSrc) && /paintCamLife\(ctx, w, h, horizon, span, P, T, t, \{ zone: cam\.zone, mode: effMode, reduced: rm, zoom: figZ \}\)/.test(camSrc) && /const CAM_WALKERS = \{/.test(camSrc) && /function paintCamWalkers\(/.test(camSrc) && /paintCamWalkers\(ctx, w, h, horizon, span, P, T, t, effMode, sky, lightsOn, rm, cam\.zone, figZ\)/.test(camSrc) && (camSrc.match(/style: '(worker|visitor|passerby)'/g) || []).length >= 9, 'P4D/P4F charts.js: paints zone animals + per-zone walkers (workers / visitors / passers-by) inside the camera view every frame');
// P4F: people in normal time are at most 12% of the visible frame and never scaled by the camera zoom
const p4fBlock = camSrc.slice(camSrc.indexOf('const CAM_WALKERS = {'), camSrc.indexOf('// P4E: real walking cadence'));
const p4fHf = [...p4fBlock.matchAll(/hf: ([\d.]+)/g)].map((m) => Number(m[1]));
const p4fPause = [...p4fBlock.matchAll(/pause: ([\d.]+)/g)].map((m) => Number(m[1]));
ok(p4fHf.length >= 9 && p4fHf.every((v) => v > 0.05 && v <= 0.12) && p4fPause.length === p4fHf.length && p4fPause.every((v) => v <= 0.5) && /const figZ = Math\.max\(0\.5, Number\(view\.zoom\) \|\| 1\);/.test(camSrc) && /const hh = Math\.max\(6, \(h \* wl\.hf\) \/ vz\);/.test(camSrc) && /const wh = Math\.max\(6, \(h \* 0\.115\) \/ figZ\);/.test(camSrc) && /const hgt = \(h \* 0\.18\) \/ z;/.test(camSrc) && /zoom: figZ \}\)/.test(camSrc) && /cam\.zone, figZ\)/.test(camSrc), 'P4F charts.js: walker / worker / animal / event heights divide by the camera zoom (visible frame share), every normal-time person <= 12% of the frame, turn pause <= 0.5 s');
ok(/const z = Math\.max\(0\.5, Number\(opt && opt\.zoom\) \|\| 1\);/.test(camLifeSrc) && /\(h \* sh\) \/ z/.test(camLifeSrc) && /stroller: \{[^}]*lift: 0\.07[^}]*gaitPitch: 0\.02/.test(read('src/ui/camActors.js')), 'P4F camLife/camActors: animals follow the visible frame too; stroller walk has higher lift, torso rock and elbow bend');
ok(JSON.parse(read('package.json')).scripts['qa:p4f'] === 'node scripts/qa/run-p4f.mjs' && existsSync(join(ROOT, 'scripts/qa/run-p4f.mjs')) && read('tests/cameras.test.mjs').includes("P4F people in normal time"), 'P4F QA wiring: npm run qa:p4f + scripts/qa/run-p4f.mjs + P4F tests exist');
ok(read('sw.js').includes('./src/ui/camLife.js') && read('src/ui/warRoom.js').includes('.slice(-2)'), 'P4D sw.js precaches camLife.js and the eight camera chips stay compact');
ok(JSON.parse(read('package.json')).scripts['qa:p4g'] === 'node scripts/qa/run-p4g.mjs' && existsSync(join(ROOT, 'scripts/qa/run-p4g.mjs')) && read('tests/cameras.test.mjs').includes('P4G one 3D homestead model'), 'P4G QA wiring: npm run qa:p4g + scripts/qa/run-p4g.mjs + P4G tests exist');
// P4I: the real painted 3D house (owner-approved raster assets/art/house.png) is drawn over the farmhouse footprint,
// with the procedural house kept as fallback; the file is precached and synced into the desktop app.
const p4iHouseBytes = existsSync(join(ROOT, 'assets/art/house.png')) ? statSync(join(ROOT, 'assets/art/house.png')).size : 0;
ok(p4iHouseBytes > 100000 && /export function setHouseSprite\(/.test(camIsoSrc) && /export function hasHouseSprite\(/.test(camIsoSrc) && /function drawHouseArt\(/.test(camIsoSrc) && /if \(houseArt\) \{ drawHouseArt\(\); return; \}/.test(camIsoSrc) && /ctx\.drawImage\(houseArt, cxp - wpx \/ 2, baseY - hpx, wpx, hpx\)/.test(camIsoSrc) && /houseArtImg\.onload = \(\) => \{ setHouseSprite\(houseArtImg\); houseArtVer \+= 1; \}/.test(camSrc) && /\.\/assets\/art\/house\.png/.test(camSrc) && /canvas\.dataset\.camHouse = hasHouseSprite\(\) \? 'art' : 'procedural'/.test(camSrc), 'P4I house art: the owner-approved painted 3D house (assets/art/house.png) is preloaded and drawn over the farmhouse footprint on every camera, procedural house stays as fallback, dataset.camHouse reports art/procedural');
ok(read('sw.js').includes('./assets/art/house.png') && /'assets\/art'/.test(read('desktop/scripts/sync-web.mjs')), 'P4I house art: sw.js precaches ./assets/art/house.png and desktop sync copies assets/art into desktop/web');
ok(JSON.parse(read('package.json')).scripts['qa:p4i'] === 'node scripts/qa/run-p4i.mjs' && existsSync(join(ROOT, 'scripts/qa/run-p4i.mjs')) && existsSync(join(ROOT, 'tests/houseArt.test.mjs')) && /export function setHouseSprite\(/.test(camIsoSrc) && /master\.hv !== houseArtVer/.test(camSrc) && /canvas\.dataset\.camHouse = hasHouseSprite\(\) \? 'art' : 'procedural'/.test(camSrc), 'P4I QA wiring: npm run qa:p4i + scripts/qa/run-p4i.mjs + tests/houseArt.test.mjs exist (sprite preload bumps master cache, dataset.camHouse reports art/procedural)');

// ── S11: Data-viz Depth ──
console.log('\n[18] Data-viz Depth (S11 glow charts, markers, crosshair, power flow, arc gauges)');
const dvSrc = read('src/ui/dataviz.js');
const dv = await import('../src/ui/dataviz.js');
const dvCharts = read('src/ui/charts.js');
const dvEnergy = read('src/ui/energy.js');
const dvCommand = read('src/ui/command.js');
const dvLife = read('src/ui/lifeOps.js');
const dvCss = read('styles/components.css');
const dvFx = read('styles/fx.css');
ok(['glowStroke','chartMarkers','chartHeadNorm','placeChartPulse','bindChartHover','setChartHover','flowEdges','drawPowerFlow','drawArcGauge','arcGaugeModel','arcGaugeSvg'].every((k) => typeof dv[k] === 'function') && typeof dv.ARC_SPECS === 'object' && typeof dv.FLOW_VIEW === 'object', 'dataviz.js exports the S11 helpers (glow, markers, hover, flow, arc)');
const dvMk = dv.chartMarkers({
  crisis: { log: [{ startedClock: 520 }, { startedClock: 480, resolvedClock: 500 }], active: { startedClock: 560 } },
  alerts: [
    { event_key: 'INVERTER_BLACKOUT', created_at: 540 },
    { event_key: 'LOW_FOOD', created_at: 530 },
    { titleKey: 'alert.blackout', created_at: 540 },
  ],
});
ok(dvMk.length === 4 && dvMk.every((m, i) => i === 0 || m.t >= dvMk[i - 1].t) && dvMk.filter((m) => m.kind === 'crisis').length === 3 && dvMk.filter((m) => m.kind === 'blackout').length === 1, 'chartMarkers() derives sorted, de-duplicated crisis + blackout markers from crisis.log / crisis.active / INVERTER_BLACKOUT alerts');
ok(dv.chartMarkers({}).length === 0 && dv.chartMarkers({ crisis: { log: [] }, alerts: [] }).length === 0, 'chartMarkers() is empty/safe for states without events');
const dvA1 = dv.arcGaugeModel(45, dv.ARC_SPECS.runway), dvA2 = dv.arcGaugeModel(-5, dv.ARC_SPECS.soc), dvA3 = dv.arcGaugeModel(250, dv.ARC_SPECS.stress);
ok(dv.ARC_SPECS.runway.max === 90 && dv.ARC_SPECS.runway.mark === 7 && dv.ARC_SPECS.soc.max === 100 && dv.ARC_SPECS.soc.mark === 10 && dv.ARC_SPECS.stress.max === 100, 'ARC_SPECS: RUNWAY 0–90 days (7d mark), SOC 0–100% (10% mark), STRESS 0–100');
ok(Math.abs(dvA1.pct - 50) < 1e-9 && Math.abs(dvA1.markPct - (7 / 90) * 100) < 1e-9 && dvA2.clamped === 0 && dvA2.pct === 0 && Math.abs(dvA2.markPct - 10) < 1e-9 && dvA3.clamped === 100 && dvA3.pct === 100, 'arcGaugeModel clamps real values into the spec and computes mark percentages');
const dvFake = (over = {}) => ({
  energy: {
    solarW: 1200, mpptW: 1164, netW: over.netW ?? 800,
    inverter: { blackout: false, loadW: 364, ...(over.inverter || {}) },
    relays: {
      FREEZER: { effectiveOn: true, drawW: 120 },
      WATER_PUMP: { effectiveOn: false, drawW: 0 },
      AI_NODE: { effectiveOn: true, drawW: 280 },
      CAMERAS: { effectiveOn: false, drawW: 0 },
      LIGHTS: { effectiveOn: false, drawW: 0 },
      ...(over.relays || {}),
    },
  },
});
const dvFe = dv.flowEdges(dvFake());
const dvFeId = Object.fromEntries(dvFe.map((e) => [e.id, e]));
ok(dvFe.length === 10 && dvFeId['solar-mppt'].active && dvFeId['mppt-batt'].active && dvFeId['batt-inv'].active && dvFeId['batt-inv'].dir === -1 && dvFeId['inv-bus'].active && dvFeId['relay-FREEZER'].active && dvFeId['relay-AI_NODE'].active && !dvFeId['relay-WATER_PUMP'].active, 'flowEdges() follows the real schematic: solar → MPPT → battery → inverter → bus → relay stubs');
const dvFeMore = dv.flowEdges(dvFake({
  netW: -400, inverter: { loadW: 1200 },
  relays: {
    FREEZER: { effectiveOn: true, drawW: 120 },
    WATER_PUMP: { effectiveOn: true, drawW: 900 },
    AI_NODE: { effectiveOn: true, drawW: 140 },
  },
}));
const dvFeMoreId = Object.fromEntries(dvFeMore.map((e) => [e.id, e]));
ok(dvFeMoreId['batt-inv'].dir === 1 && dvFeMoreId['batt-inv'].colorKey === 'discharge' && dvFeMoreId['mppt-batt'].active === false && dvFeMoreId['relay-WATER_PUMP'].speed > dvFeId['relay-FREEZER'].speed && dvFeMoreId['relay-WATER_PUMP'].count > dvFeId['relay-FREEZER'].count, 'flow direction / speed / particle count are derived from real netW + relay drawW (discharge vs charge)');
const dvFeOff = dv.flowEdges(dvFake({
  inverter: { blackout: true, loadW: 0 },
  relays: { FREEZER: { effectiveOn: false, drawW: 0 }, AI_NODE: { effectiveOn: false, drawW: 0 } },
}));
ok(dvFeOff.every((e) => !e.active && e.count === 0), 'real inverter blackout stops every power-flow particle');
ok(dv.FLOW_VIEW.w === 1280 && dv.FLOW_VIEW.h === 236 && JSON.stringify(dv.flowProject({ svgW: 1280, svgH: 236, offX: 0, offY: 0 }, 788, 32).map(Math.round)) === '[788,32]' && JSON.stringify(dv.flowProject({ svgW: 2560, svgH: 472, offX: 0, offY: 0 }, 788, 32).map(Math.round)) === '[1576,64]', 'flowProject() maps the 1280×236 SVG viewBox (xMidYMid meet) onto the overlay canvas');
ok(/shadowBlur/.test(dvSrc) && /createRadialGradient/.test(dvSrc) && /withAlpha\(/.test(dvSrc) && /export function glowStroke\(ctx, buildPath, color/.test(dvSrc), 'glowStroke() paints a soft glow under a crisp core, particles use radial gradients, colours come from the theme');
ok(/from '\.\/dataviz\.js'/.test(dvCharts) && /export function drawPowerChart\(canvas, history, state\)/.test(dvCharts) && /export function drawSocLoadChart\(canvas, history, state\)/.test(dvCharts), 'charts.js imports the dataviz helpers and takes real state in both 24h charts');
ok((dvCharts.match(/glowStroke\(ctx,/g) || []).length >= 5 && /drawChartMarkers\(ctx, markers/.test(dvCharts) && /dataset\.markerKinds/.test(dvCharts) && /drawCrosshair\(ctx/.test(dvCharts) && /placeChartPulse\(canvas/.test(dvCharts) && /dataset\.hoverActive/.test(dvSrc) && /dataset\.hoverSolarW/.test(dvSrc) && /dataset\.hoverLoadW/.test(dvSrc) && /dataset\.hoverSoc/.test(dvSrc), 'both charts glow the series, draw real crisis/blackout markers, a hover crosshair on the real sample and a head pulse ring');
ok(/class="flow-canvas"/.test(dvEnergy) && /drawPowerFlow\(cv, state, geom, nowMs, getCanvasTheme\(\)\)/.test(dvEnergy) && /return \{ update, submitRule, previewRuleForm, frame \}/.test(dvEnergy) && /drawPowerChart\(refs\.powerChart, E\.history \|\| \[\], state\)/.test(dvEnergy), 'ENERGY overlays a flow canvas on the existing SVG schematic and animates it from frame() with real state');
ok(/dataset\.flowEdges/.test(dvSrc) && /dataset\.flowMode/.test(dvSrc) && /dataset\.flowParticles/.test(dvSrc) && /dataset\.flowReduced/.test(dvSrc) && /dataset\.flowWatts/.test(dvSrc), 'flow canvas exposes flowMode / flowEdges / flowWatts / flowParticles / flowReduced for QA');
ok(/kpi-arc/.test(dvCommand) && /data-b="kpiRunwayArc"/.test(dvCommand) && /data-b="kpiBattArc"/.test(dvCommand) && /drawArcGauge\(refs\.kpiRunwayArc, runway, \{ \.\.\.ARC_SPECS\.runway/.test(dvCommand) && /drawArcGauge\(refs\.kpiBattArc, B\.soc, \{ \.\.\.ARC_SPECS\.soc/.test(dvCommand) && /drawSocLoadChart\(refs\.socChart, E\.history \|\| \[\], state\)/.test(dvCommand), 'COMMAND binds RUNWAY + SOC arc gauges to real state and passes state to the SOC/load chart');
ok(/life-arc/.test(dvLife) && /data-b="stressArc"/.test(dvLife) && /drawArcGauge\(refs\.stressArc, o\.stress, \{ \.\.\.ARC_SPECS\.stress/.test(dvLife) && /dataset\.arcValue/.test(dvSrc) && /dataset\.arcPct/.test(dvSrc) && /dataset\.arcTone/.test(dvSrc), 'LIFE binds the STRESS arc gauge to real operator stress; arcs expose arcValue / arcTone / arcPct');
ok(/--chart-marker-crisis:/.test(tokSrc) && /--chart-marker-blackout:/.test(tokSrc) && /\.chart-wrap \.chart-pulse \{/.test(dvCss) && /@keyframes chart-pulse/.test(dvCss) && /\.chart-wrap \.chart-tip \{/.test(dvCss) && /\.schematic-wrap \.flow-canvas \{/.test(dvCss) && /\.kpi-arc \{/.test(dvCss) && /\.life-arc \{/.test(dvCss) && /\.arc-gauge \.arc-val \{/.test(dvCss), 'CSS defines the pulse ring, hover tooltip, flow overlay and arc gauges; marker colours come from tokens');
ok(/prefers-reduced-motion: reduce\) \{[\s\S]*?\.chart-wrap \.chart-pulse \{ animation: none/.test(dvFx) && /html\[data-reduce-motion='on'\] \.chart-wrap \.chart-pulse \{ animation: none/.test(dvFx) && (dvFx.match(/\.chart-wrap \.chart-pulse \{ animation: none/g) || []).length >= 2, 'reduce motion (OS + in-game) stops the chart pulse ring animation');
const dvCssS11 = dvCss.slice(dvCss.indexOf('S11 Data-viz Depth'));
ok(!/getContext\(['"]webgl|WebGLRenderingContext/.test(dvSrc) && !/url\(/.test(dvCssS11) && /reducedMotion\(\)/.test(dvSrc) && /if \(rm\) \{/.test(dvSrc), 'S11 uses only SVG / Canvas 2D / DOM / CSS (no WebGL, no raster url() assets) and honours reducedMotion()');
const prec11 = [...read('sw.js').match(/const\s+PRECACHE\s*=\s*\[([\s\S]*?)\];/)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
ok(prec11.includes('./src/ui/dataviz.js'), 'sw.js PRECACHE includes ./src/ui/dataviz.js');
const pkg11 = JSON.parse(read('package.json'));
ok(pkg11.scripts && pkg11.scripts['qa:dataviz'] === 'node scripts/qa/run-dataviz.mjs' && existsSync(join(ROOT, 'scripts/qa/run-dataviz.mjs')), 'package.json qa:dataviz runs scripts/qa/run-dataviz.mjs');

// ── S12: Holographic Command visual overhaul ──
console.log('\n[19] Holographic Command visual overhaul (S12 theme + glass HUD + holo QA)');
const holoCss = read('styles/holo.css');
const html12 = read('index.html');
ok(/<link\s+rel="stylesheet"\s+href="\.\/styles\/holo\.css"\s*\/>/.test(html12), 'index.html links ./styles/holo.css');
ok(html12.indexOf('styles/fx.css') < html12.indexOf('styles/holo.css'), 'holo.css loads after fx.css so the overhaul paints over the depth layer');
const holoNoComments = holoCss.replace(/\/\*[\s\S]*?\*\//g, '');
ok(!/url\(/.test(holoNoComments) && !/https?:\/\//.test(holoNoComments) && !/<img|\.(png|jpe?g|gif|webp|avif)\b/i.test(holoNoComments), 'holo.css is pure CSS gradients/shadows/masks (no url(), no remote URLs, no raster references)');
ok(/body::before/.test(holoCss) && /radial-gradient/.test(holoCss) && /repeating-linear-gradient/.test(holoCss) && /perspective\(/.test(holoCss) && /holo-grid-pulse/.test(holoCss), 'holo.css paints the deep-space aurora backdrop + perspective deck grid');
ok(/#topbar\s*\{[\s\S]*?backdrop-filter: blur/.test(holoCss) && /#rail\s*\{[\s\S]*?backdrop-filter: blur/.test(holoCss) && /#bottombar\s*\{[\s\S]*?backdrop-filter: blur/.test(holoCss), 'holo.css turns top bar, rail and bottom strip into frosted glass command decks');
ok(/\.rail-btn\[data-tab='energy'\]/.test(holoCss) && /\.rail-btn\[data-tab='ai'\]/.test(holoCss) && /\.rail-btn\.is-active\s*\{/.test(holoCss) && /\.rail-btn\.is-active::before\s*\{/.test(holoCss), 'holo.css gives every rail tab its own neon accent + luminous active indicator');
ok(/#stage \.card\s*\{[\s\S]*?border-box/.test(holoCss) && /#stage \.card::before/.test(holoCss) && /#stage \.card::after/.test(holoCss) && /\.card-title::before/.test(holoCss), 'holo.css paints glass HUD cards with gradient borders, corner brackets and ticked titles');
ok(/\.kpi\s*\{[\s\S]*?--kpi-accent/.test(holoCss) && /\.kpi::before/.test(holoCss) && /\.kpi\.is-emerald/.test(holoCss) && /\.kpi\.is-cyan/.test(holoCss) && /\.kpi\.is-amber/.test(holoCss) && /\.kpi\.is-crimson/.test(holoCss), 'holo.css upgrades KPI tiles to tone-tinted glowing hero readouts');
ok(/#stage \.war-view-cyber \.card\s*\{/.test(holoCss) && /#stage \.war-view-cyber \.card::before/.test(holoCss) && /#stage \.war-view-cyber \.card::after/.test(holoCss) && /border-radius: 0/.test(holoCss), 'holo.css preserves CYBER DEFENSE angular HUD cards after the generic glass rules');
ok(/#boot::before/.test(holoCss) && /#boot::after/.test(holoCss) && /holo-scan/.test(holoCss) && /prefers-reduced-motion: reduce/.test(holoCss) && /data-reduce-motion='on'/.test(holoCss), 'holo.css animates the boot overlay (grid + sweep) and disables new motion for OS + in-game reduce-motion');
ok(/--cyan:\s*#22d3ee/.test(tokSrc) && /--emerald:\s*#19e3a0/.test(tokSrc) && /--amber:\s*#ffb020/.test(tokSrc) && /--crimson:\s*#ff4d6d/.test(tokSrc) && /--radius:\s*10px/.test(tokSrc) && /--glow-cyan:/.test(tokSrc), 'tokens.css carries the Holographic Command neon palette, 10px radius and glow tokens');
ok(/--chart-solar:\s*#ffb020/.test(tokSrc) && /--chart-load:\s*#22d3ee/.test(tokSrc) && /--cam-mtn-far:/.test(tokSrc) && /--cam-thermal-hot:/.test(tokSrc), 'Canvas Theme Bridge chart + CAM tokens are refreshed for the new palette');
const prec12 = [...read('sw.js').match(/const\s+PRECACHE\s*=\s*\[([\s\S]*?)\];/)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
ok(prec12.includes('./styles/holo.css'), 'sw.js PRECACHE includes ./styles/holo.css');
const pkg12 = JSON.parse(read('package.json'));
ok(pkg12.scripts && pkg12.scripts['qa:holo'] === 'node scripts/qa/run-holo.mjs' && existsSync(join(ROOT, 'scripts/qa/run-holo.mjs')), 'package.json qa:holo runs scripts/qa/run-holo.mjs');

// ── S13: Cinematic Boot + Title Screen ──
console.log('\n[20] Cinematic Boot + Title Screen (S13 boot sequence + title gate)');
const introSpec = await import('../src/ui/bootIntro.js');
const titleSpec = await import('../src/ui/title.js');
const titleCss = read('styles/title.css');
const html13 = read('index.html');
ok(typeof introSpec.playBootIntro === 'function' && typeof introSpec.planBootSteps === 'function' && typeof introSpec.bootIntroSteps === 'function' && typeof introSpec.armBootSkip === 'function', 'bootIntro.js exposes playBootIntro / planBootSteps / bootIntroSteps / armBootSkip');
const introPlan = introSpec.planBootSteps(5, 1650);
ok(introPlan.length === 5 && introPlan[0] === 140 && introPlan[4] === 1490 && introPlan.every((x, i) => i === 0 || x > introPlan[i - 1]), 'planBootSteps schedules 5 lines monotonically across the 1.65 s cinematic (leadIn 140 → tail 1490)');
ok(introSpec.BOOT_INTRO_MS <= 2400, `cinematic is capped at ${introSpec.BOOT_INTRO_MS} ms (< 2.5 s boot budget)`);
ok(typeof titleSpec.showTitle === 'function' && typeof titleSpec.hideTitle === 'function' && typeof titleSpec.titleVisible === 'function' && typeof titleSpec.titleGateFresh === 'function' && typeof titleSpec.renderTitle === 'function' && typeof titleSpec.syncTitle === 'function' && typeof titleSpec.toggleTitleSettings === 'function', 'title.js exposes show / hide / visible / gateFresh / render / sync / settings-toggle');
ok(/skipped/.test(read('src/ui/bootIntro.js')) && /end = totalMs \+ 140/.test(read('src/ui/bootIntro.js')), 'boot intro is skippable (pointer + key listeners) and hard-capped so it can never hang boot');
ok(/<link\s+rel="stylesheet"\s+href="\.\/styles\/title\.css"\s*\/>/.test(html13), 'index.html links ./styles/title.css');
ok(html13.indexOf('styles/holo.css') < html13.indexOf('styles/title.css'), 'title.css loads after holo.css so S13 styles paint over S12');
ok(/id="boot"/.test(html13) && /class="boot-emblem"/.test(html13) && /class="boot-log"/.test(html13) && /class="boot-bar"/.test(html13) && /class="boot-skip"/.test(html13) && /class="boot-spinner"/.test(html13) && /class="boot-title"/.test(html13) && /class="boot-sub"/.test(html13), 'index.html keeps the S12 boot anatomy and adds the cinematic emblem / log / bar / skip children');
ok(/id="title"/.test(html13) && /data-action="title-start"/.test(html13) && /data-action="title-continue"/.test(html13) && /data-action="title-settings"/.test(html13) && /class="title-art"/.test(html13) && /class="title-silhouette"/.test(html13) && /class="title-arrays"/.test(html13), 'index.html hosts the title gate with NEW GAME / CONTINUE / SETTINGS and the compound silhouette art');
ok(/data-action="set-lang"/.test(html13) && /data-action="toggle-mute"/.test(html13) && /data-action="toggle-reduce-motion"/.test(html13), 'title settings panel reuses the real language / audio / reduce-motion actions');
const titleNoComments = titleCss.replace(/\/\*[\s\S]*?\*\//g, '');
ok(!/url\(/.test(titleNoComments) && !/https?:\/\//.test(titleNoComments) && !/<img|\.(png|jpe?g|gif|webp|avif)\b/i.test(titleNoComments), 'title.css is pure gradients/shadows/SVG strokes (no url(), no remote URLs, no raster references)');
ok(/z-index:\s*150/.test(titleCss) && /#title \{/.test(titleCss), 'title.css layers the gate at z-index 150 (above the shell + crisis overlay, below modals 220 / toasts 300 / boot 500)');
ok(/prefers-reduced-motion: reduce/.test(titleCss) && /data-reduce-motion='on'/.test(titleCss), 'title.css kills every new animation for OS + in-game reduce motion');
const main13 = read('src/main.js');
ok(/playBootIntro\(\{/.test(main13) && /bootIntroSteps\(\)/.test(main13) && /reduceMotion: !!\(state\.settings && state\.settings\.reduceMotion\)/.test(main13), 'main.js runs the cinematic intro and passes the real reduce-motion setting');
ok(/TITLE_PARAM/.test(main13) && /TITLE_PARAM === '1'/.test(main13) && /TITLE_PARAM !== '0' && freshRun && INCIDENT_ZERO_ON/.test(main13), 'main.js opens the title gate on fresh runs with ?title=1 / ?title=0 overrides');
ok(/announceIncidentZero/.test(main13) && /incidentToastShown/.test(main13), 'main.js defers the Incident Zero toast until the player leaves the title gate');
ok(/const modalPaused = !!\(shell && shell\.isModalOpen\(\)\) \|\| titleVisible\(\)/.test(main13), 'the simulation pauses while the title gate is open');
ok(/case 'title-start':/.test(main13) && /case 'title-continue':/.test(main13) && /case 'title-settings':/.test(main13) && /case 'open-title':/.test(main13), 'main.js dispatches the title gate actions');
ok(/titleGateFresh\(\)/.test(main13) && /actions\.newGame\(\); \/\/ confirm modal stacks above the title gate/.test(main13), 'NEW GAME on a staged fresh run enters directly; a real run goes through the erase-confirm modal');
ok(/if \(titleVisible\(\)\) \{/.test(main13) && /actions\.titleContinue\(\)/.test(main13), 'the keyboard layer swallows gameplay shortcuts behind the gate and lets Esc resume');
ok(/if \(titleVisible\(\)\) syncTitle\(state\)/.test(main13) && /renderTitle\(\)/.test(read('src/main.js')), 'title labels re-render on language switch and settings sync from live state');
ok(/data-action="open-title"/.test(read('src/ui/shell.js')) && /home: '<path/.test(read('src/ui/dom.js')), 'the topbar has a title-screen button backed by the home icon');
ok(/'boot\.log\.seed':/.test(read('src/i18n.js')) && /'boot\.skip':/.test(read('src/i18n.js')) && /'title\.btn\.new':/.test(read('src/i18n.js')) && /'title\.btn\.continue':/.test(read('src/i18n.js')) && /'title\.btn\.settings':/.test(read('src/i18n.js')) && /'title\.settings\.motion':/.test(read('src/i18n.js')) && /'top\.title':/.test(read('src/i18n.js')), 'i18n carries the boot-log / skip / title-gate copy (TH/EN)');
ok(/case 'boot':/.test(read('src/audio.js')), "audio.js synthesizes the short 'boot' chime (no audio files)");
const iz13 = read('scripts/qa/run-incident-zero.mjs');
ok(/title-start/.test(iz13) && /title dismissed/.test(iz13), 'run-incident-zero.mjs presses NEW GAME through the title gate like a real player');
const prec13 = [...read('sw.js').match(/const\s+PRECACHE\s*=\s*\[([\s\S]*?)\];/)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
ok(prec13.includes('./styles/title.css') && prec13.includes('./src/ui/bootIntro.js') && prec13.includes('./src/ui/title.js'), 'sw.js PRECACHE includes title.css + bootIntro.js + title.js');
const pkg13 = JSON.parse(read('package.json'));
ok(pkg13.scripts && pkg13.scripts['qa:title'] === 'node scripts/qa/run-title.mjs' && existsSync(join(ROOT, 'scripts/qa/run-title.mjs')), 'package.json qa:title runs scripts/qa/run-title.mjs');

// ── S13b: Tutorial + Difficulty ──
console.log('\n[22] Basic Tutorial 2.0 + Difficulty (auto-start, spotlight, paused clock, step-by-step reveal)');
const diffSpec = await import('../src/difficulty.js');
const tutSpec = await import('../src/tutorial.js');
const tutUiSrc = read('src/ui/tutorial.js');
const main14 = read('src/main.js');
const html14 = read('index.html');
const title14 = read('src/ui/title.js');
const cssT14 = read('styles/title.css');
const cssTut14 = read('styles/tutorial.css');
const i18n14 = read('src/i18n.js');
ok(JSON.stringify(diffSpec.DIFFICULTY_IDS) === '["easy","normal","hard","extreme"]' && diffSpec.normalizeDifficulty('bogus') === 'normal' && diffSpec.normalizeDifficulty('extreme') === 'extreme', 'difficulty.js exposes 4 tiers (easy / normal / hard / extreme) and falls back to normal');
const dmN14 = diffSpec.difficultyMods('normal');
ok(dmN14.burn === 1 && dmN14.startFood === 1 && dmN14.startSoc === 58 && dmN14.spoilage === 1 && dmN14.crisis === 1 && dmN14.stress === 1, 'normal is the identity tier (every multiplier = 1, start SOC 58) so legacy numbers never move');
const dmE14 = diffSpec.difficultyMods('easy'), dmH14 = diffSpec.difficultyMods('hard'), dmX14 = diffSpec.difficultyMods('extreme');
ok(dmE14.startFood > 1 && dmE14.burn < 1 && dmE14.crisis < 1 && dmX14.startFood < 1 && dmX14.burn > 1 && dmX14.crisis > 1 && dmX14.spoilage > dmH14.spoilage && dmH14.spoilage > dmN14.spoilage && dmN14.spoilage > dmE14.spoilage, 'easy is gentler and hard/extreme are harsher across food, burn, spoilage and crisis chance');
const st14 = await import('../src/state.js');
const seed14 = JSON.parse(read('data/seed/sovereign-origin.seed.json'));
const sN14 = st14.createInitialState(seed14);
const sB14 = st14.createInitialState(seed14, { tutorialMode: 'basic' });
const sX14 = st14.createInitialState(seed14, { difficulty: 'extreme', tutorialMode: 'basic' });
ok(sN14.difficulty === 'normal' && sN14.food.kcalDry === 66000 && sN14.food.kcalFresh === 26400 && sN14.food.dailyBurnKcal === 2200 && sN14.energy.battery.soc === 58 && sN14.tutorial.active === false && sN14.tutorial.done === true, 'createInitialState defaults to normal + no tutorial and keeps the original starting numbers');
ok(sX14.difficulty === 'extreme' && sX14.food.kcalDry === 39600 && sX14.food.dailyBurnKcal === 2860 && sX14.energy.battery.soc === 42 && sX14.tutorial.mode === 'basic' && sX14.tutorial.active === true && sX14.tutorial.step === 0, 'createInitialState applies the chosen difficulty (start food / burn / SOC) and opens the basic tutorial');
const legacy14 = JSON.parse(JSON.stringify(sN14));
legacy14.difficulty = 'wat';
legacy14.tutorial = { active: true, mode: 'nope', step: 99 };
const hydrated14 = st14.hydrateState(legacy14, seed14);
ok(hydrated14.difficulty === 'normal' && hydrated14.tutorial.mode === 'off' && hydrated14.tutorial.active === false && hydrated14.tutorial.done === true, 'hydrateState repairs unknown difficulty/tutorial (legacy saves stay normal, never replay the tutorial)');
ok(/difficultyMods\(state\.difficulty\)\.spoilage/.test(read('src/simulation.js')) && /difficultyMods\(state\.difficulty\)\.stress/.test(read('src/simulation.js')) && /difficultyMods\(state\.difficulty\)\.crisis/.test(read('src/events.js')), 'simulation.js / events.js read the difficulty multipliers for spoilage, awake stress and crisis chance');
ok(JSON.stringify(tutSpec.TUTORIAL_MODES) === '["basic","off"]' && tutSpec.tutorialStepsFor('basic').length === 4 && tutSpec.tutorialStepsFor('off').length === 0 && tutSpec.normalizeTutorialMode('full') === 'basic' && tutSpec.normalizeTutorialMode('quick') === 'basic', 'tutorial.js defines one basic 4-step track + off (legacy full/quick normalize to basic)');
ok(typeof tutSpec.startTutorial === 'function' && typeof tutSpec.advanceTutorial === 'function' && typeof tutSpec.endTutorial === 'function' && typeof tutSpec.tutorialStepDone === 'function' && typeof tutSpec.currentTutorialStep === 'function' && typeof tutSpec.hydrateTutorial === 'function' && typeof tutSpec.isTutorialTabLocked === 'function' && typeof tutSpec.tutorialAllowedTabs === 'function' && typeof tutSpec.tutorialTargetSelector === 'function', 'tutorial.js exports the pure start / advance / end / done / hydrate / lock / target model');
ok(tutSpec.currentTutorialStep(sB14).id === 'survive' && tutSpec.isTutorialTabLocked(sB14, 'energy') === true && tutSpec.isTutorialTabLocked(sB14, 'command') === false && JSON.stringify([...tutSpec.tutorialAllowedTabs(sB14)]) === '["command"]', 'step 1 unlocks only COMMAND; later rail tabs are locked');
tutSpec.advanceTutorial(sB14);
const stepEnergy14 = tutSpec.currentTutorialStep(sB14);
ok(stepEnergy14.id === 'energy' && tutSpec.tutorialStepDone(stepEnergy14, sB14, 'command') === false && tutSpec.tutorialStepDone(stepEnergy14, sB14, 'energy') === false && tutSpec.isTutorialTabLocked(sB14, 'energy') === false && tutSpec.isTutorialTabLocked(sB14, 'farm') === true, 'step 2 unlocks ENERGY and completes only after a real relay toggle');
sB14.stats.relayToggles += 1;
ok(tutSpec.tutorialStepDone(stepEnergy14, sB14, 'command') === false && tutSpec.tutorialStepDone(stepEnergy14, sB14, 'energy') === true, 'energy step needs both the ENERGY tab and a real relay toggle');
tutSpec.advanceTutorial(sB14);
const stepFarm14 = tutSpec.currentTutorialStep(sB14);
ok(stepFarm14.id === 'farm' && tutSpec.tutorialStepDone(stepFarm14, sB14, 'farm') === true && tutSpec.isTutorialTabLocked(sB14, 'warroom') === true && tutSpec.isTutorialTabLocked(sB14, 'farm') === false, 'step 3 opens FARM and completes on the real FARM tab');
ok(tutSpec.tutorialTargetSelector(sB14, 'farm') === tutSpec.TUTORIAL_TARGETS.farmTab && tutSpec.tutorialTargetSelector(sX14, 'command') === '.cmd-kpis', 'spotlight target follows the live step + tab');
tutSpec.advanceTutorial(sB14);
ok(tutSpec.currentTutorialStep(sB14).id === 'goal' && tutSpec.TUTORIAL_TABS.every((id) => tutSpec.isTutorialTabLocked(sB14, id) === false) && tutSpec.tutorialTargetSelector(sB14, 'farm') === null, 'step 4 unlocks every tab and centers the final card (no target)');
ok(/<div id="tutorial"/.test(html14) && /class="tut-shade"/.test(html14) && /data-b="tutSpot"/.test(html14) && /data-b="tutCard"/.test(html14) && /data-action="tutorial-next"/.test(html14) && /data-action="tutorial-end"/.test(html14) && /<link rel="stylesheet" href="\.\/styles\/tutorial\.css"/.test(html14), 'index.html links tutorial.css and mounts the #tutorial spotlight overlay (shade + spot + card + next/end)');
ok((html14.match(/data-action="pick-difficulty"/g) || []).length === 4 && !/pick-tutorial/.test(html14) && /data-action="title-setup-start"/.test(html14) && /data-action="title-setup-back"/.test(html14) && /data-b="setupNote"/.test(html14), 'title setup has 4 difficulty cards + hint, no tutorial picker cards');
ok(/export function renderTutorial\(state, activeTab/.test(tutUiSrc) && /export function positionTutorial\(state, activeTab/.test(tutUiSrc) && /dataset\.tutTarget/.test(tutUiSrc) && /dataset\.tutTargetRect/.test(tutUiSrc) && /is-tut-focus/.test(tutUiSrc) && /is-center/.test(tutUiSrc), 'ui/tutorial.js measures the spotlight target and exposes dataset + centered-card hooks');
ok(/\.title-setup\s*\{/.test(cssT14) && /\.setup-card\.is-active\s*\{/.test(cssT14) && /\.setup-note\s*\{/.test(cssT14) && !/#tutorial\s*\{/.test(cssT14), 'title.css styles the setup cards + hint (tutorial overlay lives in tutorial.css)');
ok(/\.tut-shade\s*\{/.test(cssTut14) && /\.tut-spot\s*\{/.test(cssTut14) && /box-shadow:\s*[\s\S]*?9999px/.test(cssTut14) && /\.tut-card\s*\{/.test(cssTut14) && /\.is-tut-locked\s*\{/.test(cssTut14) && /\.is-tut-unlock\s*\{/.test(cssTut14) && /\.is-tut-reveal\s*\.card/.test(cssTut14) && /prefers-reduced-motion/.test(cssTut14) && /data-reduce-motion='on'/.test(cssTut14), 'tutorial.css styles the spotlight cutout, card, locked rail tabs, unlock/reveal animations and reduce-motion');
const cssTutNoComments = cssTut14.replace(/\/\*[\s\S]*?\*\//g, '');
ok(!/url\(/.test(cssTutNoComments) && !/https?:\/\//.test(cssTutNoComments), 'tutorial.css stays pure CSS (no url(), no raster, no remote URLs)');
ok(/'diff\.extreme\.name':/.test(i18n14) && /'title\.setup\.hint':/.test(i18n14) && /'tutorial\.step\.survive\.title':/.test(i18n14) && /'tutorial\.step\.energy\.body':/.test(i18n14) && /'tutorial\.step\.farm\.title':/.test(i18n14) && /'tutorial\.step\.goal\.title':/.test(i18n14) && /'tutorial\.timePaused':/.test(i18n14) && /'tutorial\.tabLocked':/.test(i18n14) && /'tutorial\.endAll':/.test(i18n14) && !/tut\.mode\./.test(i18n14), 'i18n carries the difficulty + basic tutorial copy (TH/EN), old tut.mode keys removed');
ok(/function titleSetupStart\(/.test(main14) && /showTitleSetup\(\);/.test(main14) && /case 'title-setup-start':/.test(main14) && /case 'title-setup-back':/.test(main14) && /case 'pick-difficulty':/.test(main14) && !/pick-tutorial/.test(main14) && !/pickTutorial/.test(main14), 'main.js dispatches the setup panel actions (difficulty only, no tutorial picker)');
ok(/function syncTutorial\(/.test(main14) && /tutorialStepDone\(step, state, activeTab\)/.test(main14) && /case 'tutorial-next':/.test(main14) && /case 'tutorial-end':/.test(main14) && /endTutorial\(state\)/.test(main14) && /tutorialAllowedTabs\(state\)/.test(main14) && /isTutorialTabLocked\(state, id\)/.test(main14), 'main.js drives the tutorial from real state, locks tabs and handles next/end');
ok(/difficulty: pendingNewGame\.difficulty/.test(main14) && /tutorialMode: newRunTutorialMode\(\)/.test(main14) && /TUTORIAL_PARAM === '0' \? 'off' : 'basic'/.test(main14) && /const TUTORIAL_PARAM = QA_PARAMS\.get\('tutorial'\)/.test(main14) && /tutorialMode: TUTORIAL_PARAM === '1' \? 'basic' : 'off'/.test(main14), 'new runs auto-start the basic tutorial (off with ?tutorial=0, forced on direct boots with ?tutorial=1)');
ok(/tutorialActive\(state\)/.test(main14) && /const modalPaused =/.test(main14) && /positionTutorial\(state, activeTab\)/.test(main14) && /is-tut-locked/.test(main14) && /is-tut-unlock/.test(main14) && /is-tut-reveal/.test(main14), 'main.js pauses game time during the tutorial, tracks the spotlight each frame and animates locked/unlocked tabs + reveals');
ok(/case 'restart-tutorial':/.test(main14) && /startTutorial\(state, 'basic'\)/.test(main14) && /data-action="restart-tutorial"/.test(read('src/ui/lifeOps.js')), 'LIFE & OPS offers a replay-tutorial button wired through main.js');
const prec14 = [...read('sw.js').match(/const\s+PRECACHE\s*=\s*\[([\s\S]*?)\];/)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
ok(prec14.includes('./src/difficulty.js') && prec14.includes('./src/tutorial.js') && prec14.includes('./src/ui/tutorial.js') && prec14.includes('./styles/tutorial.css'), 'sw.js PRECACHE includes difficulty.js + tutorial.js + ui/tutorial.js + tutorial.css');
const pkg14 = JSON.parse(read('package.json'));
ok(pkg14.scripts && pkg14.scripts['qa:tutorial'] === 'node scripts/qa/run-tutorial.mjs' && existsSync(join(ROOT, 'scripts/qa/run-tutorial.mjs')), 'package.json qa:tutorial runs scripts/qa/run-tutorial.mjs');
ok(/title-setup-start/.test(read('scripts/qa/run-title.mjs')) && /title-setup-start/.test(read('scripts/qa/run-incident-zero.mjs')) && !/pick-tutorial/.test(read('scripts/qa/run-title.mjs')) && !/pick-tutorial/.test(read('scripts/qa/run-incident-zero.mjs')) && /tutorial-end/.test(read('scripts/qa/run-title.mjs')) && /tutorial-end/.test(read('scripts/qa/run-s1.mjs')), 'QA scripts click through the setup panel; title/s1 skip the auto-started tutorial, no pick-tutorial remains');

// ── S14: Steam Store Kit ──
console.log('\n[23] Steam Store Kit (capsule/logo/icon masters, 1920x1080 shots, privacy page)');
const storeArt = await import('../scripts/store/art.mjs');
const boards = storeArt.buildArtboards();
const expectedBoards = {
  header_capsule_920x430: [920, 430],
  header_capsule_460x215: [460, 215],
  small_capsule_462x174: [462, 174],
  main_capsule_1232x706: [1232, 706],
  vertical_capsule_748x896: [748, 896],
  library_capsule_600x900: [600, 900],
  library_hero_3840x1240: [3840, 1240],
  library_logo_1280x720: [1280, 720],
  store_logo_300x108: [300, 108],
  community_icon_184x184: [184, 184],
  client_icon_256x256: [256, 256],
  page_background_1438x810: [1438, 810],
};
ok(
  boards.length === 12 && boards.every((b) => expectedBoards[b.name] && b.width === expectedBoards[b.name][0] && b.height === expectedBoards[b.name][1]),
  'art.mjs builds all 12 Steam capsule/logo/icon artboards at exact Steam dimensions'
);
ok(
  boards.every((b) => /^<svg\b[^>]*viewBox="0 0 \d+ \d+"/.test(b.svg) && !/<image\b|data:image|https?:\/\/(?!www\.w3\.org\/2000\/svg)/i.test(b.svg)),
  'every artboard is pure vector SVG (viewBox, no <image>, no embedded/remote raster)'
);
ok(
  boards.filter((b) => b.transparent).map((b) => b.name).sort().join(',') === 'library_logo_1280x720,store_logo_300x108',
  'library/store logos render with a transparent background'
);
let svgMissing = 0;
let svgStale = 0;
for (const b of boards) {
  const f = `docs/steam/store/svg/${b.name}.svg`;
  if (!existsSync(join(ROOT, f))) {
    svgMissing += 1;
    continue;
  }
  if (read(f).replace(/\r\n/g, '\n') !== b.svg.replace(/\r\n/g, '\n')) svgStale += 1;
}
ok(svgMissing === 0 && svgStale === 0, `docs/steam/store/svg holds the ${boards.length} committed SVG masters in sync with art.mjs`, `missing=${svgMissing} stale=${svgStale}`);
const priv15 = read('privacy.html').replace(/\r\n/g, '\n');
ok(
  /Content-Security-Policy" content="default-src 'none'/.test(priv15) && !/<script\b|<img\b|src="http/i.test(priv15),
  'privacy.html is a static CSP-locked page (no scripts, no raster, no remote src)'
);
ok(
  /<section lang="th">/.test(priv15) && /<section lang="en">/.test(priv15) && /localStorage/.test(priv15) && /AGPL-3\.0-only/.test(priv15) && /Steam Cloud/.test(priv15),
  'privacy.html documents the TH + EN policy (no telemetry/accounts, device storage, Steam Cloud, AGPL-3.0-only)'
);
ok(
  /PRIVACY_URL\s*=\s*'https:\/\/krisakornutama\.github\.io\/sovereign-origin-game\/privacy\.html'/.test(read('src/version.js')),
  'version.js exports PRIVACY_URL on the public GitHub Pages path'
);
ok(
  /PRIVACY_URL/.test(read('src/ui/about.js')) && /'about\.privacy\.link':/.test(read('src/i18n.js')),
  'About dialog links to the privacy policy (localized TH/EN)'
);
const pkg15 = JSON.parse(read('package.json'));
ok(
  pkg15.scripts['store:assets'] === 'node scripts/store/build-assets.mjs' && pkg15.scripts['qa:shots'] === 'node scripts/qa/shots.mjs',
  'package.json exposes store:assets + qa:shots'
);
const shotsSrc = read('scripts/qa/shots.mjs');
ok(
  /const W = 1920;/.test(shotsSrc) && /const H = 1080;/.test(shotsSrc) && /buildStoreStates/.test(shotsSrc) &&
    ['01-command', '02-energy', '03-farm', '04-warroom-ops', '05-cyber-defense', '06-ai-node', '07-life-ops', '08-warroom-crisis', '09-incident-zero', '10-title'].every((n) => shotsSrc.includes(`shot('${n}')`)),
  'shots.mjs captures all 10 store screenshots at 1920x1080 from real game state'
);
const ssSrc = read('scripts/qa/store-state.mjs');
ok(
  /STORE_SEED_INT = 0x50c0a1/.test(ssSrc) && /stepMinute\(/.test(ssSrc) && /resolveCrisis\(/.test(ssSrc),
  'store-state.mjs uses the documented fixed seed with the real simulation and crisis events'
);
ok(
  /^store-assets\/$/m.test(read('.gitignore')) && /store-assets\//.test(read('docs/steam/store/README.md')),
  'rendered store PNG artifacts are gitignored and documented as regenerable'
);

// ── Summary ───────────────────────────────────────────────────────────────────
// ── S15e: Cyber AI monitor (MANUAL default / opt-in AUTO) ─────────────────────
console.log('\n[24] Cyber AI monitor (S15e wiring)');
const aiSrc = read('src/cyberAi.js');
const aiNoComments = aiSrc.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
const aiCore = await import('../src/cyber.js');
const aiMod = await import('../src/cyberAi.js');
ok(/export function stepCyberAi/.test(aiSrc) && /export function setCyberAiMode/.test(aiSrc) && /export function overrideCyberAi/.test(aiSrc) && /export function cyberAiStatus/.test(aiSrc), 'cyberAi.js exposes stepCyberAi / setCyberAiMode / overrideCyberAi / cyberAiStatus');
ok(!/\bdocument\b|\bwindow\b|\blocalStorage\b/.test(aiNoComments), 'cyberAi.js is Node-safe (no DOM / window / localStorage)');
ok(aiCore.defaultCyberState().ai.mode === 'manual' && aiCore.CYBER_AI_REVIEW_MIN === 20 && aiCore.CYBER_AI_LOG_MAX === 8 && /out\.ai = hydrateCyberAi\(raw\.ai/.test(cyberCore), 'cyber.js ships MANUAL AI monitor state + hydrates old saves (20 min review, 8-entry log)');
ok(/import \{ stepCyberAi \} from '\.\/cyberAi\.js'/.test(read('src/simulation.js')) && /stepCyberAi\(state, seed, events\)/.test(read('src/simulation.js')), 'simulation.js runs stepCyberAi every minute (inert in MANUAL)');
ok(/case 'cyber-ai-mode':/.test(mainSrc) && /case 'cyber-ai-override':/.test(mainSrc) && /setCyberAiMode\(/.test(mainSrc) && /overrideCyberAi\(/.test(mainSrc), 'main.js dispatches the cyber AI mode + override actions');
ok(/data-b="aiStrip"/.test(cyberUiSrc) && /data-action="cyber-ai-mode"/.test(cyberUiSrc) && /data-action="cyber-ai-override"/.test(cyberUiSrc) && /cyberAiStatus\(state\)/.test(cyberUiSrc) && /function renderAi/.test(cyberUiSrc), 'cyber UI renders the AI monitor panel (mode control, override, decision log)');
ok(/\.crypto-sec\.cyber-ai/.test(cyberCss) && /\.cyber-ai \.ai-log-item\.is-fix/.test(cyberCss) && /\.cyber-ai \.ai-seg-btn\[aria-pressed='true'\]/.test(cyberCss), 'styles/cyber.css styles the AI monitor panel inside the tall crypto card (no extra bento card)');
ok(/'alert\.cyber_ai_propose':/.test(read('src/i18n.js')) && /'alert\.cyber_ai_fix':/.test(read('src/i18n.js')) && /'cyber\.ai\.statusManual':/.test(read('src/i18n.js')) && /'toast\.cyber_ai_override':/.test(read('src/i18n.js')) && /key === 'alert\.cyber_ai_propose' \|\| key === 'alert\.cyber_ai_fix'/.test(read('src/i18n.js')), 'i18n has TH/EN AI monitor copy + plain-language alert resolver');
const precAi = [...read('sw.js').match(/const\s+PRECACHE\s*=\s*\[([\s\S]*?)\];/)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
ok(precAi.includes('./src/cyberAi.js') && JSON.parse(read('package.json')).scripts['qa:s15e'] === 'node scripts/qa/run-s15e.mjs' && typeof aiMod.stepCyberAi === 'function', 'sw.js PRECACHE includes cyberAi.js and package.json exposes qa:s15e');
ok(existsSync(join(ROOT, 'tests/s15e.test.mjs')) && existsSync(join(ROOT, 'scripts/qa/run-s15e.mjs')), 'tests/s15e.test.mjs + scripts/qa/run-s15e.mjs exist');

// ── S15g: Audible output (master boost + limiter, guaranteed UI click cue) ─────────────────
console.log('\n[25] Audible output (S15g wiring)');
const audioSrc = read('src/audio.js');
ok(/const BASE_GAIN = 2\.4;/.test(audioSrc) && /comp\.threshold\.value = -6;/.test(audioSrc) && /comp\.ratio\.value = 12;/.test(audioSrc), 'audio.js master headroom is 2.4 with a -6 dB / 12:1 bus limiter');
ok(/case 'click':[\s\S]{0,200}this\._click\(\);/.test(audioSrc) && /_study\(\) \{[\s\S]{0,2200}gain: 0\.1, freq: 1200[\s\S]{0,900}gain: 0\.07, freq: 3200/.test(audioSrc), 'click + STUDY page-flip recipes are boosted (tactile thock, louder/longer layered paper flips)');
ok(/const cueBefore = audio \? audio\.history\.length : 0;/.test(mainSrc) && /if \(audio && !audio\.muted && audio\.history\.length === cueBefore\) audio\.play\('click'\);/.test(mainSrc), 'main.js click delegate plays a fallback click whenever an action handler plays no cue (tab rail etc.)');
ok(JSON.parse(read('package.json')).scripts['qa:s15g'] === 'node scripts/qa/run-s15g.mjs' && existsSync(join(ROOT, 'scripts/qa/run-s15g.mjs')), 'scripts/qa/run-s15g.mjs exists and package.json exposes qa:s15g');
ok(/AnalyserNode|createAnalyser/.test(read('scripts/qa/run-s15g.mjs')) && /studyLvl\.peak/.test(read('scripts/qa/run-s15g.mjs')) && /tabCues\.every/.test(read('scripts/qa/run-s15g.mjs')), 'qa:s15g measures real post-compressor waveform levels (cues, wind bed, STUDY) and tab click coverage');

// ── S15h: Studio audio engine v2 (mastering chain, convolution reverb, humanised stereo voices) ──
console.log('\n[26] Studio audio engine v2 (S15h)');
ok(/REVERB = \{ seconds: 3\.2, decay: 1\.8, bright: 0\.5, pre: 0\.014, return: 1\.25, wetScale: 1\.5 \};/.test(audioSrc) && /conv\.normalize = false;/.test(audioSrc) && /conv\.buffer = this\._impulseResponse\(\);/.test(audioSrc) && /conv\.connect\(ret\);/.test(audioSrc) && /ret\.connect\(this\.mixBus \|\| this\.master\);/.test(audioSrc), 'audio.js builds a procedural 3.2 s stereo convolution reverb at runtime (wet ×1.5, return 1.25) and returns it into mixBus → master (so mute/volume gate the wet tail)');
ok(/hp\.frequency\.value = 28;/.test(audioSrc) && /low\.gain\.value = 2\.5;/.test(audioSrc) && /peak\.gain\.value = 2\.2;/.test(audioSrc) && /air\.gain\.value = 1\.8;/.test(audioSrc) && /glue\.threshold\.value = -12;/.test(audioSrc) && /glue\.ratio\.value = 3;/.test(audioSrc) && /this\.mixBus\.connect\(this\.master\);/.test(audioSrc), 'audio.js studio chain: mixBus → master → HPF/low shelf/presence/air EQ → glue compressor (-12 dB, 3:1) → bus limiter');
ok(/export function clickHumanize\(seq = 0\)/.test(audioSrc) && /clickHumanize\(this\.clickSeq\+\+\)/.test(audioSrc) && /windBed = \{ g, src: L\.src, srcR: R\.src/.test(audioSrc) && /rainBed = \{ g, src: L\.src, srcR: R\.src, filter: lp \}/.test(audioSrc), 'audio.js humanises clicks (deterministic pitch/pan/gain per clickSeq) and gives both wind and rain beds decorrelated left/right voices');
ok(/_bell\(freq, \{/.test(audioSrc) && /_fm\(\{ freq/.test(audioSrc) && /_pluck\(freq, \{/.test(audioSrc) && /_impulseResponse\(seconds = REVERB\.seconds/.test(audioSrc) && /_out\(node, send = 0, pan = 0, bus = 'sfx'\)/.test(audioSrc), 'audio.js has the new voice library: additive/FM bell, FM voice, subtractive pluck, panner + reverb send bus, IR generator');
ok(/req\.mode === 'navigate' \|\| req\.destination === 'script' \|\| req\.destination === 'style'/.test(sw) && /Network-first \(S15h\)/.test(sw) && /if \(res && res\.ok\) cache\.put\(req, res\.clone\(\)\);/.test(sw), 'sw.js serves navigations + scripts/styles network-first (fresh build after deploy) with cache fallback offline');
ok(JSON.parse(read('package.json')).scripts['qa:s15h'] === 'node scripts/qa/run-s15h.mjs' && existsSync(join(ROOT, 'scripts/qa/run-s15h.mjs')) && existsSync(join(ROOT, 'tests/s15h.test.mjs')), 'scripts/qa/run-s15h.mjs + tests/s15h.test.mjs exist and package.json exposes qa:s15h');
const qaH = read('scripts/qa/run-s15h.mjs');
ok(/createChannelSplitter/.test(qaH) && /reverbConv/.test(qaH) && /clickSeq/.test(qaH) && /stacked stress/.test(qaH), 'qa:s15h measures the studio chain, stereo beds (channel splitter), reverb IR, click humanisation and stacked-peak limiter headroom');

// ── S15i: Organic audio realism (buffer-rendered piano/bell/click/relay, formant voice calls) ──
console.log('\n[27] Organic audio realism (S15i)');
ok(/const RENDER_SR = 24000;/.test(audioSrc) && /_pianoBuffer\(freq, dur, vel = 1\)/.test(audioSrc) && /_makeBuffer\(seconds, fill, stereo = false, sampleRate = 0\)/.test(audioSrc) && /_playBuffer\(buf, when = 0, gain = 0\.1/.test(audioSrc), 'audio.js renders voices into 24 kHz AudioBuffers (piano/bell/click/relay) and plays them through _playBuffer with pan + hall send');
ok(/Math\.sqrt\(1 \+ B \* n \* n\)/.test(audioSrc) && /const fast = 6\.9/.test(audioSrc) && /const slow = 6\.9/.test(audioSrc) && /hammerLen/.test(audioSrc) && /step % 11 === 9/.test(audioSrc) && /this\._pianoNote\(v\.notes\[gIdx\]/.test(audioSrc), 'felt piano: stiff-string inharmonic partials, two-stage decay, hammer noise + body thunk, plural phrase logic (rests, rolled bass, grace notes, accents)');
ok(/export function vocalContour\(points, steps = 32, jitter = 0, rand = Math\.random\)/.test(audioSrc) && /_voiceCall\(points/.test(audioSrc) && /bp\.type = 'bandpass'/.test(audioSrc) && /flutter: \{ rate: 24/.test(audioSrc), 'rooster/chickens use formant voice calls: vocalContour pitch arcs through three band-pass formants with flutter + breath (no raw saw slide)');
ok(/this\._makeBuffer\(0\.12/.test(audioSrc) && /this\._playBuffer\(buf, 0, 0\.21 \* gain, \{ pan, send: 0\.06, rate: pitch \}\)/.test(audioSrc) && /_relay\(\) \{[\s\S]{0,500}this\._makeBuffer\(0\.24/.test(audioSrc), 'click + relay are modal-foley buffers (inharmonic housing modes + contact noise + delayed ticks/bounces) instead of tone pips');
ok(/modes\.forEach\(\(\[mult, amp, dscale\], i\) =>/.test(audioSrc) && /_playBuffer\(buf, when \+ Math\.random\(\) \* 0\.006, gain \* 1\.0/.test(audioSrc) && /const spec = renderRainBed\(\);/.test(audioSrc) && /const spec = renderWindBed\(\);/.test(audioSrc), 'bell is a stereo struck-bar modal buffer (mallet transient, per-mode detune/beat) and rain/wind beds are seamless rendered stereo loops (S18c)');
ok(JSON.parse(read('package.json')).scripts['qa:s15i'] === 'node scripts/qa/run-s15i.mjs' && existsSync(join(ROOT, 'scripts/qa/run-s15i.mjs')) && existsSync(join(ROOT, 'tests/s15i.test.mjs')), 'scripts/qa/run-s15i.mjs + tests/s15i.test.mjs exist and package.json exposes qa:s15i');
const qaI = read('scripts/qa/run-s15i.mjs');
ok(/_pianoBuffer\(261\.63, 2\.8, 1\)/.test(qaI) && /_pianoNote\(261\.63/.test(qaI) && /play\('rooster'\)/.test(qaI) && /play\('chickens'\)/.test(qaI), 'qa:s15i measures piano buffer render + bus playback, modal click band and rooster/chickens levels');

// ── S15j: Natural alert & siren voices (modal resonators + additive siren buffers, no saw/square) ──
console.log('\n[28] Natural alert & siren voices (S15j)');
const alertBody = (from, to) => { const i = audioSrc.indexOf(from); const j = audioSrc.indexOf(to, i + from.length); return i >= 0 && j > i ? audioSrc.slice(i, j) : ''; };
const warnJ = alertBody('_warn() {', 'S15j critical:');
const critJ = alertBody('_critical() {', 'S15j air-raid siren:');
const sirenJ = alertBody('_siren() {', 'S15i cock-a-doodle-doo:');
const intrJ = alertBody('_intrusionSiren() {', 'S15j freezer alarm:');
const frzJ = alertBody('_freezerSiren() {', 'S15f/S15h storm gust:');
const sirenBufSrc = alertBody('_sirenBuffer({ seconds = 2.58', 'S15h: build the shared hall impulse');
ok(warnJ && critJ && sirenJ && intrJ && frzJ && !/sawtooth|square/.test(warnJ + critJ + sirenJ + intrJ + frzJ) && /_modalTone\(523\.25/.test(warnJ) && /_modalTone\(f,/.test(critJ) && /_sirenBuffer\(/.test(sirenJ) && /_sirenBuffer\(/.test(intrJ) && /_sirenBuffer\(/.test(frzJ), 'S15j: warn/critical use modal resonators and all three sirens use rendered additive buffers; none of the five methods uses sawtooth/square oscillators');
ok(/Math\.cos\(Math\.PI \* uc \/ up\)/.test(sirenBufSrc) && /Math\.pow\(\(hf - F0\) \/ BW, 2\)/.test(sirenBufSrc) && /Math\.tanh\(drive \* sl\)/.test(sirenBufSrc) && /stepR = step \* 1\.0009/.test(sirenBufSrc) && !/createOscillator/.test(sirenBufSrc), 'audio.js _sirenBuffer: pure additive harmonics on a cosine rise/fall contour, horn-formant weights, soft tanh drive and detuned stereo twin at 24 kHz (no oscillator nodes)');
ok(/cycleDur: 0\.86, f1: 470, f2: 1040/.test(sirenJ) && /cycleDur: 0\.96, f1: 470, f2: 980/.test(intrJ) && /cycleDur: 0\.62, f1: 760, f2: 1120/.test(frzJ) && /523\.25/.test(warnJ) && /659\.25 : 880/.test(critJ), 'S15j keeps original timing and pitch centres (warn E5/G5, critical 880/659.25, siren 470↔1040, intrusion 470↔980, freezer 760↔1120)');
ok(/this\._playBuffer\(buf, 0, 0\.19, \{ send: 0\.2 \}\)/.test(sirenJ) && /this\._playBuffer\(buf, 0, 0\.1, \{ send: 0\.25 \}\)/.test(intrJ) && /this\._playBuffer\(buf, 0, 0\.078, \{ send: 0\.24 \}\)/.test(frzJ) && /when: w, gain: 0\.13/.test(warnJ) && /when: w, gain: 0\.125/.test(critJ) && /send: 0\.28/.test(audioSrc) && /send: 0\.32/.test(audioSrc), 'S15j alert/siren gains are calibrated to the pre-S15j measured peak bands (warn ≈ 0.38, critical ≈ 0.39, siren ≈ 0.70, intrusion ≈ 0.50, freezer ≈ 0.38) and info hall sends are trimmed for a stable bloom ratio');
ok(JSON.parse(read('package.json')).scripts['qa:s15j'] === 'node scripts/qa/run-s15j.mjs' && existsSync(join(ROOT, 'scripts/qa/run-s15j.mjs')) && existsSync(join(ROOT, 'tests/s15j.test.mjs')), 'scripts/qa/run-s15j.mjs + tests/s15j.test.mjs exist and package.json exposes qa:s15j');
const qaJ = read('scripts/qa/run-s15j.mjs');
ok(/fftSize = 4096/.test(qaJ) && /_sirenBuffer\(\{ seconds: 2\.58, cycleDur: 0\.86, f1: 470, f2: 1040 \}\)/.test(qaJ) && /warn 0\.28–0\.44/.test(qaJ) && /all five alert\/siren voices stacked/.test(qaJ), 'qa:s15j measures the rendered siren buffer and all five alert/siren peaks on the real bus (4096-sample windows), plus the stacked limiter check');

// ── S16a: Camera alive (rig motion, PATROL sweep, mode reveals, canvas clip playback) ──
console.log('\n[29] Camera alive — rig motion, PATROL, day/night/thermal reveals, canvas clip playback (S16a)');
const camJsA = read('src/camera.js');
const camSrcA = read('src/ui/charts.js');
const warUiA = read('src/ui/warRoom.js');
const camPure = await import('../src/camera.js');
ok(['camEventPoint','camDetect','camMotion','camLastClip','CAM_PAN_MAX','CAM_ZOOM_MAX'].every((k) => camPure[k] !== undefined), 'camera.js exports S16a helpers (camEventPoint / camDetect / camMotion / camLastClip)');
ok(/camMotion\(\{ t, mode: effMode, daylight: sky\.daylight, storm, event: camEvent, reduced: rm, seed: worldSeed, wind: camWind01 \}\)/.test(camSrcA) && /camViewParams\(w, h, motion, t\)/.test(camSrcA) && /ctx\.scale\(view\.zoom, view\.zoom\)/.test(camSrcA) && /ctx\.rotate\(view\.roll\)/.test(camSrcA) && /canvas\.dataset\.camZoom = motion\.zoom\.toFixed\(3\)/.test(camSrcA) && /canvas\.dataset\.camTrack = motion\.track/.test(camSrcA) && /canvas\.dataset\.camPan = motion\.panX/.test(camSrcA), 'charts.js applies camMotion every frame (pan / zoom / roll / shake) through camViewParams and exposes camZoom / camTrack / camPan for QA');
ok(/function paintEyeShine\(/.test(camSrcA) && /paintEyeShine\(ctx, x, y, hgt, (false|true)/.test(camSrcA) && /second, cooler heat signature trails behind the intruder/.test(camSrcA) && /canvas\.dataset\.camSecond = second/.test(camSrcA) && /heat left behind \(footprints fade with age\)/.test(camSrcA), 'mode reveals: NV eye-shine on every figure, THERMAL footprints + gate handprint + second heat signature behind the intruder (dataset camSecond)');
ok(/function paintPatrolBeam\(/.test(camSrcA) && /if \(effMode === 'PATROL'\) paintPatrolBeam\(/.test(camSrcA) && /canvas\.dataset\.camPatrol = motion\.patrol/.test(camSrcA), 'PATROL mode paints a sweeping searchlight beam tied to the camera motion');
ok(/function paintPlaybackOverlay\(/.test(camSrcA) && /opt\.clip = \{ ev: lastClip, progress:/.test(warUiA) && /data-action="cam-playback"/.test(warUiA) && /cycleCamPlayback\(\)/.test(warUiA) && /cycleCamPlayback\(\)/.test(mainUi) && /case 'cam-playback'/.test(mainUi) && /paintPlaybackOverlay\(ctx, w, h, clip, camEvent\.progress, T\)/.test(camSrcA), '▶ CLIP playback: warRoom button + main action + drawCctv opt.clip re-draws the last finished event live on canvas (no video/raster)');
// P4I: strip the single owner-approved house sprite preload before the raster/Image guard; everything else stays Canvas 2D.
const P4I_PRELOAD = /\/\/ P4I art:[\s\S]*?houseArtImg\.src = '\.\/assets\/art\/house\.png';\n/;
const camSrcA2 = camSrcA.replace(P4I_PRELOAD, '');
ok(camSrcA2 !== camSrcA && !/\.(mp4|webm|png|jpe?g|gif|webp)/i.test(camSrcA2.slice(camSrcA2.indexOf('S16a'), camSrcA2.indexOf('drawCrisisOverlay'))) && !/new Image\(|createElement\('video'\)|<video/.test(camSrcA2) && /\.(mp4|webm|png|jpe?g|gif|webp)/i.test('skip') === false, 'camera alive work stays Canvas 2D: no image/video files or elements are created (the approved house sprite preload is the only exception)');
ok(JSON.parse(read('package.json')).scripts['qa:s16a'] === 'node scripts/qa/run-s16a.mjs' && existsSync(join(ROOT, 'scripts/qa/run-s16a.mjs')) && existsSync(join(ROOT, 'tests/s16a.test.mjs')), 'scripts/qa/run-s16a.mjs + tests/s16a.test.mjs exist and package.json exposes qa:s16a');
ok(['war.cam.playback.btn','war.cam.playback.stop','war.cam.playback.empty','war.cctv.subPlayback','war.cctv.modePlayback'].every((k) => i18nUi.includes(k)), 'i18n has TH/EN strings for clip playback');

// ── S16b: Home events (knock at the door in the dark + water leak repair mini-flow) ──
console.log('\n[30] Home events — knock at the door in the dark, water leak repair mini-flow (S16b)');
const homePure = await import('../src/homeEvents.js');
const homeSrc = read('src/homeEvents.js');
const homeI18n = read('src/i18n.js');
const homeMain = read('src/main.js');
const homeAudio = read('src/audio.js');
const homeWar = read('src/ui/warRoom.js');
ok(['HOME_EVENT_DEFS','KNOCK_VARIANTS','homeSchedule','defaultHomeState','hydrateHome','homeChoices','homeChoiceAvailability','homeChoose','stepHomeEvents','homeLeakRate','LEAK_FIX_XP','LEAK_STEP_MIN'].every((k) => homePure[k] !== undefined), 'homeEvents.js exports schedule / state / choices / step helpers (pure, Node-safe)');
ok(homePure.HOME_START_DAY === 3 && homePure.homeSchedule(12345, 1).length === 0 && homePure.homeSchedule(12345, 2).length === 0 && JSON.stringify(Array.from({ length: 30 }, (_, i) => homePure.homeSchedule(777, i + 3))) === JSON.stringify(Array.from({ length: 30 }, (_, i) => homePure.homeSchedule(777, i + 3))) && Array.from({ length: 30 }, (_, i) => homePure.homeSchedule(777, i + 3)).some((l) => l.length > 0), 'schedule is deterministic per (worldSeed, day) and quiet during the first two days');
ok(/stepHomeEvents\(state, seed, events\)/.test(read('src/simulation.js')) && /home: defaultHomeState\(\)/.test(read('src/state.js')) && /raw\.home = hydrateHome\(raw\.home\)/.test(read('src/state.js')), 'stepMinute calls stepHomeEvents; state.home defaults + old saves hydrate without a SAVE_VERSION bump');
ok(/export function homeChoose\(state, seed, choiceId\)/.test(homeSrc) && /fxHp\(state, -18\)/.test(homeSrc) && /fxParts\(state, -2\)/.test(homeSrc) && /fxDry\(state, -Math\.round\(state\.food\.kcalDry \* KNOCK_THIEF_STEAL_KCAL_FRAC\)\)/.test(homeSrc) && /closeValve\(state, ev\)/.test(homeSrc) && /LEAK_RATE_FULL = 0\.9/.test(homeSrc) && /LEAK_RATE_VALVE = 0\.08/.test(homeSrc) && /state\.crisis && state\.crisis\.active/.test(homeSrc), 'knock variants + thief heavy outcome, valve slows the leak (0.9 → 0.08 L/min), repair tasks yield/complete, crisis freezes the event');
ok(/case 'home-choice':[\s\S]{0,120}actions\.homeChoice\(el\.dataset\.id\)/.test(homeMain) && /homeChoice\(id\)[\s\S]{0,2200}effectListText\(res\.effects\)/.test(homeMain) && /HOME_START:knock/.test(homeMain) && /HOME_START:leak/.test(homeMain) && /HOME_DONE:/.test(homeMain) && /audio\.play\('drip'\)/.test(homeMain), 'main.js wires home-choice dispatch, toasts/effects, HOME_START/HOME_DONE cues and the leak drip loop');
ok(/renderHomeCard\(state, home\)/.test(homeWar) && /data-action="home-choice"/.test(homeWar) && /homeChoices\(state\)/.test(homeWar) && /home\.leak\.workingChip/.test(homeWar), 'WAR-ROOM decision matrix renders the active home event with its choice buttons and working countdown');
ok(/case 'knock':[\s\S]{0,80}this\._knock\(\)/.test(homeAudio) && /case 'drip':[\s\S]{0,80}this\._drip\(\)/.test(homeAudio) && /case 'valve':[\s\S]{0,80}this\._valve\(\)/.test(homeAudio) && /case 'wrench':[\s\S]{0,80}this\._wrench\(\)/.test(homeAudio) && /case 'repairDone':[\s\S]{0,80}this\._repairDone\(\)/.test(homeAudio), 'audio.js synthesises the five new S16b voices (knock, drip, valve, wrench, repairDone) - no audio files');
ok(['home.knock.name','home.leak.name','alert.home_start','alert.home_done','alert.home_timeout','toast.home_knock','toast.home_leak','toast.home_effects','home.choice.open','home.choice.ignore_leak','home.choice.plug_wet','home.choice.tape','home.choice.skip'].every((k) => homeI18n.includes(k)), 'i18n has the S16b home-event keys (TH/EN)');
ok(/'\.\/src\/homeEvents\.js'/.test(read('sw.js')) && JSON.parse(read('package.json')).scripts['qa:s16b'] === 'node scripts/qa/run-s16b.mjs' && existsSync(join(ROOT, 'scripts/qa/run-s16b.mjs')) && existsSync(join(ROOT, 'tests/s16b.test.mjs')), 'sw.js precaches homeEvents.js and package.json exposes qa:s16b with its script + tests');
ok(!/\.(mp4|webm|png|jpe?g|gif|webp)/i.test(homeSrc) && !/\.(mp4|webm|png|jpe?g|gif|webp|mp3|wav|ogg)/i.test((homeAudio.match(/S16b:[\s\S]*?case 'ambienceDay'/) || [''])[0]), 'S16b stays pure JS + synthesised audio (no raster/video/audio assets)');

// ── S16c: Visitors with intent (traits, hidden intent, arrival clue clips, trust / heat chains) ──
console.log('\n[31] Visitors with intent — traits, hidden intent, arrival clue clips, trust / heat chains (S16c)');
const visPure = await import('../src/visitors.js');
const visSrc = read('src/visitors.js');
const visCharts = read('src/ui/charts.js');
const visI18n = read('src/i18n.js');
const visMain = read('src/main.js');
const visAudio = read('src/audio.js');
const visWar = read('src/ui/warRoom.js');
ok(['VISITOR_CAST','RARE_VISITOR_CAST','VISITOR_TRAITS','VISITOR_INTENTS','VISITOR_CLUES','VISITOR_CHOICES','VISITOR_DEADLINE_MIN','VISITOR_CLIP_MS','visitorPersona','visitorSchedule','visitorAt','visitorForEvent','visitorClueAt','defaultVisitorState','hydrateVisitors','activeVisitor','visitorChoices','visitorChoiceAvailability','markVisitorClipViewed','visitorChoose','stepVisitors'].every((k) => visPure[k] !== undefined), 'visitors.js exports the cast, schedule, state, choices, clip + step helpers (pure, Node-safe)');
ok(visPure.VISITOR_CAST.length === 6 && visPure.RARE_VISITOR_CAST.length === 1 && visPure.VISITOR_CAST.every((p) => ['benign','neutral','hostile'].includes(p.intent) && p.outcomes.length >= 1) && visPure.VISITOR_TRAITS.every((trait) => { const g = visPure.VISITOR_CAST.filter((p) => p.trait === trait); return g.length === 2 && g.some((p) => p.intent !== 'hostile') && g.some((p) => p.intent !== 'benign'); }), 'cast: 6 recurring personas + rare courier; every trait mixes good/neutral and hostile intents (trait is only a hint)');
{
  const ws = 0x516c01;
  const BASE = { weather: false, persona: false }; // S71: neutral timing override = base windows
  const rows = Array.from({ length: 60 }, (_, i) => visPure.visitorSchedule(ws, i + 1, BASE));
  const d1 = JSON.stringify(rows) === JSON.stringify(Array.from({ length: 60 }, (_, i) => visPure.visitorSchedule(ws, i + 1, BASE)));
  const camOk = rows.every((dayRows, i) => {
    const camV = camPure.camSchedule(ws, i + 1, BASE).filter((e) => e.kind === 'visitor').sort((a, b) => a.startMin - b.startMin);
    return dayRows.length === camV.length && dayRows.every((r, j) => r.startMin === camV[j].startMin && r.durMin === camV[j].durMin && r.rare === !!camV[j].rare && (r.rare ? r.visitorId === 'courier' : !!visPure.visitorPersona(r.visitorId)));
  });
  const noRepeat = Array.from({ length: 12 }, (_, k) => ws + k).every((w) => {
    let prev = null;
    for (let d = 1; d <= 30; d++) {
      const reg = visPure.visitorSchedule(w, d, BASE).find((r) => !r.rare);
      if (!reg || reg.visitorId === prev) return false;
      prev = reg.visitorId;
    }
    return true;
  });
  ok(d1 && camOk && noRepeat && visPure.visitorSchedule(ws, 3, BASE).every((r) => r.clues.length >= 1 && r.clues.length <= 2 && r.clues[0].at === 0.22 && r.clues.every((c) => visPure.VISITOR_CLUES.includes(c.id))), 'schedule is deterministic and mirrors the CAM-01 visitor windows (regular midday + rare 08:00 courier); consecutive days never repeat a regular persona');
}
ok(/stepVisitors\(state, seed, events\)/.test(read('src/simulation.js')) && /visitors: defaultVisitorState\(\)/.test(read('src/state.js')) && /raw\.visitors = hydrateVisitors\(raw\.visitors\)/.test(read('src/state.js')) && /deadlineClock: Math\.round\(ev\.startClock\) \+ VISITOR_DEADLINE_MIN/.test(visSrc), 'stepMinute calls stepVisitors; state.visitors defaults + legacy saves hydrate defensively without a SAVE_VERSION bump');
ok(/dryPct/.test(visSrc) && /if \(hostile && !cameraLive\(state\)\)/.test(visSrc) && /VISITOR_MAX_TRUST = 2/.test(visSrc) && /timeout\)[\s\S]{0,260}no reward, no penalty, no trust change/.test(visSrc) && /state\.crisis && state\.crisis\.active[\s\S]{0,80}ev\.deadlineClock \+= 1/.test(visSrc), 'outcomes: trust 0..2 gifts grow, hostile robbery escalates on return and adds +4 stress in a camera blind spot, timeout is a zero-effect no-op, crisis freezes the deadline');
ok(/function paintVisitorLook\(/.test(visCharts) && /function paintVisitorClue\(/.test(visCharts) && /paintVisitorClue\(ctx, clueNow, p, x, y, hgt/.test(visCharts) && /visitorForEvent, visitorClueAt/.test(visCharts) && /canvas\.dataset\.camVisitor = /.test(visCharts) && /canvas\.dataset\.camVisitorClue = /.test(visCharts) && /paintPlaybackOverlay\(ctx, w, h, clip, camEvent\.progress, T\)/.test(visCharts), 'CCTV canvas draws the visitor persona look + live clue actions (feed / help / scout) inside the arrival clip, keeps playback overlay, exposes camVisitor / camVisitorClue for QA');
ok(/data-b="clipDesc"/.test(visWar) && /data-action="visitor-clip"/.test(visWar) && /data-action="visitor-choice"/.test(visWar) && /function renderVisitorCard\(state, stay\)/.test(visWar) && /cycleVisitorClip\(state\)/.test(visWar) && /VISITOR_CLIP_MS/.test(visWar) && /computeBanner[\s\S]{0,1400}activeVisitor\(state\)/.test(visWar), 'WAR-ROOM: visitor card with trait/name/clues + VIEW CLIP + GREET / TURN AWAY, clip description overlay in the CCTV wrap, WATCH banner under home events');
ok(/case 'visitor-choice':[\s\S]{0,120}actions\.visitorChoice\(el\.dataset\.id\)/.test(visMain) && /case 'visitor-clip':[\s\S]{0,120}actions\.visitorClip\(\)/.test(visMain) && /case 'visitor': \{[\s\S]{0,900}visitorArrive[\s\S]{0,900}visitorGift[\s\S]{0,400}visitorRob/.test(visMain) && /VISITOR_DONE:/.test(visMain) && /markVisitorClipViewed\(state\)/.test(visMain), 'main.js wires visitor-choice / visitor-clip dispatch, arrival toast + gift / robbery / latch cues on the visitor events, and persists clip review');
ok(/case 'visitorArrive':[\s\S]{0,80}this\._visitorArrive\(\)/.test(visAudio) && /case 'visitorClip':[\s\S]{0,80}this\._visitorClip\(\)/.test(visAudio) && /case 'visitorGift':[\s\S]{0,80}this\._visitorGift\(\)/.test(visAudio) && /case 'visitorRob':[\s\S]{0,80}this\._visitorRob\(\)/.test(visAudio) && /case 'gateLatch':[\s\S]{0,80}this\._gateLatch\(\)/.test(visAudio), 'audio.js synthesises the five new S16c voices (visitorArrive, visitorClip, visitorGift, visitorRob, gateLatch) - no audio files');
ok(['visitor.persona.mae.name','visitor.persona.somsak.name','visitor.persona.tao.name','visitor.persona.fah.name','visitor.persona.kosin.name','visitor.persona.hood.name','visitor.persona.courier.name','visitor.trait.kind','visitor.trait.needy','visitor.trait.unknown','visitor.clue.feed','visitor.clue.help','visitor.clue.scout','visitor.card.desc','visitor.card.unseen','visitor.card.camOff','visitor.clip.btn','visitor.clip.stop','visitor.clip.again','visitor.choice.greet','visitor.choice.turn_away','war.cctv.subVisitorClip','war.cctv.modeVisitorClip','war.cctv.clipDesc','alert.visitor_start','alert.visitor_done','alert.visitor_turned','alert.visitor_timeout','toast.visitor_arrive'].every((k) => visI18n.includes(k)) && /startsWith\('alert\.visitor_'\)/.test(visI18n), 'i18n has TH/EN persona / trait / clue / choice / alert / toast keys and alertText resolves visitor alerts');
ok(/'\.\/src\/visitors\.js'/.test(read('sw.js')) && JSON.parse(read('package.json')).scripts['qa:s16c'] === 'node scripts/qa/run-s16c.mjs' && existsSync(join(ROOT, 'scripts/qa/run-s16c.mjs')) && existsSync(join(ROOT, 'tests/s16c.test.mjs')), 'sw.js precaches visitors.js and package.json exposes qa:s16c with its script + tests');
ok(!/\.(mp4|webm|png|jpe?g|gif|webp)\b/i.test(visSrc) && !/\.(mp4|webm|png|jpe?g|gif|webp|mp3|wav|ogg)/i.test((visAudio.match(/S16c:[\s\S]*?case 'ambienceDay'/) || [''])[0]) && /\.dm-clue|\.dm-clues/.test(read('styles/crisis.css')) && /\.cctv-clipdesc/.test(read('styles/crisis.css')), 'S16c stays pure JS + synthesised audio (no raster/video/audio assets) with visitor card + clip description styles');

// ── S16d: Living Outpost closing pass (balance probe, clue/robbery tuning, bilingual QA) ──
console.log('\n[32] Living Outpost closing pass - balance probe, clue + robbery tuning, bilingual QA (S16d)');
{
  const pkg = JSON.parse(read('package.json'));
  const bal16 = read('scripts/balance-s16.mjs');
  const qa16 = read('scripts/qa/run-s16d.mjs');
  ok(pkg.scripts['sim:s16'] === 'node scripts/balance-s16.mjs' && existsSync(join(ROOT, 'scripts/balance-s16.mjs')) && existsSync(join(ROOT, 'tests/s16d.test.mjs')), 'package.json exposes sim:s16 (balance probe) and the S16d test file exists');
  ok(pkg.scripts['qa:s16d'] === 'node scripts/qa/run-s16d.mjs' && existsSync(join(ROOT, 'scripts/qa/run-s16d.mjs')) && /const MODES = \['absent', 'careful', 'trusting'\]/.test(bal16) && /homeChoose\(/.test(bal16) && /visitorChoose\(/.test(bal16) && /markVisitorClipViewed\(/.test(bal16) && /stewardPolicy\(/.test(bal16), 'balance probe answers home + visitor cards in three profiles (absent / careful / trusting) on top of the steward policy and stays separate from the canonical 4-strategy sim');
  ok(/const STRATEGIES = \['idle', 'steward', 'farmer', 'careless'\]/.test(read('scripts/balance-sim.mjs')), 'canonical npm run sim strategies are unchanged (4 profiles, S16 baseline preserved)');
  ok(/if \(v >= 0\) state\.food\.kcalDry \+= v;[\s\S]{0,420}state\.food\.kcalFresh = Math\.max\(0, state\.food\.kcalFresh - short\)/.test(visSrc) && /help: 0\.65, feed: 0\.05, scout: 0\.3/.test(visSrc) && /scout: 0\.72, feed: 0\.04, help: 0\.24/.test(visSrc), 'S16d balance: hostile robberies carry flat kcal that spills into fresh stores when dry runs out, and hostiles can fake feed with a small decoy weight');
  ok(/set-lang/.test(qa16) && /visitor-choice/.test(qa16) && /home-choice/.test(qa16) && /prefers-reduced-motion/.test(qa16) && /1920, 1080/.test(qa16) && /1280, 800/.test(qa16), 'S16d browser QA covers EN/TH cards, live language switching, reload persistence, reduce-motion and 1280/1440/1920 layouts');
}

// ── S17a: AI tab layout repair (P0) — node under tiers on the left, queue full height on the right ──
console.log('\n[33] AI tab layout repair — AI NODE CONTROL under TIERS, queue full height, locked overflow (S17a)');
{
  const layAi = read('styles/layout.css');
  const compAi = read('styles/components.css');
  const aiUi = read('src/ui/ai.js');
  const qa17a = read('scripts/qa/run-s17a.mjs');
  ok(/\.tab\[data-tab='ai'\][\s\S]{0,420}'tiers queue'[\s\S]{0,80}'node queue'/.test(layAi) && /\.tab\[data-tab='ai'\] > section:first-child \{ grid-area: tiers; \}/.test(layAi) && /\.ai-node-card \{ grid-area: node; \}/.test(layAi) && /\.ai-queue-card \{ grid-area: queue; \}/.test(layAi) && /\.ai-right \{ display: contents; \}/.test(layAi), 'layout.css: AI tab grid places tiers + node in the left column and the queue card alone in the right column (grid-template-areas tiers/queue + node/queue)');
  ok(/\.ai-queue-card \.card-body \{[^}]*min-height: 0;[^}]*overflow: hidden;/.test(compAi) && /\.ai-queue-list \{[^}]*min-height: 0;[^}]*overflow-y: auto;[^}]*overscroll-behavior: contain;/.test(compAi) && /\.ai-queue-list \.queue-row \{ flex: 0 0 auto; \}/.test(compAi) && /\.ai-results \{[^}]*flex: 0 0 auto;[^}]*max-height: clamp\(132px, 24vh, 210px\);[^}]*overflow-y: auto;[^}]*overscroll-behavior: contain;/.test(compAi) && /\.ai-results > \* \{ flex: 0 0 auto; \}/.test(compAi), 'components.css: queue card body clips, the job list and results scroll inside themselves, rows and result rows never shrink or collide with the payoff banner');
  ok(/\.ai-payoff \{ flex: 0 0 auto; \}/.test(compAi) && /html\[data-reduce-motion='on'\] \.ai-payoff\.is-fresh \{ animation: none; \}/.test(compAi), 'payoff banner stays in normal flow (no absolute positioning) and its entrance animation is disabled under reduce motion');
  ok(/import \{[^}]*MAX_AI_QUEUE[^}]*\} from '\.\.\/ai\.js'/.test(aiUi) && /MAX_AI_QUEUE \+ 1/.test(aiUi) && !/queueChip[\s\S]{0,120}\/4</.test(aiUi), 'src/ui/ai.js: the queue chip is derived from MAX_AI_QUEUE + 1 (no hardcoded /4); AI layout stays view-only');
  ok(JSON.parse(read('package.json')).scripts['qa:s17a'] === 'node scripts/qa/run-s17a.mjs' && existsSync(join(ROOT, 'scripts/qa/run-s17a.mjs')), 'scripts/qa/run-s17a.mjs exists and package.json exposes qa:s17a');
  ok(/1280, 800/.test(qa17a) && /1440, 900/.test(qa17a) && /1920, 1080/.test(qa17a) && /overlaps/.test(qa17a) && /ai-queue-list/.test(qa17a) && /ai-results/.test(qa17a) && /prefers-reduced-motion/.test(qa17a) && /ai-node-card/.test(qa17a), 'qa:s17a probes pairwise block overlap + scroll containers at 1280×800 / 1440×900 / 1920×1080 with the heavy queue state, EN titles and reduce motion');
  ok(/const STRATEGIES = \['idle', 'steward', 'farmer', 'careless'\]/.test(read('scripts/balance-sim.mjs')) && /export const MAX_AI_QUEUE = 3;/.test(read('src/ai.js')), 'S17a touches UI/CSS only: the canonical sim strategies and MAX_AI_QUEUE = 3 are unchanged');
}

// ── S17b: Watering feel (pour cue + droplet overlay + moisture glide) ──
console.log('\n[34] Watering feel — pour cue, droplet overlay, moisture glide (S17b)');
{
  const w17Sim = read('src/simulation.js');
  const w17Farm = read('src/ui/farm.js');
  const w17Main = read('src/main.js');
  const w17Comp = read('styles/components.css');
  const w17Audio = read('src/audio.js');
  const w17Qa = read('scripts/qa/run-s17b.mjs');
  ok(/const moistureBefore = plot\.moisture;/.test(w17Sim) && /return \[\{ type: 'water', plotId: plot\.id, moistureBefore, moistureAfter: plot\.moisture, liters: 6 \}\]/.test(w17Sim) && /plot\.moisture = clamp\(plot\.moisture \+ 12, 0, 84\)/.test(w17Sim) && /water\.tankL = Math\.max\(0, water\.tankL - 6\)/.test(w17Sim), 'waterPlot keeps +12 % (cap 84) and 6 L, and returns one water event only on success (full / dry / non-growing beds return no water event)');
  const w17PourBody = w17Audio.slice(w17Audio.indexOf('_pour() {'), w17Audio.indexOf('_pour() {') + 1000);
  ok(/_pour\(\) \{/.test(w17Audio) && /case 'pour':/.test(w17Audio) && /this\._droplets\(/.test(w17PourBody) && /type: 'bandpass'/.test(w17PourBody) && /export const MOODED_SFX = \['click', 'relay', 'info', 'warn', 'jobDone', 'levelup', 'backup', 'backupArpeggio', 'fanfare'\];/.test(w17Audio), 'audio.js synthesises pour (band-passed noise stream + droplet grains + bubbling tail); MOODED_SFX is unchanged');
  ok(/case 'water':/.test(w17Main) && /audio\.play\('pour'\);/.test(w17Main) && /function farmFx\(ev\)/.test(w17Main) && /class="plot-row \$\{rowCls\}" data-plot=/.test(w17Farm) && /farm\.waterAria/.test(w17Farm), 'main.js bridges the water event to the pour cue + farmFx overlay; farm rows carry data-plot ids and an aria-label');
  ok(/\.farm-fx \{/.test(w17Comp) && /@keyframes water-drop/.test(w17Comp) && /plot-row\.is-watered/.test(w17Comp) && /html\[data-reduce-motion='on'\] \.farm-fx \{ display: none; \}/.test(w17Comp) && /html\[data-reduce-motion='on'\] \.plot-row\.is-watered \{ animation: none;/.test(w17Comp), 'components.css: droplet overlay + wet sheen + keyframes; reduce motion hides droplets and keeps a static highlight');
  ok(JSON.parse(read('package.json')).scripts['qa:s17b'] === 'node scripts/qa/run-s17b.mjs' && existsSync(join(ROOT, 'scripts/qa/run-s17b.mjs')) && /getFloatTimeDomainData/.test(w17Qa) && /reduceMotion/.test(w17Qa) && /1280, 800/.test(w17Qa) && /farm-fx/.test(w17Qa), 'qa:s17b measures the pour cue through an AnalyserNode, checks the droplet overlay in the real UI, reduce motion and 1280/1440 layouts');
  ok(/const STRATEGIES = \['idle', 'steward', 'farmer', 'careless'\]/.test(read('scripts/balance-sim.mjs')) && !/type === 'water'/.test(read('scripts/balance-sim.mjs')), 'S17b leaves the canonical sim untouched (the water event is UI feedback only)');
}

// ── S17c: "why?" rationale pass (details.why on 4 cards) ──
console.log('\n[35] "Why?" rationale pass — explainers on ops / water / AI node / rule capacity (S17c)');
{
  const r17 = read('src/rationale.js');
  const w17Ui = read('src/ui/why.js');
  const i17 = read('src/i18n.js');
  const c17 = read('styles/components.css');
  const lo17 = read('src/ui/lifeOps.js');
  const f17 = read('src/ui/farm.js');
  const ai17 = read('src/ui/ai.js');
  const en17 = read('src/ui/energy.js');
  const sw17 = read('sw.js');
  const qa17 = read('scripts/qa/run-s17c.mjs');
  ok(/export const WHY_IDS = \['backup', 'water', 'ainode', 'rules', 'season'\];/.test(r17) && /export function whyLines\(id, state, seed\)/.test(r17) && /ruleCapacity\(state\)/.test(r17) && /aiUsage\(state, seed\)/.test(r17) && /C\.backupHour/.test(r17) && /C\.watchdogEveryGameMin/.test(r17), 'src/rationale.js: pure explainers for backup / water / ainode / rules / season, interpolating live state+seed (backup hour, watchdog cadence, rule-02, tank, aiUsage, ruleCapacity, seasonFxFor)');
  ok(/export function whyHtml\(id, state, seed\)/.test(w17Ui) && /<details class="why" data-why=/.test(w17Ui) && /export function renderWhy\(slot, id, state, seed\)/.test(w17Ui) && /addEventListener\('toggle'/.test(w17Ui) && /wantOpen\.get\(id\) === true/.test(w17Ui) && /WHY_IDS\.includes\(id\)/.test(w17Ui), 'src/ui/why.js: renders a native <details class="why"> and preserves the open state when facts/language change');
  for (const [mod, key, id, slot] of [['lifeOps.js', 'lifeOps', 'backup', 'whyBackup'], ['farm.js', 'farm', 'water', 'whyWater'], ['ai.js', 'ai', 'ainode', 'whyAinode'], ['energy.js', 'energy', 'rules', 'whyRules']]) {
    const src = key === 'lifeOps' ? lo17 : key === 'farm' ? f17 : key === 'ai' ? ai17 : en17;
    ok(src.includes(`import { renderWhy } from './why.js';`) && src.includes(`data-b="${slot}"`) && new RegExp(`renderWhy\\(refs\\.${slot}, '${id}', state, seed\\)`).test(src), `${mod}: ${id} explainer slot in the card + renderWhy(refs.${slot}, '${id}') on update`);
  }
  for (const k of ['why.summary', 'why.backup.title', 'why.backup.l1', 'why.backup.l2', 'why.backup.l3', 'why.backup.now', 'why.water.title', 'why.water.l1', 'why.water.l2', 'why.water.l3', 'why.ai.title', 'why.ai.l1', 'why.ai.l2', 'why.rules.title', 'why.rules.l1', 'why.rules.l2']) {
    ok(new RegExp(`'${k.replace(/\./g, '\\.')}': \\['[^']+', '[^']+'\\]`).test(i17), `i18n: ${k} has TH + EN`);
  }
  ok(/\.why-slot \{/.test(c17) && /\.why > summary \{/.test(c17) && /\.why-body \{/.test(c17) && /\.rules-card \.why-slot \{ flex-shrink: 0; \}/.test(c17) && /html\[data-reduce-motion/.test(read('styles/components.css')), 'components.css: compact .why details styles (rules card keeps it as a fixed footer; card bodies scroll internally)');
  ok(/'\.\/src\/rationale\.js'/.test(sw17) && /'\.\/src\/ui\/why\.js'/.test(sw17), 'sw.js PRECACHE lists rationale.js and ui/why.js');
  ok(JSON.parse(read('package.json')).scripts['qa:s17c'] === 'node scripts/qa/run-s17c.mjs' && existsSync(join(ROOT, 'scripts/qa/run-s17c.mjs')) && /details\.why/.test(qa17) && /set-lang/.test(qa17) && /1280, 800/.test(qa17) && /whyLines/.test(qa17) && /STALE/i.test(qa17), 'qa:s17c opens each explainer in the browser, compares it with rationale.js (TH+EN), checks live refresh and 1280/1440 layouts');
  ok(/const STRATEGIES = \['idle', 'steward', 'farmer', 'careless'\]/.test(read('scripts/balance-sim.mjs')) && !/why/.test(read('scripts/balance-sim.mjs')), 'S17c leaves the canonical sim untouched (explainers are read-only UI)');
}

// ── S17d: Automation preset library (opt-in, shared capacity, no engine changes) ──
console.log('\n[36] Automation preset library — rule presets via normalizeCustomSpec (S17d)');
{
  const r17 = read('src/rules.js');
  const e17 = read('src/ui/energy.js');
  const m17 = read('src/main.js');
  const i17 = read('src/i18n.js');
  const s17 = read('src/state.js');
  const c17 = read('styles/components.css');
  const q17 = read('scripts/qa/run-s17d.mjs');
  ok(/export const RULE_PRESETS = \[/.test(r17) && (r17.match(/id: 'preset-[a-z-]+'/g) || []).length === 9 && /export function presetRuleSpec\(presetId\)/.test(r17) && /export function hasPresetRule\(state, presetId\)/.test(r17) && /export function addPresetRule\(state, presetId\)/.test(r17), 'src/rules.js: RULE_PRESETS (9 presets) + presetRuleSpec / hasPresetRule / addPresetRule');
  ok(/if \(spec\.presetId != null\)/.test(r17) && /reason: 'duplicate'/.test(r17) && /\.\.\.\(spec\.presetId \? \{ presetId: spec\.presetId \} : \{\}\)/.test(r17) && /return addRule\(state, spec\);/.test(r17), 'presets go through normalizeCustomSpec/addRule (presetId carried on the rule, duplicates rejected, no new engine path)');
  ok(/return \(state\.rules \|\| \[\]\)\.some\(\(r\) => r && r\.presetId === presetId\);/.test(r17) && /if \(\(state\.rules \|\| \[\]\)\.length >= ruleCapacity\(state\)\) return \{ ok: false, reason: 'slots_full' \};/.test(r17), 'presets share the same ruleCapacity() slots as custom rules (no separate preset slots)');
  ok(/preset-night-lights[\s\S]*preset-stress-alert/.test(r17) && /name: \{ th: tIn\('th', p\.nameKey\), en: tIn\('en', p\.nameKey\) \}/.test(r17) && /export function tIn\(lang, key, params\)/.test(i17), 'bilingual preset names come from i18n via tIn()');
  for (const k of ['rule.presets.btn', 'rule.presets.title', 'rule.presets.add', 'rule.presets.added', 'rule.presets.full', 'rule.presets.tag', 'toast.rule_duplicate', 'preset.nightLights.name', 'preset.stressAlert.desc']) {
    ok(new RegExp(`'${k.replace(/\./g, '\\.')}': \\['[^']+', '[^']+'\\]`).test(i17), `i18n: ${k} has TH + EN`);
  }
  const presetBlock = r17.slice(r17.indexOf('export const RULE_PRESETS'), r17.indexOf('export function presetById'));
  const presetKeys = [...new Set([...presetBlock.matchAll(/'(preset\.[a-zA-Z.]+)'/g)].map((m) => m[1]))];
  ok(presetKeys.length === 18 && presetKeys.every((k) => new RegExp(`'${k.replace(/\./g, '\\.')}': \\['[^']+', '[^']+'\\]`).test(i17)), `every preset name/desc key has TH + EN text (${presetKeys.length} keys)`);
  ok(/data-action="toggle-presets" data-b="presetsBtn"/.test(e17) && /data-action="toggle-rule-editor"/.test(e17) && /data-b="rulePresets" hidden/.test(e17) && /function renderPresets\(state\)/.test(e17) && /data-action="add-preset" data-id=/.test(e17) && /rule\.presetId \? t\('rule\.presets\.tag'\) : t\('rule\.editor\.custom'\)/.test(e17), 'energy.js: PRESETS button beside + ADD RULE, in-card panel (renderPresets) with ADD per preset and PRESET tag on added rows');
  ok(/import \{ addRule, addPresetRule, removeRule, setRuleEnabled \} from '\.\/rules\.js';/.test(m17) && /togglePresets\(\) \{/.test(m17) && /addPreset\(id\) \{/.test(m17) && /addPresetRule\(state, id\)/.test(m17) && /case 'add-preset':/.test(m17) && /case 'toggle-presets':/.test(m17), 'main.js: toggle-presets / add-preset actions with rule_added / toast.rule_duplicate / toast.rule_slots_full feedback');
  ok(/presetsOpen: false,/.test(s17) && /if \(typeof raw\.settings\.presetsOpen !== 'boolean'\) raw\.settings\.presetsOpen = false;/.test(s17) && /export const SAVE_VERSION = 1;/.test(s17), 'state.js: settings.presetsOpen defaults + hydrates (SAVE_VERSION stays 1)');
  ok(/\.rule-presets \{/.test(c17) && /\.rule-presets\[hidden\] \{ display: none; \}/.test(c17) && /\.rule-actions \{/.test(c17) && /\.preset-row \{/.test(c17), 'components.css: preset panel + two-button rule actions row (panel scrolls internally, hidden respected)');
  ok(JSON.parse(read('package.json')).scripts['qa:s17d'] === 'node scripts/qa/run-s17d.mjs' && existsSync(join(ROOT, 'scripts/qa/run-s17d.mjs')) && /preset-row/.test(q17) && /1280, 800/.test(q17) && /presetId/.test(q17) && /SLOTS|rule\.presets\.full/.test(q17), 'qa:s17d adds presets through the panel, checks persistence/toggle/delete/slots-full and 1280/1440 layouts');
  ok(!/preset/i.test(read('scripts/balance-sim.mjs')) && /export const RULE_PRESETS/.test(r17), 'S17d leaves the canonical sim untouched (presets are opt-in; nothing auto-added to the default rules)');
}

// ── S17e: AI REPORT modal (single layer, pauses time, canvas + narrative + cues) ──
console.log('\n[37] AI REPORT card — single-layer modal, paused time, canvas visual, narrative, per-job cues (S17e)');
{
  const ai17 = read('src/ai.js');
  const ui17 = read('src/ui/aiReport.js');
  const aiUi17 = read('src/ui/ai.js');
  const m17 = read('src/main.js');
  const sh17 = read('src/ui/shell.js');
  const au17 = read('src/audio.js');
  const st17 = read('src/state.js');
  const i17 = read('src/i18n.js');
  const c17 = read('styles/components.css');
  const sw17 = read('sw.js');
  const q17 = read('scripts/qa/run-s17e.mjs');
  ok(/export const AI_REPORT_JOBS = \['forecast', 'diagnose', 'ruleSuggest', 'audit', 'powerPlan', 'ration', 'pestScan', 'gateDigest'\];/.test(ai17) && /export const AI_REPORT_CUES = \{/.test(ai17) && /forecast: 'aiForecast',/.test(ai17) && /audit: 'aiAudit',/.test(ai17) && /gateDigest: 'aiGateDigest',/.test(ai17) && /export function aiReportKey\(state\)/.test(ai17) && /export function isAiReportSeen\(state, key\)/.test(ai17) && /export function markAiReportSeen\(state, key\)/.test(ai17) && /export function aiReportNarrative\(state, seed, jobId\)/.test(ai17) && /reportSeen: null,/.test(ai17), 'src/ai.js: report identity (jobId:clock), seen helpers, pure narrative fn, reportSeen in defaultAiState');
  ok(/export function createAiReport\(modalRoot\)/.test(ui17) && /getContext\('2d'\)/.test(ui17) && /data-action="ai-report-close"/.test(ui17) && /data-action="ai-report-goto"/.test(ui17) && /data-action="ai-add-suggestion"/.test(ui17) && /addEventListener\('keydown', keyHandler, true\)/.test(ui17) && /e\.key !== 'Tab'/.test(ui17) && /reduceMotion/.test(ui17) && /function drawForecast/.test(ui17) && /function drawDiagnose/.test(ui17) && /function drawRuleSuggest/.test(ui17) && /function drawAudit/.test(ui17), 'src/ui/aiReport.js: single card in #modal-root, Canvas 2D visual per job, focus trap (Esc left to main), reduce-motion static frame, suggestion ADD');
  ok(/let modalKind = null;/.test(m17) && /modalKind = 'aiReport';/.test(m17) && /function canAutoOpenAiReport\(\)/.test(m17) && /function openAiReportNow\(\)/.test(m17) && /let pendingAiReport = null;/.test(m17) && /AI_REPORT_CUES\[jid\]/.test(m17) && /markAiReportSeen\(state, key\);/.test(m17) && /else if \(modalKind === 'aiReport'\)/.test(m17) && /case 'ai-open-report':/.test(m17) && /case 'ai-report-close':/.test(m17) && /case 'ai-report-goto':/.test(m17) && /case 'toggle-ai-report-auto':/.test(m17), 'main.js: modalKind aiReport pauses the loop, auto-open only when playing/visible/no crisis/no other modal, deferred pending flush in loop, Esc/backdrop/button close, goto tab');
  ok(/function crisisNeedsDecision\(\)/.test(m17) && /state\.settings\.aiReportAuto/.test(m17) && /document\.visibilityState === 'visible'/.test(m17) && /!crisisNeedsDecision\(\)/.test(m17) && /if \(!state\.settings\.aiReportAuto \|\| !pKey \|\| pKey !== pendingAiReport\) pendingAiReport = null;/.test(m17) && /aiReport\.close\(\);\n      modalKind = null;/.test(m17), 'auto-open rules: toggle + playing + visible + no crisis + no other modal; speed untouched so closing resumes the same speed; pending never persisted');
  ok(/data-action="ai-open-report"/.test(aiUi17) && /data-action="toggle-ai-report-auto"/.test(aiUi17) && /data-b="reportAuto"/.test(aiUi17) && /isAiReportSeen\(state, rk\)/.test(aiUi17) && /ai-open-report/.test(q17), 'ui/ai.js: REPORT READY row (fresh vs seen) + AUTO-OPEN toggle in AI NODE CONTROL');
  ok(/import \{ aiReportKey, isAiReportSeen \} from '\.\.\/ai\.js';/.test(sh17) && /const reportKey = aiReportKey\(state\);/.test(sh17) && /if \(reportKey && !isAiReportSeen\(state, reportKey\)\) b\.ai = 'warn';/.test(sh17), 'shell.js: an unseen AI report lights the AI rail dot like an alert badge');
  ok(/_aiForecast\(\) \{/.test(au17) && /_aiDiagnose\(\) \{/.test(au17) && /_aiRuleSuggest\(\) \{/.test(au17) && /_aiAudit\(\) \{/.test(au17) && /case 'aiForecast':/.test(au17) && /case 'aiAudit':/.test(au17) && /export const MOODED_SFX = \['click', 'relay', 'info', 'warn', 'jobDone', 'levelup', 'backup', 'backupArpeggio', 'fanfare'\];/.test(au17), 'audio.js: four synthesised per-job cues; MOODED_SFX / pure helpers untouched');
  ok(/aiReportAuto: true,/.test(st17) && /if \(typeof raw\.settings\.aiReportAuto !== 'boolean'\) raw\.settings\.aiReportAuto = true;/.test(st17) && /if \(typeof raw\.ai\.reportSeen !== 'string'\) raw\.ai\.reportSeen = null;/.test(st17) && /export const SAVE_VERSION = 1;/.test(st17), 'state.js: settings.aiReportAuto defaults ON, ai.reportSeen hydrates to null on old saves, SAVE_VERSION stays 1');
  for (const k of ['ai.report.kicker', 'ai.report.analysis', 'ai.report.ready', 'ai.report.auto', 'ai.report.meta', 'ai.report.close', 'ai.report.forecast.l1', 'ai.report.diag.l1', 'ai.report.diag.l3', 'ai.report.suggest.l1', 'ai.report.audit.l1', 'ai.report.canvas.forecast']) {
    ok(new RegExp(`'${k.replace(/\./g, '\\.')}': \\['[^']+', '[^']+'\\]`).test(i17), `i18n: ${k} has TH + EN`);
  }
  ok(/\.modal\.ai-report \{/.test(c17) && /\.ai-report-canvas \{/.test(c17) && /\.ai-report-analysis li \{/.test(c17) && /\.ai-res-row\.is-report\.is-fresh/.test(c17) && /\.ai-report-auto \{/.test(c17), 'components.css: AI REPORT modal, canvas wrap, analysis list, fresh report row, auto toggle row');
  ok(/'\.\/src\/ui\/aiReport\.js'/.test(sw17) && /AI REPORT modal/.test(read('AGENTS.md')), 'sw.js PRECACHE lists ui/aiReport.js; AGENTS.md documents the AI REPORT modal exception');
  ok(JSON.parse(read('package.json')).scripts['qa:s17e'] === 'node scripts/qa/run-s17e.mjs' && existsSync(join(ROOT, 'scripts/qa/run-s17e.mjs')) && /getImageData/.test(q17) && /crisis-choice/.test(q17) && /aiReportNarrative/.test(q17) && /reduceMotion/.test(q17) && /1280, 800/.test(q17) && /1920, 1080/.test(q17), 'qa:s17e drives real jobs, checks paused time, canvas pixels, crisis defer/flush, toggle, reload no-replay, reduce motion, 1280/1440/1920');
  ok(!/aiReport|reportSeen/.test(read('scripts/balance-sim.mjs')), 'S17e leaves the canonical sim untouched (report card + pause are UI/flow only)');
}

// ── S17f: AI job variety (+4 advisory jobs, buffs locked off, VRAM ≤ 0.4 GB) ──
console.log('\n[38] AI job variety — powerPlan / ration / pestScan / gateDigest, buffs locked off, VRAM ≤ 0.4 GB (S17f)');
{
  const ai18 = read('src/ai.js');
  const ui18 = read('src/ui/ai.js');
  const rep18 = read('src/ui/aiReport.js');
  const st18 = read('src/state.js');
  const au18 = read('src/audio.js');
  const i18 = read('src/i18n.js');
  const c18 = read('styles/components.css');
  const q18 = read('scripts/qa/run-s17f.mjs');
  ok(/export const AI_BUFFS_ENABLED = false;/.test(ai18), 'AI_BUFFS_ENABLED is locked off (false) until an owner-approved balance sprint');
  const jobBlock = (id) => {
    const m = ai18.match(new RegExp(`id: '${id}',[\\s\\S]{0,320}?buffKey: 'ai\\.buff\\.${id}'`));
    return m ? m[0] : '';
  };
  const want18 = { powerPlan: [90, 12], ration: [75, 10], pestScan: [120, 12], gateDigest: [60, 8] };
  let catOk = true;
  for (const [id, [dur, xp]] of Object.entries(want18)) {
    const blk = jobBlock(id);
    const dm = blk.match(/durationMin: (\d+),/);
    const vm = blk.match(/vramGB: ([\d.]+),/);
    const xm = blk.match(/xp: (\d+),/);
    if (!dm || !vm || !xm || +dm[1] !== dur || +vm[1] > 0.4 || +xm[1] !== xp) catOk = false;
  }
  // every job (old + new) keeps vramGB ≤ 0.4 (14B base 7.6 + 0.4 = 8.0 = device limit, no clamp)
  const vrams = [...ai18.matchAll(/vramGB: ([\d.]+),/g)].map((m) => +m[1]);
  ok(catOk && vrams.length === 8 && vrams.every((v) => v <= 0.4), 'AI_JOBS has 8 jobs; powerPlan 90m/12XP, ration 75m/10XP, pestScan 120m/12XP, gateDigest 60m/8XP; all vramGB ≤ 0.4');
  ok(/export function tierAllowed\(state, jobOrId\)/.test(ai18) && /export const AI_TIER_ORDER = \['3B', '8B', '14B'\];/.test(ai18) && (ai18.match(/minTier: '8B',/g) || []).length === 2 && /if \(!tierAllowed\(state, job\)\) return \{ ok: false, reason: 'tier' \};/.test(ai18), 'queueAiJob gates pestScan + gateDigest behind an 8B+ model tier (reason "tier")');
  ok(/export function applyAiJobBuff\(state, jobOrId\)/.test(ai18) && /if \(AI_BUFFS_ENABLED === true\) \{/.test(ai18) && /const buffed = applyAiJobBuff\(state, job\);/.test(ai18), 'applyAiJobBuff is a pure fn; completeJob calls it only when AI_BUFFS_ENABLED === true');
  ok(/export function buildPowerPlan\(state, seed\)/.test(ai18) && /export function buildRation\(state, seed\)/.test(ai18) && /export function buildPestScan\(state\)/.test(ai18) && /export function buildGateDigest\(state\)/.test(ai18) && /state\.forecast/.test(ai18) && /state\.food/.test(ai18) && /state\.farm\.plots/.test(ai18) && /state\.visitors && state\.visitors\.log/.test(ai18) && /state\.home && state\.home\.log/.test(ai18), 'the 4 jobs read real state: forecast/energy, food/freezer, farm plots, visitor + home logs');
  ok(/powerPlan: null, ration: null, pestScan: null, gateDigest: null/.test(ai18) && /raw\.ai\.results\.powerPlan === undefined/.test(st18) && /raw\.ai\.results\.ration === undefined/.test(st18) && /raw\.ai\.results\.pestScan === undefined/.test(st18) && /raw\.ai\.results\.gateDigest === undefined/.test(st18), 'ai.results carries 4 new slots; old saves hydrate them to null without bumping SAVE_VERSION');
  ok(/tierAllowed,/.test(ui18) && /data-b="tierLock-\$\{esc\(j\.id\)\}"/.test(ui18) && /is-locked/.test(ui18) && /ai\.queue\.minTier/.test(ui18) && /powerPlan: '⚡'/.test(ui18) && /gateDigest: '◎'/.test(ui18) && /ai\.results\.powerPlan/.test(ui18) && /ai\.results\.gateDigest/.test(ui18), 'ui/ai.js: 4 new icons/actions, lock chip + is-locked row on tier gate, results rows for the new results');
  ok(/function drawPowerPlan\(/.test(rep18) && /function drawRation\(/.test(rep18) && /function drawPestScan\(/.test(rep18) && /function drawGateDigest\(/.test(rep18) && /jobId === 'gateDigest'/.test(rep18) && /ai-report-buff/.test(rep18) && /ai\.report\.buff\.lock/.test(rep18) && /ration: \{ tab: 'life'/.test(rep18) && /job\.buffKey/.test(rep18), 'ui/aiReport.js: canvas + goto for the 4 new jobs and the locked buff row on every report');
  ok(/\.ai-report-buff \{/.test(c18) && /\.queue-row\.is-locked \{/.test(c18), 'components.css: locked buff row and locked queue row styles');
  ok(/results\.powerPlan = buildPowerPlan/.test(ai18) && /results\.ration = buildRation/.test(ai18) && /results\.pestScan = buildPestScan/.test(ai18) && /results\.gateDigest = buildGateDigest/.test(ai18) && /powerPlan: 'aiPowerPlan'/.test(ai18) && /gateDigest: 'aiGateDigest'/.test(ai18), 'completeJob stores the 4 results; AI_REPORT_CUES maps the 4 new cues');
  ok(/_aiPowerPlan\(\) \{/.test(au18) && /_aiRation\(\) \{/.test(au18) && /_aiPestScan\(\) \{/.test(au18) && /_aiGateDigest\(\) \{/.test(au18) && /case 'aiPowerPlan':/.test(au18) && /case 'aiGateDigest':/.test(au18), 'audio.js: 4 new synthesised report cues wired into play()');
  const need18 = ['ai.queue.powerPlan', 'ai.queue.ration', 'ai.queue.pestScan', 'ai.queue.gateDigest', 'ai.queue.minTier', 'ai.payoff.powerPlan', 'ai.payoff.ration', 'ai.payoff.pestScan', 'ai.payoff.gateDigest', 'ai.report.buff.lock', 'ai.report.canvas.powerPlan', 'ai.report.canvas.ration', 'ai.report.canvas.pestScan', 'ai.report.canvas.gateDigest', 'ai.report.power.l1', 'ai.report.ration.l1', 'ai.report.pest.l1', 'ai.report.gate.l1', 'ai.report.goto.life', 'ai.buff.powerPlan', 'ai.buff.gateDigest', 'activity.ai_powerPlan', 'activity.ai_gateDigest', 'ai.results.powerPlan', 'ai.results.gateDigest'];
  let keysOk = true;
  const missing18 = [];
  for (const k of need18) {
    if (!new RegExp("'" + k.replace(/\./g, '\\.') + "': \\['[^']+', '[^']+'\\]").test(i18)) { keysOk = false; missing18.push(k); }
  }
  ok(keysOk, `i18n: new queue/payoff/buff/report/canvas/activity keys have TH + EN${missing18.length ? ` (missing: ${missing18.join(', ')})` : ''}`);
  ok(JSON.parse(read('package.json')).scripts['qa:s17f'] === 'node scripts/qa/run-s17f.mjs' && existsSync(join(ROOT, 'tests/s17f.test.mjs')) && existsSync(join(ROOT, 'scripts/qa/run-s17f.mjs')) && /getImageData/.test(q18) && /aiReportNarrative/.test(q18) && /tierLock/.test(q18) && /ai-run-job/.test(q18) && /1280, 800/.test(q18), 'qa:s17f drives the 4 jobs through the UI, checks tier lock, canvas pixels, EN, old save and 1280/1440/1920');
  ok(!/powerPlan|pestScan|gateDigest|AI_BUFFS_ENABLED|applyAiJobBuff|jobId === 'ration'/.test(read('scripts/balance-sim.mjs')) && !/AI_BUFFS_ENABLED/.test(read('scripts/balance-s16.mjs')), 'S17f leaves the canonical sim and S16 probe script untouched (advisory jobs only, buffs locked)');
}

// ── S18a: KNOCK DECISION popup (image + explanation + choices, pauses time) ──
console.log('\n[39] KNOCK DECISION popup — front-door Canvas view, explanation, real choices, pause/resume (S18a)');
{
  const he19 = read('src/homeEvents.js');
  const ui19 = read('src/ui/knockDecision.js');
  const m19 = read('src/main.js');
  const i19 = read('src/i18n.js');
  const c19 = read('styles/components.css');
  const sw19 = read('sw.js');
  const q19 = read('scripts/qa/run-s18a.mjs');
  ok(/export function homePorchLightsOn\(state\)/.test(he19) && /const lightsOn = homePorchLightsOn\(state\);/.test(he19), 'homeEvents.js: pure homePorchLightsOn(state) helper shared by the knock outcome and the popup view');
  ok(/export function createKnockDecision\(modalRoot\)/.test(ui19) && /getContext\('2d'\)/.test(ui19) && /function drawScene\(/.test(ui19) && /homePorchLightsOn\(state\)/.test(ui19) && /data-action="home-choice"/.test(ui19) && /data-action="knock-later"/.test(ui19) && /role="dialog" aria-modal="true"/.test(ui19) && /addEventListener\('keydown', keyHandler, true\)/.test(ui19) && /e\.key !== 'Tab'/.test(ui19) && /isReduced\(state\)/.test(ui19) && /\.variant\b/.test(ui19) === false && /neighbor|stranger|thief/i.test(ui19) === false, 'src/ui/knockDecision.js: single card in #modal-root, Canvas 2D front-door view from real state, real choices + later, focus trap, reduce-motion frame, hidden variant never leaked');
  ok(/import \{ createKnockDecision \} from '\.\/ui\/knockDecision\.js';/.test(m19) && /function canAutoOpenKnock\(\)/.test(m19) && /function openKnockNow\(\)/.test(m19) && /ev\.kind === 'knock'/.test(m19) && /ev\.step === 'decide'/.test(m19) && /!crisisNeedsDecision\(\)/.test(m19) && /!tutorialActive\(state\)/.test(m19) && /if \(canAutoOpenKnock\(\)\) openKnockNow\(\);/.test(m19) && /modalKind = 'knock';/.test(m19) && /else if \(modalKind === 'knock'\)/.test(m19) && /knockDecision\.close\(\);/.test(m19) && /case 'knock-later':/.test(m19), 'main.js: auto-open only when playing/visible/no crisis/no modal/no tutorial; modalKind knock pauses time and resumes at same speed; homeChoice / knock-later close it');
  const need19 = ['home.knock.kicker', 'home.knock.timeLeft', 'home.knock.canvasLabel', 'home.knock.canvasCam', 'home.knock.canvasMotion', 'home.knock.canvasLightOn', 'home.knock.canvasLightOff', 'home.knock.canvasKnocks', 'home.knock.canvasClock', 'home.knock.sensorOn', 'home.knock.sensorOff', 'home.knock.sensorNote', 'home.knock.openSub', 'home.knock.talkSub', 'home.knock.ignoreSub', 'home.knock.later'];
  const missing19 = need19.filter((k) => !new RegExp(`'${k.replace(/\./g, '\\.')}': \\['[^']+', '[^']+'\\]`).test(i19));
  ok(missing19.length === 0, `i18n: popup kicker/timer/canvas/sensor/choice-advice/later keys have TH + EN${missing19.length ? ` (missing: ${missing19.join(', ')})` : ''}`);
  ok(/\.modal\.knock-modal \{/.test(c19) && /\.knock-canvas \{/.test(c19) && /\.knock-choices \{/.test(c19) && /\.knock-choice \{/.test(c19) && /\.knock-choice-s \{/.test(c19) && /\.knock-sensor \{/.test(c19) && /body\.has-knock-modal \{/.test(c19), 'components.css: knock popup card, Canvas wrap, choice grid/buttons, sensor row, body lock');
  ok(/'\.\/src\/ui\/knockDecision\.js'/.test(sw19) && /KNOCK DECISION popup/.test(read('AGENTS.md')), 'sw.js PRECACHE lists ui/knockDecision.js; AGENTS.md documents the KNOCK DECISION popup exception');
  ok(JSON.parse(read('package.json')).scripts['qa:s18a'] === 'node scripts/qa/run-s18a.mjs' && existsSync(join(ROOT, 'tests/s18a.test.mjs')) && existsSync(join(ROOT, 'scripts/qa/run-s18a.mjs')) && /getImageData/.test(q19) && /knock-later/.test(q19) && /home-choice/.test(q19) && /reduceMotion/.test(q19) && /1280, 800/.test(q19) && /1920, 1080/.test(q19), 'qa:s18a drives a real scheduled knock through the popup, checks frozen time, canvas pixels, outcomes, decide-later fallback, EN, reduce motion and 1280/1440/1920');
  ok(!/knockDecision|homePorchLightsOn|knock-modal/.test(read('scripts/balance-sim.mjs')), 'S18a leaves the canonical sim untouched (popup is UI/flow only)');
}

// ── S18b: CAM-01 AI VISION (Canvas-only analysis, toast entry, action allowlist) ──
console.log('\n[40] CAM-01 AI VISION — toast entry, ANALYZE bar, Canvas target boxes, read-only actions (S18b)');
{
  const cam20 = read('src/camera.js');
  const cv20 = read('src/cameraVision.js');
  const ch20 = read('src/ui/charts.js');
  const wr20 = read('src/ui/warRoom.js');
  const m20 = read('src/main.js');
  const i20 = read('src/i18n.js');
  const c20 = read('styles/components.css');
  const sw20 = read('sw.js');
  const q20 = read('scripts/qa/run-s18b.mjs');
  ok(/export function camViewParams\(/.test(cam20) && /export function camProject\(/.test(cam20) && /export function camUnproject\(/.test(cam20), 'camera.js: pure camViewParams / camProject / camUnproject are the single source of the CCTV scene transform');
  ok(/export function visionReady\(/.test(cv20) && /export function visionTargets\(/.test(cv20) && /export function hitTestVision\(/.test(cv20) && /export function visionActionAllowed\(/.test(cv20) && /aiNodeRunning\(state\)/.test(cv20) && /cameraLive\(state\)/.test(cv20) && !/Math\.random|Date\.now|performance\.now/.test(cv20) && !/from '\.\/(simulation|rules|cyberImpact)\.js'/.test(cv20), 'cameraVision.js: read-only deterministic target model + hit-test + allowlist gated on camera + AI node, no sim/rules/random/time');
  ok(/camViewParams\(w, h, motion, t\)/.test(ch20) && /visionTargets\(state, \{ w, h, t/.test(ch20) && /function drawVisionOverlay\(/.test(ch20) && /opt\.vision/.test(ch20) && /dataset\.visionState/.test(ch20), 'charts.js: drawCctv uses camViewParams for the scene and draws the Canvas VISION overlay (bar/box/dock) from visionTargets');
  ok(/visionToast/.test(wr20) && /hitTestVision\(/.test(wr20) && /camUnproject\(p, L\.view\)/.test(wr20) && /onEnter\(state\)/.test(wr20) && /onLeave\(\)/.test(wr20) && /showVisionToast\(state\)/.test(wr20) && /vision\.armed/.test(wr20), 'warRoom.js: local vision state, top-right toast, Canvas click/pointer/key handling and onEnter/onLeave lifecycle');
  ok(/visionGo\(tab\)/.test(m20) && /visionFocusCard\(\)/.test(m20) && /visionClose\(\)/.test(m20) && /prev\.onLeave\(state\)/.test(m20) && /mod\.onEnter\(state\)/.test(m20) && /visionLayout/.test(m20), 'main.js: read-only vision actions + setTab onLeave/onEnter lifecycle + debug layout hook');
  const need20 = ['vision.toast.title', 'vision.toast.body', 'vision.toast.off', 'vision.toast.arm', 'vision.toast.close', 'vision.bar.idle', 'vision.bar.active', 'vision.canvasLabel', 'vision.dock.title', 'vision.lost', 'vision.tag.object', 'vision.tag.person', 'vision.tag.uncertain', 'vision.tag.lost', 'vision.kind.greenhouse', 'vision.kind.tank', 'vision.kind.shed', 'vision.kind.beds', 'vision.kind.gate', 'vision.kind.livestock', 'vision.kind.egg', 'vision.kind.worker', 'vision.kind.passerby', 'vision.kind.visitor', 'vision.kind.observer', 'vision.kind.intruder', 'vision.desc.greenhouse', 'vision.desc.tank', 'vision.desc.shedOn', 'vision.desc.shedOff', 'vision.desc.beds', 'vision.desc.gateWait', 'vision.desc.gateClear', 'vision.desc.livestock', 'vision.desc.egg', 'vision.desc.worker', 'vision.desc.passerby', 'vision.desc.visitor', 'vision.desc.observer', 'vision.desc.intruder', 'vision.desc.lost', 'vision.act.farm', 'vision.act.energy', 'vision.act.card', 'vision.act.close', 'vision.msg.miss', 'vision.msg.noSignal', 'vision.msg.aiOff', 'vision.msg.armFirst', 'vision.msg.locked'];
  const missing20 = need20.filter((k) => !new RegExp(`'${k.replace(/\./g, '\\.')}': \\['[^']+', '[^']+'\\]`).test(i20));
  ok(missing20.length === 0, `i18n: vision toast/bar/tag/kind/desc/action/message keys have TH + EN${missing20.length ? ` (missing: ${missing20.join(', ')})` : ''}`);
  ok(/\.vision-toast \{/.test(c20) && /\.vision-toast-arm \{/.test(c20) && /\.vision-flash \{/.test(c20) && /\.sr-only \{/.test(c20) && /\.card\.is-vision-focus \{/.test(c20) && /\.cctv-wrap canvas \{ touch-action: manipulation; \}/.test(c20), 'components.css: vision toast, flash line, sr-only live region, focus highlight and canvas touch-action');
  ok(/'\.\/src\/cameraVision\.js'/.test(sw20) && JSON.parse(read('package.json')).scripts['qa:s18b'] === 'node scripts/qa/run-s18b.mjs' && existsSync(join(ROOT, 'tests/cameraVision.test.mjs')) && existsSync(join(ROOT, 'scripts/qa/run-s18b.mjs')), 'sw.js PRECACHE lists cameraVision.js; package.json + tests + QA script for S18b exist');
  ok(/getImageData/.test(q20) && /visionToastArm/.test(q20) && /vision\.msg\.armFirst/.test(q20) && /cam-playback/.test(q20) && /vision\.msg\.noSignal/.test(q20) && /vision\.msg\.aiOff/.test(q20) && /reduceMotion/.test(q20) && /1280, 800/.test(q20) && /1920, 1080/.test(q20), 'qa:s18b drives toast/bar/targets/clip/offline gates, EN, reduce motion and 1280/1440/1920');
  ok(!/cameraVision|visionTargets|camViewParams|vision-toast/.test(read('scripts/balance-sim.mjs')) && !/cameraVision|visionTargets/.test(read('scripts/balance-s16.mjs')), 'S18b leaves the canonical sim and S16 probe untouched (view-only analysis)');
}

// ── S18c: weather audio rebuild (thunder / heavy rain / storm) ──
console.log('\n[41] weather audio rebuild — thunder / rain / wind PCM renderers (S18c)');
{
  const wa = read('src/weatherAudio.js');
  const au = read('src/audio.js');
  const sw21 = read('sw.js');
  ok(/export const WEATHER_SR = 24000;/.test(wa) && /export function renderThunder\(/.test(wa) && /export function renderRainBed\(/.test(wa) && /export function renderRainOneShot\(/.test(wa) && /export function renderWindBed\(/.test(wa) && /export function renderWindGust\(/.test(wa) && /export function weatherStats\(/.test(wa), 'src/weatherAudio.js exports pure renderers for thunder, rain bed/one-shots, wind bed/gust and stats');
  ok(!/Math\.random|Date\.now|performance\.now|AudioContext|window\.|document\./.test(wa.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '')) && /function makeRng\(seed\)/.test(wa), 'weatherAudio.js is deterministic seeded PCM with no clock / random / DOM / AudioContext');
  ok(/import \{ renderThunder, renderRainBed, renderRainOneShot, renderWindBed, renderWindGust \} from '\.\/weatherAudio\.js';/.test(au) && /_weatherLoopSource\(/.test(au) && /_playWeather\(spec, gain/.test(au), 'audio.js imports the weather renderers and plays them via _playWeather / looping sources');
  ok(/const spec = renderRainBed\(\);/.test(au) && /const spec = renderWindBed\(\);/.test(au) && /this\.rainBed = \{ g, src: L\.src, srcR: R\.src, filter: lp \};/.test(au) && /this\.windBed = \{ g, src: L\.src, srcR: R\.src, amp: g, bp1 \};/.test(au) && /bp1\.Q\.value = 7;/.test(au), 'audio.js starts both beds from rendered loops with decorrelated L/R sources and keeps the Q-7 bp1 handle');
  ok(/renderThunder\(k, \{ seed:/.test(au) && /renderRainOneShot\(k, \{ seed:/.test(au) && /renderWindGust\(\{ seed:/.test(au) && /this\._playWeather\(spec, cfg\.gain, \{ send: cfg\.send, bus: .amb. \}\)/.test(au), 'audio.js one-shots render fresh seeds per play through _thunder / _rain / _windGust and route through _playWeather');
  ok(/export const MOODED_SFX = \['click', 'relay', 'info', 'warn', 'jobDone', 'levelup', 'backup', 'backupArpeggio', 'fanfare'\];/.test(au) && /rainGain = reduceMotion \? 0 : \(storm \? 0\.24 : heavyRain \? 0\.14 : 0\) \* weatherLevel;/.test(au) && /windGain = reduceMotion \? 0 : \(storm \? 0\.17 : heavyRain \? 0\.075 : cloudy \? 0\.06 : 0\) \* weatherLevel;/.test(au) && /nearChance: 0\.45, rollChance: 0\.35, gain: 1/.test(au), 'S18c leaves MOODED_SFX, wind/thunder numbers and pickThunder unchanged (rain bed gains raised for continuity)');
  ok(/'(\.\/src\/weatherAudio\.js)'/.test(sw21) || sw21.includes("'./src/weatherAudio.js'"), 'sw.js PRECACHE lists weatherAudio.js');
  ok(JSON.parse(read('package.json')).scripts['qa:s18c'] === 'node scripts/qa/run-s18c.mjs' && existsSync(join(ROOT, 'tests/s18c.test.mjs')) && existsSync(join(ROOT, 'scripts/qa/run-s18c.mjs')), 'package.json + tests + QA script for S18c exist');
  ok(!/weatherAudio|renderThunder|renderRainBed|renderWindBed/.test(read('scripts/balance-sim.mjs')) && !/weatherAudio|renderThunder|renderRainBed|renderWindBed/.test(read('scripts/balance-s16.mjs')), 'S18c leaves the canonical sim and S16 probe untouched (audio-only)');
}

console.log(`\n[42] S20 — clip scrubber + outpost side events`);
{
  const pkg20 = JSON.parse(read('package.json'));
  const oe20 = read('src/outpostEvents.js');
  const oe20c = oe20.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
  const st20 = read('src/state.js');
  const sim20 = read('src/simulation.js');
  const m20 = read('src/main.js');
  const wr20 = read('src/ui/warRoom.js');
  const i20 = read('src/i18n.js');
  const c20 = read('styles/components.css');
  const sw20 = read('sw.js');
  const q20 = read('scripts/qa/run-s20.mjs');
  ok(/export function outpostSchedule\(/.test(oe20) && /export function stepOutpostEvents\(/.test(oe20) && /export function outpostChoose\(/.test(oe20) && /export function defaultOutpostState\(/.test(oe20) && /export function hydrateOutpost\(/.test(oe20) && /OUTPOST_START_DAY = 4/.test(oe20) && /weatherGate/.test(oe20) && /timeout is neutral|timeout stays neutral|never change resources/.test(oe20), 'outpostEvents.js: deterministic schedule + hydration + step/choose + weather gate + neutral timeout');
  ok(!/Math\.random|Date\.now|performance\.now|document\.|window\.|AudioContext/.test(oe20c), 'outpostEvents.js is pure: no clock / random / DOM / AudioContext');
  ok(/outpost: defaultOutpostState\(\)/.test(st20) && /raw\.outpost = hydrateOutpost\(raw\.outpost\)/.test(st20) && /export const SAVE_VERSION = 1;/.test(st20) && /stepOutpostEvents\(state, seed, events\)/.test(sim20), 'state.outpost defaults + legacy hydration (SAVE_VERSION 1) and stepMinute calls stepOutpostEvents');
  ok(/import \{ outpostChoose \} from '\.\/outpostEvents\.js'/.test(m20) && /OUTPOST_START:/.test(m20) && /OUTPOST_DONE:/.test(m20) && /outpostChoice\(id\)[\s\S]{0,800}effectListText\(res\.effects\)/.test(m20) && /case 'outpost-choice':[\s\S]{0,120}actions\.outpostChoice\(el\.dataset\.id\)/.test(m20), 'main.js wires outpost alerts/toasts, outpostChoice and outpost-choice dispatch');
  ok(/outpostChoices/.test(wr20) && /function renderOutpostCard\(state, oe\)/.test(wr20) && /data-action="outpost-choice"/.test(wr20) && /dm-outpost/.test(wr20) && /renderOutpostCard\(state, oe\)/.test(wr20) && /state\.outpost && state\.outpost\.event/.test(wr20), 'WAR-ROOM renders the outpost side-event card and banner');
  ok(/data-b="clipSeek"/.test(wr20) && /function onClipPointerDown\(/.test(wr20) && /function onClipInput\(/.test(wr20) && /function onClipChange\(/.test(wr20) && /function syncClipSlider\(/.test(wr20) && /function clipProgressAt\(/.test(wr20) && /syncClipSlider\(clipProgress\)/.test(wr20) && /resetClipPos\(\)/.test(wr20), 'warRoom.js: clip scrubber range input, drag/click/keyboard handlers and progress sync');
  ok(/\.cctv-wrap \.clip-seek \{/.test(c20) && /\.clip-seek::\-webkit-slider-thumb/.test(c20) && /\.clip-seek::\-moz-range-thumb/.test(c20) && /\.dm-outpost \{/.test(c20), 'components.css: clip scrubber track/thumb styles + outpost card accent');
  const need20 = ['alert.outpost_start', 'alert.outpost_done', 'alert.outpost_timeout', 'toast.outpost_start', 'war.cam.playback.seek', 'war.cam.playback.seekPct',
    'outpost.cat.gate', 'outpost.cat.farm', 'outpost.cat.energy', 'outpost.cat.comms',
    'outpost.gate_dog.name', 'outpost.gate_dog.desc', 'outpost.parcel_drop.name', 'outpost.parcel_drop.desc', 'outpost.greenhouse_tarp.name', 'outpost.greenhouse_tarp.desc', 'outpost.inverter_fan.name', 'outpost.inverter_fan.desc', 'outpost.radio_call.name', 'outpost.radio_call.desc',
    'outpost.choice.feed', 'outpost.choice.water', 'outpost.choice.shoo', 'outpost.choice.open', 'outpost.choice.leave', 'outpost.choice.tie', 'outpost.choice.weight', 'outpost.choice.ignore', 'outpost.choice.clean', 'outpost.choice.tap', 'outpost.choice.answer', 'outpost.choice.listen', 'outpost.choice.off'];
  const missing20 = need20.filter((k) => !new RegExp(`'${k.replace(/\./g, '\\.')}': \\['[^']+', '[^']+'\\]`).test(i20));
  ok(missing20.length === 0, `i18n: outpost event/choice/category/alert + clip scrubber keys have TH + EN${missing20.length ? ` (missing: ${missing20.join(', ')})` : ''}`);
  ok(/startsWith\('alert\.outpost_'\)/.test(i20) && /outpost\.\$\{p\.event\}\.name/.test(i20), 'alertText resolves outpost event names, choices and effects');
  ok(sw20.includes("'./src/outpostEvents.js'") && pkg20.scripts['qa:s20'] === 'node scripts/qa/run-s20.mjs' && existsSync(join(ROOT, 'tests/s20.test.mjs')) && existsSync(join(ROOT, 'scripts/qa/run-s20.mjs')), 'sw.js precaches outpostEvents.js; package.json + tests + QA script for S20 exist');
  ok(/cam-playback/.test(q20) && /clipSeek/.test(q20) && /dragSlider\('down'\)/.test(q20) && /outpost-choice/.test(q20) && /OUTPOST_START/.test(q20) && /timeout/.test(q20) && /1280, 800/.test(q20) && /reduceMotion/.test(q20) && /appErrors/.test(q20), 'qa:s20 drives the clip scrubber (seek/drag/keyboard), outpost card choice/live start/timeout, EN, reduce motion, 1280 and error check');
  ok(!/outpostEvents|outpostSchedule|outpostChoose/.test(read('scripts/balance-sim.mjs')) && !/outpostEvents|outpostSchedule|outpostChoose/.test(read('scripts/balance-s16.mjs')), 'S20 leaves the canonical sim and S16 probe untouched (timeout is neutral)');
}

console.log(`\n[43] Recorded sound samples — real thunder / rain / wind / sirens (CC0 / public domain)`);
{
  const as43 = read('src/audioSamples.js');
  const as43c = as43.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
  const au43 = read('src/audio.js');
  const sw43 = read('sw.js');
  const cred43 = read('assets/audio/CREDITS.md');
  const pkg43 = JSON.parse(read('package.json'));
  const qa43 = existsSync(join(ROOT, 'scripts/qa/run-sounds.mjs')) ? read('scripts/qa/run-sounds.mjs') : '';
  const s18c43 = read('scripts/qa/run-s18c.mjs');
  const s15j43 = read('scripts/qa/run-s15j.mjs');
  const keys43 = [...new Set([...as43.matchAll(/\.\/assets\/audio\/([a-z-]+)\.ogg/g)].map((m) => m[1]))].sort();
  const need43 = ['freezer-siren', 'intrusion-siren', 'piano-bgm', 'rain-bed', 'rain-heavy', 'rain-light', 'rain-storm', 'siren', 'thunder-distant', 'thunder-near', 'thunder-roll', 'wind-bed', 'wind-gust'];
  ok(/export const SAMPLE_URLS = \{/.test(as43) && /export const SAMPLE_KEYS = Object\.keys\(SAMPLE_URLS\);/.test(as43) && /export async function decodeSample\(ctx, url, fetchImpl\)/.test(as43) && /export function isSampleKey\(key\)/.test(as43), 'audioSamples.js: SAMPLE_URLS manifest + SAMPLE_KEYS + fail-soft decodeSample + isSampleKey exports');
  ok(!/window\.|document\.|AudioContext|new AudioContext|localStorage/.test(as43c), 'audioSamples.js is Node-safe: no top-level window / document / AudioContext / localStorage');
  ok(JSON.stringify(keys43) === JSON.stringify(need43), `audioSamples manifest maps the 13 recorded samples to assets/audio/*.ogg${JSON.stringify(keys43) === JSON.stringify(need43) ? '' : ` (got ${keys43.join(', ')})`}`);
  const badOgg43 = [];
  let audioBytes43 = 0;
  for (const key of need43) {
    const p = join(ROOT, 'assets', 'audio', `${key}.ogg`);
    if (!existsSync(p)) { badOgg43.push(`${key}:missing`); continue; }
    const sz = statSync(p).size;
    audioBytes43 += sz;
    const buf = readFileSync(p);
    const head = buf.subarray(0, 4).toString('latin1');
    const maxSz = key === 'piano-bgm' ? 1200000 : 400000;
    if (sz < 8000 || sz > maxSz || head !== 'OggS' || !buf.includes(Buffer.from('vorbis'))) badOgg43.push(`${key}:invalid(${sz})`);
  }
  ok(badOgg43.length === 0 && audioBytes43 < 2400000, `all 13 recorded Ogg Vorbis files exist in assets/audio/ and stay compact (${Math.round(audioBytes43 / 1024)} KB total)${badOgg43.length ? ` — ${badOgg43.join(', ')}` : ''}`);
  ok(/\| File in `assets\/audio\/` \| Sound \| Source recording \| Author \| Licence \| Source URL \|/.test(cred43) && /CC0 1\.0/.test(cred43) && /Public domain/.test(cred43) && need43.every((k) => cred43.includes(`\`${k}.ogg\``)) && /Ylmir/.test(cred43) && /IgnasD/.test(cred43) && /SketchMan3/.test(cred43) && /Heggyhomolit/.test(cred43) && /Yoiyami/.test(cred43) && /first-light-particles/.test(cred43), 'assets/audio/CREDITS.md lists every sample with source recording, author, permissive licence and URL');
  ok(/import \{ SAMPLE_URLS, decodeSample \} from '\.\/audioSamples\.js';/.test(au43) && /_preloadSamples\(\) \{/.test(au43) && /_loadSample\(key\) \{/.test(au43) && /_playSample\(key, gain = 0\.5, \{ send = 0\.2, pan = 0, rate = 1, when = 0, bus = .sfx. \} = \{\}\)/.test(au43) && /_enableSampleBed\(key, bed\) \{/.test(au43) && /this\.samples\[key\] = buf;/.test(au43) && /this\._loadSample\(key\);\s*return false;/.test(au43), 'audio.js: imports the sample manifest, preloads/decodes once, plays recorded samples, switches live beds and returns false on miss');
  ok(/const cfg = k === 'near' \? \{ gain: 0\.5, send: 0\.36 \}[\s\S]{0,420}if \(this\._playSample\(`thunder-\$\{k\}`, cfg\.gain, \{ send: cfg\.send, bus: .amb. \}\)\) return;[\s\S]{0,140}renderThunder\(k, \{ seed:/.test(au43) && /if \(this\._playSample\(`rain-\$\{k\}`, cfg\.gain, \{ send: cfg\.send, bus: .amb. \}\)\) return;[\s\S]{0,140}renderRainOneShot\(k, \{ seed:/.test(au43) && /const gustBase = sky === 'storm' \? 0\.46 : sky === 'heavy' \? 0\.29 : 0\.36;\s*const gustGain = gustBase \* Math\.max\(0, Number\(vol\) \|\| 0\);\s*if \(this\._playSample\('wind-gust', gustGain, \{ send: 0\.22, bus: .amb. \}\)\) return;[\s\S]{0,150}renderWindGust\(\{ seed:/.test(au43), 'thunder / rain / wind-gust play recorded samples first and keep the synthesised renderers as fallback');
  ok(/if \(this\._playSample\('siren', 0\.35, \{ send: 0\.2 \}\)\) return;[\s\S]{0,420}this\._playBuffer\(buf, 0, 0\.19, \{ send: 0\.2 \}\);/.test(au43) && /if \(this\._playSample\('intrusion-siren', 0\.18, \{ send: 0\.25 \}\)\) return;[\s\S]{0,420}this\._playBuffer\(buf, 0, 0\.1, \{ send: 0\.25 \}\);/.test(au43) && /if \(this\._playSample\('freezer-siren', 0\.12, \{ send: 0\.24 \}\)\) return;[\s\S]{0,420}this\._playBuffer\(buf, 0, 0\.078, \{ send: 0\.24 \}\);/.test(au43), 'all three sirens play the real Whelen recordings first and keep the _sirenBuffer fallback');
  ok(/this\._enableSampleBed\('rain-bed', this\.rainBed\);/.test(au43) && /this\._enableSampleBed\('wind-bed', this\.windBed\);/.test(au43) && /if \(key === 'rain-bed' && this\.rainBed\) this\._enableSampleBed\('rain-bed', this\.rainBed\);/.test(au43) && /if \(key === 'wind-bed' && this\.windBed\) this\._enableSampleBed\('wind-bed', this\.windBed\);/.test(au43), 'recorded rain/wind beds replace the synth loops on start and when the sample finishes decoding');
  ok(sw43.includes("'./src/audioSamples.js'") && need43.every((k) => sw43.includes(`'./assets/audio/${k}.ogg'`)), 'sw.js PRECACHE lists audioSamples.js and all 13 recorded Ogg files');
  ok(au43.includes('_syncPianoBgm()') && au43.includes("this.samples['piano-bgm']") && au43.includes('this.pianoBgm = { src, g, out };') && au43.includes('_connectPianoBgm') && au43.includes('PIANO_BGM_TRIM') && au43.includes('pianoBgmGain') && au43.includes('_applyPianoBgmGain()'), 'audio.js: looping piano-bgm sample bed follows the profile gain (pianoBgmGain), mute and pianoOn/reduce motion');
  ok(pkg43.scripts['qa:sounds'] === 'node scripts/qa/run-sounds.mjs' && existsSync(join(ROOT, 'tests/audioSamples.test.mjs')) && existsSync(join(ROOT, 'scripts/qa/run-sounds.mjs')), 'package.json + tests/audioSamples.test.mjs + QA script for recorded sounds exist');
  ok(/all 13 recorded samples decode/.test(qa43) && /recorded rain\/wind beds are looping/.test(qa43) && /piano background loop/.test(qa43) && /every recorded cue plays its sample/.test(qa43) && /thunderRoll and siren are audible on the real bus/.test(qa43) && /mute silences the recorded beds/.test(qa43) && /missing samples fall back to the synth renderers/.test(qa43) && /profile-sounds/.test(qa43) && /incident=0/.test(qa43), 'qa:sounds covers decode/durations, bed swap, every cue, real bus level, mute, synth fallback and console errors');
  ok(/usedSample: await b\.eval/.test(s18c43) && /thunder cues play the recorded clips \(near \/ roll \/ distant\)/.test(s18c43) && /rec\.loaded === 13/.test(s18c43), 'qa:s18c now asserts the recorded thunder clips and bed swap on the real bus (replaces synth-only pan-travel check)');
  ok(/siren\.peak >= 0\.58 && siren\.peak <= 0\.84 && intr\.peak >= 0\.40 && intr\.peak <= 0\.60 && frz\.peak >= 0\.30 && frz\.peak <= 0\.47/.test(s15j43), 'qa:s15j keeps the signed-off siren loudness bands unchanged');
}

console.log(`\n[44] DECISION MATRIX popup — current situation + response options (S22)`);
{
  const dm44 = read('src/decisionMatrix.js');
  const dm44c = dm44.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
  const art44 = read('src/ui/situationArt.js');
  const pop44 = read('src/ui/decisionPopup.js');
  const pop44c = pop44.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
  const m44 = read('src/main.js');
  const i44 = read('src/i18n.js');
  const c44 = read('styles/components.css');
  const au44 = read('src/audio.js');
  const sw44 = read('sw.js');
  const pkg44 = JSON.parse(read('package.json'));
  const q44 = read('scripts/qa/run-s22.mjs');
  ok(/export function pendingDecision\(state\)/.test(dm44) && /export const DECISION_CUES = Object\.freeze\(\{/.test(dm44) && /export const DECISION_ART_KEYS = Object\.freeze\(\{/.test(dm44) && /export const DECISION_AUTO_STEPS = \['decide', 'locate', 'isolate', 'patch', 'test'\]/.test(dm44) && /export function decisionArtKey\(/.test(dm44) && /export function decisionCue\(/.test(dm44), 'decisionMatrix.js: pure pendingDecision resolver + cue/art maps + decisionArtKey/decisionCue exports');
  ok(!/document\.|window\.|Math\.random|Date\.now|performance\.now|setTimeout|localStorage|AudioContext/.test(dm44c), 'decisionMatrix.js is pure / Node-safe: no DOM, clock, random, timer or storage');
  ok(/kind: 'crisis'/.test(dm44) && /kind: 'home'/.test(dm44) && /kind: 'visitor'/.test(dm44) && /kind: 'outpost'/.test(dm44) && /h\.kind === 'leak' && DECISION_AUTO_STEPS\.includes\(h\.step\)/.test(dm44) && /crisis > home leak|Priority: crisis > home leak/.test(dm44) && /ev\.kind === 'knock'/.test(dm44) === false && /choiceAvailability\(state, crisis, ch\.id\)/.test(dm44) && /homeChoices\(state\)/.test(dm44) && /outpostChoices\(state\)/.test(dm44) && /visitorChoices\(state\)/.test(dm44), 'decisionMatrix.js: priority crisis > home leak (actionable steps only) > visitor > outpost, reads real availability, leaves knock to its own popup');
  const cueKeys44 = [...dm44.matchAll(/'(crisis|home|outpost|visitor):[a-z_]+': '(?!decision\.art)/g)];
  ok(cueKeys44.length === 16 && /visitor:visitor': 'visitorArrive'/.test(dm44) && /home:leak': 'drip'/.test(dm44) && /crisis:backup_corrupt': 'backupArpeggio'/.test(dm44), 'decisionMatrix.js: 16 situation cues mapped to existing/new synth cues');
  ok(/export function drawSituation\(ctx, situation, state, ms, labels\)/.test(art44) && /export const SITUATION_ART_KEYS = Object\.keys\(SCENES\)/.test(art44) && ['storm_outage', 'perimeter_breach', 'thermal_spike', 'sensor_drift', 'service_crash', 'supply_freeze', 'blight_outbreak', 'battery_thermal', 'backup_corrupt', 'leak', 'gate_dog', 'parcel_drop', 'greenhouse_tarp', 'inverter_fan', 'radio_call', 'visitor'].every((k) => new RegExp(`  ${k}: scene[A-Z]`).test(art44)), 'situationArt.js: 16 painted Canvas 2D scenes keyed by situation');
  ok(!/<img|new Image|\.png|\.jpg|\.jpeg|<audio|new Audio|https?:\/\//.test(art44 + pop44) && /if \(typeof fn !== 'function'\)/.test(art44) && /ms > 0 \? ms : 0/.test(art44), 'situationArt.js + decisionPopup.js: procedural Canvas only (no raster / external media), static frame when ms = 0');
  ok(/export function createDecisionPopup\(modalRoot\)/.test(pop44) && /role="dialog" aria-modal="true"/.test(pop44) && /drawSituation\(ctx, dec\.artKey, state, ms, labels\)/.test(pop44) && /data-action="decision-later"/.test(pop44) && /data-action="\$\{esc\(ch\.action\)\}"/.test(pop44) && /has-decision-modal/.test(pop44) && /e\.key !== 'Tab'/.test(pop44) && /isReduced\(state\)/.test(pop44) && /decisionArtKey\(dec\.situation\)/.test(pop44) && !/crisis-choice|home-choice|outpost-choice|visitor-choice/.test(pop44c), 'decisionPopup.js: single-layer popup, Canvas scene, real resolver choices via data-action, decision-later, focus trap, reduce-motion static frame');
  ok(/import \{ createDecisionPopup \} from '\.\/ui\/decisionPopup\.js';/.test(m44) && /import \{ pendingDecision \} from '\.\/decisionMatrix\.js';/.test(m44) && /const decisionPopup = createDecisionPopup\(/.test(m44) && /function canAutoOpenDecision\(\)/.test(m44) && /function openDecisionNow\(\)/.test(m44) && /function closeDecisionIfOpen\(\)/.test(m44) && /decisionPopup\.open\(state, dec\)/.test(m44) && /audio\.play\(dec\.cue\)/.test(m44) && /dismissedDecisionKey/.test(m44) && /modalKind = 'decision';/.test(m44) && /else if \(modalKind === 'decision'\)/.test(m44) && /case 'decision-later':/.test(m44) && /canAutoOpenDecision\(\)\) openDecisionNow\(\)/.test(m44), 'main.js: auto-open resolver wiring, modalKind decision, decide-later remembers the dismissed key, cue playback, closeModal branch');
  ok(m44.indexOf('const decNow = pendingDecision(state);') > 0 && m44.indexOf('const decNow = pendingDecision(state);') < m44.indexOf('// S17e: flush a deferred AI report auto-open'), 'main.js: DECISION MATRIX flush runs before the deferred AI report auto-open (single layer, no stacking)');
  ok((m44.match(/closeDecisionIfOpen\(\);/g) || []).length >= 4, 'main.js: every real choice handler (crisis/home/outpost/visitor) closes the decision popup through closeDecisionIfOpen');
  const need44 = ['decision.kicker', 'decision.later', 'decision.canvas.feed', 'decision.canvas.clock',
    'decision.art.storm_outage', 'decision.art.perimeter_breach', 'decision.art.thermal_spike', 'decision.art.sensor_drift', 'decision.art.service_crash', 'decision.art.supply_freeze', 'decision.art.blight_outbreak', 'decision.art.battery_thermal', 'decision.art.leak', 'decision.art.gate_dog', 'decision.art.parcel_drop', 'decision.art.greenhouse_tarp', 'decision.art.inverter_fan', 'decision.art.radio_call', 'decision.art.visitor'];
  const missing44 = need44.filter((k) => !new RegExp(`'${k.replace(/\./g, '\\.')}': \\['[^']+', '[^']+'\\]`).test(i44));
  ok(missing44.length === 0, `i18n: decision popup shell + 16 situation captions have TH + EN${missing44.length ? ` (missing: ${missing44.join(', ')})` : ''}`);
  ok(/\.modal\.decision-modal \{/.test(c44) && /\.decision-canvas \{/.test(c44) && /\.decision-choices \{/.test(c44) && /\.decision-choice \{/.test(c44) && /\.decision-choice-s \{/.test(c44) && /\.decision-choice-why \{/.test(c44) && /\.decision-choice\.is-disabled/.test(c44) && /body\.has-decision-modal \{/.test(c44) && /@keyframes decision-pulse/.test(c44) && /prefers-reduced-motion: reduce/.test(c44), 'components.css: decision card, Canvas wrap/scanlines, choices grid, disabled reason style, body lock, reduce-motion');
  const newCues44 = ['heatPing', 'sensorBeep', 'serverDown', 'blightAlert', 'dogBark', 'parcelThud', 'fanRattle', 'radioStatic'];
  ok(newCues44.every((n) => new RegExp(`  _${n}\\(\\) \\{`).test(au44) && au44.includes(`case '${n}':`) && au44.includes(`this._${n}();`)) && /export const MOODED_SFX = \['click', 'relay', 'info', 'warn', 'jobDone', 'levelup', 'backup', 'backupArpeggio', 'fanfare'\];/.test(au44), 'audio.js: 8 new synthesised situation cues wired into play(); MOODED_SFX list untouched');
  ok(sw44.includes("'./src/decisionMatrix.js'") && sw44.includes("'./src/ui/decisionPopup.js'") && sw44.includes("'./src/ui/situationArt.js'") && /DECISION MATRIX popup/.test(read('AGENTS.md')), 'sw.js PRECACHE lists all three new modules; AGENTS.md documents the DECISION MATRIX popup exception');
  ok(pkg44.scripts['qa:s22'] === 'node scripts/qa/run-s22.mjs' && existsSync(join(ROOT, 'tests/s22.test.mjs')) && existsSync(join(ROOT, 'scripts/qa/run-s22.mjs')), 'package.json qa:s22 + tests/s22.test.mjs + scripts/qa/run-s22.mjs exist');
  ok(/getImageData/.test(q44) && /decision-later/.test(q44) && /crisis-choice/.test(q44) && /home-choice/.test(q44) && /visitor-choice/.test(q44) && /outpost-choice/.test(q44) && /reduceMotion/.test(q44) && /decision\.kicker/.test(q44) && /1280, 800/.test(q44) && /1920, 1080/.test(q44) && /appErrors/.test(q44) && /profile-s22/.test(q44), 'qa:s22 drives crisis / disabled choice / decide-later fallback / leak steps / visitor / outpost through the real loop, checks canvas pixels, EN + reduce motion, 1280/1440/1920 and errors');
  ok(!/decisionMatrix|pendingDecision|decisionPopup|decision-modal/.test(read('scripts/balance-sim.mjs')) && !/decisionMatrix|pendingDecision|decisionPopup|decision-modal/.test(read('scripts/balance-s16.mjs')), 'S22 leaves the canonical sim and S16 probe untouched (UI/flow only)');
}

console.log(`\n[45] Cyber Signal Budget — AI observer, feed-only digest + alert cooldowns (S23)`);
{
  const cs45 = read('src/cyberSignal.js');
  const cs45c = cs45.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
  const ci45 = read('src/cyberImpact.js');
  const ca45 = read('src/cyberAi.js');
  const cb45 = read('src/cyber.js');
  const sm45 = read('src/simulation.js');
  const ui45 = read('src/ui/cyber.js');
  const mn45 = read('src/main.js');
  const i45 = read('src/i18n.js');
  const css45 = read('styles/cyber.css');
  const sw45 = read('sw.js');
  const pkg45 = JSON.parse(read('package.json'));
  const q45 = read('scripts/qa/run-s23.mjs');
  ok(/export function summarizeSignal\(/.test(cs45) && /export function nearMissOf\(/.test(cs45) && /export function incidentGroupsFromLog\(/.test(cs45) && /export function stepCyberSignal\(/.test(cs45) && /export function cyberSignalStatus\(/.test(cs45) && /export function defaultCyberSignalState\(/.test(cs45) && /export function hydrateCyberSignal\(/.test(cs45) && /export function ensureCyberSignal\(/.test(cs45), 'cyberSignal.js: summarize/near-miss/incident-grouping/step/status/default/hydrate/ensure exports');
  ok(!/document\.|window\.|Math\.random|Date\.now|performance\.now|setTimeout|localStorage|AudioContext/.test(cs45c), 'cyberSignal.js is pure / Node-safe: no DOM, clock, random, timer or storage');
  ok(/CYBER_SIGNAL_WINDOW_MIN = 1440/.test(cs45) && /CYBER_SIGNAL_DIGEST_AT_MIN = 360/.test(cs45) && /CYBER_SIGNAL_EXPOSURE_MIN = 3/.test(cs45) && /CYBER_SIGNAL_EXPOSURE_COOLDOWN = 2880/.test(cs45) && /CYBER_SIGNAL_INCIDENT_COOLDOWN = 2880/.test(cs45) && /CYBER_SIGNAL_INCIDENT_WINDOW_MIN = 90/.test(cs45) && /CYBER_AI_SIGNAL_COOLDOWN = 2880/.test(cs45), 'cyberSignal.js: budget constants — digest 06:00 daily, near-miss ≥3 in 48h, breach/propose cooldowns 2 game days, incident window 90 min');
  ok(/CYBER_ATTACK_STOPPERS\[entry\.attackId\]/.test(cs45) && /entry\.breached !== false/.test(cs45) && /stoppers\.includes\(entry\.layer\)/.test(cs45), 'cyberSignal.js: near-miss counts only real stopper layers of a blocked attack');
  ok(/perCause \? `CYBER_BREACH_AUTO:\$\{attack\.id\}` : `CYBER_BREACH:\$\{clock\}:\$\{attack\.id\}`/.test(ci45) && /perCause \? CYBER_SIGNAL_INCIDENT_COOLDOWN : 0/.test(ci45) && /state\.incident && state\.incident\.status === 'active'/.test(ci45), 'cyberImpact.js: auto breach alerts budgeted per cause; bench + Incident Zero keep per-clock keys with cooldown 0');
  ok(/sig\.lastPropose && sig\.lastPropose\.attackId === entry\.attackId && clock - sig\.lastPropose\.atClock < CYBER_AI_SIGNAL_COOLDOWN/.test(ca45) && /sig\.lastPropose = \{ attackId: entry\.attackId, atClock: clock \}/.test(ca45), 'cyberAi.js: AUTO monitor proposes the same cause at most once per cooldown');
  ok(/signal: \{/.test(cb45) && /lastPropose: null/.test(cb45) && /out\.signal = \{/.test(cb45) && /clampInt\(sg\.lastDigestBlocked, 0, 1e9, 0\)/.test(cb45), 'cyber.js: signal block in defaultCyberState + sanitized hydration (old saves → inert default)');
  ok(/stepCyberSignal\(state, seed, events\)/.test(sm45) && /from '\.\/cyberSignal\.js'/.test(sm45), 'simulation.js: stepCyberSignal wired into stepMinute');
  ok(/aiSignal: \$\('\[data-b="aiSignal"\]'\)/.test(ui45) && /renderSignal\(state\)/.test(ui45) && /cyberSignalStatus/.test(ui45) && /cyber\.signal\.line/.test(ui45), 'ui/cyber.js: AI SIGNAL line rendered from cyberSignalStatus inside the OVERRIDE row');
  ok(/key\.startsWith\('CYBER_SIGNAL_'\)/.test(mn45), 'main.js: CYBER_SIGNAL_ events are feed-only (no sound, no toast)');
  for (const k of ['cyber.signal.label', 'cyber.signal.line', 'cyber.signal.tip', 'cyber.signal.digestCause', 'alert.cyber_signal_digest', 'alert.cyber_signal_exposure']) {
    ok(new RegExp(`'${k.replace(/\./g, '\\.')}'\\s*:`).test(i45), `i18n: ${k} present (TH/EN)`);
  }
  ok(/alert\.cyber_signal_digest/.test(i45) && /alert\.cyber_signal_exposure/.test(i45) && /cyber\.signal\.digestCause/.test(i45), 'i18n: alertText resolves the two signal alerts');
  ok(/\.cyber-ai \.ai-signal \{/.test(css45) && /\.ai-signal\.is-alarm/.test(css45) && /align-items: center; gap: 6px/.test(css45), 'cyber.css: .ai-signal shares the OVERRIDE row (fixed height, alarm tone)');
  ok(/'\.\/src\/cyberSignal\.js'/.test(sw45), 'sw.js PRECACHE lists src/cyberSignal.js');
  ok(pkg45.scripts['qa:s23'] === 'node scripts/qa/run-s23.mjs' && existsSync(join(ROOT, 'tests/s23.test.mjs')) && existsSync(join(ROOT, 'scripts/qa/run-s23.mjs')), 'package.json qa:s23 + tests/s23.test.mjs + scripts/qa/run-s23.mjs exist');
  ok(/aiSignal/.test(q45) && /alert\.cyber_signal_digest/.test(q45) && /1440, 900/.test(q45) && /1280, 800/.test(q45) && /1920, 1080/.test(q45) && /appErrors/.test(q45) && /profile-s23/.test(q45), 'qa:s23 drives the signal line / bench breach / silent digest / EN + 1280/1440/1920 and errors');
}

console.log(`\n[46] Scope M — The Origin Will: prologue, predecessor archive, narrative layer + loss causes`);
{
  const os46 = read('src/originStory.js');
  const ospure = os46.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
  const pr46 = read('src/ui/prologue.js');
  const p46 = read('src/ui/prologue.js');
  const mn46 = read('src/main.js');
  const st46 = read('src/state.js');
  const sm46 = read('src/simulation.js');
  const he46 = read('src/homeEvents.js');
  const vi46 = read('src/visitors.js');
  const tt46 = read('src/ui/title.js');
  const ab46 = read('src/ui/about.js');
  const wr46 = read('src/ui/warRoom.js');
  const kd46 = read('src/ui/knockDecision.js');
  const i46 = read('src/i18n.js');
  const ih46 = read('index.html');
  const css46 = read('styles/prologue.css');
  const sw46 = read('sw.js');
  const pkg46 = JSON.parse(read('package.json'));
  const q46 = read('scripts/qa/run-origin-story.mjs');
  ok(/export const PROLOGUE_FRAMES = \[/.test(os46) && /export function defaultOriginState\(\)/.test(os46) && /export function hydrateOrigin\(/.test(os46) && /export const ARCHIVE_BEATS = \[/.test(os46) && /export function stepOriginStory\(/.test(os46) && /export function knockNarrative\(/.test(os46) && /export function visitorNarrative\(/.test(os46) && /export function visitorResultEchoKey\(/.test(os46) && /export const DAY90_EPILOGUE_KEY/.test(os46) && /export function cropDeathCause\(/.test(os46) && /export function spoilageCause\(/.test(os46), 'originStory.js: prologue frames, origin hydrate, archive beats/step, knock/visitor narratives, Day-90 epilogue, crop/spoil causes exported');
  ok(!/document\.|window\.|Math\.random|Date\.now|performance\.now|setTimeout|localStorage|AudioContext/.test(ospure), 'originStory.js is pure / Node-safe: no DOM, clock, random, timer or storage');
  ok(/createPrologue/.test(pr46) && /PROLOGUE_REVEAL_MS = 1150/.test(pr46) && /completeLine\(\)/.test(pr46) && /skipAll\(\)/.test(pr46) && /prefers-reduced-motion/.test(pr46) && /e\.key !== 'Tab'/.test(pr46) && /onDone/.test(pr46), 'ui/prologue.js: 4-frame overlay controller with typewriter, complete-then-advance, skip-all, focus trap, reduce-motion instant reveal and onDone');
  ok(p46 === pr46 && /addEventListener\('click', onRootClick\)/.test(pr46), 'ui/prologue.js click-anywhere advances (buttons handled by delegated actions)');
  ok(/SAVE_VERSION = 1/.test(st46) && /origin: defaultOriginState\(\)/.test(st46) && /raw\.origin = hydrateOrigin\(raw\.origin/.test(st46), 'state.js: origin defaults + defensive hydrate, SAVE_VERSION stays 1 (old saves keep working)');
  ok(/stepOriginStory\(state, seed, events\)/.test(sm46) && /titleParams: \{ temp: round\(F\.tempC, 1\), cause: spoilageCause\(state\) \}/.test(sm46) && /titleParams: \{ plot: plot\.id, cause: cropDeathCause\(plot, state\) \}/.test(sm46), 'simulation.js: archive step wired; freezer/crop alerts carry the real in-world cause');
  ok(/narrative: narr/.test(he46) && /narrative: \{/.test(vi46) && /visitorResultEchoKey\(persona, choice, timeout, chain\)/.test(vi46), 'homeEvents.js + visitors.js: knock/visitor logs store the context narrative + real outcome echo');
  ok(/set\('titlePrologue', t\('title\.btn\.prologue'\)\)/.test(tt46) && /data-action="open-prologue"/.test(ab46) && /about\.prologue\.btn/.test(ab46), 'title.js + about.js: title PROLOGUE button label + About replay button');
  ok(/knockNarrative\(state, h\)/.test(wr46) && /visitorNarrative\(state, stay\)/.test(wr46) && /knockNarrative\(state, ev\)/.test(kd46) && /t\(narr\.signalKey\)/.test(kd46) && !/priceKey/.test(kd46), 'warRoom.js + knockDecision.js: live cards render signal → motive → echo (visitor also price); popup never renders a pre-choice price or variant');
  ok(/!prologue\.isOpen\(\)/.test(mn46) && /prologue\.isOpen\(\)/.test(mn46) && /function enterRunIntro\(freshRun\)/.test(mn46) && /PROLOGUE_BYPASS/.test(mn46) && /key\.startsWith\('ARCHIVE:'\)/.test(mn46) && /shell\.toast\(alertText\(ev\.alert, state\), 'info', 6000\)/.test(mn46) && /t\(DAY90_EPILOGUE_KEY\)/.test(mn46) && /case 'open-prologue':/.test(mn46) && /case 'prologue-advance':/.test(mn46) && /case 'prologue-skip':/.test(mn46), 'main.js: single-layer guards, fresh-run auto-show/replay, quiet ARCHIVE info toast, victory epilogue, delegated actions');
  ok(/modalPaused = [^\n]*prologue\.isOpen\(\)/.test(mn46) && /if \(prologue\.isOpen\(\)\) \{[\s\S]{0,500}prologue\.skipAll\(\)/.test(mn46) && /prologue\.skipAll\(\)[\s\S]{0,200}prologue\.advance\(\)/.test(mn46) && /case 'confirm': \{[\s\S]{0,300}prologueOpen/.test(mn46), 'main.js: loop pauses while prologue is open; Esc/gamepad back+skip; Space/Enter/A advance');
  ok(/id="prologue"/.test(ih46) && /styles\/prologue\.css/.test(ih46) && /data-action="open-prologue" data-b="titlePrologue"/.test(ih46) && /data-action="prologue-skip"/.test(ih46) && /data-action="prologue-advance"/.test(ih46), 'index.html: prologue overlay markup, stylesheet link and title PROLOGUE button');
  ok(/\.prologue \{[\s\S]*z-index: 165/.test(css46) && /\.prologue\.hidden \{ display: none !important; \}/.test(css46) && /prefers-reduced-motion: reduce/.test(css46) && /data-reduce-motion='on'/.test(css46) && !/url\(/.test(css46), 'prologue.css: z 165 overlay layer (above title, below modals), hidden rule, reduce-motion kill switch, no url()');
  const keys46 = [
    'prologue.kicker', 'prologue.aria', 'prologue.step', 'prologue.skipHint', 'prologue.skip', 'prologue.next', 'prologue.begin',
    'prologue.f0.tag', 'prologue.f0.title', 'prologue.f0.body', 'prologue.f1.tag', 'prologue.f1.title', 'prologue.f1.body',
    'prologue.f2.tag', 'prologue.f2.title', 'prologue.f2.body', 'prologue.f3.tag', 'prologue.f3.title', 'prologue.f3.body',
    'title.btn.prologue', 'about.prologue.btn', 'modal.victory.epilogue',
  ];
  for (const id of ['day1', 'day7', 'day30', 'day60', 'after_crisis', 'day90']) keys46.push(`alert.archive.${id}`);
  for (const part of ['signal.lightsOn', 'signal.lightsOnRain', 'signal.dark', 'signal.darkRain', 'signal.blackout', 'motive.lightsOn', 'motive.dark', 'price.openLightsOn', 'price.openDark', 'price.talk', 'price.ignore', 'echo.lightsOn', 'echo.dark']) keys46.push(`home.knock.narr.${part}`);
  for (const part of ['signal.normal', 'signal.rain', 'signal.storm', 'signal.blackout', 'signal.rare', 'signal.return', 'mae.signal.rain', 'mae.signal.blackout', 'mae.signal.return', 'mae.signal.normal', 'motive.mae', 'motive.somsak', 'motive.tao', 'motive.fah', 'motive.kosin', 'motive.hood', 'motive.courier', 'price.kind', 'price.needy', 'price.unknown', 'echo.kind', 'echo.needy', 'echo.unknown', 'result.greetKind', 'result.greetKindChain', 'result.greetHostile', 'result.turnKind', 'result.turnHostile', 'result.ignore']) keys46.push(`visitor.narr.${part}`);
  for (const id of ['drought', 'waterlogged', 'blight', 'nutrient', 'ready_rot', 'ready_dry', 'weak']) keys46.push(`alert.crop_died.cause.${id}`);
  for (const id of ['blackout', 'relay_off', 'thermal', 'heat', 'warm']) keys46.push(`alert.spoil.cause.${id}`);
  const miss46 = keys46.filter((k) => !new RegExp(`'${k.replace(/\./g, '\\.')}': \\['[^']+', '[^']+'\\]`).test(i46));
  ok(miss46.length === 0, `i18n: Scope M keys have TH + EN${miss46.length ? ` (missing: ${miss46.join(', ')})` : ''}`);
  ok(/if \(key === 'alert\.freezer_warn' \|\| key === 'alert\.freezer_critical'\)/.test(i46) && /if \(key === 'alert\.crop_died' \|\| key === 'alert\.crop_rot'\)/.test(i46) && /alert\.spoil\.cause\./.test(i46) && /alert\.crop_died\.cause\./.test(i46), 'i18n: alertText resolves the in-world spoilage/crop causes');
  ok(/\.dm-narr \{/.test(css46) && /\.dm-narr-line\.is-signal/.test(css46) && /\.knock-narr \{/.test(css46), 'prologue.css: narrative block styles for the decision cards / knock popup');
  ok(/'\.\/styles\/prologue\.css'/.test(sw46) && /'\.\/src\/originStory\.js'/.test(sw46) && /'\.\/src\/ui\/prologue\.js'/.test(sw46), 'sw.js PRECACHE lists styles/prologue.css, src/originStory.js, src/ui/prologue.js');
  ok(pkg46.scripts['qa:origin'] === 'node scripts/qa/run-origin-story.mjs' && existsSync(join(ROOT, 'tests/originStory.test.mjs')) && existsSync(join(ROOT, 'scripts/qa/run-origin-story.mjs')), 'package.json qa:origin + tests/originStory.test.mjs + scripts/qa/run-origin-story.mjs exist');
  ok(/prologue/.test(q46) && /titleSetupStart|title-setup-start/.test(q46) && /archive/.test(q46) && /reduceMotion/.test(q46) && /knockNarrative|data-b="knockNarr"|dmNarr/.test(q46) && /appErrors/.test(q46) && /profile-origin/.test(q46), 'qa:origin drives prologue auto-show/replay/skip, archive alert, knock/visitor narrative, reduce motion and errors');
  ok(!/originStory|prologue|Origin Will/.test(read('scripts/balance-sim.mjs')) && !/originStory|prologue|Origin Will/.test(read('scripts/balance-s16.mjs')), 'Scope M leaves the canonical sim + S16 probe untouched (narrative only, no balance changes)');
}

// ── [45] AUTO LIGHTS ──────────────────────────────────────────────────────────
console.log('\n[45] auto lights');
{
  const sim44 = read('src/simulation.js');
  const st44 = read('src/state.js');
  const main44 = read('src/main.js');
  const life44 = read('src/ui/lifeOps.js');
  const i18n44 = read('src/i18n.js');
  ok(sim44.includes('export function autoLightsWantOn(') && sim44.includes('export function applyAutoLights(') && sim44.includes('stepAutoLights(state, seed, events); // setting-gated') && sim44.includes("setRelay(state, seed, 'LIGHTS', want, 'auto')"), 'simulation.js: auto lights helpers flip the LIGHTS relay by auto at the 18:00/06:00 boundary');
  ok(st44.includes('autoLights: false') && st44.includes("typeof raw.settings.autoLights !== 'boolean'"), 'state.js: settings.autoLights defaults off and hydrates as a boolean');
  ok(life44.includes('toggle-auto-lights') && main44.includes("case 'toggle-auto-lights':") && main44.includes('toggleAutoLights()') && main44.includes('applyAutoLights(state, seed, ev)') && main44.includes('state.settings.autoLights = keep.autoLights'), 'LIFE settings toggle + main.js action apply auto lights immediately when enabled');
  ok(i18n44.includes("'life.settings.autoLights'") && i18n44.includes("'toast.auto_lights_on'") && existsSync(join(ROOT, 'tests/autoLights.test.mjs')), 'TH/EN copy for the auto-lights toggle + tests/autoLights.test.mjs exist');
}

// ── [46] S25 NOTIFICATION EFFECTS ─────────────────────────────────────────────
console.log('\n[46] notification effects (toast / modal / backdrop / banner)');
{
  const nCssPath = 'styles/notify.css';
  const nCss = read(nCssPath);
  const nHtml = read('index.html');
  const nSw = read('sw.js');
  const nShell = read('src/ui/shell.js');
  const nDec = read('src/ui/decisionPopup.js');
  const nTests = read('tests/notifyFx.test.mjs');
  const nQa = read('scripts/qa/run-notify-fx.mjs');
  const nPkg = JSON.parse(read('package.json'));
  ok(/<link\s+rel="stylesheet"\s+href="\.\/styles\/notify\.css"\s*\/>/.test(nHtml) && nHtml.indexOf('styles/prologue.css') < nHtml.indexOf('styles/notify.css'), 'index.html links ./styles/notify.css last (after prologue.css)');
  ok(nSw.includes("'./styles/notify.css'"), 'sw.js PRECACHE lists ./styles/notify.css');
  ok(nCss.includes('@keyframes nt-toast-in') && nCss.includes('@keyframes nt-toast-in-crit') && nCss.includes('@keyframes nt-toast-life') && nCss.includes('@keyframes nt-toast-out') && nCss.includes('@keyframes nt-backdrop-scan') && nCss.includes('@keyframes nt-modal-scan') && nCss.includes('@keyframes nt-art-in') && nCss.includes('@keyframes nt-banner-pulse'), 'notify.css defines the toast / backdrop / modal / art / banner effect keyframes');
  ok(/#toast-root \.toast::after\s*\{[^}]*animation:\s*nt-toast-life var\(--toast-life,/s.test(nCss) && /el\.style\.setProperty\('--toast-life',\s*`\$\{ms\}ms`\)/.test(nShell), 'toast lifetime bar is wired to the same ms as the dismiss timer (--toast-life)');
  ok(/class="modal-backdrop\$\{tone \? ` is-\$\{esc\(tone\)\}` : ''\}"/.test(nShell) && /class="modal-backdrop decision-backdrop is-\$\{esc\(dec\.severity \|\| 'info'\)\}"/.test(nDec), 'backdrops carry the tone/severity class (modal-backdrop is-*, decision-backdrop is-*)');
  ok(nCss.includes("--nt-a: var(--crimson)") && nCss.includes("--nt-a: var(--amber)") && nCss.includes("--nt-a: var(--emerald)") && nCss.includes('--nt-glow2: rgba(167, 139, 250, 0.26)'), 'notify.css defines tone tokens for info/warn/critical/victory + AI report');
  ok(/@media \(prefers-reduced-motion: reduce\)[\s\S]*?#toast-root \.toast[\s\S]*?#modal-root \.modal[\s\S]*?animation:\s*none !important;/.test(nCss) && /html\[data-reduce-motion='on'\] #toast-root \.toast,[\s\S]*?html\[data-reduce-motion='on'\] #modal-root \.modal,[\s\S]*?animation:\s*none !important;/.test(nCss), 'notify.css disables every effect for OS prefers-reduced-motion and html[data-reduce-motion=on]');
  ok(!/url\(|@import|https?:\/\//i.test(nCss), 'notify.css uses no external assets or imports');
  ok(existsSync(join(ROOT, 'tests/notifyFx.test.mjs')) && nTests.includes('S25') && nPkg.scripts['qa:notify'] === 'node scripts/qa/run-notify-fx.mjs' && existsSync(join(ROOT, 'scripts/qa/run-notify-fx.mjs')), 'test:notifyFx + qa:notify + scripts/qa/run-notify-fx.mjs are wired');
  ok(/OUTPOST_DEBUG\.events/.test(nQa) && /modalFx/.test(nQa) && /nt-modal-in-crit/.test(nQa) && /nt-knock-in/.test(nQa) && /prefers-reduced-motion/.test(nQa) && /data-reduce-motion|reduceMotion/.test(nQa) && /profile-notify-fx/.test(nQa), 'qa:notify checks real toasts, about/knock/decision/AI report/victory modals, banner, reduced motion and errors');
}

// ── [47] S26: KNOCK REAL OUTCOMES + RESULT PHASE + CAM-01 INTRUDER ALERT ─────
console.log('\n[47] knock real outcomes + result phase + CAM-01 intruder alert (S26)');
{
  const he47 = read('src/homeEvents.js');
  const hePure47 = await import('../src/homeEvents.js');
  const kd47 = read('src/ui/knockDecision.js');
  const ia47 = read('src/ui/intruderAlert.js');
  const m47 = read('src/main.js');
  const wr47 = read('src/ui/warRoom.js');
  const i47 = read('src/i18n.js');
  const c47 = read('styles/components.css');
  const cr47 = read('styles/crisis.css');
  const sw47 = read('sw.js');
  const ag47 = read('AGENTS.md');
  const t47 = read('tests/s26.test.mjs');
  const q18a47 = read('scripts/qa/run-s18a.mjs');
  const q15c47 = read('scripts/qa/run-s15c.mjs');
  ok(['KNOCK_OUTCOMES', 'knockOutcome'].every((k) => hePure47[k] !== undefined) && hePure47.KNOCK_OUTCOMES.length === 10 && /export function knockOutcome\(variant, choice, opts = \{\}\)/.test(he47), 'homeEvents.js: pure knockOutcome classifier + 10 named outcome ids (gift / shared / repelled_injured / robbed_injured / killed / talk_gift / dismissed / scared / robbed_shed / missed)');
  ok(/const outcome = knockOutcome\(v, choice, \{ timeout, lightsOn, hpAfter: state\.operator\.hp \}\);/.test(he47) && /return \{ done, sfx, tone, choice, outcome \};/.test(he47) && /outcome: opts\.outcome \|\| null,/.test(he47) && /outcome, entry \};/.test(he47), 'homeEvents.js: applyHomeChoice classifies the outcome, finishHome stores it on the log entry, homeChoose returns outcome + entry');
  ok(/outcome === 'killed'/.test(he47) && /state\.status = 'defeat';/.test(he47) && /state\.defeatReason = 'COLLAPSED';/.test(he47) && /events\.push\(\{ type: 'system', code: 'defeat', reason: 'COLLAPSED' \}\);/.test(he47), 'homeEvents.js: a fatal knock ends the run with defeatReason COLLAPSED and pushes the system defeat event');
  ok(/if \(entry\.outcome\) params\.outcome = entry\.outcome;/.test(he47) && /\{ timeout: true, outcome: res\.outcome \|\| null \}/.test(he47), 'homeEvents.js: HOME_DONE alerts carry the outcome only when present (legacy saves stay unchanged), timeout path passes it through');
  ok(/fxHp\(state, -18\)/.test(he47) && /fxParts\(state, -2\)/.test(he47) && /fxDry\(state, -Math\.round\(state\.food\.kcalDry \* KNOCK_THIEF_STEAL_KCAL_FRAC\)\)/.test(he47), 'S26 keeps the exact knock effect expressions intact (no balance drift)');
  ok(/function renderResult\(state, entry\)/.test(kd47) && /function showResult\(state, entry\)/.test(kd47) && /data-knock="result"/.test(kd47) && /data-action="knock-result-ok"/.test(kd47) && /showResult \}/.test(kd47) && /home\.outcome\.\$\{outcome\}/.test(kd47) && /effectListText\(entry\.effects\)/.test(kd47) && /\.variant\b/.test(kd47) === false && /neighbor|stranger|thief/i.test(kd47) === false, 'knockDecision.js: single-layer RESULT phase (outcome text by stable id + effects + acknowledge), hidden variant still never leaked');
  ok(/import \{ createIntruderAlert \} from '\.\/ui\/intruderAlert\.js';/.test(m47) && /const intruderAlert = createIntruderAlert\(/.test(m47) && /function canAutoOpenIntruder\(\)/.test(m47) && /function openIntruderNow\(\)/.test(m47) && /modalKind = 'intruder';/.test(m47) && /pendingIntruderKey = camEv\.key;/.test(m47) && /else if \(modalKind === 'intruder'\)/.test(m47) && /intruderAlert\.close\(\);/.test(m47) && /case 'intruder-ok':/.test(m47), 'main.js: CAM-01 intruder popup opens on first detection, defers while another layer is up, acknowledges through closeModal + intruder-ok');
  ok(/let dismissedKnockKey = null;/.test(m47) && /function activeKnockKey\(\)/.test(m47) && /const kNow = activeKnockKey\(\);/.test(m47) && /kNow !== dismissedKnockKey && canAutoOpenKnock\(\)\) openKnockNow\(\)/.test(m47) && /if \(knockDeciding\) dismissedKnockKey = activeKnockKey\(\);/.test(m47) && /knockDecision\.showResult\(state, res\.entry\)/.test(m47) && /case 'knock-result-ok':/.test(m47), 'main.js: deferred knock auto-open (dismissedKnockKey + loop flush), result phase after every knock choice, knock-result-ok dispatch');
  ok((m47.match(/dismissedKnockKey = null; \/\/ S26: popup re-arm state belongs to the old run/g) || []).length === 2 && /pendingIntruderKey = null;\s+lastCamKey = '';/g.test(m47), 'main.js: both new-run paths reset the knock/intruder popup state');
  const need47 = ['home.outcome.gift', 'home.outcome.shared', 'home.outcome.repelled_injured', 'home.outcome.robbed_injured', 'home.outcome.killed', 'home.outcome.talk_gift', 'home.outcome.dismissed', 'home.outcome.scared', 'home.outcome.robbed_shed', 'home.outcome.missed',
    'home.result.kicker', 'home.result.title', 'home.result.effects', 'home.result.noEffects', 'home.result.death', 'home.result.ack', 'home.result.canvasLabel',
    'intruder.kicker', 'intruder.desc', 'intruder.canvasLabel', 'intruder.ack', 'war.home.logTitle'];
  const missing47 = need47.filter((k) => !new RegExp(`'${k.replace(/\./g, '\\.')}': \\['[^']+', '[^']+'\\]`).test(i47));
  ok(missing47.length === 0, `i18n: knock outcome / result / intruder / war-room log keys have TH + EN${missing47.length ? ` (missing: ${missing47.join(', ')})` : ''}`);
  ok(/const ocName = p\.outcome && hasKey\(`home\.outcome\.\$\{p\.outcome\}`\) \? t\(`home\.outcome\.\$\{p\.outcome\}`\) : '';/.test(i47), 'i18n: alertText headlines the named knock outcome when the alert carries one (legacy alerts unchanged)');
  ok(/export function createIntruderAlert\(modalRoot\)/.test(ia47) && /drawCctv\(canvas, state, 0, getCanvasTheme\(\), 'AUTO'\)/.test(ia47) && /role="dialog" aria-modal="true"/.test(ia47) && /data-action="intruder-ok"/.test(ia47) && /has-intruder-modal/.test(ia47) && /e\.key !== 'Tab'/.test(ia47) && !/requestAnimationFrame/.test(ia47) && !/neighbor|stranger|thief/i.test(ia47) && !/\.png|<img|new Image/.test(ia47), 'intruderAlert.js: single-layer popup, one static CCTV snapshot from real state (no double animation), focus trap, acknowledge button, no raster');
  ok(/\.knock-outcome \{/.test(c47) && /\.knock-death \{/.test(c47) && /\.knock-result-fx \{/.test(c47) && /\.modal\.intruder-modal \{/.test(c47) && /\.intruder-canvas \{/.test(c47) && /body\.has-intruder-modal \{/.test(c47), 'components.css: knock result + intruder popup card, canvas wrap, fatal banner, body locks');
  ok(/\.dm-log \{/.test(cr47) && /\.dm-log-row \{/.test(cr47) && /\.dm-log-row\.is-fatal/.test(cr47), 'crisis.css: WAR-ROOM home-result log rows (with fatal accent)');
  ok(/war\.home\.logTitle/.test(wr47) && /home\.outcome\.\$\{e\.outcome\}/.test(wr47) && /dm-log-row/.test(wr47) && /dm-idle/.test(wr47), 'warRoom.js: idle decision card lists the latest home results (keeps the standby .dm-idle line)');
  ok(sw47.includes("'./src/ui/intruderAlert.js'") && /CAM-01 INTRUDER ALERT popup/.test(ag47) && /KNOCK RESULT popup/.test(ag47), 'sw.js precaches intruderAlert.js; AGENTS.md documents the intruder + knock-result popup exceptions');
  ok(existsSync(join(ROOT, 'tests/s26.test.mjs')) && /knock-result-ok/.test(q18a47) && /data-knock="result"/.test(q18a47) && /intruder-ok/.test(q15c47) && /knockOutcome|home\.outcome/.test(t47), 'tests/s26.test.mjs + adapted qa:s18a (result phase) + adapted qa:s15c (intruder acknowledge) exist');
  ok(!/knockOutcome|home\.outcome|intruderAlert/.test(read('scripts/balance-sim.mjs')) && !/knockOutcome|home\.outcome|intruderAlert/.test(read('scripts/balance-s16.mjs')), 'S26 leaves the canonical sim and S16 probe untouched (UI/flow + classifier only)');
}

// ── S28: Day-90 result when the run survives 90 days but victory criteria are unmet ──
{
  const sim28 = read('src/simulation.js'), st28 = read('src/state.js'), mn28 = read('src/main.js'), i28 = read('src/i18n.js'), c28 = read('styles/components.css'), pkg28 = JSON.parse(read('package.json'));
  ok(/export function day90Shortfall\(state, seed\)/.test(sim28) && /code: 'day90', shortfall/.test(sim28) && /!state\.day90Seen/.test(sim28) && /state\.day90Seen = true;/.test(sim28), 'S28 simulation: day90Shortfall (runway / containers / hp) + one-shot day90 system event when the run is alive but not secured');
  ok(/day90Seen: false/.test(st28) && /typeof raw\.day90Seen !== 'boolean'/.test(st28), 'S28 state: day90Seen defaults to false and legacy saves are repaired to false (already-past-Day-90 runs see the notice once)');
  ok(/function showDay90Modal\(\)/.test(mn28) && /const gap = day90Shortfall\(state, seed\)/.test(mn28) && /ev\.code === 'day90'/.test(mn28) && /modalKind === 'day90'/.test(mn28) && /\.modal\.is-warn/.test(c28), 'S28 main + css: Day-90 notice modal (warn tone) wired to the day90 event and KEEP PLAYING close branch');
  const need28 = ['modal.day90.kicker', 'modal.day90.title', 'modal.day90.desc', 'modal.day90.hint', 'modal.day90.missing.runway', 'modal.day90.missing.containers', 'modal.day90.missing.hp', 'modal.btn.keepPlaying'];
  const miss28 = need28.filter((k) => !i28.includes("'" + k + "': ["));
  ok(miss28.length === 0, `S28 i18n: Day-90 notice keys have TH + EN${miss28.length ? ` (missing: ${miss28.join(', ')})` : ''}`);
  ok(existsSync(join(ROOT, 'tests/day90.test.mjs')) && pkg28.scripts['qa:day90'] === 'node scripts/qa/run-day90.mjs' && existsSync(join(ROOT, 'scripts/qa/run-day90.mjs')), 'S28 tests/day90.test.mjs + qa:day90 + scripts/qa/run-day90.mjs are wired');
}

// ── S29: legibility + motion polish layer (typography, contrast, ambient effects) ──
{
  const pHtml = read('index.html'), pSw = read('sw.js'), pTok = read('styles/tokens.css'), pCss = read('styles/polish.css'), pPkg = JSON.parse(read('package.json'));
  ok(/<link\s+rel="stylesheet"\s+href="\.\/styles\/polish\.css"\s*\/>/.test(pHtml) && pHtml.indexOf('styles/notify.css') < pHtml.indexOf('styles/polish.css'), 'S29 index.html links ./styles/polish.css after notify.css (last paint layer)');
  ok(pSw.includes("'./styles/polish.css'"), 'S29 sw.js PRECACHE lists ./styles/polish.css');
  ok(/--font-sans: 'Segoe UI', 'Noto Sans Thai', 'Leelawadee UI', Sarabun, Tahoma/.test(pTok) && /--font-mono: [^;]*'Noto Sans Thai', 'Leelawadee UI'/.test(pTok), 'S29 tokens.css: Thai fallback fonts in both sans and mono stacks');
  ok(!/url\(|@import|https?:\/\//i.test(pCss), 'S29 polish.css uses no external assets or imports');
  ok(/html\[lang='th'\] body \*[\s\S]*?letter-spacing: 0\.01em;/.test(pCss) && /font-size: 11px;/.test(pCss) && /font-size: 10px;/.test(pCss) && /--text-faint: #a4bbdd;/.test(pCss) && /text-shadow: none;/.test(pCss), 'S29 polish.css: Thai-safe tracking, 11/10px readable minimums, lifted faint text, no glow blur on small text');
  ok(/@keyframes pl-aurora/.test(pCss) && /@keyframes pl-deck/.test(pCss) && /\.kpi::after/.test(pCss) && /button:focus-visible,[\s\S]*?outline: 2px solid #8fefff;/.test(pCss), 'S29 polish.css: calmer ambient layers, KPI sheen, stronger focus-visible ring');
  ok(/@media \(prefers-reduced-motion: reduce\)[\s\S]*?body::before,\s*\n\s*#app::before[\s\S]*?animation: none !important;/.test(pCss) && /html\[data-reduce-motion='on'\] body::before,[\s\S]*?#app::before \{[\s\S]*?animation: none !important;/.test(pCss) && /\.kpi::after \{\s*\n\s*display: none;/.test(pCss), 'S29 polish.css: new motion stops under both OS and in-game reduced-motion paths');
  ok(existsSync(join(ROOT, 'tests/polish.test.mjs')) && pPkg.scripts.test.includes('tests/*.test.mjs'), 'S29 tests/polish.test.mjs is picked up by npm test');
}

// ── S30: LIFE ▸ SYSTEM SETTINGS card fits its grid row (all controls + hint visible) ──
{
  const lc30 = read('src/ui/lifeOps.js'), c30 = read('styles/components.css'), p30 = read('styles/polish.css');
  ok((lc30.match(/card life-card life-settings-card/g) || []).length === 1 && c30.includes('.life-card.life-settings-card .card-head { padding: 4px 12px 3px; }') && c30.includes('.life-card.life-settings-card .card-body { gap: 3px; padding: 7px 12px 5px; overflow-y: auto; overflow-x: hidden; }'), 'S30 markup + css: SYSTEM SETTINGS card is scoped with .life-settings-card and compacted inside its fixed LIFE row (scroll fallback for short windows)');
  ok(c30.includes('.life-card.life-settings-card .set-toggle { height: 23px; }') && c30.includes('.life-card.life-settings-card .set-save-row .btn { height: 23px; }') && c30.includes('.life-card.life-settings-card .set-sound-grid .btn { height: 20px; }') && c30.includes('.life-card.life-settings-card .set-audio .set-range { height: 14px; }') && c30.includes('.life-card.life-settings-card .life-hint { line-height: 1.45; }') && p30.includes(".life-card .life-hint {\n  font-size: 10px;\n  line-height: 1.5;\n}"), 'S30 css: sliders, sound-test buttons, toggles, save buttons and full hint fit; S29 hint typography kept');
  ok(existsSync(join(ROOT, 'tests/s30.test.mjs')), 'S30 tests/s30.test.mjs is picked up by npm test');
}

// ── S52: four-channel audio mixer (master / SFX / music / ambience) + top-bar mixer popover ──
{
  const au52 = read('src/audio.js');
  const st52 = read('src/state.js');
  const mn52 = read('src/main.js');
  const lo52 = read('src/ui/lifeOps.js');
  const sh52 = read('src/ui/shell.js');
  const i52 = read('src/i18n.js');
  const css52 = read('styles/layout.css');
  const pkg52 = JSON.parse(read('package.json'));
  ok(/this\.musicBus = ctx\.createGain\(\);/.test(au52) && /this\.ambienceBus = ctx\.createGain\(\);/.test(au52) && /this\.revMusicSend = ctx\.createGain\(\);/.test(au52) && /this\.revAmbSend = ctx\.createGain\(\);/.test(au52) && /setMusicVolume\(volume\) \{/.test(au52) && /setAmbienceVolume\(volume\) \{/.test(au52), 'S52 audio.js: three category buses (sfx/music/ambience) + three matching hall sends with setMusicVolume / setAmbienceVolume clamped 0..1');
  ok(/bus === 'music' \? this\.musicBus : bus === 'amb' \? this\.ambienceBus : this\.sfxBus/.test(au52) && /_pianoNote\(freq, t0, gain, dur\) \{[\s\S]{0,900}bus: 'music' \}\);/.test(au52) && /_playSample\(`thunder-\$\{k\}`, cfg\.gain, \{ send: cfg\.send, bus: 'amb' \}\)/.test(au52) && /_playSample\(`rain-\$\{k\}`, cfg\.gain, \{ send: cfg\.send, bus: 'amb' \}\)/.test(au52) && /_playWeather\(spec, gain = 0\.5, \{ send = 0\.2, bus = 'amb' \} = \{\}\)/.test(au52), 'S52 audio.js routing: piano → musicBus; thunder/rain/gust/weather/birds → ambienceBus; alerts/clicks stay on sfxBus');
  ok(/musicVolume: 1,/.test(st52) && /ambienceVolume: 1,/.test(st52) && /const legacyBgm = Number\.isFinite\(raw\.settings\.bgmVolume\)/.test(st52) && /delete raw\.settings\.bgmVolume;/.test(st52), 'S52 state.js: musicVolume + ambienceVolume default 1; legacy S27 bgmVolume seeds BOTH faders and is retired (no SAVE_VERSION bump)');
  ok(/setMusicVolume\(pct\)/.test(mn52) && /setAmbienceVolume\(pct\)/.test(mn52) && /el\.dataset\.input === 'musicVolume'/.test(mn52) && /el\.dataset\.input === 'ambienceVolume'/.test(mn52) && /case 'toggle-mixer':/.test(mn52) && /case 'close-mixer':/.test(mn52), 'S52 main.js: setMusicVolume / setAmbienceVolume actions + slider input cases + mixer popover dispatch');
  for (const name of ['volume', 'sfxVolume', 'musicVolume', 'ambienceVolume']) ok(lo52.includes(`data-input="${name}"`), `S52 LIFE & OPS: slider ${name} exists in SYSTEM SETTINGS`);
  ok(/data-action="toggle-mixer" data-b="mixerBtn"/.test(sh52) && /mixerPop\.id = 'mixer-pop';/.test(sh52) && /'musicVolume'/.test(sh52) && /'ambienceVolume'/.test(sh52) && /function setMixerOpen\(open\)/.test(sh52) && /document\.addEventListener\('pointerdown'/.test(sh52) && /toggleMixer: \(\) => setMixerOpen\(!mixerOpen\)/.test(sh52), 'S52 shell.js: top-bar mixer button + non-blocking popover (4 sliders), outside-click/Esc close, toggle API');
  ok(/\.mixer-pop \{/.test(css52) && /\.mixer-rows \{/.test(css52) && /\.mixer-foot \{/.test(css52), 'S52 layout.css: mixer popover panel + rows + footer styles');
  const need52 = ['top.mixer', 'mixer.title', 'mixer.hint', 'life.settings.musicVolume', 'life.settings.ambienceVolume'];
  const miss52 = need52.filter((k) => !new RegExp(`'${k.replace(/\./g, '\\.')}': \\['[^']+', '[^']+'\\]`).test(i52));
  ok(miss52.length === 0, `S52 i18n: mixer keys have TH + EN${miss52.length ? ` (missing: ${miss52.join(', ')})` : ''}`);
  ok(pkg52.scripts['qa:mixer'] === 'node scripts/qa/run-volume-mixer.mjs' && pkg52.scripts['qa:mixer-popover'] === 'node scripts/qa/run-mixer-popover.mjs' && existsSync(join(ROOT, 'scripts/qa/run-mixer-popover.mjs')), 'S52 package.json: qa:mixer (4 sliders + buses + legacy migration) + qa:mixer-popover (top-bar popover) are wired');
  ok(existsSync(join(ROOT, 'tests/audioMixer.test.mjs')) && /setMusicVolume/.test(read('tests/audioMixer.test.mjs')) && /bgmVolume.*0\.3|bgmVolume.*0\.35/.test(read('tests/audioMixer.test.mjs')), 'S52 tests/audioMixer.test.mjs covers the four channels + legacy migration');
}

// ── S54: Settings Phase 1 — global device prefs + SETTINGS modal (topbar gear / title panel) ──
{
  const sp54 = read('src/settingsPrefs.js');
  const su54 = read('src/ui/settings.js');
  const mn54 = read('src/main.js');
  const sh54 = read('src/ui/shell.js');
  const ti54 = read('src/ui/title.js');
  const ht54 = read('index.html');
  const dm54 = read('src/ui/dom.js');
  const i54 = read('src/i18n.js');
  const st54 = read('src/state.js');
  const sw54 = read('sw.js');
  const cs54 = read('styles/components.css');
  const pkg54 = JSON.parse(read('package.json'));
  ok(/export const PREFS_KEY = 'sovereign-origin-os\.prefs\.v1';/.test(sp54) && /export const PREFS_VERSION = 1;/.test(sp54) && /lang: 'th',/.test(sp54) && /muted: false,/.test(sp54) && /volume: 0\.7,/.test(sp54) && /reduceMotion: false,/.test(sp54), 'S54 settingsPrefs.js: PREFS_KEY + DEFAULT_PREFS (th, unmuted, 0.7 / 1 / 1 / 1, no reduce motion)');
  ok(/export function clampPrefs\(raw\)/.test(sp54) && /export function mergePrefs\(\.\.\.parts\)/.test(sp54) && /export function readPrefs\(storage = defaultStorage\(\)\)/.test(sp54) && /export function loadPrefs\(storage = defaultStorage\(\)\)/.test(sp54) && /export function savePrefs\(prefs, storage = defaultStorage\(\)\)/.test(sp54) && /export function clearPrefs\(storage = defaultStorage\(\)\)/.test(sp54),
    'S54 settingsPrefs.js: read/load/save/clear/merge/clamp with injectable storage');
  ok(/export function prefsFromSettings\(settings\)/.test(sp54) && /export function applyPrefsToState\(state, prefs\)/.test(sp54) && /DEVICE_SETTING_KEYS = Object\.freeze\(\[/.test(sp54) && /\bdocument\b/.test(sp54) === false && /\bwindow\b/.test(sp54) === false,
    'S54 settingsPrefs.js: prefsFromSettings + applyPrefsToState, pure + Node-safe (no DOM)');
  ok(/export const SAVE_VERSION = 1;/.test(st54) && /export const SAVE_KEY = 'sovereign-origin-os\.save\.v1';/.test(st54), 'S54 state.js: SAVE_VERSION stays 1 and the save key is unchanged');
  ok(/const storedPrefs = readPrefs\(\);/.test(mn54) && /prefs = prefsFromSettings\(state\.settings\);/.test(mn54) && /applyPrefsToState\(state, prefs\);/.test(mn54) && /function writePrefs\(\)/.test(mn54) && /function openSettingsModal\(\)/.test(mn54) && /function syncSettingsModal\(\)/.test(mn54),
    'S54 main.js: boot loads/seeds device prefs, writePrefs mirrors, openSettingsModal/syncSettingsModal render the modal');
  ok(/import \{ readPrefs, loadPrefs, savePrefs, clampPrefs, prefsFromSettings, applyPrefsToState, DEFAULT_PREFS \} from '\.\/settingsPrefs\.js';/.test(mn54) && /\.\.\.\(prefs \|\| loadPrefs\(\)\), autoLights: state\.settings\.autoLights/.test(mn54) && (mn54.match(/const keep = \{ \.\.\.\(prefs \|\| loadPrefs\(\)\)/g) || []).length === 2,
    'S54 main.js: confirmNewGame + titleSetupStart take device values from prefs (autoLights carried as a run setting)');
  ok(/S54: device prefs of THIS machine win over the file's device fields/.test(mn54) && /case 'open-settings': \/\/ S54/.test(mn54) && /case 'reset-settings':/.test(mn54) && /resetSettings\(\) \{[\s\S]{0,700}prefs = clampPrefs\(\{\}\);/.test(mn54),
    'S54 main.js: import applies device prefs over the file, dispatch open-settings / reset-settings, reset restores DEFAULT_PREFS');
  ok(/S54: a modal opened over the title gate \(e\.g\. SETTINGS\) closes first/.test(mn54) && /const trapSel = sceneLayer\.isOpen\(\) \? '#scene-layer' : shell && shell\.isModalOpen\(\) \? '#modal-root' : null;/.test(mn54) && /if \(e\.key === 'Tab' && trapSel\)/.test(mn54) && /else if \(modalOpen\) actions\.closeModal\(\);\s*\n\s*else if \(titleOpen\) actions\.titleContinue\(\);/.test(mn54),
    'S54 main.js: Esc closes a modal before the title resumes, Tab is trapped inside the open layer (senses / modal), gamepad back closes a modal first');
  ok(/data-group="audio"/.test(su54) && /data-group="gameplay"/.test(su54) && /data-group="data"/.test(su54) && /export function settingsHtml\(state\)/.test(su54) && /export function syncSettingsUi\(root, state\)/.test(su54) && /export const AUDIO_ROWS = \[/.test(su54) && /data-input="\$\{r\.input\}"/.test(su54),
    'S54 ui/settings.js: settingsHtml + syncSettingsUi with AUDIO / GAMEPLAY / DATA groups and 4 audio rows');
  for (const act of ['toggle-mute', 'test-sound', 'set-lang', 'toggle-reduce-motion', 'toggle-auto-lights', 'restart-tutorial', 'export-save', 'import-save', 'reset-settings']) ok(su54.includes(`data-action="${act}"`), `S54 ui/settings.js: control data-action="${act}"`);
  ok(/data-action="open-settings" data-b="settingsBtn" title="\$\{t\('top\.settings'\)\}" aria-label="\$\{t\('top\.settings'\)\}"/.test(sh54) && /function openModal\(\{[\s\S]{0,160}cls = '' \}\)/.test(sh54) && /  gear: '<circle cx="12" cy="12" r="3"\/>/.test(dm54),
    'S54 shell.js + dom.js: topbar gear button (open-settings) with icon/label, openModal accepts an extra class');
  ok(/data-action="title-settings" data-b="titleSettings"[\s\S]{0,3000}data-b="titlePanel"[\s\S]{0,1400}data-action="open-settings" data-b="titleOpenSettings"/.test(ht54) && /set\('titleOpenSettings', t\('settings\.open'\)\);/.test(ti54),
    'S54 index.html + title.js: title panel has the Open all settings button (opens the same modal)');
  const need54 = ['top.settings', 'settings.open', 'settings.title', 'settings.close', 'settings.desc', 'settings.audio.h', 'settings.game.h', 'settings.data.h', 'settings.muteRow', 'settings.saveRow', 'settings.resetRow', 'settings.reset', 'settings.resetHint', 'settings.resetDone'];
  const miss54 = need54.filter((k) => !new RegExp(`'${k.replace(/\./g, '\\.')}': \\['[^']+', '[^']+'\\]`).test(i54));
  ok(miss54.length === 0, `S54 i18n: settings keys have TH + EN${miss54.length ? ` (missing: ${miss54.join(', ')})` : ''}`);
  ok(/\.modal\.modal-settings \{/.test(cs54) && /\.settings-group \{/.test(cs54) && /\.settings-h \{/.test(cs54) && /\.settings \.set-toggle \{/.test(cs54), 'S54 components.css: settings modal width + group/heading/toggle styles');
  ok(sw54.includes("'./src/settingsPrefs.js'") && sw54.includes("'./src/ui/settings.js'"), 'S54 sw.js: PRECACHE lists src/settingsPrefs.js + src/ui/settings.js');
  ok(pkg54.scripts['qa:settings'] === 'node scripts/qa/run-settings.mjs' && existsSync(join(ROOT, 'scripts/qa/run-settings.mjs')) && existsSync(join(ROOT, 'tests/settingsPrefs.test.mjs')), 'S54 package.json: qa:settings wired + QA script + tests/settingsPrefs.test.mjs exist');
}

// ── S59a + S59c: SENSES overlay (หลับตาฟัง) + calm console (device pref uiDensity) ──
{
  const en59 = read('src/scenes/engine.js');
  const sl59 = read('src/ui/sceneLayer.js');
  const mn59 = read('src/main.js');
  const ht59 = read('index.html');
  const css59 = read('styles/scenes.css');
  const sw59 = read('sw.js');
  const pk59 = JSON.parse(read('package.json'));
  const sp59 = read('src/settingsPrefs.js');
  const su59 = read('src/ui/settings.js');
  const sh59 = read('src/ui/shell.js');
  const dm59 = read('src/ui/dom.js');
  const lo59 = read('src/ui/lifeOps.js');
  const i59 = read('src/i18n.js');
  ok(/export const SENSES_VERSION = 1;/.test(en59) && /export const SENSES_ROUNDS = 3;/.test(en59) && /export function buildSensesPlan\(state, opts = \{\}\)/.test(en59) && /export function sensesPool\(state\)/.test(en59) && /export function sensesPeriod\(hour\)/.test(en59) && /\bdocument\b/.test(en59) === false && /\bwindow\b/.test(en59) === false && /setTimeout|setInterval/.test(en59) === false,
    'S59a scenes/engine.js: pure Node-safe planner (3 rounds, pool by weather/hour/power, deterministic)');
  ok(/export function createSceneLayer\(root, deps = \{\}\)/.test(sl59) && /data-action="senses-answer"/.test(sl59) && /scene\.senses\.doneSub/.test(sl59) && /SENSES_PREROLL_MS/.test(sl59) && /prefers-reduced-motion/.test(sl59) && /isOpen: \(\) => open/.test(sl59),
    'S59a ui/sceneLayer.js: listen → ask → feedback → done, 3 label options, reduce motion, t() copy');
  ok(/import \{ createSceneLayer \} from '\.\/ui\/sceneLayer\.js';/.test(mn59) && /  openSenses\(\) \{/.test(mn59) && /  closeSenses\(\) \{/.test(mn59) && /case 'open-senses'/.test(mn59) && /case 'senses-answer'/.test(mn59) && /case 'scene-close'/.test(mn59) && /const modalPaused = [^\n]*\|\| sceneLayer\.isOpen\(\);/.test(mn59) && (mn59.match(/!sceneLayer\.isOpen\(\) &&\s*\n\s*!titleVisible\(\)/g) || []).length === 4 && (mn59.match(/else if \(sceneOpen\) actions\.closeSenses\(\);/g) || []).length === 2 && /const trapSel = sceneLayer\.isOpen\(\) \? '#scene-layer'/.test(mn59) && /if \(sceneLayer\.isOpen\(\)\) \{\s*\n\s*if \(e\.key === 'Escape'\)/.test(mn59),
    'S59a main.js: LIFE entry opens the overlay, loop pauses, auto-popups wait, Esc / gamepad back / Tab trap / click delegation wired');
  ok(/<div id="scene-layer" class="scene-layer hidden" data-b="sceneLayer"/.test(ht59) && /data-b="sceneStage"/.test(ht59) && /data-b="sceneTimerBar"/.test(ht59) && /data-b="sceneClose"/.test(ht59) && /styles\/scenes\.css/.test(ht59) && /\.scene-layer \{/.test(css59) && /\.scene-fb\.is-ok \{/.test(css59) && /html\[data-reduce-motion='on'\] \.scene-rings/.test(css59),
    'S59a index.html + styles/scenes.css: overlay markup (z 190) + paint + reduce-motion rules');
  ok(/data-action="open-senses" data-b="sensesBtn"/.test(lo59) && /  focus: '</.test(dm59) && /data-action="toggle-density" data-b="densityBtn"/.test(sh59) && /data-action="toggle-density" data-b="settings-b-density"/.test(su59) && /card--secondary/.test(read('src/ui/command.js')) && /card--secondary/.test(read('src/ui/energy.js')) && /card--secondary/.test(read('src/ui/farm.js')) && /card--secondary/.test(read('src/ui/warRoom.js')) && /card--secondary/.test(read('src/ui/ai.js')) && /card--secondary/.test(lo59),
    'S59c wiring: LIFE SENSES button, focus icon, topbar + settings calm toggles, secondary cards tagged in all six tab modules');
  ok(/uiDensity: 'full',/.test(sp59) && /value === 'full' \|\| value === 'calm'/.test(sp59) && !/DEVICE_SETTING_KEYS = Object\.freeze\(\[[^\]]*uiDensity/.test(sp59) && /function applyDensity\(\)/.test(mn59) && /  toggleDensity\(\) \{/.test(mn59) && /case 'toggle-density'/.test(mn59) && /next\.uiDensity = prefs && prefs\.uiDensity \? prefs\.uiDensity : DEFAULT_PREFS\.uiDensity/.test(mn59) && /dataset\.density = 'calm'/.test(mn59) && /applyDensity\(\);\s*\n\s*lastSpeed/.test(mn59) && /applyDensity\(\);\s*\n\s*buildUI\(\)/.test(mn59),
    'S59c settingsPrefs.js + main.js: uiDensity pref (not in DEVICE_SETTING_KEYS / save.settings), html[data-density], toggle + writePrefs keeps it, boot/reset apply it');
  ok(/html\[data-density='calm'\] \.card--secondary \{\s*\n\s*display: none !important;/.test(css59), 'S59c scenes.css: calm console hides secondary cards only');
  const need59 = ['top.calm','life.act.senses','settings.calmRow','toast.calm_on','toast.calm_off','scene.senses.kicker','scene.senses.title','scene.senses.desc','scene.senses.listen','scene.senses.ask','scene.senses.correct','scene.senses.wrong','scene.senses.doneTitle','scene.senses.doneSub','scene.senses.close','scene.senses.quit','scene.senses.muted','senses.sound.rain','senses.sound.thunder','senses.sound.wind','senses.sound.rooster','senses.sound.birds','senses.sound.owl','senses.sound.drip','senses.sound.fan','senses.sound.chickens','senses.sound.pour'];
  const miss59 = need59.filter((k) => !new RegExp(`'${k.replace(/\./g, '\\.')}': \\['[^']+', '[^']+'\\]`).test(i59));
  ok(miss59.length === 0, `S59 i18n: senses + calm keys have TH + EN${miss59.length ? ` (missing: ${miss59.join(', ')})` : ''}`);
  ok(sw59.includes("'./styles/scenes.css'") && sw59.includes("'./src/scenes/engine.js'") && sw59.includes("'./src/ui/sceneLayer.js'") && pk59.scripts['qa:scenes'] === 'node scripts/qa/run-scenes.mjs' && existsSync(join(ROOT, 'scripts/qa/run-scenes.mjs')) && existsSync(join(ROOT, 'tests/scenes.test.mjs')),
    'S59 sw.js PRECACHE + package.json qa:scenes + QA script + tests/scenes.test.mjs exist');
  ok(/export const SAVE_VERSION = 1;/.test(read('src/state.js')), 'S59 state.js: SAVE_VERSION stays 1');
}

// ── S59b: OUTPOST LIFE routine scenes (WAKE/SHOWER/KITCHEN/GARDEN/NIGHT) + daily rhythm invite ──
{
  const lf59b = read('src/scenes/life.js');
  const sl59b = read('src/ui/sceneLayer.js');
  const mn59b = read('src/main.js');
  const ht59b = read('index.html');
  const css59b = read('styles/scenes.css');
  const sw59b = read('sw.js');
  const pk59b = JSON.parse(read('package.json'));
  const lo59b = read('src/ui/lifeOps.js');
  const i59b = read('src/i18n.js');
  ok(/export const LIFE_VERSION = 1;/.test(lf59b) && /export const LIFE_SCENE_IDS = Object\.freeze\(\['WAKE', 'SHOWER', 'KITCHEN', 'GARDEN', 'NIGHT'\]\)/.test(lf59b) && /export function routineForHour\(hour\)/.test(lf59b) && /export function buildRoutine\(state, opts = \{\}\)/.test(lf59b) && /export function lifeWeatherKey\(state\)/.test(lf59b) && /export function routineVars\(state\)/.test(lf59b) && /\bdocument\b/.test(lf59b) === false && /\bwindow\b/.test(lf59b) === false && /setTimeout|setInterval/.test(lf59b) === false,
    'S59b scenes/life.js: pure Node-safe routine planner (5 scenes, weather/power variants, NIGHT recap)');
  ok(/import \{ buildRoutine \} from '\.\.\/scenes\/life\.js';/.test(sl59b) && /function openRoutine\(state, sceneId, opts = \{\}\)/.test(sl59b) && /function advanceBeat\(\)/.test(sl59b) && /data-action="routine-next" data-b="routineNext"/.test(sl59b) && /isRoutine: \(\) => mode === 'routine'/.test(sl59b) && /nextBeat: advanceBeat/.test(sl59b),
    'S59b ui/sceneLayer.js: routine mode shares #scene-layer (beats auto-advance, Next/Space/Enter, Esc close)');
  ok(/import \{ routineForHour \} from '\.\/scenes\/life\.js';/.test(mn59b) && /  openRoutine\(kind\) \{/.test(mn59b) && /  dismissRitual\(kind\) \{/.test(mn59b) && /function syncRitual\(\) \{/.test(mn59b) && /hour >= 6 && hour < 10 && ritualDismissed\.wake !== day/.test(mn59b) && /hour >= 22 && ritualDismissed\.night !== day/.test(mn59b) && /  syncRitual\(\); \/\/ S59b/.test(mn59b) && /case 'open-routine'/.test(mn59b) && /case 'ritual-dismiss'/.test(mn59b) && /case 'routine-next'/.test(mn59b) && /sceneLayer\.isRoutine\(\) && \(e\.key === ' ' \|\| e\.key === 'Enter'\)/.test(mn59b),
    'S59b main.js: morning/evening invite card (invitation only, hidden behind overlays), LIFE/scene entry, Space/Enter next beat');
  ok(/<aside id="ritual" class="ritual hidden" data-b="ritual"/.test(ht59b) && /data-b="ritualTitle"/.test(ht59b) && /data-action="ritual-dismiss" data-kind="wake" data-b="ritualDismiss"/.test(ht59b) && /data-action="open-routine" data-kind="wake" data-b="ritualOpen"/.test(ht59b) && /\.ritual \{[\s\S]{0,220}z-index: 130;/.test(css59b) && /\.scene-beat-text \{/.test(css59b) && /\.scene-beat\.is-recap \.scene-beat-text \{/.test(css59b),
    'S59b index.html + styles/scenes.css: invite card markup (z 130) + beat styles');
  ok(/data-action="open-routine" data-kind="auto" data-b="routineBtn"/.test(lo59b) && sw59b.includes("'./src/scenes/life.js'") && pk59b.scripts['qa:routine'] === 'node scripts/qa/run-routine.mjs' && existsSync(join(ROOT, 'scripts/qa/run-routine.mjs')) && existsSync(join(ROOT, 'tests/routine.test.mjs')),
    'S59b LIFE routine button + sw.js PRECACHE + package.json qa:routine + QA script + tests/routine.test.mjs exist');
  const need59b = ['life.act.routine','ritual.kicker','ritual.wake.title','ritual.wake.open','ritual.night.title','ritual.night.open','ritual.dismiss','scene.life.kicker','scene.life.desc','scene.life.next','scene.life.close','scene.life.wx.sunny','scene.life.wx.cloudy','scene.life.wx.rain','scene.life.wx.storm','scene.life.WAKE.title','scene.life.SHOWER.title','scene.life.KITCHEN.title','scene.life.GARDEN.title','scene.life.NIGHT.title','scene.life.wake.b1','scene.life.wake.b2','scene.life.wake.b3sun','scene.life.wake.b3cloud','scene.life.wake.b3rain','scene.life.wake.b4','scene.life.wake.b5ok','scene.life.wake.b5dark','scene.life.shower.b1','scene.life.shower.b5dark','scene.life.kitchen.b3','scene.life.garden.b2rain','scene.life.night.b1','scene.life.night.recap'];
  const miss59b = need59b.filter((k) => !new RegExp(`'${k.replace(/\./g, '\\.')}': \\['[^']+', '[^']+'\\]`).test(i59b));
  ok(miss59b.length === 0, `S59b i18n: routine keys have TH + EN${miss59b.length ? ` (missing: ${miss59b.join(', ')})` : ''}`);
  ok(/export const SAVE_VERSION = 1;/.test(read('src/state.js')), 'S59b state.js: SAVE_VERSION stays 1');
}

// ── S59 Phase 3: LIFE scenes spend relief on stress (small, once/day) + WAKE anchors 07:00 ──
{
  const ef3 = read('src/scenes/effects.js');
  const st3 = read('src/state.js');
  const mn3 = read('src/main.js');
  const sl3 = read('src/ui/sceneLayer.js');
  const sw3 = read('sw.js');
  const pk3 = JSON.parse(read('package.json'));
  const i3 = read('src/i18n.js');
  ok(/export const SENSES_STRESS_RELIEF = 4;/.test(ef3) && /ROUTINE_STRESS_RELIEF = Object\.freeze\(\{ WAKE: 2, SHOWER: 1, KITCHEN: 1, GARDEN: 2, NIGHT: 2 \}\)/.test(ef3) && /export const WAKE_CLOCK_TARGET_MIN = 420;/.test(ef3) && /export function applySceneRelief\(state, kind\)/.test(ef3) && /export function sceneClockTarget\(state, sceneId\)/.test(ef3) && /export function hydrateLife\(raw\)/.test(ef3) && /\bdocument\b/.test(ef3) === false && /\bwindow\b/.test(ef3) === false && /setTimeout|setInterval/.test(ef3) === false,
    'S59p3 scenes/effects.js: pure relief ledger (senses −4, WAKE 2 / SHOWER 1 / KITCHEN 1 / GARDEN 2 / NIGHT 2 once per game day) + WAKE 07:00 anchor');
  ok(/import \{ defaultLifeState, hydrateLife \} from '\.\/scenes\/effects\.js';/.test(st3) && /life: defaultLifeState\(\),/.test(st3) && /raw\.life = hydrateLife\(raw\.life\);/.test(st3) && /export const SAVE_VERSION = 1;/.test(st3),
    'S59p3 state.js: state.life ledger (default + hydrate for old saves), SAVE_VERSION stays 1');
  ok(/import \{ applySceneRelief, sceneClockTarget \} from '\.\/scenes\/effects\.js';/.test(mn3) && /function applySceneOutcome\(info\)/.test(mn3) && /onFinish: \(info\) => applySceneOutcome\(info\),/.test(mn3) && /const r = applySceneRelief\(state, info\.id\);/.test(mn3) && /while \(state\.status === 'playing' && state\.clockMin < target && steps < 180\)/.test(mn3) && /shell\.toast\(t\('toast\.wake_0700'\), 'info'\)/.test(mn3),
    'S59p3 main.js: finished scenes apply relief + WAKE steps the clock to 07:00 via stepMinute and toasts the result');
  ok(/const onFinish = typeof deps\.onFinish === 'function'/.test(sl3) && /let finished = false;/.test(sl3) && /if \(info\) onFinish\(info\);/.test(sl3) && /if \(beatIdx >= routine\.beats\.length - 1\) finished = true;/.test(sl3),
    'S59p3 ui/sceneLayer.js: onFinish fires only when the session/scene was finished (Esc early grants nothing)');
  ok(sw3.includes("'./src/scenes/effects.js'") && pk3.scripts['sim:life'] === 'node scripts/sim/life-probe.mjs' && existsSync(join(ROOT, 'scripts/sim/life-probe.mjs')) && /'toast\.senses_relief'/.test(i3) && /'toast\.routine_relief'/.test(i3) && /'toast\.wake_0700'/.test(i3),
    'S59p3 sw.js PRECACHE + package.json sim:life + probe script + i18n toasts exist');
}

// ── S60 return hook: title welcome-back card + one daily goal + one-line session summary ──
{
  const rh60 = read('src/returnHook.js');
  const rh60c = rh60.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
  const ti60 = read('src/ui/title.js');
  const lo60 = read('src/ui/lifeOps.js');
  const mn60 = read('src/main.js');
  const html60 = read('index.html');
  const css60 = read('styles/title.css');
  const comp60 = read('styles/components.css');
  const i60 = read('src/i18n.js');
  const sw60 = read('sw.js');
  const pkg60 = JSON.parse(read('package.json'));
  const q60 = existsSync(join(ROOT, 'scripts/qa/run-return.mjs')) ? read('scripts/qa/run-return.mjs') : '';
  ok(/export const RETURN_HOOK_VERSION = 1;/.test(rh60) && /export const GOAL_IDS = Object\.freeze\(\['battery', 'water', 'stress', 'rested', 'food'\]\)/.test(rh60) && /export function yesterdayWeather\(state\)/.test(rh60) && /export function tonightGuestCount\(state\)/.test(rh60) && /export function dailyGoal\(state\)/.test(rh60) && /export function sessionBaseline\(state\)/.test(rh60) && /export function sessionLine\(state, base, tr\)/.test(rh60) && /export function welcomeBack\(state\)/.test(rh60) && !/\bdocument\b|\bwindow\b|localStorage|setTimeout|setInterval|Math\.random|Date\.now/.test(rh60c),
    'S60 returnHook.js: pure Node-safe welcome-back model, one daily goal (urgent override + day rotation), session baseline + one-line summary');
  ok(html60.includes('data-b="titleWelcome"') && /class="title-welcome hidden"/.test(html60) && html60.indexOf('data-b="titleWelcome"') > html60.indexOf('class="title-actions"') && html60.indexOf('data-b="titleWelcome"') < html60.indexOf('data-b="titleSetup"') && /\.title-welcome \{/.test(css60) && /\.title-welcome-goal \{/.test(css60),
    'S60 index.html + title.css: hidden welcome-back card between the title action row and the setup panel');
  ok(/import \{ welcomeBack, sessionLine \} from '\.\.\/returnHook\.js';/.test(ti60) && /export function syncTitle\(state, session\)/.test(ti60) && /if \(session !== undefined\) lastSession = session;/.test(ti60) && /function renderWelcome\(state, session\)/.test(ti60) && /const model = gateFresh \? null : welcomeBack\(state\);/.test(ti60) && /sessionLine\(state, session, t\)/.test(ti60) && /hasKey\(wKey\) \? t\(wKey\)/.test(ti60),
    'S60 ui/title.js: syncTitle renders the welcome card (hidden on fresh gate / finished run) and the session line');
  ok(/import \{ dailyGoal \} from '\.\.\/returnHook\.js';/.test(lo60) && lo60.includes('data-b="dailyGoal"') && /const goal = dailyGoal\(state\);/.test(lo60) && /refs\.goalDone\.classList\.toggle\('hidden', !goal\.done\);/.test(lo60) && /\.life-goal \{/.test(comp60) && /\.life-goal\.is-done \{/.test(comp60),
    'S60 ui/lifeOps.js + components.css: one daily-goal row in the LIFE wellbeing card with a done badge');
  ok(/let sessionBase = null;/.test(mn60) && /function resetSessionBase\(\)/.test(mn60) && (mn60.match(/syncTitle\(state, sessionBase\);/g) || []).length >= 2 && /booted = true;\n\s*resetSessionBase\(\);/.test(mn60) && /resetSessionBase\(\);\n    saveNow\(\);\n    if \(state\.status !== 'playing'\) showEndModal\(\);\n    if \(shell\) shell\.toast\(t\('toast\.save_imported'\)/.test(mn60),
    'S60 main.js: in-memory session baseline (boot, new game, fresh start, save import) passed into every syncTitle call');
  const need60 = ['welcome.kicker', 'welcome.title', 'welcome.yesterday', 'welcome.yesterdayNone', 'welcome.tonightNone', 'welcome.tonightOne', 'welcome.tonightMany', 'welcome.goal', 'goal.label', 'goal.done', 'goal.battery', 'goal.water', 'goal.stress', 'goal.rested', 'goal.food', 'session.line', 'session.day', 'session.hours', 'session.minutes', 'session.harvest', 'session.crisis'];
  const miss60 = need60.filter((k) => !new RegExp(`'${k.replace(/\./g, '\\.')}': \\['[^']+', '[^']+'\\]`).test(i60));
  ok(miss60.length === 0, `i18n: S60 welcome / goal / session keys have TH + EN${miss60.length ? ` (missing: ${miss60.join(', ')})` : ''}`);
  ok(sw60.includes("'./src/returnHook.js'") && pkg60.scripts['qa:return'] === 'node scripts/qa/run-return.mjs' && existsSync(join(ROOT, 'tests/returnHook.test.mjs')) && existsSync(join(ROOT, 'scripts/qa/run-return.mjs')), 'S60 sw.js PRECACHE + package.json qa:return + tests/returnHook.test.mjs + QA script exist');
  ok(/profile-return/.test(q60) && /s60-title-welcome/.test(q60) && /s60-title-welcome-day37/.test(q60) && /1280, 800/.test(q60) && /1920, 1080/.test(q60) && /appErrors/.test(q60) && /เป้าหมายวันนี้/.test(q60), 'qa:return covers the fresh gate, LIFE goal row, session line, EN re-render, day-37 save, three layouts and errors');
  ok(!/returnHook|welcomeBack|dailyGoal|sessionBaseline/.test(read('src/simulation.js')) && !/returnHook|welcomeBack|dailyGoal|sessionBaseline/.test(read('src/state.js')) && !/returnHook|welcomeBack|dailyGoal/.test(read('scripts/balance-sim.mjs')) && !/returnHook|welcomeBack|dailyGoal/.test(read('scripts/balance-s16.mjs')) && !/returnHook|welcomeBack|dailyGoal/.test(read('scripts/sim/life-probe.mjs')) && pkg60.scripts['sim'] === 'node scripts/balance-sim.mjs' && /export const SAVE_VERSION = 1;/.test(read('src/state.js')), 'S60 is UI-only: simulation.js, state.js, save format (SAVE_VERSION 1) and the sim probes are untouched');
}

// ── S61 day recap: NIGHT shows today's real counts + WAKE mentions yesterday ──
{
  const lf61 = read('src/scenes/life.js');
  const sl61 = read('src/ui/sceneLayer.js');
  const css61 = read('styles/scenes.css');
  const i61 = read('src/i18n.js');
  const pk61 = JSON.parse(read('package.json'));
  ok(/export function daySummary\(state, day\)/.test(lf61) && /export function nightSummary\(state\)/.test(lf61) && /export function yesterdaySummary\(state\)/.test(lf61) && /note: yesterdaySummary\(state\)/.test(lf61) && /note: nightSummary\(state\)/.test(lf61) && /const beats = sceneBeats\(id, v, state\)/.test(lf61) && /\bdocument\b/.test(lf61) === false && /\bwindow\b/.test(lf61) === false && /setTimeout|setInterval/.test(lf61) === false && (lf61.match(/^import .*$/gm) || []).map((x) => x.trim()).join('') === "import { rainSpellAt } from '../weather.js';",
    'S61 scenes/life.js: pure daySummary/nightSummary/yesterdaySummary from the run logs + notes on WAKE beat 2 and NIGHT beat 5 (no imports, no timers)');
  ok(/const note = b\.note && b\.note\.key \? t\(b\.note\.key, b\.note\.params \|\| \{\}\) : '';/.test(sl61) && /data-b="beatNote"/.test(sl61) && /class="scene-beat-note"/.test(sl61) && /\.scene-beat-note \{/.test(css61),
    'S61 ui/sceneLayer.js + styles/scenes.css: optional note line under the beat text (data-b beatNote)');
  const need61 = ['scene.life.night.stats', 'scene.life.night.statsNone', 'scene.life.wake.last', 'scene.life.wake.lastQuiet', 'scene.life.wake.lastNone'];
  const miss61 = need61.filter((k) => !new RegExp(`'${k.replace(/\./g, '\\.')}': \\['[^']+', '[^']+'\\]`).test(i61));
  ok(miss61.length === 0, `S61 i18n: recap keys have TH + EN${miss61.length ? ` (missing: ${miss61.join(', ')})` : ''}`);
  ok(pk61.scripts['qa:recap'] === 'node scripts/qa/run-recap.mjs' && existsSync(join(ROOT, 'scripts/qa/run-recap.mjs')) && existsSync(join(ROOT, 'tests/routine.test.mjs')),
    'S61 package.json qa:recap + QA script + tests exist');
  ok(/daySummary|nightSummary|yesterdaySummary|beatNote/.test(read('src/simulation.js')) === false && /daySummary|nightSummary|yesterdaySummary|beatNote/.test(read('src/state.js')) === false && /export const SAVE_VERSION = 1;/.test(read('src/state.js')) && !/life\.js/.test(read('scripts/sim/life-probe.mjs')),
    'S61 is read-only: simulation.js, state.js, SAVE_VERSION 1 and the sim probes are untouched');
}

// ── S62 scene cues: life scenes pick real existing sounds from the real sky + power ──
{
  const lf62 = read('src/scenes/life.js');
  const i62 = read('src/i18n.js');
  const pk62 = JSON.parse(read('package.json'));
  const q62 = existsSync(join(ROOT, 'scripts/qa/run-cues.mjs')) ? read('scripts/qa/run-cues.mjs') : '';
  ok(/import \{ rainSpellAt \} from '\.\.\/weather\.js';/.test(lf62) && /function rainCue\(v, soft = false\)/.test(lf62) && /function thunderCue\(v, near = false\)/.test(lf62) && /rainLevel: spell\.rainy \? spell\.level : 0/.test(lf62) && /storm: weather === 'storm'/.test(lf62) && /wet: weather === 'rain' \|\| weather === 'storm'/.test(lf62) && /if \(v\.weather === 'rain'\) return v\.rainLevel >= 0\.86 \? 'rainHeavy' : 'rainLight';/.test(lf62) && /if \(v\.weather === 'rain' && v\.rainLevel >= 0\.9\) return 'thunderDistant';/.test(lf62),
    'S62 scenes/life.js: rainCue/thunderCue read the real rain arc (rainSpellAt) + storm/blackout flags for every beat');
  ok(/beat\('b1', 'scene\.life\.wake\.b1', cues\('roosterFar', v\.storm \? thunderCue\(v\) : null\)\)/.test(lf62) && /beat\('b3', 'scene\.life\.garden\.b3', \['windGust', thunderCue\(v\)\]\)/.test(lf62) && /beat\('b4', 'scene\.life\.kitchen\.b4', \['rainHeavy', 'windGust'\]\)/.test(lf62) && /beat\('b1', 'scene\.life\.night\.b1', \['rainHeavy', thunderCue\(v\)\]\)/.test(lf62) && /beat\('b3', 'scene\.life\.night\.b3dark', \['drip'\]\) : beat\('b3', 'scene\.life\.night\.b3ok', \['fanRattle'\]\)/.test(lf62),
    'S62 scenes/life.js: storm/sunny/cloudy/rain variants in WAKE, GARDEN, KITCHEN, SHOWER, NIGHT (blackout keeps no fan hum)');
  ok(!/rainCue|thunderCue|lifeCues/.test(read('src/simulation.js')) && !/rainCue|thunderCue|lifeCues/.test(read('src/state.js')) && !/rainCue|thunderCue|lifeCues/.test(read('scripts/balance-sim.mjs')) && !/rainCue|thunderCue|lifeCues/.test(read('scripts/sim/life-probe.mjs')) && /export const SAVE_VERSION = 1;/.test(read('src/state.js')) && /export const LIFE_VERSION = 1;/.test(lf62),
    'S62 is read-only: simulation.js, state.js, balance-sim, life-probe and SAVE_VERSION are untouched');
  const new62 = lf62.match(/'scene\.life\.[a-zA-Z0-9_.]+'/g) || [];
  const miss62 = [...new Set(new62.map((x) => x.slice(1, -1)))].filter((k) => !/^scene\.life\.wx\./.test(k) && !new RegExp(`'${k.replace(/\./g, '\\.')}':`).test(i62));
  ok(miss62.length === 0, `S62 i18n: every scene key in life.js still exists${miss62.length ? ` (missing: ${miss62.join(', ')})` : ''}`);
  ok(pk62.scripts['qa:cues'] === 'node scripts/qa/run-cues.mjs' && existsSync(join(ROOT, 'scripts/qa/run-cues.mjs')) && /rainStorm/.test(q62) && /thunderNear/.test(q62) && /fanRattle/.test(q62),
    'S62 package.json qa:cues + QA script cover storm/sunny/rain arc/blackout with the real audio history');
}

// ── S63 memory: visitor + knock cards show what they remember (met / refused / trust + home log) ──
{
  const os63 = read('src/originStory.js');
  const wr63 = read('src/ui/warRoom.js');
  const kd63 = read('src/ui/knockDecision.js');
  const dm63 = read('src/decisionMatrix.js');
  const dp63 = read('src/ui/decisionPopup.js');
  const css63 = read('styles/prologue.css');
  const i63 = read('src/i18n.js');
  const pk63 = JSON.parse(read('package.json'));
  const q63 = existsSync(join(ROOT, 'scripts/qa/run-memory.mjs')) ? read('scripts/qa/run-memory.mjs') : '';
  ok(/export function visitorMemory\(state, visitorId\)/.test(os63) && /export function knockMemory\(state\)/.test(os63) && /key = 'visitor\.memory\.both'/.test(os63) && /trust >= 2 \? 'visitor\.memory\.trusted'/.test(os63) && /e\.choice === 'open' \|\| e\.choice === 'talk'/.test(os63) && /\bdocument\b/.test(os63) === false && /\bwindow\b/.test(os63) === false,
    'S63 originStory.js: pure visitorMemory (met/refused/trust) + knockMemory (home.log knock entries, answered vs not)');
  ok(wr63.includes('knockMemory, visitorMemory } from \'../originStory.js\'') && /const vmem = visitorMemory\(state, stay\.visitorId\)/.test(wr63) && /const kmem = h\.kind === 'knock' && h\.step === 'decide' \? knockMemory\(state\) : null/.test(wr63) && /data-b="dmMemory"/.test(wr63) && /data-b="dmMemory" data-kind="knock"/.test(wr63),
    'S63 warRoom.js: memory line on the visitor card and the knock home card (answered vs not)');
  ok(/import \{ knockNarrative, knockMemory \} from '\.\.\/originStory\.js'/.test(kd63) && /const kmem = knockMemory\(state\)/.test(kd63) && /data-b="knockMemory"/.test(kd63) && /const vmem = visitorMemory\(state, v\.visitorId\)/.test(dm63) && /memoryKey: vmem\.key/.test(dm63) && /const memText = dec\.memoryKey \? t\(dec\.memoryKey, dec\.memoryParams \|\| \{\}\) : ''/.test(dp63) && /data-b="decisionMemory"/.test(dp63),
    'S63 knockDecision.js + decisionMatrix.js + decisionPopup.js: memory line on the knock popup and the visitor decision popup');
  ok(/\.dm-memory \{/.test(css63) && /\.knock-memory \{/.test(css63) && /\.dm-memory b \{/.test(css63),
    'S63 styles/prologue.css: memory line style (.dm-memory / .knock-memory)');
  const need63 = ['memory.label', 'visitor.memory.helped', 'visitor.memory.trusted', 'visitor.memory.refused', 'visitor.memory.both', 'home.knock.memory.answered', 'home.knock.memory.ignored', 'home.knock.memory.both'];
  const miss63 = need63.filter((k) => !new RegExp(`'${k.replace(/\./g, '\\.')}': \\['[^']+', '[^']+'\\]`).test(i63));
  ok(miss63.length === 0, `S63 i18n: memory keys have TH + EN${miss63.length ? ` (missing: ${miss63.join(', ')})` : ''}`);
  ok(!/visitorMemory|knockMemory|visitor\.memory|home\.knock\.memory/.test(read('src/visitors.js')) && !/visitorMemory|knockMemory|visitor\.memory|home\.knock\.memory/.test(read('src/homeEvents.js')) && !/visitorMemory|knockMemory/.test(read('src/simulation.js')) && !/visitorMemory|knockMemory/.test(read('src/state.js')) && /export const SAVE_VERSION = 1;/.test(read('src/state.js')),
    'S63 is read-only: visitors.js, homeEvents.js, simulation.js, state.js, SAVE_VERSION 1 and choice outcomes are untouched');
  ok(pk63.scripts['qa:memory'] === 'node scripts/qa/run-memory.mjs' && existsSync(join(ROOT, 'scripts/qa/run-memory.mjs')) && /decisionMemory/.test(q63) && /knockMemory/.test(q63) && /dmMemory/.test(q63),
    'S63 package.json qa:memory + QA script cover the visitor popup, WAR-ROOM card and knock popup');
}

// ── S64 brief: NIGHT beat 5 shows tomorrow real sky + morning invite card shows today real sky ──
{
  const lf64 = read('src/scenes/life.js');
  const sl64 = read('src/ui/sceneLayer.js');
  const mn64 = read('src/main.js');
  const ht64 = read('index.html');
  const cs64 = read('styles/scenes.css');
  const i64 = read('src/i18n.js');
  const pk64 = JSON.parse(read('package.json'));
  const q64 = existsSync(join(ROOT, 'scripts/qa/run-brief.mjs')) ? read('scripts/qa/run-brief.mjs') : '';
  ok(/export function tomorrowSummary\(state\)/.test(lf64) && /note2: tomorrowSummary\(state\)/.test(lf64) && /state\.weather\.days/.test(lf64) && /if \(!main && state && Array\.isArray\(state\.forecast\)\)/.test(lf64) && /\bdocument\b/.test(lf64) === false && /\bwindow\b/.test(lf64) === false && /setTimeout|setInterval/.test(lf64) === false && (lf64.match(/^import .*$/gm) || []).map((x) => x.trim()).join('') === "import { rainSpellAt } from '../weather.js';",
    'S64 scenes/life.js: pure tomorrowSummary reads tomorrow main sky from state.weather.days (forecast fallback) + note2 on NIGHT beat 5');
  ok(/const note2 = b\.note2 && b\.note2\.key \? t\(b\.note2\.key, b\.note2\.params \|\| \{\}\) : '';/.test(sl64) && /data-b="beatNote2"/.test(sl64) && /<div class="ritual-note hidden" data-b="ritualNote"><\/div>/.test(ht64),
    'S64 ui/sceneLayer.js + index.html: second note line (data-b beatNote2) + ritual note slot (data-b ritualNote)');
  ok(/import \{ routineForHour \} from '\.\/scenes\/life\.js';/.test(mn64) && /import \{ lifeWeatherKey \} from '\.\/scenes\/life\.js';/.test(mn64) && /const rnote = el\.querySelector\('\[data-b="ritualNote"\]'\);/.test(mn64) && /const wx = want === 'wake' \? lifeWeatherKey\(state\) : '';/.test(mn64) && /rnote\.textContent = wx \? t\(/.test(mn64) && /\.ritual-note \{/.test(cs64) && /\.ritual-note\.hidden \{\s*display: none !important;\s*\}/.test(cs64),
    'S64 main.js + styles/scenes.css: morning invite card shows today real sky (lifeWeatherKey) before the scene opens');
  const need64 = ['scene.life.night.tomorrowSunny', 'scene.life.night.tomorrowCloudy', 'scene.life.night.tomorrowRain', 'scene.life.night.tomorrowStorm', 'ritual.wake.wx.sunny', 'ritual.wake.wx.cloudy', 'ritual.wake.wx.rain', 'ritual.wake.wx.storm'];
  const miss64 = need64.filter((k) => !new RegExp("'" + k.replace(/\./g, '\\.') + "': \\['[^']+', '[^']+'\\]").test(i64));
  ok(miss64.length === 0, 'S64 i18n: forecast + morning-sky keys have TH + EN' + (miss64.length ? ' (missing: ' + miss64.join(', ') + ')' : ''));
  ok(!/tomorrowSummary|note2|ritualNote/.test(read('src/simulation.js')) && !/tomorrowSummary|note2|ritualNote/.test(read('src/state.js')) && !/tomorrowSummary|note2|ritualNote/.test(read('scripts/balance-sim.mjs')) && !/tomorrowSummary|note2|ritualNote/.test(read('scripts/sim/life-probe.mjs')) && /export const SAVE_VERSION = 1;/.test(read('src/state.js')),
    'S64 is read-only: simulation.js, state.js, balance-sim, life-probe and SAVE_VERSION 1 are untouched');
  ok(pk64.scripts['qa:brief'] === 'node scripts/qa/run-brief.mjs' && existsSync(join(ROOT, 'scripts/qa/run-brief.mjs')) && /beatNote2/.test(q64) && /ritualNote/.test(q64) && /tomorrowStorm/.test(q64),
    'S64 package.json qa:brief + QA script cover the morning card and the NIGHT forecast line');
}

// ── S68 season + blackout mix: mixProfile gently follows the weather season and inverter blackout ──
{
  const au68 = read('src/audio.js');
  const mn68 = read('src/main.js');
  const gm68 = await import('../src/audio.js');
  const pk68 = JSON.parse(read('package.json'));
  const q68 = existsSync(join(ROOT, 'scripts/qa/run-season-mix.mjs')) ? read('scripts/qa/run-season-mix.mjs') : '';
  const t68 = existsSync(join(ROOT, 'tests/seasonMix.test.mjs')) ? read('tests/seasonMix.test.mjs') : '';
  ok(/export const SEASON_MIX = \{/.test(au68) && /export const BLACKOUT_MIX = \{/.test(au68) && /export function isSeasonId\(season\)/.test(au68) && /export function seasonMix\(season\)/.test(au68) && /export function mixProfile\(opts = \{\}\)/.test(au68) && /\bconst seasonId = isSeasonId\(opts\.season\)/.test(au68),
    'S68 audio.js: pure SEASON_MIX / BLACKOUT_MIX / isSeasonId / seasonMix helpers next to mixProfile');
  ok(/humGain = reduceMotion \? 0 : \([^)]+\) \* sx\.hum \* bo\.hum;/.test(au68) && /\* sx\.piano \* bo\.pianoBgm;/.test(au68) && /pianoGain: v\.gain \* \(storm \? 0\.86 : 1\) \* sx\.piano \* bo\.piano,/.test(au68) && /breeze \*= sx\.breeze;/.test(au68) && /cricket \*= sx\.cricket;/.test(au68) && /Math\.min\(0\.006, hum \* 0\.4\)/.test(au68),
    'S68 mixProfile: hum + piano BGM loop + procedural piano follow season × blackout; natureGains scales breeze/crickets by season; hum tremolo depth scales on blackout');
  ok(/\|?\$\{seasonId\}\|\$\{blackout \? 'bo' : 'p'\}/.test(au68) && /season: seasonId,/.test(au68) && /blackout,/.test(au68) && /power: blackout \? 'out' : 'on',/.test(au68),
    'S68 mixProfile: key includes season + blackout, profile carries season/blackout/power');
  ok(Boolean(gm68.SEASON_MIX && gm68.BLACKOUT_MIX && typeof gm68.isSeasonId === 'function' && typeof gm68.seasonMix === 'function' && gm68.mixProfile({ season: 'heat_wave' }).season === 'heat_wave') && gm68.mixProfile({ season: 'unknown' }).season === 'early_dry',
    'S68 audio.js is Node-safe: helpers import cleanly and unknown seasons normalize to early_dry');
  ok(/import \{ randomSeedInt, formatSeedInt, dayOf \} from '\.\/util\.js';/.test(mn68) && /import \{ rainLevelAt, rainSpellAt \} from '\.\/weather\.js';/.test(mn68) && /import \{ seasonForDay \} from '\.\/weather\.js';/.test(mn68) && /season: seasonForDay\(dayOf\(clockMin\)\)\.id,/.test(mn68) && /blackout: !!\(inv && inv\.blackout\),/.test(mn68) && !/weatherAt\(state, clockMin\)/.test(mn68),
    'S68 main.js: currentMix passes read-only season (seasonForDay) + blackout (inverter.blackout) into mixProfile');
  ok(!/SEASON_MIX|BLACKOUT_MIX|seasonMix|isSeasonId|s68/i.test(read('src/simulation.js')) && !/SEASON_MIX|BLACKOUT_MIX|seasonMix|isSeasonId|s68/i.test(read('src/state.js')) && !/SEASON_MIX|BLACKOUT_MIX|seasonMix|isSeasonId|s68/i.test(read('scripts/balance-sim.mjs')) && !/SEASON_MIX|BLACKOUT_MIX|seasonMix|isSeasonId|s68/i.test(read('scripts/sim/life-probe.mjs')) && /export const SAVE_VERSION = 1;/.test(read('src/state.js')),
    'S68 is audio-only: simulation.js, state.js, balance-sim, life-probe and SAVE_VERSION 1 are untouched');
  ok(t68.includes('SEASON_MIX') && t68.includes('BLACKOUT_MIX') && t68.includes('seasonForDay') && t68.includes('mixProfile') && t68.includes('natureGains') && t68.includes('reduceMotion'),
    'S68 tests/seasonMix.test.mjs covers the six seasons, blackout ducking, untouched weather beds, natureGains and reduce-motion override');
  ok(pk68.scripts['qa:season'] === 'node scripts/qa/run-season-mix.mjs' && existsSync(join(ROOT, 'scripts/qa/run-season-mix.mjs')) && /PIANO_BGM_TRIM/.test(q68) && /a\.ambience/.test(q68) && /a\.pianoBgm/.test(q68) && /a\.breezeBed/.test(q68) && /a\.cricketBed/.test(q68) && /heat_wave/.test(q68) && /monsoon/.test(q68) && /blackout/.test(q68) && /mixProfile/.test(q68),
    'S68 package.json qa:season + QA script measure the real GainNode values for season and blackout scenarios');
}

// ── S69 diegetic daylight: game clock + season + interior LIGHTS paint the ambience (read-only) ──
{
  const dl69 = read('src/daylight.js');
  const mn69 = read('src/main.js');
  const css69 = read('styles/daylight.css');
  const ix69 = read('index.html');
  const sw69 = read('sw.js');
  const gm69 = await import('../src/daylight.js');
  const pk69 = JSON.parse(read('package.json'));
  const q69 = existsSync(join(ROOT, 'scripts/qa/run-daylight.mjs')) ? read('scripts/qa/run-daylight.mjs') : '';
  const t69 = existsSync(join(ROOT, 'tests/daylight.test.mjs')) ? read('tests/daylight.test.mjs') : '';
  ok(/import \{ periodOf \} from '\.\/audio\.js';/.test(dl69) && /import \{ dayOf \} from '\.\/util\.js';/.test(dl69) && /import \{ seasonForDay \} from '\.\/weather\.js';/.test(dl69) && /export function daylightKey\(state\)/.test(dl69),
    'S69 src/daylight.js: pure daylightKey built from periodOf + dayOf + seasonForDay + the LIGHTS relay');
  ok(typeof gm69.daylightKey === 'function' && gm69.daylightKey({ clockMin: 330, energy: { relays: { LIGHTS: { on: false } } } }) === 'dawn|early_dry|off' && gm69.daylightKey({ clockMin: 29 * 1440 + 23 * 60 }) === 'night|monsoon|off' && gm69.daylightKey(null) === 'dawn|early_dry|off',
    'S69 daylight.js is Node-safe: day part buckets, season of the current day, lights flag and broken-state fallback');
  ok(/import \{ daylightKey \} from '\.\/daylight\.js';/.test(mn69) && /function syncDaylight\(\)/.test(mn69) && /root\.dataset\.dayPart = parts\[0\];/.test(mn69) && /root\.dataset\.season = parts\[1\];/.test(mn69) && /root\.dataset\.lights = parts\[2\];/.test(mn69) && /syncDaylight\(\);/.test(mn69) && /let lastDaylightKey = '';/.test(mn69),
    'S69 main.js: syncDaylight mirrors the key onto html[data-day-part|season|lights] only when it changes, called each frame');
  ok(/@property --day-flat \{\s*syntax: '<color>';/.test(css69) && /#daylight-layer \{/.test(css69) && /html\[data-day-part="dawn"\] #daylight-layer/.test(css69) && /html\[data-day-part="night"\]\[data-lights="on"\] #daylight-layer/.test(css69) && /html:not\(\[data-day-part="night"\]\)\[data-season="heat_wave"\] #daylight-layer/.test(css69) && /html\[data-reduce-motion="on"\] #daylight-layer \{\s*transition: none;/.test(css69) && /z-index: 55;/.test(css69) && /pointer-events: none;/.test(css69) && !/#app::after/.test(css69),
    'S69 styles/daylight.css: paint-only #daylight-layer (z 55, never #app::after which crisis.css owns) for dawn/day/dusk/night + season + lights + registered colour transitions + reduce-motion kill switch');
  ok(/<div id="daylight-layer" aria-hidden="true"><\/div>/.test(ix69) && ix69.indexOf('id="daylight-layer"') > ix69.indexOf('</main>') && ix69.indexOf('id="daylight-layer"') < ix69.indexOf('id="toast-root"') && /<link rel="stylesheet" href="\.\/styles\/scenes\.css" \/>\r?\n\s*<link rel="stylesheet" href="\.\/styles\/daylight\.css" \/>/.test(ix69) && ix69.indexOf('styles/daylight.css') > ix69.indexOf('styles/scenes.css'),
    'S69 index.html: #daylight-layer mount between #app and #toast-root + daylight.css loaded last');
  ok(sw69.includes("'./styles/daylight.css'") && sw69.includes("'./src/daylight.js'") && sw69.includes("const CACHE = 'sovereign-origin-os-v1';"),
    'S69 sw.js: daylight.css + daylight.js precached, cache name unchanged');
  ok(t69.includes('periodOf') && t69.includes('seasonForDay') && t69.includes('not mutated') && t69.includes('broken / missing state'),
    'S69 tests/daylight.test.mjs covers the periodOf buckets, season/lights key, broken state and purity');
  ok(pk69.scripts['qa:daylight'] === 'node scripts/qa/run-daylight.mjs' && existsSync(join(ROOT, 'scripts/qa/run-daylight.mjs')) && /getElementById\('daylight-layer'\)/.test(q69) && /getComputedStyle\(layer\)/.test(q69) && /function pngMeanRgb/.test(q69) && /transitionDuration/.test(q69) && /s69-daylight-dawn/.test(q69) && /s69-daylight-night-dark/.test(q69) && /s69-daylight-dusk/.test(q69) && /reduceMotion/.test(q69),
    'S69 package.json qa:daylight + QA script measure the real computed overlay AND decoded screenshot pixels per day part, lights, season and reduce-motion');
  ok(!/daylightKey|syncDaylight|dayPart|data-day-part|s69/i.test(read('src/simulation.js')) && !/daylightKey|syncDaylight|dayPart|data-day-part|s69/i.test(read('src/state.js')) && !/daylightKey|syncDaylight|dayPart|data-day-part|s69/i.test(read('scripts/balance-sim.mjs')) && !/daylightKey|syncDaylight|dayPart|data-day-part|s69/i.test(read('scripts/sim/life-probe.mjs')) && /export const SAVE_VERSION = 1;/.test(read('src/state.js')),
    'S69 is read-only: simulation.js, state.js, balance-sim, life-probe and SAVE_VERSION 1 are untouched');
}

// ── S70 seasonal effects: multipliers default to neutral (×1.0 / +0) = pre-S70 baseline ──
{
  const sim70 = read('src/simulation.js');
  const rat70 = read('src/rationale.js');
  const farm70 = read('src/ui/farm.js');
  const i18n70 = read('src/i18n.js');
  const sw70 = read('sw.js');
  const st70 = read('src/state.js');
  const pk70 = JSON.parse(read('package.json'));
  const q70 = existsSync(join(ROOT, 'scripts/qa/run-season-sim.mjs')) ? read('scripts/qa/run-season-sim.mjs') : '';
  const t70 = existsSync(join(ROOT, 'tests/seasonFx.test.mjs')) ? read('tests/seasonFx.test.mjs') : '';
  const bs70 = read('scripts/balance-sim.mjs');
  const gm70 = await import('../src/simulation.js');
  const gr70 = await import('../src/rationale.js');
  const { loadSeed: loadSeed70 } = await import('../src/seed.js');
  const { createInitialState: createState70 } = await import('../src/state.js');
  const seed70 = await loadSeed70();
  const st70a = createState70(seed70, { seedInt: 0x570070 });
  ok(/export const SEASON_FX_KEYS = \['solar', 'freezerLoad', 'ambientC', 'rainWater', 'soilDry'\];/.test(sim70) && /export const NEUTRAL_SEASON_FX = Object\.freeze\(\{ solar: 1, freezerLoad: 1, ambientC: 0, rainWater: 1, soilDry: 1 \}\);/.test(sim70) && /export const SEASON_FX = Object\.freeze\(\{/.test(sim70) && /export function seasonFxFor\(seasonId, seed\)/.test(sim70) && /export function isNeutralSeasonFx\(fx\)/.test(sim70),
    'S70 simulation.js: SEASON_FX_KEYS / NEUTRAL_SEASON_FX (×1.0, ambient +0) / SEASON_FX table + pure seasonFxFor(seasonId, seed) + isNeutralSeasonFx');
  ok(/export function solarRawW\(hour, weather, C, solarFx = 1\)/.test(sim70) && /const fx = seasonFxFor\(wx\.season, seed\);/.test(sim70) && /solarRawW\(hour, wx\.weather, C, fx\.solar\)/.test(sim70) && /\(r\.nominalWatts \?\? r\.watts\) \* fx\.freezerLoad/.test(sim70) && /fx\.ambientC/.test(sim70) && /fx\.rainWater/.test(sim70) && /fx\.soilDry/.test(sim70) && /seasonFxFor\(seasonForDay\(dayOf\(t\)\)\.id, seed\)\.solar/.test(sim70),
    'S70 simulation.js applies the multipliers in stepEnergy (solar + freezer draw), stepFreezer (ambient), stepFarm (rain + soil drying) and buildInitialHistory');
  ok(gm70.SEASON_FX.monsoon.solar === 0.8 && gm70.SEASON_FX.storm_season.solar === 0.75 && gm70.SEASON_FX.heat_wave.solar === 1.05 && gm70.isNeutralSeasonFx(gm70.SEASON_FX.early_dry) && gm70.isNeutralSeasonFx(gm70.seasonFxFor('monsoon', { constants: { seasonFx: {} } })) && gm70.isNeutralSeasonFx(gm70.seasonFxFor('nope', null)),
    'S70 runtime: plan solar factors (0.8 / 0.75 / 1.05), early_dry neutral, empty override + unknown season → neutral');
  ok(gm70.solarRawW(12, 'SUNNY', seed70.constants) === gm70.solarRawW(12, 'SUNNY', seed70.constants, 1),
    'S70 runtime: solarRawW(h, wx, C) === solarRawW(h, wx, C, 1) — default is the old baseline');
  ok(/export const WHY_IDS = \['backup', 'water', 'ainode', 'rules', 'season'\];/.test(rat70) && /seasonFxFor\(seasonId, seed\)/.test(rat70) && /why\.season\.l1/.test(rat70) && /why\.season\.l4/.test(rat70) && /season\.\$\{f\.seasonId\}/.test(rat70),
    'S70 rationale.js: season explainer built from live seasonFxFor (same table as the simulation) + onboarding note only when neutral');
  const stSeason = gr70.whyLines('season', st70a, seed70);
  ok(Array.isArray(stSeason) && stSeason.length >= 3 && stSeason.some((l) => /1\.0/.test(l)),
    'S70 runtime: whyLines("season") returns live multiplier lines for a neutral early_dry day');
  ok(/data-b="whySeason"/.test(farm70) && /renderWhy\(refs\.whySeason, 'season', state, seed\)/.test(farm70),
    'S70 src/ui/farm.js: cold-chain card renders the season explainer (whySeason slot)');
  for (const k of ['season.early_dry', 'season.dry_heat', 'season.monsoon', 'season.storm_season', 'season.heat_wave', 'season.late_monsoon', 'why.season.title', 'why.season.l1', 'why.season.l2', 'why.season.l3', 'why.season.l4']) {
    ok(i18n70.includes(`'${k}':`), `S70 i18n key ${k} (TH + EN)`);
  }
  ok(/export function runStrategy\(name, seed, days, seedInt, trace = false(?:, opts = \{\})?\)/.test(bs70) && /const isMain = !!process\.argv\[1\] && import\.meta\.url === pathToFileURL\(process\.argv\[1\]\)\.href;/.test(bs70) && /if \(isMain\) process\.exitCode = await main\(\);/.test(bs70),
    'S70 scripts/balance-sim.mjs: runStrategy exported, main() only runs when executed directly');
  ok(t70.includes('seasonFxFor') && t70.includes('solarRawW') && t70.includes('NEUTRAL_SEASON_FX') && t70.includes('whyLines') && t70.includes('byte-identical') && t70.includes('why season explainer'),
    'S70 tests/seasonFx.test.mjs: table/neutral contract, day-1 byte-identical baseline, solar/freezer/rain/soil effects, why explainer (TH/EN)');
  ok(pk70.scripts['qa:season-sim'] === 'node scripts/qa/run-season-sim.mjs' && existsSync(join(ROOT, 'scripts/qa/run-season-sim.mjs')) && /runStrategy/.test(q70) && /STRATEGIES/.test(q70) && /seedNeutral/.test(q70) && /season-sim\.json/.test(q70) && /all-1\.0 table and seasonFx=\{\} produce identical results/.test(q70) && /delta \(after/.test(q70),
    'S70 package.json qa:season-sim + probe script: before/after 4-strategy table, neutrality identity check, deterministic, writes .qa/season-sim.json');
  ok(/export const SAVE_VERSION = 1;/.test(st70) && sw70.includes("const CACHE = 'sovereign-origin-os-v1';") && !/seasonFx|SEASON_FX/.test(st70),
    'S70 keeps SAVE_VERSION 1, SW cache name and state.js untouched (seasonFx lives on seed.constants, no save schema change)');
}

// ── S71 people: contextual talk line (weather + season + memory) + wet-door knock (read-only) ──
{
  const os71 = read('src/originStory.js');
  const au71 = read('src/audio.js');
  const mn71 = read('src/main.js');
  const wr71 = read('src/ui/warRoom.js');
  const kd71 = read('src/ui/knockDecision.js');
  const dm71 = read('src/decisionMatrix.js');
  const dp71 = read('src/ui/decisionPopup.js');
  const css71 = read('styles/prologue.css');
  const i71 = read('src/i18n.js');
  const pk71 = JSON.parse(read('package.json'));
  const q71 = existsSync(join(ROOT, 'scripts/qa/run-people.mjs')) ? read('scripts/qa/run-people.mjs') : '';
  ok(/export function peopleContext\(state\)/.test(os71) && /export function peopleTalk\(state, kind, ev\)/.test(os71) && /talk\.visitor\.\$\{context\.group\}\.\$\{memory\}\.\$\{line\}/.test(os71) && /talk\.knock\.\$\{context\.group\}\.\$\{memory\}\.\$\{line\}/.test(os71) && /const TALK_WET_SEASONS = new Set/.test(os71) && /const TALK_HEAT_SEASONS = new Set/.test(os71) && /\bdocument\b/.test(os71) === false && /\bwindow\b/.test(os71) === false,
    'S71 originStory.js: pure peopleContext (weather + season group) + peopleTalk (visitor/knock pool line by context + memory, deterministic per start clock, no DOM)');
  ok(/case 'knockWet':\s+this\._knock\(true\);/.test(au71) && /_knock\(wet = false\)/.test(au71) && /wet \? \(f >= 500 \? 0\.35 : 0\.8\) : 1/.test(au71) && /wet \? 0\.25 : 0\.34/.test(au71),
    'S71 audio.js: knockWet = softer, duller soaked-door knock (same event, same effect)');
  ok(/import \{ weatherKind \} from '\.\/originStory\.js';/.test(mn71) && /audio\.play\(doorWx === 'rain' \|\| doorWx === 'storm' \? 'knockWet' : 'knock'\)/.test(mn71),
    'S71 main.js: storm/rain knock plays knockWet, otherwise the dry knock');
  ok(/peopleTalk\(state, 'knock', h\)/.test(wr71) && /peopleTalk\(state, 'visitor', stay\)/.test(wr71) && /data-b="peopleTalk"/.test(wr71) && /const ktalk = peopleTalk\(state, 'knock', ev\)/.test(kd71) && /data-b="peopleTalk"/.test(kd71) && /talkKey: vtalk\.key/.test(dm71) && /talkParams: vtalk\.params/.test(dm71) && /const talkText = dec\.talkKey \? t\(dec\.talkKey, dec\.talkParams \|\| \{\}\) : ''/.test(dp71) && /data-b="decisionTalk"/.test(dp71),
    'S71 UI: visitor + knock cards and popups show the talk line (peopleTalk / decisionTalk)');
  ok(/\.dm-talk \{/.test(css71) && /\.dm-talk b \{/.test(css71) && /\.decision-talk \{/.test(css71),
    'S71 styles/prologue.css: talk line style (.dm-talk)');
  const need71 = [];
  for (const who of ['visitor', 'knock']) for (const ctx of ['rain', 'wet', 'heat', 'calm']) for (const mem of who === 'visitor' ? ['first', 'back', 'refused'] : ['first', 'answered', 'ignored']) for (const line of ['a', 'b']) need71.push(`talk.${who}.${ctx}.${mem}.${line}`);
  need71.push('talk.label');
  const miss71 = need71.filter((k) => !new RegExp(`'${k.replace(/\./g, '\\.')}': \\['[^']+', '[^']+'\\]`).test(i71));
  ok(miss71.length === 0, `S71 i18n: ${need71.length} talk keys have TH + EN` + (miss71.length ? ` (missing: ${miss71.join(', ')})` : ''));
  ok(existsSync(join(ROOT, 'tests/peopleTalk.test.mjs')) && pk71.scripts['qa:people'] === 'node scripts/qa/run-people.mjs' && existsSync(join(ROOT, 'scripts/qa/run-people.mjs')) && /knockWet/.test(q71) && /decisionTalk/.test(q71) && /peopleTalk/.test(q71),
    'S71 tests/peopleTalk.test.mjs + package.json qa:people + QA script cover the talk line and the wet-door knock');
  ok(!/peopleTalk|knockWet|peopleContext|talk\./.test(read('src/visitors.js')) && !/peopleTalk|knockWet|peopleContext|talk\./.test(read('src/homeEvents.js')) && !/peopleTalk|knockWet|peopleContext|talk\./.test(read('src/simulation.js')) && !/peopleTalk|knockWet|peopleContext|talk\./.test(read('src/state.js')) && /export const SAVE_VERSION = 1;/.test(read('src/state.js')),
    'S71 is read-only: visitors.js, homeEvents.js, simulation.js, state.js and SAVE_VERSION 1 are untouched (no choice outcome / schedule / timing change)');
}

// ── S72 spatial + material audio: scene spaces, CAM pan, blackout power-down, relay materials, measured QA ──
{
  const au72 = read('src/audio.js');
  const cm72 = read('src/camera.js');
  const mn72 = read('src/main.js');
  const pk72 = JSON.parse(read('package.json'));
  const q72 = existsSync(join(ROOT, 'scripts/qa/run-spatial.mjs')) ? read('scripts/qa/run-spatial.mjs') : '';
  const t72 = existsSync(join(ROOT, 'tests/spatialAudio.test.mjs')) ? read('tests/spatialAudio.test.mjs') : '';
  const ac72 = read('tests/audioContinuity.test.mjs');
  const rsm72 = read('scripts/qa/run-season-mix.mjs');
  ok(/export const SCENE_SPACES = \{[\s\S]*?WAKE: \{ send: 0\.85, pan: -0\.05 \}[\s\S]*?SHOWER: \{ send: 1\.15, pan: 0\.05 \}[\s\S]*?KITCHEN: \{ send: 0\.7, pan: 0 \}[\s\S]*?GARDEN: \{ send: 0\.4, pan: 0 \}[\s\S]*?NIGHT: \{ send: 0\.8, pan: 0 \}/.test(au72) && /setSceneSpace\(sceneId\)/.test(au72) && /const row = sceneId && SCENE_SPACES\[sceneId\] \? SCENE_SPACES\[sceneId\] : null;/.test(au72),
    'S72 audio.js: SCENE_SPACES (5 life scenes) + setSceneSpace (unknown/null = identity)');
  ok(/const effSend = Math\.max\(0, Math\.min\(1, \(Number\(send\) \|\| 0\) \* \(sp && sp\.send != null \? sp\.send : 1\)\)\);/.test(au72) && /const effPan = Math\.max\(-1, Math\.min\(1, \(Number\(pan\) \|\| 0\) \+ \(Number\(this\._playPan\) \|\| 0\) \+ \(sp && sp\.pan \? sp\.pan : 0\)\)\);/.test(au72) && /_out\(node, send = 0, pan = 0, bus = 'sfx'\)/.test(au72) && /this\.lastOut = \{ send: effSend, pan: effPan, bus, space: this\.spaceId \|\| null, panNode: panner, sendNode \};/.test(au72),
    'S72 audio.js _out: scene send multiplier + room pan + per-cue pan bias on the real nodes, lastOut snapshot for QA (signature unchanged)');
  ok(/this\._playPan = Math\.max\(-1, Math\.min\(1, Number\(opts && opts\.pan\) \|\| 0\)\);/.test(au72) && /this\._playPan = 0;/.test(au72) && /play\(name, opts = \{\}\)/.test(au72),
    'S72 audio.js play(name, opts): per-cue pan bias set at entry and reset at the end of the cue');
  ok(/powerDown\(\) \{[\s\S]*?this\.play\('powerDown'\);[\s\S]*?this\.play\('relayClunk'\);[\s\S]*?\}, 620\);/.test(au72) && /case 'powerDown':\s+this\._powerDownCue\(\);/.test(au72) && /case 'relayClunk':\s+this\._relayClunk\(\);/.test(au72) && /_powerDownCue\(\) \{/.test(au72) && /_relayClunk\(\) \{/.test(au72),
    'S72 audio.js: powerDown() = hum decay to 0 (tc 0.1), fan/computer spin-down cue at once, relay clunk 620 ms later');
  ok(/const hum = bo \? 0 : \(profile\.humGain \?\? 0\);\s+g\.gain\.setTargetAtTime\(hum, now, bo \? 0\.1 : 1\.2\);/.test(au72),
    'S72 audio.js setMix: a blackout profile drives the live hum target to 0 with the same 0.1 tc decay');
  ok(/export const RELAY_MATERIALS = \['steel', 'brass', 'damp'\];/.test(au72) && /export const RELAY_MIX = \{[\s\S]*?steel: \{ fMul: 1, tauMul: 1, gain: 0\.24, pan: -0\.07 \}[\s\S]*?brass: \{ fMul: 1\.14, tauMul: 1\.18, gain: 0\.25, pan: 0\.12 \}[\s\S]*?damp: \{ fMul: 0\.87, tauMul: 0\.7, gain: 0\.21, pan: -0\.18 \}[\s\S]*?\};/.test(au72) && /const mat = RELAY_MATERIALS\[this\.relaySeq % RELAY_MATERIALS\.length\];/.test(au72) && /const cfg = RELAY_MIX\[mat\] \|\| RELAY_MIX\.steel;/.test(au72) && /const m = Math\.exp\(-1 \/ \(tau \* cfg\.tauMul \* sr\)\);/.test(au72),
    'S72 audio.js: relay materials rotate steel → brass → damp (steel = exact S15h voice fMul 1 / tauMul 1 / gain 0.24 / pan -0.07)');
  ok(/export function camEventPan\(kind, progress\)/.test(cm72) && /export function camEventPoint\(kind, progress\)/.test(cm72) && /const pan = \(p\.x - 0\.5\) \* 1\.2;[\s\S]*?Math\.max\(-0\.6, Math\.min\(0\.6, pan\)\)/.test(cm72),
    'S72 camera.js: pure camEventPan(kind, progress) = CAM-01 x mirrored to stereo pan, clamp ±0.6');
  ok(/import \{ camEventPan \} from '\.\/camera\.js';/.test(mn72) && /if \(audio\) audio\.setSceneSpace\(id\);\s+sceneSpaceId = id;/.test(mn72) && /audio\.setSceneSpace\(null\);\s+sceneSpaceId = null;/.test(mn72) && /sceneSpaceId && !sceneLayer\.isOpen\(\)/.test(mn72),
    'S72 main.js: openRoutine sets the scene space; SENSES open/close and closing the overlay return to the flat space');
  ok(/audio\.play\('intrusionSiren', \{ pan: camEventPan\(camEv\.kind, camEv\.progress\) \}\);/.test(mn72) && /const alarmPan = alarm\.cue === 'intrusionSiren' && alarmCamEv && alarmCamEv\.kind === 'intruder' \? camEventPan\(alarmCamEv\.kind, alarmCamEv\.progress\) : 0;/.test(mn72) && /audio\.play\(alarm\.cue, alarmPan \? \{ pan: alarmPan \} : undefined\);/.test(mn72),
    'S72 main.js: the CAM intruder siren (first hit + repeats) is panned to the intruder position');
  ok(/let lastBlackoutFlag = null;/.test(mn72) && /if \(lastBlackoutFlag === null\) lastBlackoutFlag = boNow;\s+else if \(boNow && !lastBlackoutFlag\) audio\.powerDown\(\);/.test(mn72) && /const boNow = !!mix\.blackout;/.test(mn72),
    'S72 main.js: live false→true blackout transition fires audio.powerDown() once (never on boot / initial mix)');
  ok(existsSync(join(ROOT, 'tests/spatialAudio.test.mjs')) && pk72.scripts['qa:spatial'] === 'node scripts/qa/run-spatial.mjs' && existsSync(join(ROOT, 'scripts/qa/run-spatial.mjs')) && /SCENE_SPACES/.test(q72) && /camEventPan/.test(q72) && /\.powerDown\(\)/.test(q72) && /relayMaterial/.test(q72) && /panVal/.test(q72) && /sendVal/.test(q72),
    'S72 tests/spatialAudio.test.mjs + package.json qa:spatial + QA script measure real gain/pan/reverb nodes and the power-down decay');
  ok(/RELAY_MATERIALS/.test(t72) && /RELAY_MIX/.test(t72) && /powerDown\(\)/.test(t72) && /camEventPan/.test(t72) && /SCENE_SPACES/.test(t72) && /setSceneSpace/.test(t72) && /setMix never fires the power-down cue itself/.test(t72) && /RELAY_MIX\.steel/.test(t72),
    'S72 tests/spatialAudio.test.mjs: scene spaces, _out send/pan, relay mix table, powerDown decay + clunk gap, setMix blackout, camEventPan');
  ok(ac72.includes('audio\\.play\\(alarm\\.cue') && ac72.includes('(?:,[^)]*)?') && /blackout: live piano loop GainNode drops to ~0\.50x and the hum GainNode is dead/.test(rsm72) && /cfg\.blackout \? d\.nodes\.hum < 0\.0004/.test(rsm72) && /humProfileRatio/.test(rsm72),
    'S72 regression fixtures updated: audioContinuity allows the CAM pan option on the alarm repeat; qa:season expects a dead hum node but the 0.25x pure profile');
  ok(!/SCENE_SPACES|setSceneSpace|camEventPan|powerDown|RELAY_MIX|relayClunk/.test(read('src/simulation.js')) && !/SCENE_SPACES|setSceneSpace|camEventPan|powerDown|RELAY_MIX|relayClunk/.test(read('src/state.js')) && /export const SAVE_VERSION = 1;/.test(read('src/state.js')) && /export const BLACKOUT_MIX = \{/.test(read('src/audio.js')),
    'S72 is audio-only: simulation.js, state.js and SAVE_VERSION 1 untouched; S68 BLACKOUT_MIX pure numbers kept');
}

// ── S73 CAM-01 realism: IR night mode, wet lens, incident banding + seconds OSD, wind shake (Canvas 2D only) ──
{
  const ch73 = read('src/ui/charts.js');
  const cm73 = read('src/camera.js');
  const pk73 = JSON.parse(read('package.json'));
  const q73 = existsSync(join(ROOT, 'scripts/qa/run-s73.mjs')) ? read('scripts/qa/run-s73.mjs') : '';
  const t73 = existsSync(join(ROOT, 'tests/s73Cam.test.mjs')) ? read('tests/s73Cam.test.mjs') : '';
  ok(/export function camWind\(state\)/.test(ch73) && /from '\.\.\/audio\.js'; \/\/ S73: the camera wind buffeting reads the same windGain as the audio wind bed/.test(ch73) && /const p = mixProfile\(\{[\s\S]{0,420}?season: seasonForDay\(dayOf\(clockMin\)\)\.id,/.test(ch73) && /return Number\(p && p\.windGain\) \|\| 0;/.test(ch73),
    'S73 charts.js: camWind(state) = the audio windGain (same mixProfile inputs, read-only) — 0 on a calm day');
  ok(/const windGain = camWind\(state\);/.test(ch73) && /const camWind01 = Math\.min\(1, Math\.max\(0, windGain \/ 0\.17\)\);/.test(ch73) && /canvas\.dataset\.camWindGain = windGain\.toFixed\(3\);/.test(ch73) && /canvas\.dataset\.camWind = motion\.wind\.toFixed\(3\);/.test(ch73) && /const wind = clampP\(Number\(o\.wind\) \|\| 0\);/.test(cm73) && /if \(wind > 0\) \{/.test(cm73) && /wind: Math\.round\(wind \* 1000\) \/ 1000,/.test(cm73),
    'S73 camera.js + charts.js: wind 0..1 buffets the housing (shake/pan/roll) only when wind > 0; dataset camWindGain/camWind; reduced motion stays frozen');
  ok(/S73: IR illuminator hotspot[\s\S]{0,420}?if \(mode === 'NV'\)/.test(ch73) && /if \(mode === 'NV'\) \{/.test(ch73) && /S73: IR illuminator pool/.test(ch73) && /S73: the worker's retro-reflective vest/.test(ch73) && /dataset\.camIr = effMode === 'NV' && !sky\.daylight \? '1' : '0'/.test(ch73),
    'S73 IR mode: retro-reflective hotspot on every NV figure + worker vest + IR illuminator pool, dataset camIr (NV night only)');
  ok(/function paintLensRain\(ctx, w, h, T, effMode, t, rm, storm\)/.test(ch73) && /const drops = storm \? 16 : 9;/.test(ch73) && /wet glass edge blur/.test(ch73) && /ctx\.ellipse\(x, y, r \* 0\.82, r \* 1\.12/.test(ch73) && /if \(rain\) paintLensRain\(ctx, w, h, T, effMode, t, rm, storm\);/.test(ch73) && /dataset\.camLens = rain \? 'wet' : 'dry'/.test(ch73) && /dataset\.camBlur = rain \? \(storm \? '0\.20' : '0\.13'\) : '0'/.test(ch73),
    'S73 rain on the lens: edge haze blur + 9/16 sliding droplets (gradient only, no ctx.filter), drawn on wet frames, dataset camLens/camLensDrops/camBlur');
  ok(/export function camOsd\(clockMin, tSec\)/.test(ch73) && /rm \? 0\.6 : nowMs \/ 1000/.test(ch73) && /function paintIncidentFeed\(ctx, w, h, T, clockMin, tSec, t, rm, effMode\)/.test(ch73) && /S73: degraded incident uplink/.test(ch73) && /macroblock banding/.test(ch73) && /tear lines/.test(ch73) && /COMP ▼/.test(ch73) && /paintIncidentFeed\(ctx, w, h, T, clockMin, rm \? 0\.6 : nowMs \/ 1000, t, rm, effMode\)/.test(ch73) && /dataset\.camFeed = crisis \? 'incident' : clip \? 'clip' : 'live'/.test(ch73) && /dataset\.camOsd = crisis \? osdNow\.text : ''/.test(ch73),
    'S73 incident feed: macroblock banding + dropped blocks + tear lines + OSD Dxx HH:MM:SS with real seconds (crisis only, frozen under reduce motion), dataset camFeed/camOsd/camOsdSec');
  ok(pk73.scripts['qa:s73'] === 'node scripts/qa/run-s73.mjs' && existsSync(join(ROOT, 'scripts/qa/run-s73.mjs')) && /camLens/.test(q73) && /camIr/.test(q73) && /camOsdSec/.test(q73) && /camWindGain/.test(q73) && /s73-nv-ir/.test(q73) && /s73-rain-lens/.test(q73) && /s73-incident/.test(q73) && /under the 6 ms draw budget/.test(q73),
    'S73 package.json qa:s73 + browser QA script measures pixels/flags (IR hotspot, wet lens, banding + real-seconds OSD, wind shake, 6 ms budget) with screenshots');
  ok(/camOsd/.test(t73) && /camWind/.test(t73) && /wind: 1/.test(t73) && /identity at 0/.test(t73) && /paintLensRain/.test(t73) && /paintIncidentFeed/.test(t73) && /no ctx\.filter/.test(t73) && /Canvas 2D only/.test(t73),
    'S73 tests/s73Cam.test.mjs: camMotion wind identity/bounds, camWind = audio windGain, camOsd seconds, painter wiring + Canvas 2D only');
  ok(!/S73|paintLensRain|paintIncidentFeed|camWind\(/.test(read('src/simulation.js')) && !/S73|paintLensRain|paintIncidentFeed|camWind\(/.test(read('src/state.js')) && /export const SAVE_VERSION = 1;/.test(read('src/state.js')) && !/localStorage/.test(ch73.slice(ch73.indexOf('function paintLensRain'), ch73.indexOf('function P_hudText'))),
    'S73 is paint-only: simulation.js, state.js and SAVE_VERSION 1 untouched; the new painters never touch localStorage');
}

// ── S71b: visitor / knock timing — persona arrival offsets + rain rules (storm cancels, heavy rain +45) ──
{
  const cm = await import('../src/camera.js');
  const wx = await import('../src/weather.js');
  const vs = await import('../src/visitors.js');
  const hm = await import('../src/homeEvents.js');
  const ut = await import('../src/util.js');
  const sd = await import('../src/seed.js');
  const seedLive = await sd.loadSeed();
  const BASE = { weather: false, persona: false };
  const NEUTRAL = { weather: false };
  const WS = 0x516c01;
  ok(['worldWeatherSeed', 'worldWeatherAt', 'weatherDelay', 'WEATHER_DELAY_MIN'].every((k) => wx[k] !== undefined) && wx.WEATHER_DELAY_MIN === 45 && wx.worldWeatherSeed(WS) === ut.mix32(WS >>> 0, 0x77) && /worldWeatherSeed\(worldSeed\)/.test(read('src/weather.js')),
    'S71 weather.js: worldWeatherSeed = mix32(worldSeed, 0x77) (same seed as state.weather.weatherSeed) + worldWeatherAt(worldSeed, day, minute) + weatherDelay policy');
  {
    const dayWx = wx.genDayWeather(wx.worldWeatherSeed(WS), 7);
    const atOk = [0, 359, 360, 719, 720, 1079, 1080, 1439].every((m) => wx.worldWeatherAt(WS, 7, m) === dayWx.blocks[Math.floor(m / 360)]);
    const storm = wx.weatherDelay(750, 1080, () => 'STORM');
    const heavy = wx.weatherDelay(750, 1080, (m) => (m >= 795 ? 'SUNNY' : 'HEAVY_RAIN'));
    const late = wx.weatherDelay(1060, 1080, () => 'HEAVY_RAIN');
    const heavyStorm = wx.weatherDelay(750, 1080, (m) => (m >= 795 ? 'STORM' : 'HEAVY_RAIN'));
    const dry = wx.weatherDelay(750, 1080, () => 'CLOUDY');
    ok(atOk && storm.cancelled && storm.reason === 'storm' && heavy.delayed && heavy.startMin === 795 && late.cancelled && late.reason === 'heavy_rain' && heavyStorm.cancelled && !dry.delayed && dry.startMin === 750,
      'S71 weatherDelay: STORM cancels, HEAVY_RAIN shifts +45 min (SUNNY after the shift), past the cutoff or into a storm cancels, CLOUDY/SUNNY unchanged');
  }
  {
    const neutralSeed = { ...seedLive, constants: { ...seedLive.constants, s71TimeFx: { weather: false, persona: false } } };
    const offSeed = { ...seedLive, constants: { ...seedLive.constants, s71TimeFx: false } };
    const partSeed = { ...seedLive, constants: { ...seedLive.constants, s71TimeFx: { weather: false } } };
    const live = cm.s71TimeFx(seedLive);
    const neu = cm.s71TimeFx(neutralSeed);
    ok(live.weather === true && live.persona === true && neu.weather === false && neu.persona === false && cm.s71TimeFx(offSeed).weather === false && cm.s71TimeFx(offSeed).persona === false && cm.s71TimeFx(partSeed).weather === false && cm.s71TimeFx(partSeed).persona === true,
      'S71 s71TimeFx(seed): default on, { weather: false, persona: false } or false = neutral, partial override merges (weather off keeps persona on)');
    const baseOk = Array.from({ length: 60 }, (_, i) => i + 1).every((d) => {
      const rows = vs.visitorSchedule(WS, d, BASE);
      const camV = cm.camSchedule(WS, d, BASE).filter((e) => e.kind === 'visitor').sort((a, b) => a.startMin - b.startMin);
      return rows.length === camV.length && rows.every((r, j) => r.startMin === camV[j].startMin && r.startMin === r.baseStartMin && r.personaShiftMin === 0 && r.weatherShift === null);
    });
    const liveOk = Array.from({ length: 60 }, (_, i) => i + 1).every((d) => {
      const rows = vs.visitorSchedule(WS, d);
      const camV = cm.camSchedule(WS, d).filter((e) => e.kind === 'visitor').sort((a, b) => a.startMin - b.startMin);
      return rows.length === camV.length && rows.every((r, j) => r.startMin === camV[j].startMin && r.id === `visitor:${d}:${r.startMin}` && r.startAbs === (d - 1) * 1440 + r.startMin);
    });
    ok(baseOk && liveOk, 'S71 neutral override restores the exact base CAM visitor windows (no shift / delay / cancel); default rows still mirror the default CAM windows');
  }
  {
    let storms = 0, heavy = 0, personaOk = true, cancelOk = true, rareOk = true;
    for (let d = 1; d <= 90; d++) {
      const base = vs.visitorSchedule(WS, d, BASE);
      const live = vs.visitorSchedule(WS, d);
      for (const r of live) {
        const b = base.find((x) => x.rare === r.rare);
        if (!b) { cancelOk = false; continue; }
        const shift = cm.VISITOR_TIME_SHIFT[r.visitorId] || 0;
        const expect = b.startMin + shift + (r.weatherShift === 'heavy_rain' ? 45 : 0);
        if (r.startMin !== expect || r.baseStartMin !== b.startMin || r.personaShiftMin !== shift) personaOk = false;
        if (r.rare && r.startMin > cm.VISITOR_LATEST_RARE_MIN) rareOk = false;
        if (!r.rare && r.startMin > cm.VISITOR_LATEST_REGULAR_MIN) personaOk = false;
      }
      for (const b of base) {
        const liveW = live.find((x) => x.rare === b.rare);
        const shiftB = b.rare ? 0 : (cm.VISITOR_TIME_SHIFT[b.visitorId] || 0);
        const plan = wx.weatherDelay(b.startMin + shiftB, b.rare ? cm.VISITOR_LATEST_RARE_MIN : cm.VISITOR_LATEST_REGULAR_MIN, (m) => wx.worldWeatherAt(WS, d, m));
        if (plan.cancelled) { if (liveW) cancelOk = false; else storms++; } else if (!liveW) cancelOk = false;
      }
      if (live.some((r) => r.weatherShift === 'heavy_rain')) heavy++;
    }
    const ws = Array.from({ length: 30 }, (_, k) => WS + k).map((w) => Object.keys(cm.VISITOR_TIME_SHIFT).filter((id) => id !== 'courier').map((id) => cm.VISITOR_TIME_SHIFT[id])).flat();
    const distinct = new Set(ws).size === 6 && Object.values(cm.VISITOR_TIME_SHIFT).every((v) => Number.isFinite(v)) && cm.VISITOR_TIME_SHIFT.courier === 0;
    ok(personaOk && cancelOk && rareOk && distinct && heavy >= 1 && storms >= 1,
      `S71 visitor timing: rows = base + persona offset (+45 when heavy rain shifted); storm rows cancelled (${storms} in 90d); heavy-rain delayed days ${heavy}; courier keeps its 08:00 window`);
  }
  {
    let knockStorm = 0, knockHeavy = 0, lateOk = true, sameOk = true, diffOk = true, anyDelay = false;
    for (let ws = WS; ws < WS + 24; ws++) {
      for (let d = 3; d <= 120; d++) {
        const base = hm.homeSchedule(ws, d, NEUTRAL).filter((r) => r.kind === 'knock');
        const live = hm.homeSchedule(ws, d).filter((r) => r.kind === 'knock');
        const leaksB = hm.homeSchedule(ws, d, NEUTRAL).filter((r) => r.kind === 'leak').map((r) => r.id).join(',');
        const leaksL = hm.homeSchedule(ws, d).filter((r) => r.kind === 'leak').map((r) => r.id).join(',');
        if (leaksB !== leaksL) sameOk = false;
        for (const r of live) {
          if (r.startMin > hm.KNOCK_LATEST_MIN) lateOk = false;
          const b = base[0];
          if (!b) lateOk = false;
          else {
            const exp = b.startMin + (r.weatherShift === 'heavy_rain' ? 45 : 0);
            if (r.startMin !== exp || r.variant !== b.variant) diffOk = false;
            if (r.weatherShift === 'heavy_rain') anyDelay = true;
          }
        }
        if (base.length && !live.length) {
          { const w = wx.worldWeatherAt(ws, d, base[0].startMin); if (w === 'STORM' || w === 'HEAVY_RAIN') knockStorm++; else lateOk = false; }
        }
        if (live.some((r) => r.weatherShift === 'heavy_rain')) knockHeavy++;
      }
    }
    ok(sameOk && diffOk && lateOk && knockStorm >= 1 && knockHeavy >= 1 && anyDelay,
      `S71 knock timing: knock follows rain within the 02:30 window (storm cancels ${knockStorm}, heavy-rain delays ${knockHeavy} so far) — leaks untouched, variant kept`);
  }
  {
    const pk = JSON.parse(read('package.json'));
    const q = existsSync(join(ROOT, 'scripts/qa/run-s71-time.mjs')) ? read('scripts/qa/run-s71-time.mjs') : '';
    ok(pk.scripts['qa:s71-time'] === 'node scripts/qa/run-s71-time.mjs' && q.length > 0 && /s71TimeFx/.test(q) && /before/.test(q) && /after/.test(q) && /VISITOR_TIME_SHIFT|worldWeatherAt/.test(q) && existsSync(join(ROOT, 'tests/s71Time.test.mjs')),
      'S71 package.json qa:s71-time + scripts/qa/run-s71-time.mjs (4 strategies before/after via s71TimeFx neutral override) + tests/s71Time.test.mjs');
    const stSrc = read('src/state.js');
    ok(/export const SAVE_VERSION = 1;/.test(stSrc) && !/s71TimeFx|VISITOR_TIME_SHIFT|weatherDelay/.test(stSrc) && !/s71TimeFx|worldWeatherAt|weatherDelay/.test(read('src/simulation.js')) && /s71TimeFx\(seed\)/.test(read('src/visitors.js')) && /s71TimeFx\(seed\)/.test(read('src/homeEvents.js')),
      'S71 timing is schedule-only: state.js / SAVE_VERSION 1 / simulation.js untouched; stepVisitors + stepHomeEvents read s71TimeFx(seed) and pass it to their schedules');
  }
}

// ── S74: visible consequences (pantry ledger, freezer melting + graph, repair progress, stress signal, epilogue variants) ──
{
  const oc = await import('../src/outcomes.js');
  const ocSrc = read('src/outcomes.js');
  const ocSeed = await (await import('../src/seed.js')).loadSeed();
  const ocSt = (await import('../src/state.js')).createInitialState(ocSeed, { seedInt: 0x516c74 });
  const ocCh = read('src/ui/charts.js');
  const ocFarm = read('src/ui/farm.js');
  const ocCmd = read('src/ui/command.js');
  const ocWar = read('src/ui/warRoom.js');
  const ocLife = read('src/ui/lifeOps.js');
  const ocMain = read('src/main.js');
  const ocCss = read('styles/components.css');
  const ocI18n = read('src/i18n.js');
  const ocPk = JSON.parse(read('package.json'));
  ok(['PANTRY_STOCK', 'pantryItems', 'freezerView', 'repairProgress', 'operatorSignal', 'epiloguePick', 'EPILOGUE_VARIANT_IDS'].every((k) => oc[k] !== undefined) && /\bdocument\b|\bwindow\b|localStorage/.test(ocSrc) === false,
    'S74 outcomes.js exports pure read-only views (pantry ledger, freezer view, repair progress, operator signal, epilogue pick) with no DOM/storage');
  {
    ocSt.food.kcalDry = 66000; ocSt.food.kcalFresh = 26400; ocSt.food.spoilageRate = 0; ocSt.freezer.tempC = 4;
    const cool = oc.pantryItems(ocSt);
    const sumCool = cool.reduce((a, i) => a + i.kcal, 0);
    ocSt.food.kcalFresh = 20000; ocSt.food.spoilageRate = 0.12; ocSt.freezer.tempC = 9.5;
    const hot = oc.pantryItems(ocSt);
    const freshHot = hot.filter((i) => i.kind === 'fresh');
    ok(cool.length === 6 && Math.abs(sumCool - 92400) <= 6 && cool.every((i) => (i.kind === 'dry' ? i.status === 'dry' : i.status === 'fresh') && i.lossPerDayKcal === 0) &&
      freshHot.every((i) => i.status === 'spoiling' && i.lossPerDayKcal === Math.round(i.kcal * 0.12) && i.lossPerDayKcal > 0) && hot.filter((i) => i.kind === 'dry').every((i) => i.status === 'dry' && i.lossPerDayKcal === 0),
      'S74 pantryItems: 6 items split the real stock (sum = kcalDry + kcalFresh); cool freezer = fresh/dry, hot freezer = spoiling with loss/day = kcal × spoilageRate');
  }
  {
    ocSt.energy.history = [{ t: 0, freezerC: 4 }, { t: 30, freezerC: 5.5 }];
    ocSt.freezer.tempC = 4.2; ocSt.food.kcalFresh = 20000; ocSt.food.spoilageRate = 0;
    const cool = oc.freezerView(ocSt);
    ocSt.freezer.tempC = 9.6; ocSt.food.spoilageRate = 0.1;
    const melt = oc.freezerView(ocSt);
    ok(cool.melting === false && cool.tone === 'safe' && cool.series.length === 2 && Math.abs(cool.rateCPerMin - 0.05) < 1e-9 &&
      melt.melting === true && melt.tone === 'warn' && melt.statusKey === 'farm.cold.melting' && melt.lossKcalPerDay === 2000,
      'S74 freezerView: melting = tempC > spoilC, tone safe/warn/crit, real history series + trend + loss kcal/day');
  }
  {
    ocSt.home.event = { kind: 'leak', step: 'working', task: 'patch', stepDoneClock: 1012 };
    ocSt.clockMin = 1000;
    const rp = oc.repairProgress(ocSt);
    ocSt.home.event = null;
    ok(rp && rp.totalMin === 20 && rp.elapsedMin === 8 && rp.remainMin === 12 && rp.pct === 40 && oc.repairProgress(ocSt) === null && /LEAK_STEP_MIN/.test(ocSrc),
      'S74 repairProgress: elapsed / total / remaining minutes from stepDoneClock + LEAK_STEP_MIN (same table the sim uses), null when idle');
  }
  {
    ocSt.operator.stress = 20; ocSt.operator.sleepDebtH = 1;
    const a = oc.operatorSignal(ocSt);
    ocSt.operator.stress = 58; const b = oc.operatorSignal(ocSt);
    ocSt.operator.stress = 84; const c = oc.operatorSignal(ocSt);
    ok(a.level === 'ok' && a.key === null && b.level === 'warn' && b.key === 'life.stressSignal.warn' && c.level === 'high' && c.key === 'life.stressSignal.high' && c.impaired === true,
      'S74 operatorSignal: ok < 45, warn >= 45, high >= 70 (or sleep debt > 4 h) with the copy key + stress params');
  }
  {
    const base = { clockMin: 89 * 1440 + 600, stats: { harvests: 14, spoiledKcal: 4000, alertsSent: 40, ruleFires: 6 }, food: { kcalDry: 60000, kcalFresh: 20000, dailyBurnKcal: 2400, spoilageRate: 0 }, home: { stats: { knock: 6 }, log: [{ kind: 'knock', choice: 'open' }, { kind: 'knock', choice: 'talk' }, { kind: 'knock', choice: 'ignore' }] }, visitors: { stats: { visits: 20, gifts: 8 } }, operator: { stress: 28, hp: 86 } };
    const p1 = oc.epiloguePick({ ...base, meta: { worldSeed: 1 } });
    const p2 = oc.epiloguePick({ ...base, meta: { worldSeed: 1 } });
    const ids = new Set();
    for (let w = 1; w <= 60; w++) ids.add(oc.epiloguePick({ ...base, meta: { worldSeed: w } }).id);
    const allKeys = oc.EPILOGUE_VARIANT_IDS.every((id) => ocI18n.includes(`'modal.victory.epilogue.${id}'`));
    ok(JSON.stringify(p1) === JSON.stringify(p2) && p1.key === `modal.victory.epilogue.${p1.id}` && p1.params.h === 14 && p1.params.k === 6 && p1.params.a === 2 && p1.params.i === 4 && p1.params.v === 20 && ids.size >= 2 && oc.EPILOGUE_VARIANT_IDS.length === 7 && allKeys,
      'S74 epiloguePick: deterministic per save, 7 variants with TH/EN copy, params come from the real stats (harvests, knocks answered/ignored, visits, spoilage, runway, stress, hp)');
  }
  ok(/export function drawFreezerChart\(canvas, history, state\)/.test(ocCh) && /freezerMelting/.test(ocCh) && /import \{ freezerView, pantryItems \} from '\.\.\/outcomes\.js'/.test(ocFarm) && /data-b="coldChart"/.test(ocFarm) && /data-b="pantryList"/.test(ocFarm) && /coldMelt/.test(ocFarm) && /import \{ freezerView \} from '\.\.\/outcomes\.js'/.test(ocCmd) && /kpiFreezer\.dataset\.melting/.test(ocCmd),
    'S74 UI: FARM cold card = MELTING chip + status + freezer graph + pantry ledger; COMMAND freezer KPI = กำลังละลาย + dataset melting/tone');
  ok(/import \{[^}]*repairProgress[^}]*\} from '\.\.\/outcomes\.js'/.test(ocWar) && /data-b="homeProgress"/.test(ocWar) && /home\.work\.progress/.test(ocWar) && /import \{ operatorSignal \} from '\.\.\/outcomes\.js'/.test(ocLife) && /data-b="stressSignal"/.test(ocLife) && /\.pantry-row/.test(ocCss) && /\.home-progress/.test(ocCss) && /\.stress-signal/.test(ocCss) && /\.cold-chart-wrap/.test(ocCss),
    'S74 UI: WAR-ROOM repair card has a progress bar + elapsed/total/remaining text; LIFE operator card has the stress-signal chip; styles present');
  ok(/import \{ epiloguePick \} from '\.\/outcomes\.js'/.test(ocMain) && /epiloguePick\(state\)/.test(ocMain) && /t\(DAY90_EPILOGUE_KEY\)/.test(ocMain) && /'\.\/src\/outcomes\.js'/.test(read('sw.js')) && ocPk.scripts['qa:s74'] === 'node scripts/qa/run-s74.mjs' && existsSync(join(ROOT, 'scripts/qa/run-s74.mjs')) && existsSync(join(ROOT, 'tests/s74Outcomes.test.mjs')),
    'S74 wiring: victory modal uses the picked epilogue (classic line kept as fallback), outcomes.js precached, qa:s74 script + tests/s74Outcomes.test.mjs exist');
  ok(/export const SAVE_VERSION = 1;/.test(read('src/state.js')) && !/outcomes|pantry|epiloguePick|freezerView|repairProgress|operatorSignal/.test(read('src/state.js')) && !/outcomes|pantry|freezerView|repairProgress|operatorSignal/.test(read('src/simulation.js')),
    'S74 is read-only: state.js / SAVE_VERSION 1 / simulation.js untouched (no balance formula, no save field)');
}

// ── S71b: why a visit / knock came late or was cancelled (read-only timing views) ─────────────
{
  const o71 = read('src/outcomes.js');
  const w71 = read('src/ui/warRoom.js');
  const i71 = read('src/i18n.js');
  const c71 = read('styles/components.css');
  const p71 = JSON.parse(read('package.json'));
  ok(
    /export function visitorTiming\(state\)/.test(o71) && /export function knockTiming\(state\)/.test(o71) &&
      /export function cancelledVisits\(worldSeed, clockMin/.test(o71) && /export function cancelledKnocks\(worldSeed, clockMin/.test(o71) &&
      /import \{ camSchedule, regularVisitorId, VISITOR_TIME_SHIFT/.test(o71) && /import \{ WEATHER_DELAY_MIN, weatherDelay, worldWeatherAt \}/.test(o71),
    'S71b helpers: visitorTiming + knockTiming + cancelledVisits + cancelledKnocks derive the timing reason from the existing schedule fields (weatherShift / personaShiftMin / baseStartMin)');
  ok(
    ['timing.label', 'visitor.timing.delay', 'visitor.timing.persona', 'home.timing.delay', 'war.cam.ticker.delayed', 'war.cam.ticker.cancelled', 'war.cam.ticker.cancelledHeavy', 'home.knock.cancelled.storm', 'home.knock.cancelled.heavy_rain'].every((k) => i71.includes(`'${k}'`)),
    'S71b copy: timing reason keys exist in TH and EN');
  ok(
    /import \{[^}]*visitorTiming[^}]*knockTiming[^}]*cancelledVisits[^}]*cancelledKnocks[^}]*\} from '\.\.\/outcomes\.js'/.test(w71) &&
      /data-b="visitorTiming"/.test(w71) && /data-b="knockTiming"/.test(w71) && /data-b="knockCancelled"/.test(w71) &&
      /cancelledVisits\(ws, clock, 2, 2\)/.test(w71) && /cancelledKnocks\(\(state\.meta && state\.meta\.worldSeed\) \|\| 0, clock, 1, 1\)/.test(w71) &&
      /cam-tick-note/.test(w71) && /war\.cam\.ticker\.cancelled/.test(w71) && /\.dm-timing/.test(c71),
    'S71b UI: visitor card = timing line (delay + persona), knock card = timing line, CAM ticker = late note + cancelled row, standby = cancelled knock note');
  ok(
    p71.scripts && p71.scripts['qa:s71b'] === 'node scripts/qa/run-s71b.mjs' && existsSync(join(ROOT, 'scripts/qa/run-s71b.mjs')) && existsSync(join(ROOT, 'tests/s71Timing.test.mjs')) &&
      /export const SAVE_VERSION = 1;/.test(read('src/state.js')) && !/state\.(visitors|home)\.event\s*=/.test(o71) && !/worldSeed\s*=/.test(o71),
    'S71b is read-only: schedule views only, no save field, SAVE_VERSION 1, qa:s71b + tests/s71Timing.test.mjs present');
}

// ── S75: performance + stability QA ────────────────────────────────────────────────────────
{
  const p75 = JSON.parse(read('package.json'));
  ok(p75.scripts && p75.scripts['qa:perf'] === 'node scripts/qa/run-s75.mjs' && existsSync(join(ROOT, 'scripts/qa/run-s75.mjs')),
    'S75 qa:perf script exists (rAF p95/p99 per tab @4x, 90-day fast-forward, 30-min memory soak)');
  ok(/export const SAVE_VERSION = 1;/.test(read('src/state.js')) && !/run-s75|qa:perf/.test(read('src/simulation.js')),
    'S75 is read-only: no balance change, SAVE_VERSION 1');
}

// ── P3: CAM-01 articulated walking rig (Canvas 2D paint-only, zero-dep, Node-safe pure pose) ──
{
  const ca3 = existsSync(join(ROOT, 'src/ui/camActors.js')) ? read('src/ui/camActors.js') : '';
  const ch3 = read('src/ui/charts.js');
  const sw3 = read('sw.js');
  const pk3 = JSON.parse(read('package.json'));
  ok(
    /export function actorPose\(/.test(ca3) && /export function paintActor\(/.test(ca3) && /export const ACTOR_STYLES = (?:Object\.freeze\()?\{/.test(ca3) &&
      !/\bimport\s/.test(ca3) && !/\brequire\(/.test(ca3) && !/ctx\.filter/.test(ca3) && !/\bdocument\.|\bwindow\.|localStorage/.test(ca3) &&
      sw3.indexOf('./src/ui/camActors.js') > sw3.indexOf('./src/ui/camScene.js') && sw3.indexOf('./src/ui/camScene.js') > 0 && sw3.includes("'./src/ui/camIso.js'") && sw3.indexOf('./src/ui/camActors.js') > sw3.indexOf('./src/ui/camIso.js'),
    'P3/P3R camActors.js: pure actorPose + Canvas 2D paintActor + ACTOR_STYLES, zero imports/DOM/ctx.filter, precached in sw.js after camScene.js + camIso.js (camIso kept as optional, not default)');
  ok(
    /import \{ actorPose, paintActor \} from '\.\/camActors\.js';/.test(ch3) && /paintActor\(ctx, ps, \{[\s\S]{0,260}?noIr: true/.test(ch3) &&
      /style: 'thermalSecond'/.test(ch3) && /style: 'passerby'/.test(ch3) && /style: 'intruder'/.test(ch3) && /style: 'visitor'/.test(ch3) &&
      /style: 'observer'/.test(ch3) && /style: 'worker'/.test(ch3) && /style: 'nightFigure'/.test(ch3),
    'P3 charts.js: paintFigure delegates to paintActor (S73 NV hotspot kept via noIr), all 7 CAM-01 figure styles wired');
  ok(
    pk3.scripts && pk3.scripts['qa:walk'] === 'node scripts/qa/run-walk.mjs' && existsSync(join(ROOT, 'scripts/qa/run-walk.mjs')) && existsSync(join(ROOT, 'tests/p3Actors.test.mjs')),
    'P3 QA: qa:walk script + scripts/qa/run-walk.mjs + tests/p3Actors.test.mjs exist');
  ok(
    /export const SAVE_VERSION = 1;/.test(read('src/state.js')) && !/camActors|actorPose|paintActor/.test(read('src/state.js')) && !/camActors|actorPose|paintActor/.test(read('src/simulation.js')),
    'P3 is paint-only: SAVE_VERSION 1, no rig/actor fields in state.js or simulation.js');
}

// ── Hybrid Event + CAM plan: P0 (event/story state primitives) ───────────────
{
  const ss = existsSync(join(ROOT, 'src/storyState.js')) ? read('src/storyState.js') : '';
  const stt = read('src/state.js');
  const sw4 = read('sw.js');
  const imports = [...ss.matchAll(/^import .* from '([^']+)';$/gm)].map((m) => m[1]);
  ok(
    /export function defaultStoryState\(/.test(ss) && /export function hydrateStory\(/.test(ss) &&
      /export function defaultGateStyle\(/.test(ss) && /export function gateTone\(/.test(ss) &&
      /export function recordGateChoice\(/.test(ss) && /export function gateStyleOf\(/.test(ss) &&
      /export function addEvidence\(/.test(ss) && /export function getEvidence\(/.test(ss) && /export function hasEvidence\(/.test(ss) &&
      /export function setFlag\(/.test(ss) && /export function getFlag\(/.test(ss) && /export function hasFlag\(/.test(ss) && /export function bumpFlag\(/.test(ss) &&
      imports.length === 1 && imports[0] === './util.js' && !/\bdocument\b|\bwindow\b|localStorage|requestAnimationFrame|alert\(/.test(ss),
    'P0 storyState.js: pure flags/evidenceLog/gateStyle primitives (default + hydrate + helpers, only imports util.js, no DOM)');
  ok(
    /import \{ defaultStoryState, hydrateStory \} from '\.\/storyState\.js';/.test(stt) &&
      /story: defaultStoryState\(\),/.test(stt) && /raw\.story = hydrateStory\(raw\.story\);/.test(stt) &&
      /export const SAVE_VERSION = 1;/.test(stt) && sw4.includes("'./src/storyState.js'"),
    'P0 state wiring: createInitialState + hydrateState fill optional state.story, sw.js precaches storyState.js, SAVE_VERSION 1');
  ok(
    !/state\.story|\.story\b/.test(read('src/simulation.js')) && existsSync(join(ROOT, 'tests/storyState.test.mjs')),
    'P0 stays primitives-only: simulation.js never reads state.story directly (P1 enters via storyBeats.js), tests/storyState.test.mjs exists');
}

// ── Hybrid Event + CAM plan: P1 (14 time-windowed story beats + hooks) ───────
{
  const sb = existsSync(join(ROOT, 'src/storyBeats.js')) ? read('src/storyBeats.js') : '';
  const sbImports = [...sb.matchAll(/from '([^']+)';/g)].map((m) => m[1]).sort();
  const sbCode = sb.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  ok(
    /export const STORY_BEATS = /.test(sb) && /export const STORY_BEAT_IDS = /.test(sb) && /export const STORY_BEAT_COUNT = /.test(sb) &&
      /export const STORY_MIN_GAP_DAYS = 2;/.test(sb) && /export function stepStoryBeats\(state, seed, events\)/.test(sb) &&
      /export function beatPlanDay\(/.test(sb) && /export function beatFlagKey\(/.test(sb) && /export function beatStatus\(/.test(sb) &&
      /export function storyBeatSummary\(/.test(sb) && /export function firedBeatIds\(/.test(sb) &&
      JSON.stringify(sbImports) === JSON.stringify(['./alerts.js', './storyState.js', './util.js']) &&
      !/\bdocument\b|\bwindow\b|localStorage|setTimeout|setInterval|requestAnimationFrame|Math\.random|Date\.now|performance\.now/.test(sbCode) &&
      !/toast|modal|popup|innerHTML|knockDecision|decisionMatrix|showModal/.test(sbCode),
    'P1 storyBeats.js: 14-beat table + deterministic planning + one-per-day step (pure: only alerts/storyState/util, no DOM/RNG/timers/popups)');
  ok(
    storySpec.STORY_BEAT_COUNT === 14 && storySpec.STORY_BEATS.length === 14 && new Set(storySpec.STORY_BEAT_IDS).size === 14 &&
      storySpec.STORY_BEATS.every((b, i) => /^[a-z][a-z0-9_]*$/.test(b.id) && b.ord === i + 1 && b.openDay >= 2 && b.closeDay <= 89 &&
        b.openDay <= b.closeDay && Number.isInteger(b.fireMin) && b.fireMin >= 0 && b.fireMin <= 1439 && typeof b.when === 'function' &&
        b.flag === `beat_${b.id}` && b.alertKey === `alert.story.${b.id}` && b.evidenceKey === `story.evidence.${b.id}`) &&
      DICT.has('alert.story.first_morning') && DICT.has('story.evidence.clue_scout'),
    'P1 beat table: 14 valid beats (id/ord/window/fireMin/when/flag/alert+evidence keys) with TH/EN i18n under alert.story.* + story.evidence.*');
  const he = read('src/homeEvents.js');
  const vs = read('src/visitors.js');
  const sim = read('src/simulation.js');
  const mainSrc = read('src/main.js');
  ok(
    /import \{ bumpFlag, recordGateChoice, setFlag \} from '\.\/storyState\.js';/.test(he) &&
      /if \(ev\.kind === 'knock'\) \{[\s\S]{0,700}?recordGateChoice\(state, choice === 'open' \? 'open' : choice === 'talk' \? 'guarded' : 'closed'\);[\s\S]{0,500}?answered_knock[\s\S]{0,500}?ignored_knock/.test(he),
    'P1 homeEvents hook: resolved knock records gate posture (open/guarded/closed), knock_count and answered/opened/talked/ignored flags');
  ok(
    /import \{ addEvidence, bumpFlag, recordGateChoice, setFlag \} from '\.\/storyState\.js';/.test(vs) &&
      /recordGateChoice\(state, choice === 'greet' \? 'open' : choice === 'turn_away' \? 'guarded' : 'closed'\);/.test(vs) &&
      /greeted_visitor/.test(vs) && /robbed_by_visitor/.test(vs) && /turned_away_visitor/.test(vs) && /ignored_visitor/.test(vs) &&
      /addEvidence\(state, \{[\s\S]{0,220}?id: `clue:\$\{persona\.id\}:\$\{clueId\}`/.test(vs),
    'P1 visitors hook: resolution records gate posture, visitor flags and deduped clue evidence (clue:<persona>:<clue>)');
  ok(
    /import \{ stepStoryBeats \} from '\.\/storyBeats\.js';/.test(sim) && /stepOriginStory\(state, seed, events\);[\s\S]{0,400}?stepStoryBeats\(state, seed, events\);/.test(sim) &&
      !/stepStoryBeats\(state, seed, events\)[\s\S]{0,200}?stepStoryBeats\(state, seed, events\)/.test(sim),
    'P1 simulation wiring: stepStoryBeats called once per tick right after stepOriginStory');
  const sw5 = read('sw.js');
  ok(
    sw5.includes("'./src/storyBeats.js'") && sw5.indexOf('./src/storyBeats.js') > sw5.indexOf('./src/storyState.js'),
    'P1 sw.js: src/storyBeats.js added to PRECACHE after storyState.js');
  const storyBranch = (mainSrc.match(/else if \(key\.startsWith\('STORY:'\)\) \{[\s\S]*?\n\s*\} else if/) || [''])[0];
  ok(
    storyBranch.includes("audio.play('info')") && !/shell\.toast|openKnockNow|showModal|decisionMatrix|knockDecision/.test(storyBranch),
    'P1 main.js: STORY:* alert events stay feed-only (quiet info cue; no toast, popup or modal)');
  const pk1 = JSON.parse(read('package.json'));
  ok(
    existsSync(join(ROOT, 'tests/storyBeats.test.mjs')) && existsSync(join(ROOT, 'scripts/sim-story.mjs')) &&
      pk1.scripts['sim:story'] === 'node scripts/sim-story.mjs' && pk1.scripts['qa:p1'] === 'node scripts/qa/run-p1.mjs' &&
      /export const SAVE_VERSION = 1;/.test(read('src/state.js')),
    'P1 deliverables: tests/storyBeats.test.mjs + scripts/sim-story.mjs + npm scripts sim:story/qa:p1 exist, SAVE_VERSION stays 1');
}

console.log(`\ncheck: ${checks - failures.length}/${checks} passed`);
if (failures.length) {
  console.error(`\n${failures.length} check(s) failed:`);
  for (const f of failures.slice(0, 20)) console.error(`  - ${f}`);
  process.exit(1);
}
console.log('ALL CHECKS PASSED');
