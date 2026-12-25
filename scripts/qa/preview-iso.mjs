// scripts/qa/preview-iso.mjs — screenshot the standalone experiments/cam-iso-preview.html prototype.
// Usage: node scripts/qa/preview-iso.mjs   (writes .qa/cam-iso-preview.png; not part of qa:all)
import { launch, sleep } from './cdp.mjs';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

const url = pathToFileURL(resolve('experiments/cam-iso-preview.html')).href;
const b = await launch({ port: 9411, profile: 'profile-iso' });
try {
  await b.viewport(1440, 900, 1);
  await b.goto(url);
  await b.waitFor(`document.getElementById('c')?.dataset.ready === '1'`, 15000, 'iso preview draw');
  await sleep(300);
  const info = await b.eval(`(() => {
    const c = document.getElementById('c');
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let sum = 0, nz = 0;
    for (let i = 0; i < d.length; i += 4 * 97) { sum = (sum * 31 + d[i] + d[i + 1] * 3 + d[i + 2] * 7) % 1000000007; if (d[i + 3] > 0) nz++; }
    const t0 = performance.now();
    return { sum, nz, w: c.width, h: c.height, ms: +(performance.now() - t0).toFixed(2) };
  })()`);
  const file = await b.shot('cam-iso-preview');
  console.log(`cam-iso-preview drawn ${info.w}x${info.h} nz=${info.nz} sum=${info.sum} -> ${file}`);
  const errs = b.errors.filter((e) => !/favicon/.test(String(e)));
  if (errs.length) { console.log('ERRORS:', JSON.stringify(errs).slice(0, 900)); process.exitCode = 1; }
  else console.log('no console errors');
} finally {
  await b.close();
}
