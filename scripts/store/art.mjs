// scripts/store/art.mjs — S14 Steam capsule/logo artwork as pure SVG (zero raster input).
//
// Every artboard is generated from this one module so the brand stays consistent: deep-space
// navy gradient, hex-grid, cyan/emerald signal accents, the hex+bolt emblem from assets/icon.svg.
// `scripts/store/build-assets.mjs` writes the SVG masters to docs/steam/store/svg/ and renders
// PNGs with headless Chrome into store-assets/capsules/ (gitignored).

export const PALETTE = Object.freeze({
  bg0: '#04070d',
  bg1: '#071524',
  bg2: '#0d2233',
  cyan: '#67e8f9',
  ice: '#a5f3fc',
  blue: '#38bdf8',
  emerald: '#34d399',
  amber: '#fbbf24',
  white: '#eaf6ff',
  dim: '#8aa6bd',
  line: '#1d3a52',
});

const SANS = "Bahnschrift, 'Segoe UI', 'Helvetica Neue', Arial, sans-serif";
const MONO = "Consolas, 'Courier New', monospace";

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Fitted font size so a string stays inside maxWidth (approx 0.62em per uppercase glyph). */
export function fitSize(text, maxWidth, preferred, factor = 0.63) {
  const est = (String(text).length * preferred * factor);
  return est <= maxWidth ? preferred : Math.max(8, Math.floor((maxWidth / (String(text).length * factor)) * 10) / 10);
}

function hexPoints(cx, cy, r) {
  return [0, 60, 120, 180, 240, 300]
    .map((deg) => {
      const a = (deg * Math.PI) / 180;
      return `${(cx + r * Math.cos(a)).toFixed(1)},${(cy + r * Math.sin(a)).toFixed(1)}`;
    })
    .join(' ');
}

export function emblem(cx, cy, size, { opacity = 1, glow = true, bolt = true, stroke = PALETTE.cyan } = {}) {
  const s = size / 512;
  const tx = cx - 256 * s;
  const ty = cy - 256 * s;
  return `<g transform="translate(${tx.toFixed(1)} ${ty.toFixed(1)}) scale(${s.toFixed(4)})" opacity="${opacity}">
    ${glow ? `<circle cx="256" cy="256" r="235" fill="none" stroke="${PALETTE.cyan}" stroke-width="2" opacity="0.25"/>
    <circle cx="256" cy="256" r="205" fill="none" stroke="${PALETTE.cyan}" stroke-width="1" stroke-dasharray="4 14" opacity="0.35"/>` : ''}
    <polygon points="${hexPoints(256, 256, 226)}" fill="#0a1218" stroke="${stroke}" stroke-width="14" stroke-linejoin="miter"/>
    <polygon points="${hexPoints(256, 256, 194)}" fill="#0b151d" stroke="${PALETTE.line}" stroke-width="4" stroke-linejoin="miter"/>
    ${bolt ? `<path d="M280 120 L168 272 H244 L232 392 L344 240 H268 Z" fill="url(#boltGrad)"/>` : ''}
  </g>`;
}

