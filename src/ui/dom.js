// src/ui/dom.js — tiny DOM + formatting helpers shared by the UI modules (no dependencies)

import { fmtNum } from '../i18n.js';

export function esc(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function qs(root, sel) {
  return root.querySelector(sel);
}

export function qsa(root, sel) {
  return Array.from(root.querySelectorAll(sel));
}

/** Set textContent on every [data-b] element found under root from a map of values. */
export function bindText(root, values) {
  for (const [key, val] of Object.entries(values)) {
    const nodes = root.querySelectorAll(`[data-b="${key}"]`);
    if (!nodes.length) continue;
    const text = val == null ? '' : String(val);
    for (const n of nodes) {
      if (n.textContent !== text) n.textContent = text;
    }
  }
}

/** Toggle classes on all elements matching [data-b="key"] via a class string map. */
export function setClasses(root, key, classes) {
  for (const n of root.querySelectorAll(`[data-b="${key}"]`)) {
    n.classList.remove('is-emerald', 'is-cyan', 'is-amber', 'is-crimson', 'is-steel', 'is-idle', 'is-violet', 'is-on', 'is-off', 'is-active', 'is-locked', 'is-live', 'is-dead', 'is-ready', 'is-warn', 'is-crit', 'is-blackout', 'is-override', 'is-ineffective', 'is-warning');
    for (const c of classes) n.classList.add(c);
  }
}

export const fmtKcal = (k) => `${fmtNum(Math.round(k))} kcal`;
export const fmtKcalShort = (k) => {
  const v = Math.round(k);
  if (Math.abs(v) >= 100000) return `${(v / 1000).toFixed(0)}k`;
  if (Math.abs(v) >= 10000) return `${(v / 1000).toFixed(1)}k`;
  return fmtNum(v);
};

/** Polar helper for radial gauges. */
export function polar(cx, cy, r, angleDeg) {
  const a = ((angleDeg - 90) * Math.PI) / 180;
  return { x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) };
}

/** SVG arc path from startAngle to endAngle (degrees, 0 = top, clockwise). */
export function arcPath(cx, cy, r, startDeg, endDeg) {
  const s = polar(cx, cy, r, endDeg);
  const e = polar(cx, cy, r, startDeg);
  const large = endDeg - startDeg <= 180 ? 0 : 1;
  return `M ${s.x.toFixed(2)} ${s.y.toFixed(2)} A ${r} ${r} 0 ${large} 0 ${e.x.toFixed(2)} ${e.y.toFixed(2)}`;
}

