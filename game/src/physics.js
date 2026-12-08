// 2.5D ball physics and everything that touches the ball: possession, passes, shots,
// tackles, goalposts, the crossbar, the net, and throw-ins, goal kicks and corners.
// The ball is (x, y, z) with (vx, vy, vz); z is height, gravity pulls it back down.

import { BALL, BALL_R, GOAL, PITCH, PLAYER, PLAYER_R } from './config.js';

export const OUT_NONE = 0;
export const OUT_THROW = 1;
export const OUT_GOAL_KICK = 2;
export const OUT_CORNER = 3;

/** A rising ball an outfielder can still reach; a goalkeeper reaches higher. */
const BLOCK_Z_OUTFIELD = 45;
const BLOCK_Z_GK = GOAL.crossbar * 0.85;

function pitchCenterY() {
  return PITCH.y + PITCH.height / 2;
}

function inMouth(y) {
  return Math.abs(y - pitchCenterY()) < GOAL.mouth / 2;
}

function clampSpeed(ball) {
  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed > BALL.maxSpeed) {
    ball.vx = (ball.vx / speed) * BALL.maxSpeed;
    ball.vy = (ball.vy / speed) * BALL.maxSpeed;
  }
}

/** Move the ball one step. Returns { goal, crossbar, save, out, outTeam, outX, outY }. */
export function stepBall(game, dt) {
  const ball = game.ball;
  const result = { goal: -1, crossbar: false, save: false, out: OUT_NONE, outTeam: 0, outX: 0, outY: 0 };
  if (ball.owner) {
    // Stuck to the carrier's feet, a step ahead of where they face.
    const p = ball.owner;
    ball.x = p.x + Math.cos(p.face) * 17;
    ball.y = p.y + Math.sin(p.face) * 17;
    ball.z = 0;
    ball.vx = 0;
    ball.vy = 0;
    ball.vz = 0;
    // An owned ball can still score or go out: a dribble into the goal counts,
    // and the ball is clamped to the touchlines everywhere else.
    const left = PITCH.x;
    const right = PITCH.x + PITCH.width;
    const top = PITCH.y;
    const bottom = PITCH.y + PITCH.height;
    if (ball.x < left && inMouth(ball.y)) {
      result.goal = 1;
      return result;
    }
    if (ball.x > right && inMouth(ball.y)) {
      result.goal = 0;
      return result;
    }
    ball.x = Math.max(left + BALL_R, Math.min(right - BALL_R, ball.x));
    ball.y = Math.max(top + BALL_R, Math.min(bottom - BALL_R, ball.y));
    return result;
  }

  // Gravity only pulls a ball that is up or moving up; a resting ball stays put.
  if (ball.z > 0 || ball.vz > 0) ball.vz -= BALL.gravity * dt;
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  ball.z += ball.vz * dt;
  if (ball.z < 0) {
    ball.z = 0;
    if (Math.abs(ball.vz) > 70) ball.vz = -ball.vz * 0.35;
    else ball.vz = 0;
  }
  const friction = ball.z > 1 ? BALL.airFriction : BALL.groundFriction;
  const damp = Math.exp(-friction * dt);
  ball.vx *= damp;
  ball.vy *= damp;
  if (Math.hypot(ball.vx, ball.vy) < BALL.stopSpeed && ball.z === 0) {
    ball.vx = 0;
    ball.vy = 0;
  }
  clampSpeed(ball);
  ball.spin += Math.hypot(ball.vx, ball.vy) * dt * 0.02;

  // Trail for fast balls: a short fading line of past positions.
  ball.trail.push({ x: ball.x, y: ball.y, z: ball.z });
  if (ball.trail.length > 14) ball.trail.shift();

  const left = PITCH.x;
  const right = PITCH.x + PITCH.width;
  const top = PITCH.y;
  const bottom = PITCH.y + PITCH.height;
  const cy = pitchCenterY();

  // Goalposts: small hard circles at the mouth corners.
  for (const postY of [cy - GOAL.mouth / 2, cy + GOAL.mouth / 2]) {
    for (const postX of [left, right]) {
      if (ball.z < GOAL.crossbar) {
        const dx = ball.x - postX;
        const dy = ball.y - postY;
        const d = Math.hypot(dx, dy);
        if (d < BALL_R + 4 && d > 0.01) {
          const nx = dx / d;
          const ny = dy / d;
          const dot = ball.vx * nx + ball.vy * ny;
          if (dot < 0) {
            // Damped reflection off the post (restitution 0.7), not a perfect bounce.
            ball.vx -= 1.7 * dot * nx;
            ball.vy -= 1.7 * dot * ny;
            ball.x = postX + nx * (BALL_R + 4);
            ball.y = postY + ny * (BALL_R + 4);
            result.crossbar = true;
          }
        }
      }
    }
  }

  // A fast or rising ball runs into a player instead of passing through them.
  const speedBefore = Math.hypot(ball.vx, ball.vy);
  const blocker = resolveBallPlayerCollision(game);
  if (blocker && !ball.owner && (blocker.role === 'GK' || speedBefore > 560)) result.save = true;

  // Goal lines: the ball's CENTRE must cross the line, inside the mouth and under
  // the bar, for a goal; over the bar is over.
  if (ball.x < left && ball.vx < 0) {
    if (inMouth(ball.y)) {
      if (ball.z > GOAL.crossbar) {
        // Over the bar: out behind the goal — goal kick if the attacker touched it last.
        result.out = ball.lastTouch === 1 ? OUT_GOAL_KICK : OUT_CORNER;
        result.outTeam = ball.lastTouch === 1 ? 0 : 1;
        result.outX = left;
        result.outY = ball.y;
      } else if (ball.z > GOAL.crossbar - GOAL.crossbarBand) {
        ball.vx = -ball.vx * 0.55;
        ball.vz = 260;
        ball.x = left + BALL_R;
        result.crossbar = true;
      } else {
        result.goal = 1;
      }
    } else {
      // Outside the mouth: out behind the goal, decided here, not by a recheck.
      result.out = ball.lastTouch === 1 ? OUT_GOAL_KICK : OUT_CORNER;
      result.outTeam = ball.lastTouch === 1 ? 0 : 1;
      result.outX = left;
      result.outY = ball.y;
      ball.x = left + BALL_R;
      ball.vx = -ball.vx * 0.55;
    }
  } else if (ball.x > right && ball.vx > 0) {
    if (inMouth(ball.y)) {
      if (ball.z > GOAL.crossbar) {
        // Over the bar: out behind the goal.
        result.out = ball.lastTouch === 0 ? OUT_GOAL_KICK : OUT_CORNER;
        result.outTeam = ball.lastTouch === 0 ? 1 : 0;
        result.outX = right;
        result.outY = ball.y;
      } else if (ball.z > GOAL.crossbar - GOAL.crossbarBand) {
        ball.vx = -ball.vx * 0.55;
        ball.vz = 260;
        ball.x = right - BALL_R;
        result.crossbar = true;
      } else {
        result.goal = 0;
      }
    } else {
      // Outside the mouth: out behind the goal, decided here, not by a recheck.
      result.out = ball.lastTouch === 0 ? OUT_GOAL_KICK : OUT_CORNER;
      result.outTeam = ball.lastTouch === 0 ? 1 : 0;
      result.outX = right;
      result.outY = ball.y;
      ball.x = right - BALL_R;
      ball.vx = -ball.vx * 0.55;
    }
  }

  // Net containment: once the ball is behind the goal line inside the net, the side
  // netting and the back net keep it in while the celebration runs.
  for (const side of [-1, 1]) {
    const gx = side < 0 ? left : right;
    const behind = side < 0 ? ball.x < gx : ball.x > gx;
    if (behind && ball.z < GOAL.crossbar) {
      if (ball.y < cy - GOAL.mouth / 2 + BALL_R) {
        ball.y = cy - GOAL.mouth / 2 + BALL_R;
        if (ball.vy < 0) ball.vy = -ball.vy * 0.5;
      } else if (ball.y > cy + GOAL.mouth / 2 - BALL_R) {
        ball.y = cy + GOAL.mouth / 2 - BALL_R;
        if (ball.vy > 0) ball.vy = -ball.vy * 0.5;
      }
      const backX = side < 0 ? left - GOAL.depth : right + GOAL.depth;
      if ((side < 0 && ball.x < backX) || (side > 0 && ball.x > backX)) {
        ball.x = backX;
        ball.vx *= 0.3;
        ball.vy *= 0.5;
      }
    }
  }

  // Touchlines: top and bottom are throw-ins — but only when nothing else already
  // put the ball out this step (the endline decides first at a corner).
  if (ball.y - BALL_R < top && ball.vy < 0) {
    if (result.out === OUT_NONE && ball.x > left && ball.x < right) {
      result.out = OUT_THROW;
      result.outTeam = 1 - ball.lastTouch;
      result.outX = Math.max(left + 30, Math.min(right - 30, ball.x));
      result.outY = top;
    }
    ball.y = top + BALL_R;
    ball.vy = -ball.vy * 0.5;
  } else if (ball.y + BALL_R > bottom && ball.vy > 0) {
    if (result.out === OUT_NONE && ball.x > left && ball.x < right) {
      result.out = OUT_THROW;
      result.outTeam = 1 - ball.lastTouch;
      result.outX = Math.max(left + 30, Math.min(right - 30, ball.x));
      result.outY = bottom;
    }
    ball.y = bottom - BALL_R;
    ball.vy = -ball.vy * 0.5;
  }
  return result;
}

