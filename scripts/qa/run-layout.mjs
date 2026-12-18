// scripts/qa/run-layout.mjs — screenshot + overflow audit of all tabs at 1440x900, 1920x1080, 1280x800
// Usage: start `npm run dev` (or set QA_URL), then `node scripts/qa/run-layout.mjs`.
import { launch, sleep } from './cdp.mjs';

const URL = (process.env.QA_URL || 'http://localhost:5173/') + '?incident=0';
const SIZES = [
  { w: 1440, h: 900, tag: '1440' },
  { w: 1920, h: 1080, tag: '1920' },
  { w: 1280, h: 800, tag: '1280' },
];
const TABS = ['command', 'energy', 'farm', 'warroom', 'ai', 'life'];

const b = await launch();
try {
  await b.viewport(1440, 900);
  await b.goto(URL);
  await b.eval(`localStorage.clear()`);
  await b.reload();
  await b.waitFor(`document.getElementById('boot')?.classList.contains('hidden') === true`, 15000, 'boot hidden');
  await b.click('[data-action="set-speed"][data-speed="0"]');
  await sleep(200);

  const report = [];
  for (const { w, h, tag } of SIZES) {
    await b.viewport(w, h);
    await sleep(250);
    for (const tab of TABS) {
      await b.click(`[data-action="set-tab"][data-tab="${tab}"]`);
      await sleep(350);
      const m = await b.eval(`(() => {
        const de = document.documentElement, body = document.body;
        const stage = document.getElementById('stage');
        const active = document.querySelector('.tab.is-active');
        const rect = (el) => { const r = el.getBoundingClientRect(); return { l: Math.round(r.left), t: Math.round(r.top), r: Math.round(r.right), b: Math.round(r.bottom), w: Math.round(r.width), h: Math.round(r.height) }; };
        const cards = [...active.querySelectorAll('*')].filter(el => {
          const cs = getComputedStyle(el); if (cs.display === 'none' || cs.visibility === 'hidden') return false;
          if (el.closest('.feed-list, .scroll-y, .alert-list')) return false;
          const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0;
        });
        const outViewport = cards.filter(el => { const r = el.getBoundingClientRect(); return r.right > innerWidth + 1 || r.bottom > innerHeight + 1 || r.left < -1 || r.top < -1; })
          .slice(0, 6).map(el => (el.className && typeof el.className === 'string' ? el.tagName.toLowerCase() + '.' + el.className.split(' ').slice(0,2).join('.') : el.tagName.toLowerCase()) + ' ' + JSON.stringify(rect(el)));
        const overflowers = [...active.querySelectorAll('*')].filter(el => {
          const cs = getComputedStyle(el); if (cs.display === 'none') return false;
          if (el.closest('.feed-list, .scroll-y, .alert-list')) return false;
          return el.scrollWidth > el.clientWidth + 2 && cs.overflowX === 'visible' && el.clientWidth > 0 && el.children.length <= 4;
        }).slice(0, 8).map(el => (el.className && typeof el.className === 'string' ? el.tagName.toLowerCase() + '.' + el.className.split(' ').slice(0,2).join('.') : el.tagName.toLowerCase()) + ' sw=' + el.scrollWidth + ' cw=' + el.clientWidth);
        const clipped = [...active.querySelectorAll('*')].filter(el => {
          const cs = getComputedStyle(el); if (cs.display === 'none') return false;
          if (el.closest('.feed-list, .scroll-y, .alert-list')) return false;
          return (cs.overflowY === 'hidden' || cs.overflow === 'hidden') && el.scrollHeight > el.clientHeight + 4 && el.clientHeight > 0 && el.textContent.trim().length > 0;
        }).slice(0, 8).map(el => (el.className && typeof el.className === 'string' ? el.tagName.toLowerCase() + '.' + el.className.split(' ').slice(0,2).join('.') : el.tagName.toLowerCase()) + ' sh=' + el.scrollHeight + ' ch=' + el.clientHeight);
        return {
          vw: innerWidth, vh: innerHeight,
          doc: { sw: de.scrollWidth, sh: de.scrollHeight, cw: de.clientWidth, ch: de.clientHeight },
          body: { sw: body.scrollWidth, sh: body.scrollHeight },
          stage: { ...rect(stage), sw: stage.scrollWidth, sh: stage.scrollHeight, cw: stage.clientWidth, ch: stage.clientHeight },
          active: { ...rect(active), sw: active.scrollWidth, sh: active.scrollHeight, cw: active.clientWidth, ch: active.clientHeight },
          outViewport, overflowers, clipped,
          scrollY: window.scrollY,
        };
      })()`);
      const okDoc = m.doc.sw <= m.vw && m.doc.sh <= m.vh;
      report.push({ size: `${w}x${h}`, tab, okDoc, doc: m.doc, stage: `${m.stage.w}x${m.stage.h} sh=${m.stage.sh}`, active: `sh=${m.active.sh} ch=${m.active.ch} sw=${m.active.sw} cw=${m.active.cw}`, outViewport: m.outViewport, overflowers: m.overflowers, clipped: m.clipped });
      await b.shot(`${tag}-${tab}`);
    }
  }
  for (const r of report) {
    console.log(`${r.size} ${r.tab.padEnd(8)} docOK=${r.okDoc} doc=${r.doc.sw}x${r.doc.sh} stage=${r.stage} active[${r.active}]`);
    if (r.outViewport.length) console.log('    outViewport:', r.outViewport.join(' | '));
    if (r.overflowers.length) console.log('    overflow:', r.overflowers.join(' | '));
    if (r.clipped.length) console.log('    clipped:', r.clipped.join(' | '));
  }
  console.log('errors:', JSON.stringify(b.errors));
} finally {
  await b.close();
}
