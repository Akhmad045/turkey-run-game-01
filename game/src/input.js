// Keyboard and pointer input. Jumps are edge-triggered (one press = one jump, taken once
// by the loop so a press between two frames is never lost and never counted twice);
// sliding and sprinting are held keys. Clicking or tapping starts, restarts, and jumps.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_MUTE = 4;

const JUMP = new Set(['Space', 'ArrowUp', 'KeyW']);
const SLIDE = new Set(['ArrowDown', 'KeyS']);
const SPRINT = new Set(['ShiftLeft', 'ShiftRight']);
const CONFIRM = new Set(['Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const MUTE = new Set(['KeyM']);
const RESTART = new Set(['KeyR']);

export function createInput(target) {
  let slide = false;
  let sprint = false;
  let jumpQueued = false;
  let actions = 0;

  window.addEventListener('keydown', (event) => {
    if (JUMP.has(event.code)) {
      if (!event.repeat) jumpQueued = true;
    } else if (SLIDE.has(event.code)) slide = true;
    else if (SPRINT.has(event.code)) sprint = true;
    else if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (MUTE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_MUTE;
    } else if (RESTART.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    if (SLIDE.has(event.code)) slide = false;
    else if (SPRINT.has(event.code)) sprint = false;
  });
  // A key released while the tab is hidden never sends keyup: let go on blur.
  window.addEventListener('blur', () => {
    slide = false;
    sprint = false;
  });
  target.addEventListener('pointerdown', () => {
    jumpQueued = true;
    actions |= ACTION_CONFIRM;
  });

  return {
    /** True once per jump press; consumed by the loop. */
    takeJump() {
      const jump = jumpQueued;
      jumpQueued = false;
      return jump;
    },
    slideHeld() { return slide; },
    sprintHeld() { return sprint; },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