/** A free ball close to a player at ground level is trapped. */
export function tryCatch(game) {
  const ball = game.ball;
  if (ball.owner || ball.z > 24) return null;
  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed > 560) return null;
  let best = null;
  let bestD = 1e9;
  for (const p of game.players) {
    if (p.kickCd > 0) continue;
    const d = Math.hypot(p.x - ball.x, p.y - ball.y);
    if (d < 26 && d < bestD) {
      best = p;
      bestD = d;
    }
  }
  if (!best) return null;
  ball.owner = best;
  ball.lastTouch = best.team;
  ball.vx = 0;
  ball.vy = 0;
  ball.vz = 0;
  ball.z = 0;
  ball.trail.length = 0;
  best.holdT = 0.6;
  return best;
}

/**
 * A free ball runs into a player. tryCatch already traps slow, low balls; this is for
 * the ones it cannot: fast shots and rising balls. A goalkeeper reaches higher than an
 * outfielder. A slow, low ball is trapped cleanly; anything else is deflected off the
 * blocker (velocity reflected about the collision normal, damped) and the blocker is
 * returned. Returns null when no player is in the way.
 */
export function resolveBallPlayerCollision(game) {
  const ball = game.ball;
  if (ball.owner) return null;
  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed < 60 && ball.z === 0) return null;
  let best = null;
  let bestD = 1e9;
  for (const p of game.players) {
    // A player who just kicked cannot immediately block their own ball.
    if (p.kickCd > 0) continue;
    const maxZ = p.role === 'GK' ? BLOCK_Z_GK : BLOCK_Z_OUTFIELD;
    if (ball.z > maxZ) continue;
    const d = Math.hypot(p.x - ball.x, p.y - ball.y);
    if (d < PLAYER_R + BALL_R + 2 && d < bestD) {
      best = p;
      bestD = d;
    }
  }
  if (!best) return null;
  if (speed < 300 && ball.z < 20) {
    ball.owner = best;
    ball.lastTouch = best.team;
    ball.vx = 0;
    ball.vy = 0;
    ball.vz = 0;
    ball.z = 0;
    ball.trail.length = 0;
    best.holdT = 0.6;
    return best;
  }
  let nx = ball.x - best.x;
  let ny = ball.y - best.y;
  const nd = Math.hypot(nx, ny);
  if (nd < 0.01) {
    nx = 1;
    ny = 0;
  } else {
    nx /= nd;
    ny /= nd;
  }
  const dot = ball.vx * nx + ball.vy * ny;
  if (dot < 0) {
    ball.vx -= 1.6 * dot * nx;
    ball.vy -= 1.6 * dot * ny;
  }
  ball.vx *= 0.6;
  ball.vy *= 0.6;
  ball.vz = Math.max(0, ball.vz * 0.5);
  ball.lastTouch = best.team;
  ball.x = best.x + nx * (PLAYER_R + BALL_R + 2);
  ball.y = best.y + ny * (PLAYER_R + BALL_R + 2);
  return best;
}

