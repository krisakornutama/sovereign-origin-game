// src/daylight.js — S69 diegetic daylight key (pure, Node-safe: no DOM access at all).
// Mirrors the game clock's day part (periodOf), the weather season of the current day
// (seasonForDay) and the interior LIGHTS relay into one "daylight key". main.js compares it
// every frame and copies the three parts onto <html data-day-part data-season data-lights>;
// styles/daylight.css paints the ambience from those attributes. Read-only realism: this module
// never mutates the state it reads and never touches the save schema.

import { periodOf } from './audio.js';
import { dayOf } from './util.js';
import { seasonForDay } from './weather.js';

/**
 * Build the daylight key `dayPart|season|lights` for the current moment.
 * Missing / broken state falls back to the boot default (06:00 dawn, early_dry, lights off) so a
 * half-hydrated save can never crash the loop.
 */
export function daylightKey(state) {
  const clockMin = state && Number.isFinite(state.clockMin) ? state.clockMin : 360;
  const dayPart = periodOf(clockMin);
  const season = seasonForDay(dayOf(clockMin)).id;
  const lights = !!(state && state.energy && state.energy.relays && state.energy.relays.LIGHTS && state.energy.relays.LIGHTS.on);
  return `${dayPart}|${season}|${lights ? 'on' : 'off'}`;
}
