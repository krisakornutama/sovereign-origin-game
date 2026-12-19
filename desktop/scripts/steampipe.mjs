#!/usr/bin/env node
// desktop/scripts/steampipe.mjs — render SteamPipe build scripts from the committed templates
// once a Steamworks App ID + Depot ID exist. Nothing is uploaded here; this only stages files.
//
//   node scripts/steampipe.mjs --app-id 123456 --depot-id 123457
//   (or set SOVEREIGN_STEAM_APP_ID / SOVEREIGN_STEAM_DEPOT_ID)
//
// Output (gitignored): release/steampipe/app_build.vdf, depot_build.vdf, upload.ps1
// Depot content = release/win-unpacked/ (the unpacked Windows x64 build), not the installers.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DESKTOP = path.resolve(HERE, '..');
const ROOT = path.resolve(DESKTOP, '..');
const TEMPLATE_DIR = path.join(ROOT, 'docs', 'steam', 'steampipe');

export function validateSteamIds(appId, depotId) {
  const app = Number(appId);
  const depot = Number(depotId);
  if (!Number.isInteger(app) || app <= 0) throw new Error(`invalid App ID: ${appId}`);
  if (!Number.isInteger(depot) || depot <= 0) throw new Error(`invalid Depot ID: ${depotId}`);
  return { appId: app, depotId: depot };
}

/** Replace <KEY> tokens; unknown tokens stay visible so callers can assert none remain. */
export function renderTemplate(template, vars) {
  return template.replace(/<([A-Z0-9_]+)>/g, (whole, key) =>
    Object.prototype.hasOwnProperty.call(vars, key) ? String(vars[key]) : whole
  );
}

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (!arg.startsWith('--')) continue;
    const key = arg.slice(2);
    const next = argv[i + 1];
    if (next !== undefined && !next.startsWith('--')) {
      out[key] = next;
      i += 1;
    } else {
      out[key] = true;
    }
  }
  return out;
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const { appId, depotId } = validateSteamIds(
    args['app-id'] || process.env.SOVEREIGN_STEAM_APP_ID,
    args['depot-id'] || process.env.SOVEREIGN_STEAM_DEPOT_ID
  );
  const pkg = JSON.parse(readFileSync(path.join(DESKTOP, 'package.json'), 'utf8'));
  const outDir = path.resolve(args.out || path.join(DESKTOP, 'release', 'steampipe'));
  const winDir = path.resolve(args['win-dir'] || path.join(DESKTOP, 'release', 'win-unpacked'));
  if (!existsSync(path.join(winDir, 'Sovereign Origin OS.exe'))) {
    throw new Error(`missing ${path.join(winDir, 'Sovereign Origin OS.exe')} — run npm run package:dir first`);
  }
  const contentRoot = path.relative(outDir, winDir).split(path.sep).join('/') || '.';
  const vars = {
    APP_ID: appId,
    DEPOT_ID: depotId,
    BUILD_DESC: String(args.desc || `Sovereign Origin OS v${pkg.version}`),
    CONTENT_ROOT: contentRoot,
  };
  const appBuild = renderTemplate(readFileSync(path.join(TEMPLATE_DIR, 'app_build.vdf.template'), 'utf8'), vars);
  const depotBuild = renderTemplate(readFileSync(path.join(TEMPLATE_DIR, 'depot_build.vdf.template'), 'utf8'), vars);
  for (const [name, text] of [['app_build.vdf', appBuild], ['depot_build.vdf', depotBuild]]) {
    const leftover = text.match(/<[A-Z0-9_]+>/);
    if (leftover) throw new Error(`${name}: unresolved placeholder ${leftover[0]}`);
  }
  mkdirSync(outDir, { recursive: true });
  writeFileSync(path.join(outDir, 'app_build.vdf'), appBuild);
  writeFileSync(path.join(outDir, 'depot_build.vdf'), depotBuild);
  const upload = renderTemplate(
    readFileSync(path.join(TEMPLATE_DIR, 'upload.ps1.template'), 'utf8'),
    { APP_ID: appId, DEPOT_ID: depotId }
  );
  writeFileSync(path.join(outDir, 'upload.ps1'), upload);
  console.log(`STEAMPIPE_OK app=${appId} depot=${depotId} contentRoot=${contentRoot} → ${outDir}`);
  console.log('Next: edit upload.ps1 (Steam account name), then run it with steamcmd + Steam Guard.');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    main();
  } catch (err) {
    console.error('STEAMPIPE_FAIL', String((err && err.message) || err));
    process.exit(1);
  }
}
