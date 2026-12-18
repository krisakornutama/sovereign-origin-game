// src/seed.js — loads the schema-faithful seed snapshot (works in browser and Node)

/**
 * Load data/seed/sovereign-origin.seed.json.
 * In the browser this is a fetch; in Node (tests / balance-sim) it reads from disk.
 */
export async function loadSeed() {
  const url = new URL('../data/seed/sovereign-origin.seed.json', import.meta.url);
  if (typeof window === 'undefined') {
    const { readFileSync } = await import('node:fs');
    return JSON.parse(readFileSync(url, 'utf8'));
  }
  const res = await fetch(url);
  if (!res.ok) throw new Error(`seed snapshot not found (${res.status})`);
  return res.json();
}

export function seedRef(seed) {
  return seed?.meta?.sourceRef || 'unknown';
}
