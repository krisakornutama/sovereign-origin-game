'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const TEMPLATE_DIR = path.resolve(__dirname, '..', '..', 'docs', 'steam', 'steampipe');

test('steampipe: validateSteamIds accepts positive integers and rejects garbage', async () => {
  const { validateSteamIds } = await import('../scripts/steampipe.mjs');
  assert.deepEqual(validateSteamIds('123456', '789012'), { appId: 123456, depotId: 789012 });
  assert.deepEqual(validateSteamIds(42, '43'), { appId: 42, depotId: 43 });
  for (const bad of [[undefined, '1'], ['0', '1'], ['-3', '1'], ['abc', '1'], ['1', '0'], ['1', 'x'], [null, '1']]) {
    assert.throws(() => validateSteamIds(bad[0], bad[1]), /invalid (App|Depot) ID/);
  }
});

test('steampipe: renderTemplate replaces known tokens and leaves unknown ones visible', async () => {
  const { renderTemplate } = await import('../scripts/steampipe.mjs');
  assert.equal(renderTemplate('a=<APP_ID> b=<DEPOT_ID> c=<APP_ID>', { APP_ID: 11, DEPOT_ID: 22 }), 'a=11 b=22 c=11');
  assert.equal(renderTemplate('keep <OTHER> safe', { APP_ID: 11 }), 'keep <OTHER> safe');
  assert.equal(renderTemplate('x="<APP_ID>"', { APP_ID: 0 }), 'x="0"', 'falsy values still replace');
});

test('steampipe: committed templates render clean VDFs / upload script with no leftover placeholders', async () => {
  const { renderTemplate } = await import('../scripts/steampipe.mjs');
  const vars = { APP_ID: 123456, DEPOT_ID: 789012, BUILD_DESC: 'Sovereign Origin OS v0.1.0', CONTENT_ROOT: '../win-unpacked' };
  for (const name of ['app_build.vdf.template', 'depot_build.vdf.template']) {
    const out = renderTemplate(fs.readFileSync(path.join(TEMPLATE_DIR, name), 'utf8'), vars);
    assert.doesNotMatch(out, /<[A-Z0-9_]+>/, `${name} has no leftover placeholders`);
    assert.match(out, /"ContentRoot" "\.\.\/win-unpacked"/);
    assert.match(out, /123456|789012/);
  }
  const app = renderTemplate(fs.readFileSync(path.join(TEMPLATE_DIR, 'app_build.vdf.template'), 'utf8'), vars);
  assert.match(app, /"AppID" "123456"/);
  assert.match(app, /"789012" "depot_build\.vdf"/);
  const depot = renderTemplate(fs.readFileSync(path.join(TEMPLATE_DIR, 'depot_build.vdf.template'), 'utf8'), vars);
  assert.match(depot, /"DepotID" "789012"/);
  assert.match(depot, /"FileMapping"/);
  assert.match(depot, /"recursive" "1"/);
  const upload = renderTemplate(fs.readFileSync(path.join(TEMPLATE_DIR, 'upload.ps1.template'), 'utf8'), { APP_ID: 123456, DEPOT_ID: 789012 });
  assert.match(upload, /run_app_build/);
  assert.match(upload, /<STEAM_USERNAME>/);
  assert.doesNotMatch(upload, /<APP_ID>|<DEPOT_ID>/);
});
