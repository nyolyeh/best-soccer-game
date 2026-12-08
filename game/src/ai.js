// Opponent and teammate AI. One rule keeps the game from turning into a swarm:
// only the nearest outfield AI presses the ball, the second-nearest shadows the passing
// lane, everyone else holds an elastic formation anchor that slides with the ball.

import { GOAL, PITCH, PLAYER } from './config.js';
import { clampToPitch } from './physics.js';

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function dist(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/** Formation anchor: home spot slid toward the ball when attacking, back when defending. */
export function anchorOf(p, ball) {
  const dir = p.team === 0 ? 1 : -1;
  const shift = clamp((ball.x - (PITCH.x + PITCH.width / 2)) * 0.22, -110, 110) * dir;
  return { x: p.homeX + shift, y: p.homeY };
}

function tired(p) {
  return p.stamina < PLAYER.tiredThreshold;
}

function topSpeed(p, sprinting) {
  let speed = sprinting ? PLAYER.sprint : PLAYER.speed;
  if (p === null) return speed;
  if (tired(p)) speed *= PLAYER.tiredFactor;
  if (p.role === 'GK') speed *= 0.92;
  return speed;
}

/** Accelerate a player toward a target velocity and integrate. Returns true if moving. */
export function movePlayer(p, tx, ty, speed, dt, sprinting) {
  if (p.recoverT > 0) speed *= 0.5;
  const dx = tx - p.x;
  const dy = ty - p.y;
  const d = Math.hypot(dx, dy);
  let wantX = 0;
  let wantY = 0;
  if (d > 4) {
    wantX = (dx / d) * speed;
    wantY = (dy / d) * speed;
  }
  p.vx += clamp(wantX - p.vx, -PLAYER.accel * dt, PLAYER.accel * dt);
  p.vy += clamp(wantY - p.vy, -PLAYER.accel * dt, PLAYER.accel * dt);
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  clampToPitch(p, p.role === 'GK' ? 30 : 0);
  if (d > 4) p.face = Math.atan2(dy, dx);
  // Stamina: sprinting drains, jogging regains a little, standing still regains fast.
  const moving = Math.hypot(p.vx, p.vy) > 40;
  if (sprinting && moving) p.stamina = Math.max(0, p.stamina - PLAYER.staminaDrain * dt);
  else if (moving) p.stamina = Math.min(100, p.stamina + PLAYER.staminaRegenJog * dt);
  else p.stamina = Math.min(100, p.stamina + PLAYER.staminaRegenIdle * dt);
  return moving;
}

function nearestOutfield(game, team, x, y, exclude) {
  let best = null;
  let bestD = 1e9;
  for (const p of game.players) {
    if (p.team !== team || p.role === 'GK' || p === exclude) continue;
    const d = Math.hypot(p.x - x, p.y - y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

function opponentGoalX(team) {
  return team === 0 ? PITCH.x + PITCH.width : PITCH.x;
}

function goalCenter(team) {
  return { x: opponentGoalX(team), y: PITCH.y + PITCH.height / 2 };
}

/** Is the straight shot from (x, y) to the goal blocked by a defender? */
function laneClear(game, team, x, y) {
  const goal = goalCenter(team);
  for (const o of game.players) {
    if (o.team === team) continue;
    // Distance from the opponent to the shot segment.
    const ax = goal.x - x;
    const ay = goal.y - y;
    const len2 = ax * ax + ay * ay || 1;
    let t = ((o.x - x) * ax + (o.y - y) * ay) / len2;
    t = clamp(t, 0, 1);
    const px = x + ax * t;
    const py = y + ay * t;
    if (Math.hypot(o.x - px, o.y - py) < 34) return false;
  }
  return true;
}

/** Best open teammate to pass to: forward, open, and not too far. */
function bestPassTarget(game, passer) {
  let best = null;
  let bestScore = -1e9;
  for (const p of game.players) {
    if (p.team !== passer.team || p === passer) continue;
    const dx = p.x - passer.x;
    const dy = p.y - passer.y;
    const d = Math.hypot(dx, dy);
    if (d < 40 || d > 520) continue;
    let opp = 1e9;
    for (const o of game.players) {
      if (o.team === passer.team) continue;
      opp = Math.min(opp, Math.hypot(o.x - p.x, o.y - p.y));
    }
    const forward = passer.team === 0 ? dx : -dx;
    const score = Math.min(opp, 220) + forward * 0.35 - d * 0.12;
    if (score > bestScore) {
      bestScore = score;
      best = p;
    }
  }
  return best;
}

/**
 * Move every AI player one step and decide what AI ball carriers do.
 * Returns { pass: { from, tx, ty } | null, shoot: { from, power, tx, ty } | null }.
 */
export function updateAI(game, dt, controlled) {
  const ball = game.ball;
  const carrier = ball.owner;
  const intents = { pass: null, shoot: null };
  const pressTarget = game.pressTeam ? nearestOutfield(game, 0, ball.x, ball.y, controlled) : null;

  for (const p of game.players) {
    if (p === controlled) continue;
    p.pressing = false;
    if (p.kickCd > 0) p.kickCd -= dt;
    if (p.tackleCd > 0) p.tackleCd -= dt;
    if (p.holdT > 0) p.holdT -= dt;
    if (p.recoverT > 0) p.recoverT -= dt;

    if (p.role === 'GK') {
      updateGoalkeeper(game, p, dt);
      continue;
    }

    const myBall = carrier && carrier.team === p.team;
    const oppBall = carrier && carrier.team !== p.team;
    const anchor = anchorOf(p, ball);

    if (myBall) {
      if (carrier === p) {
        // I have the ball: dribble toward goal, curving away from the nearest opponent.
        const goal = goalCenter(p.team);
        let near = null;
        let nearD = 1e9;
        for (const o of game.players) {
          if (o.team === p.team) continue;
          const d = dist(o, p);
          if (d < nearD) {
            nearD = d;
            near = o;
          }
        }
        const curve = near && nearD < 120 ? (p.y < near.y ? -1 : 1) * 46 : 0;
        const speed = topSpeed(p, false) * PLAYER.carrierFactor;
        movePlayer(p, goal.x, goal.y + curve, speed, dt, false);
        decideCarrier(game, p, dt, intents);
      } else {
        // Support run: ahead or to the side of the carrier, away from the nearest defender.
        let near = null;
        let nearD = 1e9;
        for (const o of game.players) {
          if (o.team === p.team) continue;
          const d = dist(o, p);
          if (d < nearD) {
            nearD = d;
            near = o;
          }
        }
        const dir = p.team === 0 ? 1 : -1;
        let tx = anchor.x + dir * 70;
        let ty = anchor.y + (carrier.y > p.y ? -60 : 60);
        if (near && nearD < 70) {
          tx += (p.x < near.x ? -1 : 1) * 50;
          ty += (p.y < near.y ? -1 : 1) * 40;
        }
        movePlayer(p, tx, ty, topSpeed(p, false), dt, false);
      }
    } else if (oppBall) {
      const closest = nearestOutfield(game, p.team, ball.x, ball.y, null);
      const second = nearestOutfield(game, p.team, ball.x, ball.y, closest);
      if (p === closest) {
        // PRESS_BALL: chase the carrier, with a lead on the ball. A press is fast
        // but not teleport-fast, so a carrier can still break away.
        p.pressing = true;
        const lead = 0.12;
        movePlayer(p, ball.x + ball.vx * lead, ball.y + ball.vy * lead, PLAYER.speed * 1.32, dt, true);
      } else if (p === second) {
        // SHADOW_LANE: stand between the carrier and the most dangerous attacker —
        // unless the ball is deep in our third, when we press with two.
        const inThird = p.team === 0
          ? ball.x < PITCH.x + PITCH.width * 0.4
          : ball.x > PITCH.x + PITCH.width * 0.6;
        if (inThird) {
          p.pressing = true;
          movePlayer(p, ball.x, ball.y, PLAYER.speed * 1.32, dt, true);
          continue;
        }
        let danger = null;
        let dangerD = 1e9;
        for (const mate of game.players) {
          if (mate.team !== carrier.team || mate === carrier) continue;
          const goal = goalCenter(carrier.team);
          const d = Math.hypot(mate.x - goal.x, mate.y - goal.y);
          if (d < dangerD) {
            dangerD = d;
            danger = mate;
          }
        }
        const mx = (carrier.x + (danger ? danger.x : carrier.x)) / 2;
        const my = (carrier.y + (danger ? danger.y : carrier.y)) / 2;
        movePlayer(p, mx, my, topSpeed(p, false), dt, false);
      } else {
        movePlayer(p, anchor.x, anchor.y, topSpeed(p, false), dt, false);
      }
    } else {
      // Loose ball: the nearest chases, the rest hold shape.
      const closest = nearestOutfield(game, p.team, ball.x, ball.y, null);
      if (p === closest) {
        movePlayer(p, ball.x, ball.y, topSpeed(p, true), dt, p.stamina > 30);
      } else {
        movePlayer(p, anchor.x, anchor.y, topSpeed(p, false), dt, false);
      }
    }
  }

  // Team press (Shift with no ball): the nearest AI teammate also presses.
  if (pressTarget) {
    pressTarget.pressing = true;
  }
  return intents;
}

function updateGoalkeeper(game, gk, dt) {
  const ball = game.ball;
  const cy = PITCH.y + PITCH.height / 2;
  const goalX = gk.team === 0 ? PITCH.x : PITCH.x + PITCH.width;
  const dir = gk.team === 0 ? 1 : -1;
  // Follow the ball along the line, stepping out a little when it comes close.
  const ballDist = Math.abs(ball.x - goalX);
  const out = ballDist < 260 ? 26 : 12;
  const ty = clamp(ball.y, cy - GOAL.mouth / 2 - 14, cy + GOAL.mouth / 2 + 14);
  // Dive at a fast shot heading for the goal.
  const towardGoal = (gk.team === 0 && ball.vx < -350) || (gk.team === 1 && ball.vx > 350);
  if (towardGoal && ballDist < 320 && Math.abs(ball.y - gk.y) < 150 && ball.z < 50) {
    const t = Math.abs((goalX - ball.x) / (ball.vx || 1));
    const predY = clamp(ball.y + ball.vy * t, cy - GOAL.mouth / 2, cy + GOAL.mouth / 2);
    movePlayer(gk, goalX + dir * 10, predY, topSpeed(gk, true) * 2.0, dt, true);
    return;
  }
  movePlayer(gk, goalX + dir * out, ty, topSpeed(gk, false), dt, false);
  // A goalkeeper who catches the ball distributes it after a beat.
  if (game.ball.owner === gk) {
    gk.gkHoldT += dt;
    if (gk.gkHoldT > 0.8) {
      gk.gkHoldT = 0;
      const target = bestPassTarget(game, gk) ?? nearestOutfield(game, gk.team, gk.x, gk.y, null);
      if (target) {
        game.pendingPass = { from: gk, tx: target.x, ty: target.y };
      }
    }
  } else {
    gk.gkHoldT = 0;
  }
}

function decideCarrier(game, p, dt, intents) {
  p.decideCd -= dt;
  if (p.decideCd > 0 || intents.pass || intents.shoot) return;
  const ball = game.ball;
  const goal = goalCenter(p.team);
  const distGoal = Math.hypot(goal.x - p.x, goal.y - p.y);
  // Nearest opponent pressing me.
  let near = null;
  let nearD = 1e9;
  for (const o of game.players) {
    if (o.team === p.team) continue;
    const d = dist(o, p);
    if (d < nearD) {
      nearD = d;
      near = o;
    }
  }
  // Grace right after receiving the ball: look up before deciding.
  if (p.holdT > 0) return;
  if (distGoal < 280 && (laneClear(game, p.team, p.x, p.y) || distGoal < 200)) {
    // Shoot the far corner, away from the goalkeeper, with a little error.
    const gk = game.players.find((q) => q.team !== p.team && q.role === 'GK');
    const farY = gk && gk.y < PITCH.y + PITCH.height / 2
      ? PITCH.y + PITCH.height / 2 + GOAL.mouth / 2 - 12
      : PITCH.y + PITCH.height / 2 - GOAL.mouth / 2 + 12;
    const power = clamp(0.45 + (280 - distGoal) / 280, 0.45, 1);
    const err = (game.random() - 0.5) * 40;
    intents.shoot = { from: p, power, tx: goal.x, ty: farY + err };
    p.decideCd = 1.2;
    return;
  }
  if (near && nearD < 50) {
    const target = bestPassTarget(game, p);
    if (target) {
      intents.pass = { from: p, tx: target.x, ty: target.y };
      p.decideCd = 1.0;
    }
  }
}