/**
 * Ground pass toward (tx, ty) with a magnet: the target is the teammate nearest the aim
 * line within PLAYER.passMagnetDeg, so passes go to a player, not into space.
 */
export function applyPass(game, passer, tx, ty) {
  const ball = game.ball;
  const aim = Math.atan2(ty - passer.y, tx - passer.x);
  let best = null;
  let bestScore = -1e9;
  for (const p of game.players) {
    if (p.team !== passer.team || p === passer) continue;
    const dx = p.x - passer.x;
    const dy = p.y - passer.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 30 || dist > 520) continue;
    let ang = Math.atan2(dy, dx) - aim;
    while (ang > Math.PI) ang -= Math.PI * 2;
    while (ang < -Math.PI) ang += Math.PI * 2;
    const deg = Math.abs((ang * 180) / Math.PI);
    if (deg > PLAYER.passMagnetDeg + 8) continue;
    // Openness: distance to the nearest opponent.
    let opp = 1e9;
    for (const o of game.players) {
      if (o.team === passer.team) continue;
      opp = Math.min(opp, Math.hypot(o.x - p.x, o.y - p.y));
    }
    const forward = passer.team === 0 ? dx : -dx;
    const score = (90 - deg) * 2 + Math.min(opp, 200) + forward * 0.25 - dist * 0.1;
    if (score > bestScore) {
      bestScore = score;
      best = p;
    }
  }
  const target = best ?? null;
  const ax = target ? target.x + target.vx * 0.25 : tx;
  const ay = target ? target.y + target.vy * 0.25 : ty;
  // Aim from the passer's feet, not from the ball: the ball sits 17px ahead of the
  // passer, so aiming from the ball would fire backwards at a close cursor.
  const d = Math.hypot(ax - passer.x, ay - passer.y) || 1;
  ball.owner = null;
  ball.vx = ((ax - passer.x) / d) * PLAYER.passSpeed;
  ball.vy = ((ay - passer.y) / d) * PLAYER.passSpeed;
  ball.vz = 0;
  ball.z = 0;
  ball.lastTouch = passer.team;
  passer.kickCd = PLAYER.catchCooldown;
  passer.face = Math.atan2(ay - passer.y, ax - passer.x);
  return target;
}