const ICONS = {
  logo: '<polygon points="12 2 21 7 21 17 12 22 3 17 3 7"/><path d="M13 6l-4 7h3l-1 5 4-7h-3z"/>',
  home: '<path d="M3 11.2 12 3l9 8.2"/><path d="M5.5 10v10h13V10"/><path d="M10 20v-5.5h4V20"/>',
  command: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 9l3 3-3 3M13 15h4"/>',
  energy: '<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>',
  farm: '<path d="M5 19C5 11 11 6 19 5c0 8-5 14-13 14h-1z"/><path d="M5 19c2-5 5-8 9-10"/>',
  warroom: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  ai: '<rect x="7" y="7" width="10" height="10" rx="2"/><path d="M9 3v4M15 3v4M9 17v4M15 17v4M3 9h4M3 15h4M17 9h4M17 15h4"/>',
  life: '<path d="M3 12h4l2-5 4 10 2-5h6"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M19.1 4.9l-1.4 1.4M6.3 17.7l-1.4 1.4"/>',
  cloud: '<path d="M7 18h10a4 4 0 0 0 .6-7.95A6 6 0 0 0 6 9.5 4.25 4.25 0 0 0 7 18z"/>',
  rain: '<path d="M7 15h10a4 4 0 0 0 .6-7.95A6 6 0 0 0 6 6.5 4.25 4.25 0 0 0 7 15z"/><path d="M8 18.5v2M12 18.5v2M16 18.5v2"/>',
  storm: '<path d="M7 14h10a4 4 0 0 0 .6-7.95A6 6 0 0 0 6 5.5 4.25 4.25 0 0 0 7 14z"/><path d="M13 12l-3.5 4.5H12l-1 4.5 3.5-4.5H12l1-4.5z"/>',
  mute: '<path d="M4 9v6h4l5 4V5L8 9H4z"/><path d="M17 9l4 6M21 9l-4 6"/>',
  unmute: '<path d="M4 9v6h4l5 4V5L8 9H4z"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
  warn: '<path d="M12 3l10 17H2L12 3z"/><path d="M12 9v5M12 17h.01"/>',
  critical: '<path d="M8.5 2h7L22 8.5v7L15.5 22h-7L2 15.5v-7L8.5 2z"/><path d="M12 8v5M12 16h.01"/>',
  check: '<path d="M4 12l5 5L20 6"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  battery: '<rect x="2" y="7" width="17" height="10" rx="2"/><path d="M22 11v2"/><rect x="5" y="10" width="6" height="4" fill="currentColor" stroke="none"/>',
  heart: '<path d="M12 20s-7-4.35-9.33-8.5A5.2 5.2 0 0 1 12 6.5a5.2 5.2 0 0 1 9.33 5C19 15.65 12 20 12 20z"/>',
  stress: '<path d="M12 5a3 3 0 0 0-5.5 1.7A3.5 3.5 0 0 0 5 13a3 3 0 0 0 3.5 4.5A3 3 0 0 0 12 19V5zM12 5a3 3 0 0 1 5.5 1.7A3.5 3.5 0 0 1 19 13a3 3 0 0 1-3.5 4.5A3 3 0 0 1 12 19"/>',
  shield: '<path d="M12 3l8 3v6c0 4.5-3.2 8-8 9-4.8-1-8-4.5-8-9V6l8-3z"/><path d="M9 12l2 2 4-4"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  cpu: '<rect x="6" y="6" width="12" height="12" rx="2"/><rect x="10" y="10" width="4" height="4"/><path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4"/>',
  db: '<ellipse cx="12" cy="5" rx="7" ry="3"/><path d="M5 5v14c0 1.7 3.1 3 7 3s7-1.3 7-3V5M5 12c0 1.7 3.1 3 7 3s7-1.3 7-3"/>',
  radio: '<circle cx="12" cy="12" r="2"/><path d="M7.8 7.8a6 6 0 0 0 0 8.4M16.2 7.8a6 6 0 0 1 0 8.4M4.9 4.9a10 10 0 0 0 0 14.2M19.1 4.9a10 10 0 0 1 0 14.2"/>',
  wrench: '<path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.4-2.4 2.5-2.5z"/>',
  activity: '<path d="M3 12h4l2.5-7 5 14L17 12h4"/>',
  drop: '<path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z"/>',
  thermometer: '<path d="M14 14V5a2 2 0 0 0-4 0v9a4 4 0 1 0 4 0z"/>',
  snow: '<path d="M12 2v20M3.5 7l17 10M20.5 7l-17 10M9 4l3 2 3-2M9 20l3-2 3 2"/>',
  layers: '<path d="M12 3l9 5-9 5-9-5 9-5zM3 13l9 5 9-5M3 17l9 5 9-5"/>',
  power: '<path d="M12 3v9"/><path d="M6.3 6.3a8 8 0 1 0 11.4 0"/>',
  target: '<circle cx="12" cy="12" r="8"/><path d="M12 2v5M12 17v5M2 12h5M17 12h5"/>',
  inbox: '<path d="M3 13l3-8h12l3 8v6H3v-6zM3 13h5l1.5 3h5L16 13h5"/>',
  rotate: '<path d="M20 11a8 8 0 1 0-2.3 6.3M20 4v7h-7"/>',
  book: '<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2V5zM4 19a2 2 0 0 1 2-2h13"/>',
  search: '<circle cx="11" cy="11" r="6"/><path d="M20 20l-4.2-4.2"/>',
  play: '<path d="M7 4l13 8-13 8V4z"/>',
  lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  scale: '<path d="M12 3v18M5 7h14M5 7l-3 7h6L5 7zM19 7l-3 7h6l-3-7z"/>',
  trophy: '<path d="M8 3h8v6a4 4 0 0 1-8 0V3z"/><path d="M8 5H5a3 3 0 0 0 3 4M16 5h3a3 3 0 0 1-3 4M12 13v4M8 20h8M10 17h4"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.9.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.9.3h.1a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.9-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.9v.1a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  sliders: '<path d="M4 7h10M18 7h2M4 17h2M10 17h10M4 12h4M12 12h8"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/><circle cx="10" cy="12" r="2"/>',
  focus: '<path d="M4 8V5h3M20 8V5h-3M4 16v3h3M20 16v3h-3"/><circle cx="12" cy="12" r="3"/>',
  egg: '<path d="M12 3c-3.5 0-6.5 5.5-6.5 10a6.5 6.5 0 0 0 13 0C18.5 8.5 15.5 3 12 3z"/>',
  download: '<path d="M12 3v12M7 10l5 5 5-5M4 20h16"/>',
  upload: '<path d="M12 16V4M7 9l5-5 5 5M4 20h16"/>',
  key: '<circle cx="8" cy="15" r="4"/><path d="M10.8 12.2L19 4M15.5 7.5l3 3M13.5 9.5l2 2"/>',
  terminal: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 9l3 3-3 3M13 15h4"/>',
  radar: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4"/><path d="M12 12l6-4"/>',
};

/** Inline SVG icon (stroke = currentColor). */
export function icon(name, size = 0, extraClass = '') {
  const body = ICONS[name] || ICONS.info;
  const dim = size ? ` width="${size}" height="${size}"` : '';
  return `<svg class="ico ${extraClass}"${dim} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
}

export function weatherIcon(w) {
  const map = { SUNNY: 'sun', CLOUDY: 'cloud', HEAVY_RAIN: 'rain', STORM: 'storm' };
  return icon(map[w] || 'sun');
}

/** Hex-to-rgba helper for canvas drawing. */
export function rgba(hex, a = 1) {
  const h = hex.replace('#', '');
  const v = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  const n = parseInt(v, 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
}

export function statusClass(s) {
  return `st-${s || 'NONE'}`;
}

/** Class for a bar fill based on a 0..100 value & thresholds (high is good). */
export function levelClass(v, warnAt = 40, critAt = 20) {
  if (v < critAt) return 'is-crimson';
  if (v < warnAt) return 'is-amber';
  return 'is-emerald';
}
