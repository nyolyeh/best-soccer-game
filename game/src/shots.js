// The screenshot scenes behind ?shot=start|play|goal|end. Each one plays the real rules
// forward from a fresh match, steered by a simple autopilot (chase the ball, pass when
// pressed, shoot when close), so the frame is what a real game looks like and the same
// seed always gives the same frame.

import { GOAL, PITCH, STEP } from './config.js';
import { PHASE_FULL_TIME, PHASE_GOAL, PHASE_PLAYING, startMatch, stepMatch } from './match.js';
import { SCREEN_GOAL, SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './renderer.js';

const START_SECONDS = 2;
const PLAY_SECONDS = 38;
const SIM_LIMIT_SECONDS = 420;

function emptyCtrl() {
  return { dx: 0, dy: 0, sprint: false, pass: false, shootReleased: false, shootPower: 0, tackle: false, switchMode: null, mouse: { x: 640, y: 360 } };
}

/** Drive the controlled player like a hurried human: chase, pass under pressure, shoot close. */
function autopilot(game) {
  const ball = game.ball;
  const me = game.controlled;
  const ctrl = emptyCtrl();
  if (!me) return ctrl;
  const goalX = PITCH.x + PITCH.width;
  const goalY = PITCH.y + PITCH.height / 2;
  ctrl.mouse = { x: ball.x, y: ball.y };

  if (ball.owner === me) {
    const dGoal = Math.hypot(goalX - me.x, goalY - me.y);
    let near = 1e9;
    for (const o of game.players) {
      if (o.team === 1) near = Math.min(near, Math.hypot(o.x - me.x, o.y - me.y));
    }
    ctrl.mouse = { x: goalX, y: goalY };
    if (dGoal < 280) {
      ctrl.shootReleased = true;
      ctrl.shootPower = 0.8;
    } else if (near < 50 && me.holdT <= 0) {
      let best = null;
      let bestScore = -1e9;
      for (const p of game.players) {
        if (p.team !== 0 || p === me) continue;
        const dx = p.x - me.x;
        const dy = p.y - me.y;
        const d = Math.hypot(dx, dy);
        const score = dx * 0.5 - d * 0.1;
        if (score > bestScore) {
          bestScore = score;
          best = p;
        }
      }
      if (best) {
        ctrl.mouse = { x: best.x, y: best.y };
        ctrl.pass = true;
      } else {
        ctrl.dx = 1;
      }
    } else {
      const dx = goalX - me.x;
      const dy = goalY - me.y;
      const d = Math.hypot(dx, dy) || 1;
      ctrl.dx = dx / d;
      ctrl.dy = dy / d;
      ctrl.sprint = me.stamina > 40;
    }
  } else if (ball.owner && ball.owner.team === 1) {
    const c = ball.owner;
    const dx = c.x - me.x;
    const dy = c.y - me.y;
    const d = Math.hypot(dx, dy) || 1;
    ctrl.dx = dx / d;
    ctrl.dy = dy / d;
    ctrl.sprint = true;
    ctrl.mouse = { x: c.x, y: c.y };
    if (d < 30 && me.tackleCd <= 0) ctrl.tackle = true;
  } else {
    const dx = ball.x - me.x;
    const dy = ball.y - me.y;
    const d = Math.hypot(dx, dy) || 1;
    ctrl.dx = dx / d;
    ctrl.dy = dy / d;
    ctrl.sprint = d > 150;
    ctrl.mouse = { x: ball.x, y: ball.y };
  }
  return ctrl;
}

/** Step the match with the autopilot until `until` returns true or the cap is hit. */
function simulate(game, seconds, until) {
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    stepMatch(game, STEP, autopilot(game));
    if (until && until(game)) break;
  }
}

/**
 * Set `game` to the named scene and return the screen to draw over it.
 * start: the title card over the kick-off formation.
 * play: mid-match, the ball in play after ~38 seconds.
 * goal: frozen in a goal celebration.
 * end: the full-time whistle and the final score.
 */
export function stageShot(name, game) {
  if (name === 'start') {
    for (let i = 0; i < START_SECONDS / STEP; i += 1) stepMatch(game, STEP, emptyCtrl());
    return { screen: SCREEN_TITLE };
  }
  startMatch(game);
  if (name === 'play') {
    simulate(game, PLAY_SECONDS + 3, (g) => g.phase === PHASE_PLAYING && g.phaseT > PLAY_SECONDS);
    return { screen: SCREEN_PLAY };
  }
  if (name === 'goal') {
    simulate(game, SIM_LIMIT_SECONDS, (g) => g.phase === PHASE_GOAL);
    // Let the celebration bloom for a beat before the frame is taken.
    for (let i = 0; i < 0.9 / STEP; i += 1) stepMatch(game, STEP, emptyCtrl());
    return { screen: SCREEN_GOAL };
  }
  // end: play the whole match out.
  simulate(game, SIM_LIMIT_SECONDS, (g) => g.phase === PHASE_FULL_TIME);
  return { screen: SCREEN_OVER };
}
