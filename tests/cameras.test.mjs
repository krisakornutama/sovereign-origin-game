// tests/cameras.test.mjs — P4C: perimeter camera registry (pure helpers used by the CCTV painter).
import test from 'node:test';
import assert from 'node:assert/strict';
import { CAMERAS, cameraById, nextCamera, cameraBase, cameraWindow, cameraCacheScale, applyCamBase } from '../src/cameras.js';

test('P4C registry: six unique perimeter cameras around the homestead', () => {
  assert.equal(CAMERAS.length, 6);
  assert.deepEqual(CAMERAS.map((c) => c.id), ['CAM-01', 'CAM-02', 'CAM-03', 'CAM-04', 'CAM-05', 'CAM-06']);
  assert.equal(new Set(CAMERAS.map((c) => c.zone)).size, 6);
  assert.equal(CAMERAS[0].zoom, 1); // CAM-01 = the unchanged full front-yard view
  for (const c of CAMERAS) {
    assert.ok(c.fx > 0 && c.fx < 1 && c.fy > 0 && c.fy < 1, `${c.id} focus`);
    assert.ok(c.zoom >= 1 && c.zoom <= 3, `${c.id} zoom`);
  }
});

test('cameraById falls back to CAM-01; nextCamera walks the ring; cache scale follows the zoom', () => {
  assert.equal(cameraById('cam-03').id, 'CAM-03');
  assert.equal(cameraById('nope').id, 'CAM-01');
  assert.equal(cameraById(undefined).id, 'CAM-01');
  assert.equal(cameraById(CAMERAS[4]).id, 'CAM-05');
  assert.equal(nextCamera('CAM-01'), 'CAM-02');
  assert.equal(nextCamera('CAM-06'), 'CAM-01');
  assert.equal(cameraCacheScale('CAM-01'), 1);
  assert.equal(cameraCacheScale('CAM-02'), 3);
  assert.equal(cameraCacheScale('CAM-04'), 2);
});

test('cameraBase: focus becomes a pan that keeps the zoomed frame covered by the scene', () => {
  for (const c of CAMERAS) {
    const b = cameraBase(c);
    const cover = b.zoom > 1.0001 ? (1 - 1 / b.zoom) / 2 : 0;
    assert.ok(Math.abs(b.panX) <= cover + 1e-9, `${c.id} panX ${b.panX}`);
    assert.ok(Math.abs(b.panY) <= cover + 1e-9, `${c.id} panY ${b.panY}`);
    assert.equal(b.zoom, c.zoom);
  }
  const b2 = cameraBase('CAM-02');
  assert.ok(Math.abs(b2.panX - -(0.72 - 0.5)) < 1e-3 && Math.abs(b2.panY - -(0.66 - 0.5)) < 1e-3);
});

test('cameraWindow stays inside the full frame for every camera', () => {
  for (const c of CAMERAS) {
    const w = cameraWindow(c);
    assert.ok(w.x >= 0 && w.y >= 0 && w.x + w.w <= 1.0001 && w.y + w.h <= 1.0001, `${c.id} window`);
    assert.ok(Math.abs(w.w - 1 / c.zoom) < 1e-3, `${c.id} window width`);
  }
});

test('applyCamBase composes zoom + pan, clamps to the cover limit, and leaves CAM-01 untouched', () => {
  const out = applyCamBase({ zoom: 1.05, panX: 0.02, panY: -0.01, roll: 0.002 }, cameraBase('CAM-02'));
  assert.ok(Math.abs(out.zoom - 1.05 * 2.05) < 1e-3);
  const lim = (1 - 1 / out.zoom) / 2;
  assert.ok(Math.abs(out.panX) <= lim && Math.abs(out.panY) <= lim, 'clamped');
  // PATROL sweep + drift must never expose a scene edge on a zoomed camera
  const p = applyCamBase({ zoom: 1.2, panX: -0.15, panY: 0.1 }, cameraBase('CAM-05'));
  const lim2 = (1 - 1 / p.zoom) / 2;
  assert.ok(Math.abs(p.panX) <= lim2 && Math.abs(p.panY) <= lim2, 'patrol clamped');
  const identity = { zoom: 1.03, panX: 0.01, panY: 0, roll: 0 };
  assert.equal(applyCamBase(identity, cameraBase('CAM-01')), identity);
  assert.equal(applyCamBase(identity, cameraBase('unknown')), identity);
});
