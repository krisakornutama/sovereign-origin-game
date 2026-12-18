// tests/gamepad.test.mjs — standard gamepad → UI action mapping, deadzone, edges and repeat timing.

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  readGamepadActions,
  createGamepadNav,
  GAMEPAD_DEADZONE,
  REPEAT_FIRST_MS,
  REPEAT_MS,
} from '../src/gamepad.js';

// Standard mapping indices used by the game.
const BTN = { A: 0, B: 1, LB: 4, RB: 5, START: 9, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15 };

function makePad({ buttons = [], analog = {}, ax = 0, ay = 0, connected = true } = {}) {
  const list = Array.from({ length: 16 }, () => ({ pressed: false, value: 0 }));
  for (const i of buttons) list[i] = { pressed: true, value: 1 };
  for (const [i, v] of Object.entries(analog)) list[Number(i)] = { pressed: false, value: v };
  return { connected, buttons: list, axes: [ax, ay, 0, 0] };
}

test('gamepad: standard buttons map to UI actions', () => {
  const acts = readGamepadActions(makePad({ buttons: [BTN.A, BTN.B, BTN.START, BTN.LB, BTN.RB] }));
  assert.deepEqual(acts, {
    confirm: true,
    back: true,
    pause: true,
    tabPrev: true,
    tabNext: true,
    up: false,
    down: false,
    left: false,
    right: false,
  });
  assert.deepEqual(
    readGamepadActions(makePad({ buttons: [BTN.UP, BTN.DOWN, BTN.LEFT, BTN.RIGHT] })),
    { confirm: false, back: false, pause: false, tabPrev: false, tabNext: false, up: true, down: true, left: true, right: true }
  );
});

test('gamepad: analog trigger buttons count when value > 0.5; numbers count when > 0.5', () => {
  assert.equal(readGamepadActions(makePad({ analog: { 0: 0.8 } })).confirm, true);
  assert.equal(readGamepadActions(makePad({ analog: { 0: 0.4 } })).confirm, false);
  assert.equal(readGamepadActions({ buttons: [1, 0, 0], axes: [] }).confirm, true);
  assert.equal(readGamepadActions({ buttons: [0.4], axes: [] }).confirm, false);
});

test('gamepad: left stick / d-pad directions respect the 0.55 deadzone', () => {
  assert.equal(GAMEPAD_DEADZONE, 0.55);
  assert.equal(readGamepadActions(makePad({ ax: 0.5, ay: -0.5 })).right, false);
  assert.equal(readGamepadActions(makePad({ ax: 0.5, ay: -0.5 })).up, false);
  assert.equal(readGamepadActions(makePad({ ax: -0.6 })).left, true);
  assert.equal(readGamepadActions(makePad({ ax: 0.7 })).right, true);
  assert.equal(readGamepadActions(makePad({ ay: 0.7 })).down, true);
  assert.equal(readGamepadActions(makePad({ ay: -0.9 })).up, true);
  // exactly at the deadzone edge is not enough (strict >)
  assert.equal(readGamepadActions(makePad({ ax: GAMEPAD_DEADZONE })).right, false);
  assert.equal(readGamepadActions(makePad({ ay: -GAMEPAD_DEADZONE })).up, false);
});

test('gamepad: missing / disconnected / malformed pads produce no actions', () => {
  assert.deepEqual(readGamepadActions(null), {});
  assert.deepEqual(readGamepadActions(undefined), {});
  assert.deepEqual(readGamepadActions(makePad({ buttons: [BTN.A], connected: false })), {});
  const acts = readGamepadActions({ connected: true, buttons: [], axes: [NaN, undefined] });
  assert.equal(acts.up || acts.down || acts.left || acts.right || acts.confirm, false);
});

