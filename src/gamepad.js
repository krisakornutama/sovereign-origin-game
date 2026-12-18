// src/gamepad.js — pure standard-gamepad → UI action translation (no DOM; Node-safe).
//
// Polled once per animation frame with `navigator.getGamepads()` and a timestamp. Standard
// mapping (XInput / Steam Deck in gamepad mode):
//   A confirm · B back · Start pause · LB/RB previous/next tab · D-pad or left stick move focus
// Directional + tab + pause actions auto-repeat after a short hold; confirm/back are edge-only.

export const GAMEPAD_DEADZONE = 0.55;
export const REPEAT_FIRST_MS = 420;
export const REPEAT_MS = 130;

const BTN = { A: 0, B: 1, LB: 4, RB: 5, START: 9, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15 };
const ALL_ACTIONS = ['confirm', 'back', 'pause', 'tabPrev', 'tabNext', 'up', 'down', 'left', 'right'];
const REPEATING = new Set(['pause', 'tabPrev', 'tabNext', 'up', 'down', 'left', 'right']);

function pressed(btn) {
  if (btn == null) return false;
  if (typeof btn === 'number') return btn > 0.5;
  return !!(btn.pressed || (Number.isFinite(btn.value) && btn.value > 0.5));
}

function axis(pad, i) {
  const v = pad && Array.isArray(pad.axes) ? pad.axes[i] : 0;
  return Number.isFinite(v) ? v : 0;
}

/** Convert a raw standard gamepad snapshot into a map of held actions. */
export function readGamepadActions(pad) {
  if (!pad || pad.connected === false) return {};
  const b = (i) => pressed(pad.buttons && pad.buttons[i]);
  const ax = axis(pad, 0);
  const ay = axis(pad, 1);
  return {
    confirm: b(BTN.A),
    back: b(BTN.B),
    pause: b(BTN.START),
    tabPrev: b(BTN.LB),
    tabNext: b(BTN.RB),
    up: b(BTN.UP) || ay < -GAMEPAD_DEADZONE,
    down: b(BTN.DOWN) || ay > GAMEPAD_DEADZONE,
    left: b(BTN.LEFT) || ax < -GAMEPAD_DEADZONE,
    right: b(BTN.RIGHT) || ax > GAMEPAD_DEADZONE,
  };
}

/**
 * Stateful poller: feed it the `navigator.getGamepads()` array-like each frame and a monotonic
 * timestamp (ms). Returns the list of actions triggered on this frame — new presses immediately,
 * held directions again after REPEAT_FIRST_MS and every REPEAT_MS afterwards.
 */
export function createGamepadNav() {
  let prev = {};
  let nextAt = {};
  let padIndex = -1;

  function reset() {
    prev = {};
    nextAt = {};
  }

  return {
    poll(pads, now = 0) {
      const list = Array.from(pads || []);
      let pad = padIndex >= 0 && list[padIndex] && list[padIndex].connected !== false ? list[padIndex] : null;
      if (!pad) {
        const idx = list.findIndex((p) => p && p.connected !== false);
        padIndex = idx;
        pad = idx >= 0 ? list[idx] : null;
      }
      if (!pad) {
        reset();
        return [];
      }
      const held = readGamepadActions(pad);
      const out = [];
      for (const act of ALL_ACTIONS) {
        if (!held[act]) {
          prev[act] = false;
          continue;
        }
        if (!prev[act]) {
          prev[act] = true;
          out.push(act);
          if (REPEATING.has(act)) nextAt[act] = now + REPEAT_FIRST_MS;
        } else if (REPEATING.has(act) && now >= (nextAt[act] || 0)) {
          out.push(act);
          nextAt[act] = now + REPEAT_MS;
        }
      }
      return out;
    },
    reset,
    get padIndex() {
      return padIndex;
    },
  };
}