function defs(w, h, { transparent = false, boltGrad = true } = {}) {
  return `<defs>
    <linearGradient id="bgGrad" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${PALETTE.bg1}"/>
      <stop offset="0.55" stop-color="${PALETTE.bg0}"/>
      <stop offset="1" stop-color="#0a2230"/>
    </linearGradient>
    <radialGradient id="glowCyan" cx="0.5" cy="0.5" r="0.5">
      <stop offset="0" stop-color="${PALETTE.cyan}" stop-opacity="0.32"/>
      <stop offset="0.55" stop-color="${PALETTE.blue}" stop-opacity="0.10"/>
      <stop offset="1" stop-color="${PALETTE.blue}" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="glowEmber" cx="0.5" cy="0.5" r="0.5">
      <stop offset="0" stop-color="${PALETTE.amber}" stop-opacity="0.20"/>
      <stop offset="1" stop-color="${PALETTE.amber}" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="titleGrad" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#ffffff"/>
      <stop offset="0.62" stop-color="${PALETTE.ice}"/>
      <stop offset="1" stop-color="${PALETTE.cyan}"/>
    </linearGradient>
    <linearGradient id="ruleGrad" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="${PALETTE.cyan}"/>
      <stop offset="1" stop-color="${PALETTE.cyan}" stop-opacity="0"/>
    </linearGradient>
    <linearGradient id="horizonGrad" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${PALETTE.cyan}" stop-opacity="0.16"/>
      <stop offset="1" stop-color="${PALETTE.cyan}" stop-opacity="0"/>
    </linearGradient>
    ${boltGrad ? `<linearGradient id="boltGrad" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#d9fbff"/>
      <stop offset="0.5" stop-color="${PALETTE.cyan}"/>
      <stop offset="1" stop-color="#3b82c4"/>
    </linearGradient>` : ''}
    <pattern id="grid" width="48" height="48" patternUnits="userSpaceOnUse">
      <path d="M48 0H0V48" fill="none" stroke="${PALETTE.cyan}" stroke-opacity="0.075" stroke-width="1.2"/>
    </pattern>
    <pattern id="gridFine" width="24" height="24" patternUnits="userSpaceOnUse">
      <path d="M24 0H0V24" fill="none" stroke="${PALETTE.cyan}" stroke-opacity="0.05" stroke-width="1"/>
    </pattern>
    <radialGradient id="vignette" cx="0.5" cy="0.48" r="0.75">
      <stop offset="0.55" stop-color="#000" stop-opacity="0"/>
      <stop offset="1" stop-color="#000" stop-opacity="0.55"/>
    </radialGradient>
  </defs>`;
}

/** Shared backdrop: gradient, grid, glow blobs, horizon wedge, subtle hex outlines. */
function backdrop(w, h, { horizon = true, hexes = true, seedShift = 0 } = {}) {
  const hexesSvg = hexes
    ? [
        [w * 0.86, h * 0.22, Math.min(w, h) * 0.09, 0.5],
        [w * 0.93, h * 0.58, Math.min(w, h) * 0.14, 0.32],
        [w * 0.09, h * 0.86, Math.min(w, h) * 0.12, 0.28],
        [w * 0.76, h * 0.82, Math.min(w, h) * 0.06, 0.42],
      ]
        .map(([x, y, r, o], i) => {
          const x2 = ((x + seedShift * (i + 1) * 37) % w + w) % w;
          return `<polygon points="${hexPoints(x2, y, r)}" fill="none" stroke="${PALETTE.cyan}" stroke-width="${Math.max(1.5, r * 0.012)}" opacity="${o * 0.5}"/>`;
        })
        .join('')
    : '';
  return `
    <rect width="${w}" height="${h}" fill="url(#bgGrad)"/>
    <rect width="${w}" height="${h}" fill="url(#gridFine)"/>
    <rect width="${w}" height="${h}" fill="url(#grid)"/>
    <ellipse cx="${w * 0.24}" cy="${h * 0.36}" rx="${w * 0.36}" ry="${h * 0.42}" fill="url(#glowCyan)"/>
    <ellipse cx="${w * 0.84}" cy="${h * 0.74}" rx="${w * 0.26}" ry="${h * 0.3}" fill="url(#glowEmber)"/>
    ${hexesSvg}
    ${horizon ? `<polygon points="0,${h} 0,${h * 0.84} ${w * 0.16},${h * 0.8} ${w * 0.29},${h * 0.87} ${w * 0.43},${h * 0.79} ${w * 0.58},${h * 0.88} ${w * 0.72},${h * 0.8} ${w * 0.87},${h * 0.86} ${w},${h * 0.8} ${w},${h}" fill="url(#horizonGrad)"/>` : ''}
    <rect width="${w}" height="${h}" fill="url(#vignette)"/>`;
}

function text(x, y, str, { size = 24, fill = PALETTE.white, weight = 700, anchor = 'start', spacing = 0, font = SANS, opacity = 1, gradient = false } = {}) {
  return `<text x="${x}" y="${y}" font-family="${font}" font-size="${size}" font-weight="${weight}" fill="${gradient ? 'url(#titleGrad)' : fill}" text-anchor="${anchor}" letter-spacing="${spacing}" opacity="${opacity}">${esc(str)}</text>`;
}

