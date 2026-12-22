// src/ui/why.js — S17c: renders a native <details class="why"> explainer into a card's slot.
// Closed by default; re-renders only when the language or an interpolated fact changes, and keeps
// the user's open/closed state across updates AND tab rebuilds (e.g. a language switch), so the
// numbers stay live while it is open.

import { t, getLang } from '../i18n.js';
import { esc } from './dom.js';
import { whyTitle, whyLines, WHY_IDS } from '../rationale.js';

const sigs = new WeakMap();
const wantOpen = new Map(); // id → user's open choice (survives card rebuilds)

export function whyHtml(id, state, seed) {
  const title = whyTitle(id);
  const lines = whyLines(id, state, seed);
  return `<details class="why" data-why="${esc(id)}"><summary>${esc(t('why.summary'))}</summary><div class="why-body"><div class="why-title">${esc(title)}</div><ul>${lines.map((l) => `<li>${esc(l)}</li>`).join('')}</ul></div></details>`;
}

function bind(slot, id) {
  const d = slot.querySelector('details.why');
  if (!d) return;
  if (wantOpen.get(id) === true) d.open = true;
  d.addEventListener('toggle', () => {
    wantOpen.set(id, d.open);
  });
}

export function renderWhy(slot, id, state, seed) {
  if (!slot || !WHY_IDS.includes(id)) return;
  const html = whyHtml(id, state, seed);
  const sig = `${getLang()}|${html}`;
  const existing = slot.querySelector('details.why');
  if (sigs.get(slot) === sig && existing) {
    // markup is unchanged: only make sure the open state is honoured (covers a slot reused for another id)
    if (wantOpen.get(id) === true && !existing.open) existing.open = true;
    return;
  }
  const open = existing ? existing.open : wantOpen.get(id) === true;
  if (existing && existing.open !== open && wantOpen.has(id)) wantOpen.set(id, existing.open);
  sigs.set(slot, sig);
  slot.innerHTML = html;
  bind(slot, id);
  const next = slot.querySelector('details.why');
  if (next && (open || wantOpen.get(id) === true)) next.open = true;
}
