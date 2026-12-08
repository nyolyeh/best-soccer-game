// Keyboard and mouse input. The mouse aims: passes and shots go toward the cursor, and a
// dashed aim line is drawn from the ball carrier. Left mouse hold charges a shot, Space or
// right-click passes (or switches player with no ball), Shift sprints or presses.

import { FIELD, PLAYER } from './config.js';

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_RESTART = 4;

const MOVE_KEYS = {
  ArrowUp: [0, -1],
  KeyW: [0, -1],
  ArrowDown: [0, 1],
  KeyS: [0, 1],
  ArrowLeft: [-1, 0],
  KeyA: [-1, 0],
  ArrowRight: [1, 0],
  KeyD: [1, 0],
};

export function createInput(canvas) {
  const keys = new Set();
  const mouse = { x: FIELD.width / 2, y: FIELD.height / 2, down: false, downAt: 0, rightDown: false };
  let actions = 0;
  let passEdge = false;
  let switchBall = false;
  let switchMouse = false;
  let tackleEdge = false;
  let shootReleased = false;
  let shootPower = 0;
  let chargeStart = 0;
  let charging = false;

  function toLogical(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * FIELD.width,
      y: ((event.clientY - rect.top) / rect.height) * FIELD.height,
    };
  }

  function onKeyDown(event) {
    if (event.repeat) return;
    keys.add(event.code);
    if (event.code === 'Space') {
      passEdge = true;
      switchBall = true;
      actions |= ACTION_CONFIRM;
      event.preventDefault();
    }
    if (event.code === 'Enter') actions |= ACTION_CONFIRM;
    if (event.code === 'KeyP' || event.code === 'Escape') actions |= ACTION_PAUSE;
    if (event.code === 'KeyR') actions |= ACTION_RESTART;
  }
  function onKeyUp(event) {
    keys.delete(event.code);
  }
  function onMouseMove(event) {
    const p = toLogical(event);
    mouse.x = p.x;
    mouse.y = p.y;
  }
  function onMouseDown(event) {
    const p = toLogical(event);
    mouse.x = p.x;
    mouse.y = p.y;
    if (event.button === 0) {
      mouse.down = true;
      chargeStart = performance.now();
      charging = true;
    } else if (event.button === 2) {
      mouse.rightDown = true;
      passEdge = true;
      switchMouse = true;
    }
    event.preventDefault();
  }
  function onMouseUp(event) {
    if (event.button !== 0) return;
    mouse.down = false;
    if (charging) {
      const held = (performance.now() - chargeStart) / 1000;
      charging = false;
      if (held >= 0.05) {
        shootPower = Math.max(0, Math.min(1, (held - PLAYER.chargeMin) / (PLAYER.chargeMax - PLAYER.chargeMin)));
        shootReleased = true;
      } else {
        // A bare click with no ball is a tackle; with the ball it is a tap shot.
        tackleEdge = true;
        shootPower = 0;
        shootReleased = true;
      }
    }
  }
  function onContextMenu(event) {
    event.preventDefault();
  }
  function onBlur() {
    keys.clear();
    mouse.down = false;
    charging = false;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mouseup', onMouseUp);
  canvas.addEventListener('contextmenu', onContextMenu);
  window.addEventListener('blur', onBlur);

  return {
    mouse,
    direction() {
      let x = 0;
      let y = 0;
      for (const code of keys) {
        const move = MOVE_KEYS[code];
        if (move) {
          x += move[0];
          y += move[1];
        }
      }
      const len = Math.hypot(x, y);
      if (len > 0) {
        x /= len;
        y /= len;
      }
      return { x, y, sprint: keys.has('ShiftLeft') || keys.has('ShiftRight') };
    },
    takeActions() {
      const out = actions;
      actions = 0;
      return out;
    },
    /** Live charge power 0..1 while the left button is held. */
    chargePower() {
      if (!charging) return 0;
      const held = (performance.now() - chargeStart) / 1000;
      return Math.max(0, Math.min(1, (held - PLAYER.chargeMin) / (PLAYER.chargeMax - PLAYER.chargeMin)));
    },
    charging() {
      return charging;
    },
    /** One control object for this frame; edges are consumed on read. */
    takeControl() {
      const dir = this.direction();
      const ctrl = {
        dx: dir.x,
        dy: dir.y,
        sprint: dir.sprint,
        pass: passEdge,
        shootReleased,
        shootPower,
        tackle: tackleEdge,
        switchMode: switchBall ? 'ball' : switchMouse ? 'mouse' : null,
        mouse: { x: mouse.x, y: mouse.y },
      };
      passEdge = false;
      switchBall = false;
      switchMouse = false;
      tackleEdge = false;
      shootReleased = false;
      shootPower = 0;
      return ctrl;
    },
  };
}
