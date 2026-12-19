// desktop/scripts/make-icon.cjs — render assets/icon.svg into desktop/build/icon.ico at build time.
//
// Runs inside Electron (the wrapper's only runtime binary), so no SVG rasterizer dependency is
// added and no raster icon is committed. The SVG is drawn into an HTML canvas at each exact
// square size (16..256) and the PNG bytes are packed into an ICO container by icon-pack.cjs.
// Output folder desktop/build/ is gitignored.
// Usage: `npm run icon` (or automatically via `npm run package*`).
'use strict';

const { app, BrowserWindow } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const { packIco, pngSize } = require('./icon-pack.cjs');

const DESKTOP = path.resolve(__dirname, '..');
const ROOT = path.resolve(DESKTOP, '..');
const SVG_PATH = path.join(ROOT, 'assets', 'icon.svg');
const OUT_DIR = path.join(DESKTOP, 'build');
const SIZES = [256, 128, 64, 48, 32, 16];

app.disableHardwareAcceleration();

function svgDataUrl() {
  return `data:image/svg+xml;base64,${fs.readFileSync(SVG_PATH).toString('base64')}`;
}

const PAGE =
  '<!doctype html><html><body><script>' +
  'window.renderIcon = async (svgUrl, size) => {' +
  '  const img = new Image();' +
  '  img.src = svgUrl;' +
  '  await img.decode();' +
  '  const c = document.createElement("canvas");' +
  '  c.width = size; c.height = size;' +
  '  const ctx = c.getContext("2d");' +
  '  ctx.imageSmoothingEnabled = true;' +
  '  ctx.imageSmoothingQuality = "high";' +
  '  ctx.drawImage(img, 0, 0, size, size);' +
  '  return c.toDataURL("image/png");' +
  '};' +
  '</script></body></html>';

app.whenReady().then(async () => {
  try {
    if (!fs.existsSync(SVG_PATH)) throw new Error(`missing ${SVG_PATH}`);
    fs.mkdirSync(OUT_DIR, { recursive: true });
    const win = new BrowserWindow({
      width: 640,
      height: 480,
      show: false,
      frame: false,
      backgroundColor: '#0b0d0f',
      webPreferences: { offscreen: true, sandbox: true, contextIsolation: true, nodeIntegration: false },
    });
    try {
      await win.loadURL(`data:text/html;base64,${Buffer.from(PAGE).toString('base64')}`);
      const svgUrl = svgDataUrl();
      const entries = [];
      for (const size of SIZES) {
        const dataUrl = await win.webContents.executeJavaScript(`window.renderIcon(${JSON.stringify(svgUrl)}, ${size})`);
        if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/png;base64,')) {
          throw new Error(`renderIcon(${size}): canvas did not return a PNG data URL`);
        }
        const png = Buffer.from(dataUrl.slice('data:image/png;base64,'.length), 'base64');
        const dims = pngSize(png);
        if (!dims || dims.width !== size || dims.height !== size) {
          throw new Error(`renderIcon(${size}): got ${dims ? `${dims.width}x${dims.height}` : 'non-PNG'}`);
        }
        entries.push({ size, png });
      }
      const ico = packIco(entries);
      const icoPath = path.join(OUT_DIR, 'icon.ico');
      fs.writeFileSync(icoPath, ico);
      fs.writeFileSync(path.join(OUT_DIR, 'icon.png'), entries[0].png);
      const chromiumLic = path.join(DESKTOP, 'node_modules', 'electron', 'dist', 'LICENSES.chromium.html');
      if (fs.existsSync(chromiumLic)) fs.copyFileSync(chromiumLic, path.join(OUT_DIR, 'LICENSES.chromium.html'));
      console.log(`ICON_OK ${icoPath} (${ico.length} bytes; sizes ${SIZES.join('/')})`);
      app.exit(0);
    } finally {
      win.destroy();
    }
  } catch (err) {
    console.error('ICON_FAIL', String((err && err.stack) || err));
    app.exit(1);
  }
});