function chip(x, y, label, { w, h = 40, size = 15, color = PALETTE.cyan } = {}) {
  const width = w || Math.round(label.length * size * 0.66 + 34);
  return `<g>
    <rect x="${x}" y="${y}" width="${width}" height="${h}" rx="4" fill="${color}" fill-opacity="0.08" stroke="${color}" stroke-opacity="0.5" stroke-width="1.5"/>
    <circle cx="${x + 15}" cy="${y + h / 2}" r="3.2" fill="${color}"/>
    ${text(x + 26, y + h / 2 + size * 0.36, label, { size, fill: color, weight: 600, spacing: 1.2 })}
  </g>`;
}

function frameSvg(w, h, body) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>\n`;
}

const TAG = 'DIEGETIC SURVIVAL SIMULATION';
const SUB = 'COMMAND THE OUTPOST · SURVIVE 90 DAYS';

export function headerCapsule(w = 920, h = 430, { compact = false } = {}) {
  const s = h / 430;
  const body = `${defs(w, h)}${backdrop(w, h)}
    <g transform="scale(${s})">
      ${emblem(158, 215, 168)}
      <line x1="276" y1="112" x2="${w / s - 56}" y2="112" stroke="url(#ruleGrad)" stroke-width="2" opacity="0.5"/>
      ${text(282, 166, TAG, { size: 16.5, fill: PALETTE.cyan, font: MONO, spacing: 4.2, weight: 600 })}
      ${text(280, 254, 'OUTPOST 90', { size: fitSize('OUTPOST 90', w / s - 330, 76), gradient: true, spacing: 3 })}
      ${text(282, 294, 'SOVEREIGN ORIGIN OS', { size: 19, fill: PALETTE.ice, font: MONO, spacing: 3.8, weight: 600, opacity: 0.92 })}
      ${text(282, 338, compact ? SUB : 'SOLAR · COLD CHAIN · FARM · AI NODE · CYBER DEFENSE', { size: compact ? 14 : 14.5, fill: PALETTE.dim, font: MONO, spacing: 1.5, weight: 500 })}
      <line x1="52" y1="386" x2="${w / s - 52}" y2="386" stroke="${PALETTE.line}" stroke-width="1"/>
      ${text(52, 408, 'SOVEREIGN ORIGIN OS', { size: 12, fill: PALETTE.dim, font: MONO, spacing: 3, opacity: 0.75 })}
      ${text(w / s - 52, 408, 'DAY 90 SURVIVAL', { size: 12, fill: PALETTE.cyan, font: MONO, spacing: 3, anchor: 'end', opacity: 0.85 })}
    </g>`;
  return frameSvg(w, h, body);
}

export function smallCapsule() {
  const w = 462, h = 174;
  const body = `${defs(w, h)}${backdrop(w, h, { hexes: false })}
    ${emblem(74, 87, 88)}
    ${text(136, 58, TAG, { size: 9, fill: PALETTE.cyan, font: MONO, spacing: 2.2, weight: 600 })}
    ${text(134, 104, 'OUTPOST 90', { size: 38, gradient: true, spacing: 2 })}
    ${text(136, 132, 'SOVEREIGN ORIGIN OS', { size: 11.5, fill: PALETTE.ice, font: MONO, spacing: 1.2, weight: 600, opacity: 0.92 })}
    <line x1="136" y1="148" x2="420" y2="148" stroke="${PALETTE.cyan}" stroke-opacity="0.35" stroke-width="1.5"/>`;
  return frameSvg(w, h, body);
}

export function mainCapsule() {
  const w = 1232, h = 706;
  const body = `${defs(w, h)}${backdrop(w, h)}
    <polygon points="0,706 0,560 190,530 340,590 510,520 690,596 860,522 1030,590 1232,536 1232,706" fill="url(#horizonGrad)"/>
    ${emblem(252, 322, 310)}
    <line x1="430" y1="138" x2="1168" y2="138" stroke="url(#ruleGrad)" stroke-width="2" opacity="0.55"/>
    ${text(438, 208, TAG, { size: 22, fill: PALETTE.cyan, font: MONO, spacing: 5.6, weight: 600 })}
    ${text(430, 342, 'OUTPOST 90', { size: fitSize('OUTPOST 90', 738, 112), gradient: true, spacing: 4 })}
    ${text(438, 400, 'SOVEREIGN ORIGIN OS', { size: 31, fill: PALETTE.ice, font: MONO, spacing: 6.2, weight: 600, opacity: 0.92 })}
    ${text(438, 452, SUB, { size: 25, fill: PALETTE.white, spacing: 2.2, weight: 600, opacity: 0.9 })}
    <line x1="438" y1="486" x2="760" y2="486" stroke="${PALETTE.cyan}" stroke-width="2" opacity="0.6"/>
    ${chip(438, 526, 'SOLAR + BATTERY', { size: 15 })}
    ${chip(654, 526, 'FARM + LIVESTOCK', { size: 15, color: PALETTE.emerald })}
    ${chip(894, 526, '8 CRISES', { size: 15, color: PALETTE.amber })}
    ${chip(438, 584, 'CYBER DEFENSE', { size: 15 })}
    ${chip(632, 584, 'RULE ENGINE', { size: 15, color: PALETTE.emerald })}
    ${chip(800, 584, 'TH / EN', { size: 15, color: PALETTE.cyan })}
    ${text(1168, 660, 'SOVEREIGN ORIGIN OS', { size: 13, fill: PALETTE.dim, font: MONO, spacing: 3.2, anchor: 'end', opacity: 0.75 })}`;
  return frameSvg(w, h, body);
}

export function verticalCapsule(w = 748, h = 896, { hero = false } = {}) {
  const cx = w / 2;
  const k = w / 748;
  const body = `${defs(w, h)}${backdrop(w, h, { horizon: true, hexes: true })}
    <g transform="translate(${(w - 748) / 2} 0) scale(${k} ${h / 896})">
      ${emblem(374, 236, 256)}
      ${text(374, 448, 'OUTPOST 90', { size: 94, gradient: true, anchor: 'middle', spacing: 3 })}
      ${text(374, 496, 'SOVEREIGN ORIGIN OS', { size: 22, fill: PALETTE.ice, font: MONO, anchor: 'middle', spacing: 4.2, weight: 600, opacity: 0.92 })}
      <line x1="194" y1="534" x2="554" y2="534" stroke="${PALETTE.cyan}" stroke-opacity="0.55" stroke-width="2"/>
      ${text(374, 582, SUB, { size: 21, fill: PALETTE.white, anchor: 'middle', spacing: 1.8, weight: 600, opacity: 0.92 })}
      ${chip(164, 650, 'SOLAR + BATTERY', { size: 16, h: 44 })}
      ${chip(380, 650, 'FARM + LIVESTOCK', { size: 16, h: 44, color: PALETTE.emerald })}
      ${chip(232, 718, '8 CRISES + CYBER DEFENSE', { size: 16, h: 44, color: PALETTE.amber })}
      ${text(374, 838, TAG, { size: 13, fill: PALETTE.dim, font: MONO, anchor: 'middle', spacing: 4.2, opacity: 0.8 })}
    </g>`;
  return frameSvg(w, h, body);
}

export function libraryCapsule() {
  return verticalCapsule(600, 900, { hero: false });
}

export function libraryHero() {
  const w = 3840, h = 1240;
  const body = `${defs(w, h)}${backdrop(w, h, { seedShift: 3 })}
    ${emblem(610, 620, 560)}
    <line x1="1010" y1="300" x2="3300" y2="300" stroke="url(#ruleGrad)" stroke-width="3" opacity="0.5"/>
    ${text(1030, 420, TAG, { size: 44, fill: PALETTE.cyan, font: MONO, spacing: 11, weight: 600 })}
    ${text(1012, 704, 'OUTPOST 90', { size: fitSize('OUTPOST 90', 2260, 280), gradient: true, spacing: 9 })}
    ${text(1030, 808, 'SOVEREIGN ORIGIN OS', { size: 58, fill: PALETTE.ice, font: MONO, spacing: 12, weight: 600, opacity: 0.92 })}
    ${text(1030, 892, SUB, { size: 46, fill: PALETTE.white, spacing: 4.4, weight: 600, opacity: 0.9 })}
    <line x1="1030" y1="938" x2="2100" y2="938" stroke="${PALETTE.cyan}" stroke-width="3" opacity="0.6"/>
    ${text(1030, 1014, 'SOLAR · COLD CHAIN · FARM · AI NODE · CYBER DEFENSE', { size: 34, fill: PALETTE.dim, font: MONO, spacing: 4.4, weight: 500 })}
    <g opacity="0.55">
      <circle cx="3340" cy="560" r="330" fill="none" stroke="${PALETTE.cyan}" stroke-width="3" opacity="0.35"/>
      <circle cx="3340" cy="560" r="250" fill="none" stroke="${PALETTE.cyan}" stroke-width="2" stroke-dasharray="8 26" opacity="0.4"/>
      <polygon points="${hexPoints(3340, 560, 190)}" fill="none" stroke="${PALETTE.cyan}" stroke-width="4" opacity="0.5"/>
    </g>`;
  return frameSvg(w, h, body);
}

export function libraryLogo() {
  const w = 1280, h = 720;
  const body = `${defs(w, h, { transparent: true })}
    ${emblem(232, 352, 196, { glow: false })}
    ${text(388, 402, 'OUTPOST 90', { size: fitSize('OUTPOST 90', 822, 154), gradient: true, spacing: 4 })}
    ${text(392, 470, 'SOVEREIGN ORIGIN OS', { size: 30, fill: PALETTE.ice, font: MONO, spacing: 6, weight: 600, opacity: 0.92 })}
    <line x1="392" y1="512" x2="1090" y2="512" stroke="${PALETTE.cyan}" stroke-width="3" opacity="0.75"/>
    ${text(394, 558, TAG, { size: 21, fill: PALETTE.ice, font: MONO, spacing: 6.4, weight: 600, opacity: 0.95 })}`;
  return frameSvg(w, h, body);
}

export function storeLogo() {
  const w = 300, h = 108;
  const body = `${defs(w, h, { transparent: true })}
    ${emblem(52, 54, 62, { glow: false })}
    ${text(96, 54, 'OUTPOST 90', { size: 30, gradient: true, spacing: 0.9 })}
    ${text(98, 76, 'SOVEREIGN ORIGIN OS', { size: 10, fill: PALETTE.ice, font: MONO, spacing: 0.8, weight: 600, opacity: 0.92 })}
    <line x1="98" y1="90" x2="280" y2="90" stroke="${PALETTE.cyan}" stroke-width="1.5" opacity="0.7"/>`;
  return frameSvg(w, h, body);
}

export function squareIcon(size = 256) {
  const body = `${defs(size, size)}${backdrop(size, size, { horizon: false, hexes: false })}
    ${emblem(size / 2, size / 2, size * 0.7, { glow: true })}`;
  return frameSvg(size, size, body);
}

export function pageBackground() {
  const w = 1438, h = 810;
  const body = `${defs(w, h)}${backdrop(w, h, { seedShift: 2 })}
    <polygon points="0,810 0,640 230,588 420,662 610,580 800,660 990,584 1190,658 1438,596 1438,810" fill="url(#horizonGrad)"/>`;
  return frameSvg(w, h, body);
}

/** Name → { width, height, svg, transparent? } for the whole Steam store kit. */
export function buildArtboards() {
  return [
    { name: 'header_capsule_920x430', width: 920, height: 430, svg: headerCapsule(920, 430) },
    { name: 'header_capsule_460x215', width: 460, height: 215, svg: headerCapsule(460, 215, { compact: true }) },
    { name: 'small_capsule_462x174', width: 462, height: 174, svg: smallCapsule() },
    { name: 'main_capsule_1232x706', width: 1232, height: 706, svg: mainCapsule() },
    { name: 'vertical_capsule_748x896', width: 748, height: 896, svg: verticalCapsule(748, 896) },
    { name: 'library_capsule_600x900', width: 600, height: 900, svg: libraryCapsule() },
    { name: 'library_hero_3840x1240', width: 3840, height: 1240, svg: libraryHero() },
    { name: 'library_logo_1280x720', width: 1280, height: 720, svg: libraryLogo(), transparent: true },
    { name: 'store_logo_300x108', width: 300, height: 108, svg: storeLogo(), transparent: true },
    { name: 'community_icon_184x184', width: 184, height: 184, svg: squareIcon(184) },
    { name: 'client_icon_256x256', width: 256, height: 256, svg: squareIcon(256) },
    { name: 'page_background_1438x810', width: 1438, height: 810, svg: pageBackground() },
  ];
}
