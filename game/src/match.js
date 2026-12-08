// The match: state machine, clock, score, golden goal, kick-offs and set pieces, and the
// player-controlled player. ai.js moves everyone else; physics.js moves the ball.

import { GOAL, MATCH_SECONDS, PITCH, PLAYER, STEP } from './config.js';
import { createBall, createCrowd, createParticle, createPlayers } from './entities.js';
import { updateAI, movePlayer, anchorOf } from './ai.js';
import {
  OUT_CORNER,
  OUT_GOAL_KICK,
  OUT_THROW,
  applyPass,
  applyShot,
  clampToPitch,
  separatePlayers,
  stepBall,
  tryCatch,
  tryTackle,
} from './physics.js';

export const PHASE_TITLE = 'title';
export const PHASE_KICKOFF = 'kickoff';
export const PHASE_PLAYING = 'playing';
export const PHASE_GOAL = 'goal';
export const PHASE_FULL_TIME = 'fulltime';

const KICKOFF_SECONDS = 1.2;
const GOAL_SECONDS = 2.5;
const SET_PIECE_SECONDS = 0.5;

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function nearestOutfield(game, team, x, y) {
  let best = null;
  let bestD = 1e9;
  for (const p of game.players) {
    if (p.team !== team || p.role === 'GK') continue;
    const d = Math.hypot(p.x - x, p.y - y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

function formationReset(game, kickoffTeam) {
  for (const p of game.players) {
    p.x = p.homeX;
    p.y = p.homeY;
    p.vx = 0;
    p.vy = 0;
    p.stamina = Math.min(100, p.stamina + 25);
    p.kickCd = 0;
    p.tackleCd = 0;
    p.face = p.team === 0 ? 0 : Math.PI;
    p.gkHoldT = 0;
  }
  const ball = game.ball;
  ball.x = PITCH.x + PITCH.width / 2;
  ball.y = PITCH.y + PITCH.height / 2;
  ball.z = 0;
  ball.vx = 0;
  ball.vy = 0;
  ball.vz = 0;
  ball.trail.length = 0;
  // Kick-off to the named team: their forward takes the ball at the centre spot.
  const fw = game.players.find((p) => p.team === kickoffTeam && p.role === 'FW');
  fw.x = ball.x - (kickoffTeam === 0 ? 24 : -24);
  fw.y = ball.y;
  fw.face = kickoffTeam === 0 ? 0 : Math.PI;
  ball.owner = fw;
  ball.lastTouch = kickoffTeam;
  game.controlled = fw;
  game.kickoffTeam = kickoffTeam;
}

function spawnGoalEffects(game, scoringTeam) {
  game.excite = 1;
  game.shake = 9;
  game.netRipple = scoringTeam === 0 ? 1 : -1;
  game.netRippleT = 0;
  // Confetti over the stands and camera flashes.
  for (let i = 0; i < 90; i += 1) {
    const x = PITCH.x + game.random() * PITCH.width;
    const y = PITCH.y + game.random() * 60;
    const colors = ['#f59e0b', '#2563eb', '#f43f5e', '#f2c94c', '#ffffff', '#84cc16'];
    game.particles.push(
      createParticle(x, y, (game.random() - 0.5) * 60, 30 + game.random() * 60, 1.6 + game.random(), colors[Math.floor(game.random() * colors.length)], 3 + game.random() * 3, 'confetti'),
    );
  }
  for (let i = 0; i < 26; i += 1) {
    game.particles.push(
      createParticle(PITCH.x + game.random() * PITCH.width, PITCH.y + game.random() * PITCH.height, 0, 0, 0.25 + game.random() * 0.3, '#ffffff', 5 + game.random() * 7, 'flash'),
    );
  }
}

export function createMatch(random) {
  const game = {
    random,
    players: createPlayers(),
    ball: createBall(),
    crowd: createCrowd(random),
    particles: [],
    score: [0, 0],
    clock: MATCH_SECONDS,
    phase: PHASE_TITLE,
    phaseT: 0,
    goldenGoal: false,
    kickoffTeam: 0,
    controlled: null,
    lastScorer: -1,
    winner: -1,
    stats: { shots: [0, 0], passes: [0, 0], tackles: [0, 0], possession: [0, 0] },
    excite: 0,
    shake: 0,
    netRipple: 0,
    netRippleT: 0,
    setPiece: null,
    pressTeam: false,
    pendingPass: null,
  };
  game.controlled = game.players[3];
  formationReset(game, 0);
  game.phase = PHASE_TITLE;
  return game;
}

export function startMatch(game) {
  game.score = [0, 0];
  game.clock = MATCH_SECONDS;
  game.goldenGoal = false;
  game.winner = -1;
  game.stats = { shots: [0, 0], passes: [0, 0], tackles: [0, 0], possession: [0, 0] };
  game.particles.length = 0;
  game.excite = 0;
  game.setPiece = null;
  formationReset(game, 0);
  game.phase = PHASE_KICKOFF;
  game.phaseT = 0;
}

function autoSwitch(game) {
  const ball = game.ball;
  const next = nearestOutfield(game, 0, ball.x, ball.y);
  if (next) game.controlled = next;
}

function doGoal(game, scoringTeam) {
  game.score[scoringTeam] += 1;
  game.lastScorer = scoringTeam;
  game.phase = PHASE_GOAL;
  game.phaseT = 0;
  game.ball.owner = null;
  game.ball.vx *= 0.2;
  game.ball.vy *= 0.2;
  // The ball rests on the turf inside the net for the whole celebration.
  game.ball.z = 0;
  game.ball.vz = 0;
  spawnGoalEffects(game, scoringTeam);
}

function doSetPiece(game, type, team, x, y) {
  game.setPiece = { type, team, x, y, timer: SET_PIECE_SECONDS };
  game.ball.owner = null;
  game.ball.vx = 0;
  game.ball.vy = 0;
  game.ball.vz = 0;
  game.ball.z = 0;
  game.ball.trail.length = 0;
  if (type === OUT_THROW) {
    game.ball.x = x;
    game.ball.y = y;
  } else if (type === OUT_GOAL_KICK) {
    game.ball.x = team === 0 ? PITCH.x + 130 : PITCH.x + PITCH.width - 130;
    game.ball.y = PITCH.y + PITCH.height / 2;
  } else {
    const top = y < PITCH.y + PITCH.height / 2;
    game.ball.x = team === 0 ? PITCH.x + PITCH.width - 24 : PITCH.x + 24;
    game.ball.y = top ? PITCH.y + 24 : PITCH.y + PITCH.height - 24;
  }
}

function finishSetPiece(game) {
  const sp = game.setPiece;
  game.setPiece = null;
  const taker = nearestOutfield(game, sp.team, game.ball.x, game.ball.y)
    ?? game.players.find((p) => p.team === sp.team && p.role === 'MF');
  taker.x = game.ball.x + (sp.team === 0 ? -20 : 20);
  taker.y = game.ball.y;
  // Face strictly inward (toward the pitch centre): the owned ball sits 17px ahead
  // of the taker, and facing outward would start it outside the pitch and
  // immediately re-trigger out-of-bounds.
  taker.face = Math.atan2(PITCH.y + PITCH.height / 2 - taker.y, PITCH.x + PITCH.width / 2 - taker.x);
  game.ball.owner = taker;
  game.ball.lastTouch = sp.team;
  if (sp.team === 0) game.controlled = taker;
}

function updateParticles(game, dt) {
  for (let i = game.particles.length - 1; i >= 0; i -= 1) {
    const pt = game.particles[i];
    pt.life -= dt;
    if (pt.life <= 0) {
      game.particles.splice(i, 1);
      continue;
    }
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    if (pt.kind === 'confetti') {
      pt.vy += 40 * dt;
      pt.x += Math.sin(pt.life * 9 + pt.size) * 22 * dt;
    }
  }
  if (game.excite > 0) game.excite = Math.max(0, game.excite - dt / 3);
  if (game.shake > 0) game.shake = Math.max(0, game.shake - dt * 14);
  if (game.netRippleT < 1) game.netRippleT = Math.min(1, game.netRippleT + dt * 1.5);
}

/** One fixed step. ctrl: { dx, dy, sprint, pass, shootReleased, shootPower, tackle, switchMode, mouse }. Returns events. */
export function stepMatch(game, dt, ctrl) {
  const events = [];
  game.phaseT += dt;
  updateParticles(game, dt);

  if (game.phase === PHASE_TITLE) {
    // Idle drift: players ease back to formation behind the title card.
    for (const p of game.players) {
      const a = anchorOf(p, game.ball);
      movePlayer(p, a.x, a.y, 120, dt, false);
    }
    return events;
  }

  if (game.phase === PHASE_KICKOFF) {
    if (game.phaseT >= KICKOFF_SECONDS) {
      game.phase = PHASE_PLAYING;
      game.phaseT = 0;
      events.push('whistle');
    }
    return events;
  }

  if (game.phase === PHASE_GOAL) {
    // Celebration: the crowd jumps, the net ripples, the ball rests in the net.
    if (game.phaseT >= GOAL_SECONDS) {
      if (game.goldenGoal) {
        game.winner = game.lastScorer;
        game.phase = PHASE_FULL_TIME;
        game.phaseT = 0;
        events.push('whistle-long');
      } else {
        formationReset(game, 1 - game.lastScorer);
        game.phase = PHASE_KICKOFF;
        game.phaseT = 0;
      }
    }
    return events;
  }

  if (game.phase === PHASE_FULL_TIME) return events;

  // ---- PLAYING ----
  const ball = game.ball;
  const controlled = game.controlled;
  if (ctrl.mouse) {
    game.aimX = ctrl.mouse.x;
    game.aimY = ctrl.mouse.y;
  }

  // Set piece freeze: the taker walks to the spot, everyone else holds.
  if (game.setPiece) {
    const sp = game.setPiece;
    sp.timer -= dt;
    const taker = nearestOutfield(game, sp.team, ball.x, ball.y);
    if (taker) movePlayer(taker, ball.x + (sp.team === 0 ? -20 : 20), ball.y, 300, dt, false);
    if (sp.timer <= 0) finishSetPiece(game);
    return events;
  }

  // --- Controlled player ---
  if (controlled) {
    if (controlled.kickCd > 0) controlled.kickCd -= dt;
    if (controlled.tackleCd > 0) controlled.tackleCd -= dt;
    if (controlled.holdT > 0) controlled.holdT -= dt;
    if (controlled.recoverT > 0) controlled.recoverT -= dt;
    const tired = controlled.stamina < PLAYER.tiredThreshold;
    let speed = ctrl.sprint && controlled.stamina > PLAYER.staminaMinSprint ? PLAYER.sprint : PLAYER.speed;
    if (tired) speed *= PLAYER.tiredFactor;
    if (ball.owner === controlled) speed *= PLAYER.carrierFactor;
    game.pressTeam = ctrl.sprint && ball.owner !== controlled;

    if (controlled.tackleT > 0) {
      controlled.tackleT -= dt;
      controlled.x += controlled.tackleDx * PLAYER.tackleSpeed * dt;
      controlled.y += controlled.tackleDy * PLAYER.tackleSpeed * dt;
      clampToPitch(controlled, 0);
      if (tryTackle(game, controlled)) {
        events.push('tackle');
        game.stats.tackles[0] += 1;
        controlled.tackleT = 0;
      }
    } else {
      const tx = controlled.x + ctrl.dx * 60;
      const ty = controlled.y + ctrl.dy * 60;
      movePlayer(controlled, tx, ty, speed, dt, ctrl.sprint && controlled.stamina > 0);
      if (ball.owner === controlled && ctrl.mouse) {
        controlled.face = Math.atan2(ctrl.mouse.y - controlled.y, ctrl.mouse.x - controlled.x);
      }
    }

    // Switching: Space with no ball goes to the player nearest the ball;
    // right-click with no ball goes to the teammate nearest the mouse.
    if (ctrl.switchMode === 'ball' && ball.owner !== controlled) autoSwitch(game);
    else if (ctrl.switchMode === 'mouse' && ball.owner !== controlled && ctrl.mouse) {
      let best = null;
      let bestD = 1e9;
      for (const p of game.players) {
        if (p.team !== 0 || p.role === 'GK') continue;
        const d = Math.hypot(p.x - ctrl.mouse.x, p.y - ctrl.mouse.y);
        if (d < bestD) {
          bestD = d;
          best = p;
        }
      }
      if (best) game.controlled = best;
    }

    // Pass / shoot / tackle edges from the controlled player.
    if (ball.owner === controlled) {
      if (ctrl.pass && ctrl.mouse) {
        const target = applyPass(game, controlled, ctrl.mouse.x, ctrl.mouse.y);
        game.stats.passes[0] += 1;
        events.push('pass');
        if (target && target.team === 0) game.controlled = game.controlled; // stay on passer until the ball arrives
      }
      if (ctrl.shootReleased && ctrl.mouse) {
        applyShot(game, controlled, ctrl.shootPower, ctrl.mouse.x, ctrl.mouse.y);
        game.stats.shots[0] += 1;
        events.push('shoot');
        autoSwitch(game);
      }
    } else if (ctrl.tackle && controlled.tackleCd <= 0 && ctrl.mouse) {
      const d = Math.hypot(ctrl.mouse.x - controlled.x, ctrl.mouse.y - controlled.y) || 1;
      controlled.tackleDx = (ctrl.mouse.x - controlled.x) / d;
      controlled.tackleDy = (ctrl.mouse.y - controlled.y) / d;
      controlled.tackleT = PLAYER.tackleLunge;
      controlled.tackleCd = PLAYER.tackleCooldown;
      // A lunge is a commitment: a beat of recovery follows, hit or miss.
      controlled.recoverT = 0.55;
    }
  }

  // --- AI everyone else ---
  const intents = updateAI(game, dt, controlled);
  if (intents.pass) {
    applyPass(game, intents.pass.from, intents.pass.tx, intents.pass.ty);
    game.stats.passes[intents.pass.from.team] += 1;
    events.push('pass');
  }
  if (intents.shoot) {
    applyShot(game, intents.shoot.from, intents.shoot.power, intents.shoot.tx, intents.shoot.ty);
    game.stats.shots[intents.shoot.from.team] += 1;
    events.push('shoot');
  }
  if (game.pendingPass) {
    const pp = game.pendingPass;
    game.pendingPass = null;
    applyPass(game, pp.from, pp.tx, pp.ty);
    game.stats.passes[pp.from.team] += 1;
    events.push('pass');
  }

  separatePlayers(game.players);
  // Separation can shove a player out of bounds: clamp everyone after it.
  for (const p of game.players) clampToPitch(p, p.role === 'GK' ? 30 : 0);

  // Ball: possession, then physics, then what the ball did.
  const prevOwner = ball.owner;
  tryCatch(game);
  if (!prevOwner && ball.owner && ball.owner.team === 0 && ball.owner !== controlled) {
    // A teammate picked it up: switch control to them.
    game.controlled = ball.owner;
  }
  const result = stepBall(game, dt);
  if (result.save) events.push('save');
  if (result.crossbar) {
    events.push('crossbar');
    game.shake = Math.max(game.shake, 6);
    for (let i = 0; i < 14; i += 1) {
      game.particles.push(createParticle(ball.x, ball.y - ball.z, (game.random() - 0.5) * 260, -game.random() * 200, 0.4 + game.random() * 0.3, '#ffd34d', 2 + game.random() * 2, 'spark'));
    }
  }
  if (result.goal >= 0) {
    events.push('goal');
    doGoal(game, result.goal);
    return events;
  }
  if (result.out !== 0) {
    events.push(result.out === OUT_THROW ? 'throw' : result.out === OUT_GOAL_KICK ? 'goalkick' : 'corner');
    doSetPiece(game, result.out, result.outTeam, result.outX, result.outY);
    return events;
  }

  // Possession clock for the stats line.
  if (ball.owner) game.stats.possession[ball.owner.team] += dt;

  // Match clock: only while playing, and not in golden goal.
  if (!game.goldenGoal) {
    game.clock -= dt;
    if (game.clock <= 0) {
      game.clock = 0;
      if (game.score[0] === game.score[1]) {
        game.goldenGoal = true;
        events.push('golden-goal');
      } else {
        game.winner = game.score[0] > game.score[1] ? 0 : 1;
        game.phase = PHASE_FULL_TIME;
        game.phaseT = 0;
        events.push('whistle-long');
      }
    }
  }
  return events;
}

export { STEP };
