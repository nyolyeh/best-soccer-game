// Entity factories: players, the ball, spectators and particles. Plain data, no behaviour;
// physics.js moves them, ai.js decides for them, renderer.js draws them.

import { BALL_R, CROWD_COUNT, FORMATION, PITCH, TEAMS } from './config.js';

export function createPlayer(team, index, pitchX, pitchY) {
  const form = FORMATION[index];
  const homeX = team === 0 ? pitchX + form.x * PITCH.width : pitchX + (1 - form.x) * PITCH.width;
  const homeY = pitchY + form.y * PITCH.height;
  return {
    team,
    index,
    role: form.role,
    num: index + 1,
    x: homeX,
    y: homeY,
    vx: 0,
    vy: 0,
    stamina: 100,
    homeX,
    homeY,
    face: team === 0 ? 0 : Math.PI,
    kickCd: 0,
    tackleCd: 0,
    tackleT: 0,
    recoverT: 0,
    tackleDx: 0,
    tackleDy: 0,
    pressing: false,
    decideCd: 0,
    holdT: 0,
    gkHoldT: 0,
  };
}

export function createPlayers() {
  const players = [];
  for (let team = 0; team < 2; team += 1) {
    for (let i = 0; i < 5; i += 1) players.push(createPlayer(team, i, PITCH.x, PITCH.y));
  }
  return players;
}

export function createBall() {
  return {
    x: PITCH.x + PITCH.width / 2,
    y: PITCH.y + PITCH.height / 2,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    owner: null,
    lastTouch: 0,
    trail: [],
    spin: 0,
  };
}

const CROWD_SHIRTS = ['#e8e8e8', '#f59e0b', '#2563eb', '#e11d48', '#22c55e', '#a855f7', '#f97316', '#14b8a6'];
const CROWD_SKINS = ['#f2c89b', '#e8b98a', '#d9a06b', '#c98d5f', '#8d5a3b'];

export function createCrowd(random) {
  const crowd = [];
  const rows = [
    { y0: 10, y1: 66, x0: 14, x1: 1266, step: 26 },
    { y0: 654, y1: 710, x0: 14, x1: 1266, step: 26 },
    { y0: 96, y1: 624, x0: 12, x1: 96, step: 30 },
    { y0: 96, y1: 624, x0: 1184, x1: 1268, step: 30 },
  ];
  let placed = 0;
  while (placed < CROWD_COUNT) {
    for (const row of rows) {
      for (let x = row.x0; x <= row.x1 && placed < CROWD_COUNT; x += row.step) {
        const y = row.y0 + random() * (row.y1 - row.y0);
        crowd.push({
          x: x + (random() - 0.5) * 8,
          y,
          shirt: CROWD_SHIRTS[Math.floor(random() * CROWD_SHIRTS.length)],
          skin: CROWD_SKINS[Math.floor(random() * CROWD_SKINS.length)],
          scarf: random() < 0.35 ? CROWD_SHIRTS[Math.floor(random() * CROWD_SHIRTS.length)] : null,
          phase: random() * Math.PI * 2,
          jump: 0,
        });
        placed += 1;
      }
    }
  }
  return crowd;
}

export function createParticle(x, y, vx, vy, life, color, size, kind) {
  return { x, y, vx, vy, life, maxLife: life, color, size, kind };
}

export { TEAMS, BALL_R };
