// tests/houseArt.test.mjs — P4I: the real painted 3D house (assets/art/house.png) in the isometric homestead.
// The owner approved this one raster image as an exception to the no-raster rule; it is the stilt-house
// sprite from the original Sovereign project (E:\SovereignOS\p42-review\assets34\house.png).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { setHouseSprite, hasHouseSprite, paintIsoHomestead, paintIsoLights } from '../src/ui/camIso.js';

const url = (rel) => new URL(rel, import.meta.url);

test('P4I asset: assets/art/house.png is the original 960×800 stilt-house sprite, byte-identical to the source', () => {
  const p = url('../assets/art/house.png');
  assert.ok(existsSync(p), 'asset exists');
  const buf = readFileSync(p);
  assert.equal(buf.length, statSync(p).size);
  assert.ok(buf.length > 400000 && buf.length < 600000, 'sprite stays the ~0.5 MB original');
  assert.deepEqual([...buf.subarray(0, 8)], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 'PNG signature');
  assert.equal(buf.subarray(12, 16).toString('latin1'), 'IHDR');
  const w = buf.readUInt32BE(16), h = buf.readUInt32BE(20);
  assert.deepEqual([w, h], [960, 800], '960×800 sprite (2 rooftop solar panels, timber wall, stilt stairs)');
  const sha = createHash('sha256').update(buf).digest('hex');
  assert.equal(sha, '8feaf8ca9428784114b237f0e2d6bc7537fcf2d8d1c41f534d6f40cafee10794', 'same bytes as the original Sovereign house.png');
});

test('P4I camIso: setHouseSprite accepts only a decoded image; procedural fallback stays until then', () => {
  // fresh module state: no sprite yet
  assert.equal(hasHouseSprite(), false);
  setHouseSprite(null);
  assert.equal(hasHouseSprite(), false);
  setHouseSprite({ naturalWidth: 0, naturalHeight: 0 });
  assert.equal(hasHouseSprite(), false, 'a broken / not-yet-loaded image keeps the procedural house');
  const img = { naturalWidth: 960, naturalHeight: 800 };
  setHouseSprite(img);
  assert.equal(hasHouseSprite(), true);
  // a mock 2D context records drawImage: with the sprite set the homestead draws the painted house billboard
  const calls = [];
  const grad = { addColorStop() {} };
  const base = {
    save() {}, restore() {}, translate() {}, scale() {}, beginPath() {}, closePath() {}, moveTo() {}, lineTo() {},
    quadraticCurveTo() {}, bezierCurveTo() {}, arc() {}, ellipse() {}, rect() {}, fill() {}, stroke() {}, clip() {},
    fillRect() {}, strokeRect() {}, clearRect() {}, setLineDash() {}, setTransform() {}, resetTransform() {},
    createLinearGradient: () => grad, createRadialGradient: () => grad, createPattern: () => null,
    measureText: () => ({ width: 10 }),
    createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }), putImageData() {},
    drawImage: (...a) => calls.push(a),
  };
  const ctx = new Proxy(base, {
    get(t, k) { if (k in t) return t[k]; return () => {}; },
    set(t, k, v) { t[k] = v; return true; },
  });
  paintIsoHomestead(ctx, 1440, 900);
  const art = calls.filter((a) => a[0] === img);
  assert.equal(art.length, 1, 'the painted house is drawn exactly once');
  // placement: bottom-centre on the front face line (+0.25 y) of the footprint x 5.7..9.3 / y 5.5..8.1
  assert.deepEqual(art[0].slice(1), [707 - 96, 561.625 - 160, 192, 160], 'billboard rect (design px): 192×160 at the farmhouse footprint');
  // night lights: with the sprite only the sprite window pane is lit (no procedural panes drawn over the art)
  paintIsoLights(ctx, 1440, 900, 1);
  setHouseSprite(null);
  assert.equal(hasHouseSprite(), false, 'clearing the sprite restores the procedural fallback');
});

test('P4I wiring: charts.js preloads the sprite, bumps the master cache and exposes dataset.camHouse', () => {
  const charts = readFileSync(url('../src/ui/charts.js'), 'utf8');
  assert.ok(/import \{ setHouseSprite, hasHouseSprite \} from '\.\/camIso\.js';/.test(charts), 'charts imports setHouseSprite + hasHouseSprite');
  const i0 = charts.indexOf('// P4I art:');
  const block = charts.slice(i0, i0 + 600);
  assert.ok(/new Image\(\)/.test(block) && /houseArtImg\.onload = \(\) => \{ setHouseSprite\(houseArtImg\); houseArtVer \+= 1; \}/.test(block), 'image onload hands the sprite to camIso and bumps houseArtVer');
  assert.ok(/houseArtImg\.src = '\.\/assets\/art\/house\.png';/.test(block), 'preloads the approved sprite path');
  assert.ok(charts.indexOf('// P4I art:') < charts.indexOf('S73: wind seen by the CAM-01'), 'preload sits before the S73 slice (S73 stays raster-free)');
  assert.ok(/if \(!master \|\| master\.pw !== pw \|\| master\.ph !== ph \|\| master\.hv !== houseArtVer\) \{/.test(charts) && /master = \{ pw, ph, hv: houseArtVer, cv: mcv \};/.test(charts), 'master cache keyed on the sprite version → repaint once the picture arrives');
  assert.ok(/canvas\.dataset\.camHouse = hasHouseSprite\(\) \? 'art' : 'procedural'/.test(charts), 'dataset.camHouse reports art / procedural');
  const iso = readFileSync(url('../src/ui/camIso.js'), 'utf8');
  assert.ok(/export function setHouseSprite\(img\) \{ houseArt = img && img\.naturalWidth > 0 && img\.naturalHeight > 0 \? img : null; \}/.test(iso));
  assert.ok(/export function hasHouseSprite\(\) \{ return !!houseArt; \}/.test(iso));
  assert.ok(/if \(houseArt\) \{ drawHouseArt\(\); return; \}/.test(iso), 'procedural house kept as fallback until the sprite is decoded');
  assert.ok(/ctx\.drawImage\(houseArt, cxp - wpx \/ 2, baseY - hpx, wpx, hpx\);/.test(iso), 'billboard draw over the farmhouse footprint');
  assert.ok(/const panes = hasHouseSprite\(\) \? \[\] : \[/.test(iso), 'no procedural window panes over the painted house');
});

test('P4I offline + desktop: sw.js precaches the sprite and desktop sync copies assets/art', () => {
  const sw = readFileSync(url('../sw.js'), 'utf8');
  assert.ok(sw.includes("'./assets/art/house.png'"), 'sw.js PRECACHE includes ./assets/art/house.png');
  const sw4 = sw.slice(sw.indexOf('const PRECACHE = ['), sw.indexOf('];', sw.indexOf('const PRECACHE = [')));
  assert.equal(sw4.match(/assets\/art\/house\.png/g).length, 1, 'precached exactly once');
  const sync = readFileSync(url('../desktop/scripts/sync-web.mjs'), 'utf8');
  assert.ok(/const DIRS = \['styles', 'src', 'data\/seed', 'assets\/art'\];/.test(sync), 'desktop/web receives assets/art');
});