test('gamepad: createGamepadNav fires on press edges only (confirm does not repeat)', () => {
  const nav = createGamepadNav();
  const a = makePad({ buttons: [BTN.A] });
  assert.deepEqual(nav.poll([a], 0), ['confirm']);
  assert.deepEqual(nav.poll([a], 100), []);
  assert.deepEqual(nav.poll([a], 2000), []);
  assert.deepEqual(nav.poll([makePad()], 2100), []);
  assert.deepEqual(nav.poll([a], 2200), ['confirm']);
  assert.equal(nav.padIndex, 0);
});

test('gamepad: held directions repeat after REPEAT_FIRST_MS then every REPEAT_MS', () => {
  const nav = createGamepadNav();
  const right = makePad({ buttons: [BTN.RIGHT] });
  assert.equal(REPEAT_FIRST_MS, 420);
  assert.equal(REPEAT_MS, 130);
  assert.deepEqual(nav.poll([right], 0), ['right']);
  assert.deepEqual(nav.poll([right], 200), []);
  assert.deepEqual(nav.poll([right], REPEAT_FIRST_MS - 1), []);
  assert.deepEqual(nav.poll([right], REPEAT_FIRST_MS), ['right']);
  assert.deepEqual(nav.poll([right], REPEAT_FIRST_MS + REPEAT_MS - 1), []);
  assert.deepEqual(nav.poll([right], REPEAT_FIRST_MS + REPEAT_MS), ['right']);
  assert.deepEqual(nav.poll([right], REPEAT_FIRST_MS + REPEAT_MS + 50), []);
  assert.deepEqual(nav.poll([right], REPEAT_FIRST_MS + 2 * REPEAT_MS), ['right']);
  // releasing clears the held state and restarts the repeat window next press
  assert.deepEqual(nav.poll([makePad()], 1000), []);
  assert.deepEqual(nav.poll([right], 1100), ['right']);
  assert.deepEqual(nav.poll([right], 1100 + REPEAT_FIRST_MS), ['right']);
});

test('gamepad: stick directions repeat too, multiple held buttons fire together', () => {
  const nav = createGamepadNav();
  const stick = makePad({ ax: 0.9, ay: -0.9 });
  assert.deepEqual(nav.poll([stick], 0), ['up', 'right']);
  assert.deepEqual(nav.poll([stick], 500), ['up', 'right']);
  assert.deepEqual(nav.poll([stick], 630), ['up', 'right']);

  // Start pauses (repeats), bumpers switch tabs (repeat)
  const nav2 = createGamepadNav();
  const pad = makePad({ buttons: [BTN.START, BTN.LB, BTN.RB] });
  const first = nav2.poll([pad], 0);
  assert.deepEqual(first.slice().sort(), ['pause', 'tabNext', 'tabPrev']);
  assert.deepEqual(nav2.poll([pad], 300), []);
  assert.deepEqual(nav2.poll([pad], REPEAT_FIRST_MS).slice().sort(), ['pause', 'tabNext', 'tabPrev']);
});

test('gamepad: picks the first connected pad, skips gaps, recovers when it disappears, and reset() re-arms', () => {
  const nav = createGamepadNav();
  const offline = makePad({ connected: false, buttons: [BTN.A] });
  const b = makePad({ buttons: [BTN.B] });
  const a = makePad({ buttons: [BTN.A] });

  // empty list → nothing; first poll selects the pad at index 1
  assert.deepEqual(nav.poll([], 0), []);
  assert.deepEqual(nav.poll([offline, b], 10), ['back']);
  assert.equal(nav.padIndex, 1);
  // another pad joins at index 0 — the selected pad stays sticky
  assert.deepEqual(nav.poll([a, b], 20), []);
  // selected pad disconnects → switch to the remaining connected pad
  assert.deepEqual(nav.poll([a, makePad({ connected: false })], 30), ['confirm']);
  assert.equal(nav.padIndex, 0);
  // reset() clears held state so the same held button triggers again
  nav.reset();
  assert.deepEqual(nav.poll([a], 40), ['confirm']);
});