/** Charged shot toward (tx, ty): power 0..1 sets speed and height. */
export function applyShot(game, shooter, power, tx, ty) {
  const ball = game.ball;
  const p0 = Math.max(0, Math.min(1, power));
  const tired = shooter.stamina < PLAYER.tiredThreshold;
  const p = tired ? p0 * PLAYER.tiredShotFactor : p0;
  const speed = PLAYER.shotSpeedMin + (PLAYER.shotSpeedMax - PLAYER.shotSpeedMin) * p;
  // Aim from the shooter's feet, not from the ball (see applyPass).
  const d = Math.hypot(tx - shooter.x, ty - shooter.y) || 1;
  ball.owner = null;
  ball.vx = ((tx - shooter.x) / d) * speed;
  ball.vy = ((ty - shooter.y) / d) * speed;
  ball.vz = PLAYER.shotVzMin + (PLAYER.shotVzMax - PLAYER.shotVzMin) * p;
  ball.lastTouch = shooter.team;
  shooter.kickCd = PLAYER.catchCooldown;
  shooter.face = Math.atan2(ty - shooter.y, tx - shooter.x);
}

/** A lunge tackle: if the tackler reaches the carrier, the ball pops loose. */
export function tryTackle(game, tackler) {
  const ball = game.ball;
  if (!ball.owner || ball.owner.team === tackler.team) return false;
  const carrier = ball.owner;
  const d = Math.hypot(tackler.x - carrier.x, tackler.y - carrier.y);
  if (d > PLAYER.tackleRange + 8) return false;
  const dx = carrier.x - tackler.x;
  const dy = carrier.y - tackler.y;
  const len = Math.hypot(dx, dy) || 1;
  ball.owner = null;
  ball.vx = (dx / len) * 260 + tackler.vx * 0.4;
  ball.vy = (dy / len) * 260 + tackler.vy * 0.4;
  ball.vz = 60;
  ball.lastTouch = tackler.team;
  carrier.kickCd = PLAYER.catchCooldown;
  tackler.stamina = Math.max(0, tackler.stamina - PLAYER.tackleCost);
  return true;
}

/** Keep players from standing inside each other. */
export function separatePlayers(players) {
  for (let i = 0; i < players.length; i += 1) {
    for (let j = i + 1; j < players.length; j += 1) {
      const a = players[i];
      const b = players[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = 26;
      if (d < min) {
        const push = (min - d) / 2;
        // Exact overlap has no direction: nudge apart deterministically along x.
        let nx = 1;
        let ny = 0;
        if (d > 0.01) {
          nx = dx / d;
          ny = dy / d;
        }
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
      }
    }
  }
}

/** Clamp a player inside the pitch (goalkeepers may step a little past the line). */
export function clampToPitch(p, margin = 0) {
  p.x = Math.max(PITCH.x - margin, Math.min(PITCH.x + PITCH.width + margin, p.x));
  p.y = Math.max(PITCH.y - margin, Math.min(PITCH.y + PITCH.height + margin, p.y));
}
