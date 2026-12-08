// All Canvas 2D drawing: the stands and crowd, the floodlit pitch and its lines, the nets,
// the players, the 2.5D ball, the particles, and the TV-style scoreboard and banners.

import { BALL_R, FIELD, FONT, GOAL, PALETTE, PITCH, PLAYER, PLAYER_R, TEAMS } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_KICKOFF = 'kickoff';
export const SCREEN_PLAY = 'play';
export const SCREEN_GOAL = 'goal';
export const SCREEN_OVER = 'over';
export const SCREEN_PAUSED = 'paused';

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function fmtClock(seconds, goldenGoal) {
  if (goldenGoal) return 'GG';
  const s = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  canvas.width = FIELD.width;
  canvas.height = FIELD.height;

  function drawCrowd(game, t) {
    for (const s of game.crowd) {
      const jump = game.excite > 0 ? Math.abs(Math.sin(t * 9 + s.phase)) * 8 * game.excite : 0;
      const y = s.y - jump;
      ctx.fillStyle = s.shirt;
      ctx.beginPath();
      ctx.arc(s.x, y + 5, 6.5, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = s.skin;
      ctx.beginPath();
      ctx.arc(s.x, y - 1, 4.5, 0, Math.PI * 2);
      ctx.fill();
      if (s.scarf && game.excite > 0.25) {
        const wave = Math.sin(t * 11 + s.phase) * 5;
        ctx.strokeStyle = s.scarf;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(s.x - 6, y + 2);
        ctx.quadraticCurveTo(s.x, y - 8 + wave, s.x + 7, y + 1);
        ctx.stroke();
      }
    }
  }

  function drawPitch() {
    const { x, y, width: w, height: h } = PITCH;
    const cx = x + w / 2;
    const cy = y + h / 2;
    // Mowing stripes.
    for (let i = 0; i < 10; i += 1) {
      ctx.fillStyle = i % 2 === 0 ? PALETTE.pitchA : PALETTE.pitchB;
      ctx.fillRect(x + (w / 10) * i, y, w / 10, h);
    }
    ctx.strokeStyle = PALETTE.line;
    ctx.lineWidth = 3;
    ctx.strokeRect(x, y, w, h);
    // Halfway line and centre circle.
    ctx.beginPath();
    ctx.moveTo(cx, y);
    ctx.lineTo(cx, y + h);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, 80, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = PALETTE.line;
    ctx.beginPath();
    ctx.arc(cx, cy, 4, 0, Math.PI * 2);
    ctx.fill();
    // Penalty boxes, six-yard boxes, spots and arcs, both ends.
    for (const side of [0, 1]) {
      const gx = side === 0 ? x : x + w;
      const dir = side === 0 ? 1 : -1;
      ctx.strokeRect(side === 0 ? x : x + w - 150, cy - 150, 150, 300);
      ctx.strokeRect(side === 0 ? x : x + w - 62, cy - 90, 62, 180);
      ctx.beginPath();
      ctx.arc(gx + dir * 108, cy, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(gx + dir * 108, cy, 92, side === 0 ? -0.93 : Math.PI - 0.93, side === 0 ? 0.93 : Math.PI + 0.93);
      ctx.stroke();
      // Corner arcs and flags.
      for (const cornerY of [y, y + h]) {
        ctx.beginPath();
        ctx.arc(side === 0 ? x : x + w, cornerY, 16, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  }

  function drawGoals(game, t) {
    const { x, y, width: w, height: h } = PITCH;
    const cy = y + h / 2;
    const ripple = game.netRipple !== 0 && game.netRippleT < 1 ? Math.sin(game.netRippleT * Math.PI) * 6 : 0;
    for (const side of [0, 1]) {
      const gx = side === 0 ? x : x + w;
      const dir = side === 0 ? -1 : 1;
      const netX = side === 0 ? gx - GOAL.depth : gx;
      // Net: crosshatch inside the goal box, rippling when the ball hits it.
      ctx.save();
      ctx.beginPath();
      ctx.rect(netX, cy - GOAL.mouth / 2, GOAL.depth, GOAL.mouth);
      ctx.clip();
      ctx.strokeStyle = 'rgba(255,255,255,0.55)';
      ctx.lineWidth = 1;
      for (let i = -GOAL.mouth; i < GOAL.depth + GOAL.mouth; i += 12) {
        const wob = side === 0 && game.netRipple === -1 ? ripple * Math.sin(i * 0.4 + t * 18) : side === 1 && game.netRipple === 1 ? ripple * Math.sin(i * 0.4 + t * 18) : 0;
        ctx.beginPath();
        ctx.moveTo(netX + i + wob, cy - GOAL.mouth / 2);
        ctx.lineTo(netX + i + GOAL.mouth + wob, cy + GOAL.mouth / 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(netX + i + wob, cy + GOAL.mouth / 2);
        ctx.lineTo(netX + i + GOAL.mouth + wob, cy - GOAL.mouth / 2);
        ctx.stroke();
      }
      ctx.restore();
      // Frame: two posts and the bar.
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(gx, cy - GOAL.mouth / 2);
      ctx.lineTo(gx + dir * GOAL.depth, cy - GOAL.mouth / 2);
      ctx.moveTo(gx, cy + GOAL.mouth / 2);
      ctx.lineTo(gx + dir * GOAL.depth, cy + GOAL.mouth / 2);
      ctx.moveTo(gx + dir * GOAL.depth, cy - GOAL.mouth / 2);
      ctx.lineTo(gx + dir * GOAL.depth, cy + GOAL.mouth / 2);
      ctx.stroke();
    }
  }

  function drawStaminaArc(p) {
    const frac = p.stamina / 100;
    const color = frac > 0.5 ? '#4ade80' : frac > 0.25 ? '#facc15' : '#ef4444';
    ctx.strokeStyle = color;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(p.x, p.y, PLAYER_R + 7, -Math.PI / 2, -Math.PI / 2 + frac * Math.PI * 2);
    ctx.stroke();
  }

  function drawPlayer(game, p, t, controlled) {
    const team = TEAMS[p.team];
    const kit = p.role === 'GK' ? team.gkKit : team.kit;
    // Shadow.
    ctx.fillStyle = PALETTE.shadow;
    ctx.beginPath();
    ctx.ellipse(p.x + 2, p.y + 12, 13, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    // Pressing pulse.
    if (p.pressing) {
      const pulse = 20 + Math.sin(t * 10) * 4;
      ctx.strokeStyle = 'rgba(239,68,68,0.75)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, pulse, 0, Math.PI * 2);
      ctx.stroke();
    }
    // Body.
    ctx.fillStyle = kit;
    ctx.beginPath();
    ctx.arc(p.x, p.y, PLAYER_R, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = team.trim;
    ctx.lineWidth = 2;
    ctx.stroke();
    // Facing tick.
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(p.x + Math.cos(p.face) * (PLAYER_R + 4), p.y + Math.sin(p.face) * (PLAYER_R + 4));
    ctx.stroke();
    // Number.
    ctx.fillStyle = team.number;
    ctx.font = `bold 12px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(p.num), p.x, p.y + 0.5);
    // Controlled ring and stamina.
    if (p === controlled) {
      const pulse = 21 + Math.sin(t * 6) * 2;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(p.x, p.y, pulse, 0, Math.PI * 2);
      ctx.stroke();
      drawStaminaArc(p);
    } else if (p.stamina < 40 && p.role !== 'GK') {
      const w = 26;
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillRect(p.x - w / 2, p.y - PLAYER_R - 10, w, 4);
      ctx.fillStyle = p.stamina > 25 ? '#facc15' : '#ef4444';
      ctx.fillRect(p.x - w / 2, p.y - PLAYER_R - 10, w * (p.stamina / 100), 4);
    }
  }

  function drawBall(game) {
    const ball = game.ball;
    const z = ball.z;
    // Shadow on the ground shrinks as the ball rises.
    const shadowScale = clamp(1 - z * 0.006, 0.45, 1);
    ctx.fillStyle = PALETTE.shadow;
    ctx.beginPath();
    ctx.ellipse(ball.x, ball.y + 6, 11 * shadowScale, 4.5 * shadowScale, 0, 0, Math.PI * 2);
    ctx.fill();
    // Trail for fast balls.
    const speed = Math.hypot(ball.vx, ball.vy);
    if (speed > 260 && ball.trail.length > 2) {
      for (let i = 1; i < ball.trail.length; i += 1) {
        const a = ball.trail[i - 1];
        const b = ball.trail[i];
        ctx.strokeStyle = `rgba(245,158,11,${0.05 + (i / ball.trail.length) * 0.3})`;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y - a.z);
        ctx.lineTo(b.x, b.y - b.z);
        ctx.stroke();
      }
    }
    // The ball itself, lifted by z and growing with height.
    const r = BALL_R * (1 + z * 0.009);
    const bx = ball.x;
    const by = ball.y - z;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(bx, by, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 1;
    ctx.stroke();
    // Rotating pentagon pattern so speed and height read at a glance.
    ctx.save();
    ctx.translate(bx, by);
    ctx.rotate(ball.spin);
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    for (let i = 0; i < 5; i += 1) {
      const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
      const px = Math.cos(a) * r * 0.45;
      const py = Math.sin(a) * r * 0.45;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawParticles(game) {
    for (const pt of game.particles) {
      const alpha = clamp(pt.life / pt.maxLife, 0, 1);
      if (pt.kind === 'flash') {
        ctx.fillStyle = `rgba(255,255,255,${alpha * 0.9})`;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.size * alpha, 0, Math.PI * 2);
        ctx.fill();
      } else if (pt.kind === 'spark') {
        ctx.fillStyle = pt.color;
        ctx.globalAlpha = alpha;
        ctx.fillRect(pt.x - pt.size / 2, pt.y - pt.size / 2, pt.size, pt.size);
        ctx.globalAlpha = 1;
      } else {
        ctx.save();
        ctx.translate(pt.x, pt.y);
        ctx.rotate(pt.life * 6);
        ctx.fillStyle = pt.color;
        ctx.globalAlpha = alpha;
        ctx.fillRect(-pt.size / 2, -pt.size / 4, pt.size, pt.size / 2);
        ctx.restore();
        ctx.globalAlpha = 1;
      }
    }
  }

  function drawScoreboard(game, screen) {
    const status = game.phase === 'goal'
      ? 'GOAL!'
      : game.goldenGoal
        ? 'GOLDEN GOAL'
        : game.phase === 'fulltime'
          ? 'FULL TIME'
          : 'LIVE';
    const statusColor = game.phase === 'goal' || game.goldenGoal ? '#f2c94c' : game.phase === 'fulltime' ? '#9aa5b5' : '#4ade80';
    ctx.save();
    ctx.fillStyle = 'rgba(16,21,31,0.92)';
    roundRect(ctx, 16, 12, 348, 58, 8);
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    // Team chips.
    for (let t = 0; t < 2; t += 1) {
      const x = 28 + t * 132;
      ctx.fillStyle = TEAMS[t].kit;
      roundRect(ctx, x, 24, 30, 30, 4);
      ctx.fill();
      ctx.fillStyle = TEAMS[t].number;
      ctx.font = `bold 11px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(TEAMS[t].short, x + 15, 39.5);
      ctx.fillStyle = PALETTE.text;
      ctx.font = `bold 26px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText(String(game.score[t]), x + 52, 40);
    }
    // Clock.
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 24px ${FONT}`;
    ctx.textAlign = 'right';
    ctx.fillText(fmtClock(game.clock, game.goldenGoal), 348, 40);
    // Status label.
    ctx.fillStyle = statusColor;
    ctx.font = `bold 11px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText(status, 288, 60);
    ctx.restore();
  }

  function drawAim(game, chargePower, charging) {
    const ball = game.ball;
    const controlled = game.controlled;
    if (!controlled || ball.owner !== controlled || game.phase !== 'playing') return;
    const mx = game.aimX ?? controlled.x + Math.cos(controlled.face) * 100;
    const my = game.aimY ?? controlled.y + Math.sin(controlled.face) * 100;
    const dx = mx - ball.x;
    const dy = my - ball.y;
    const d = Math.hypot(dx, dy) || 1;
    const len = Math.min(d, 150);
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.65)';
    ctx.lineWidth = 2;
    ctx.setLineDash([7, 7]);
    ctx.beginPath();
    ctx.moveTo(ball.x + (dx / d) * 18, ball.y + (dy / d) * 18);
    ctx.lineTo(ball.x + (dx / d) * (18 + len), ball.y + (dy / d) * (18 + len));
    ctx.stroke();
    ctx.setLineDash([]);
    // Charge arc beside the carrier.
    if (charging && chargePower > 0) {
      const color = chargePower < 0.5 ? '#4ade80' : chargePower < 0.8 ? '#facc15' : '#ef4444';
      ctx.strokeStyle = color;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(controlled.x, controlled.y, PLAYER_R + 14, -Math.PI / 2, -Math.PI / 2 + chargePower * Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawBanner(text, sub, color, scale) {
    ctx.save();
    ctx.translate(FIELD.width / 2, FIELD.height / 2 - 40);
    ctx.scale(scale, scale);
    ctx.font = `bold 84px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 10;
    ctx.strokeStyle = 'rgba(0,0,0,0.6)';
    ctx.strokeText(text, 0, 0);
    ctx.fillStyle = color;
    ctx.fillText(text, 0, 0);
    if (sub) {
      ctx.font = `bold 26px ${FONT}`;
      ctx.fillStyle = PALETTE.text;
      ctx.strokeText(sub, 0, 64);
      ctx.fillText(sub, 0, 64);
    }
    ctx.restore();
  }

  function drawStar(cx, cy, r, color) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.fillStyle = color;
    ctx.beginPath();
    for (let i = 0; i < 10; i += 1) {
      const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
      const rr = i % 2 === 0 ? r : r * 0.45;
      const px = Math.cos(a) * rr;
      const py = Math.sin(a) * rr;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawTitle(game, best) {
    ctx.fillStyle = 'rgba(6,9,14,0.72)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.gold;
    ctx.font = `bold 76px ${FONT}`;
    ctx.fillText('FLOODLIGHT FC', FIELD.width / 2, 240);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `28px ${FONT}`;
    ctx.fillText('Night football under the lights  ·  5 v 5  ·  2:00 a side', FIELD.width / 2, 292);
    ctx.fillStyle = '#f59e0b';
    ctx.font = `bold 22px ${FONT}`;
    ctx.fillText('SOLARIS UNITED', FIELD.width / 2 - 150, 348);
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('vs', FIELD.width / 2, 348);
    ctx.fillStyle = '#2563eb';
    ctx.fillText('COBALT ATHLETIC', FIELD.width / 2 + 150, 348);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `20px ${FONT}`;
    ctx.fillText('WASD / arrows — move      Mouse — aim      Space / right-click — pass', FIELD.width / 2, 420);
    ctx.fillText('Hold left mouse — charge a shot      Left click with no ball — tackle      Shift — sprint / press', FIELD.width / 2, 452);
    const blink = Math.sin(performance.now() / 350) > 0 ? 1 : 0.25;
    ctx.globalAlpha = blink;
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold 26px ${FONT}`;
    ctx.fillText('Press SPACE or click to kick off', FIELD.width / 2, 516);
    ctx.globalAlpha = 1;
    if (best > 0) {
      ctx.fillStyle = PALETTE.muted;
      ctx.font = `18px ${FONT}`;
      ctx.fillText(`Best result: ${best}`, FIELD.width / 2, 556);
    }
  }

  function drawFullTime(game) {
    ctx.fillStyle = 'rgba(6,9,14,0.78)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    const winner = game.winner >= 0 ? TEAMS[game.winner] : null;
    ctx.textAlign = 'center';
    if (winner) drawStar(FIELD.width / 2, 168, 34, PALETTE.gold);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 56px ${FONT}`;
    ctx.fillText('FULL TIME', FIELD.width / 2, 250);
    ctx.font = `bold 34px ${FONT}`;
    ctx.fillStyle = winner ? winner.kit : PALETTE.text;
    ctx.fillText(
      winner ? `${winner.name} WIN ${game.score[0]} – ${game.score[1]}` : `DRAW ${game.score[0]} – ${game.score[1]}`,
      FIELD.width / 2,
      306,
    );
    const s = game.stats;
    const possTotal = Math.max(1, s.possession[0] + s.possession[1]);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `20px ${FONT}`;
    ctx.fillText(
      `Shots  ${s.shots[0]} – ${s.shots[1]}      Passes  ${s.passes[0]} – ${s.passes[1]}      Tackles  ${s.tackles[0]} – ${s.tackles[1]}`,
      FIELD.width / 2,
      362,
    );
    ctx.fillText(
      `Possession  ${Math.round((s.possession[0] / possTotal) * 100)}% – ${Math.round((s.possession[1] / possTotal) * 100)}%`,
      FIELD.width / 2,
      394,
    );
    const blink = Math.sin(performance.now() / 350) > 0 ? 1 : 0.25;
    ctx.globalAlpha = blink;
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold 24px ${FONT}`;
    ctx.fillText('Press R for a rematch', FIELD.width / 2, 452);
    ctx.globalAlpha = 1;
  }

  function drawHints() {
    ctx.fillStyle = 'rgba(238,241,245,0.55)';
    ctx.font = `13px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('WASD move  ·  mouse aim  ·  Space pass  ·  hold left mouse to shoot  ·  Shift sprint / press  ·  P pause', FIELD.width / 2, FIELD.height - 12);
  }

  return {
    draw(game, screen, best, chargePower = 0, charging = false) {
      const t = performance.now() / 1000;
      ctx.save();
      if (game.shake > 0) {
        ctx.translate((Math.random() - 0.5) * game.shake, (Math.random() - 0.5) * game.shake);
      }
      // Backdrop and stands.
      ctx.fillStyle = PALETTE.backdrop;
      ctx.fillRect(-20, -20, FIELD.width + 40, FIELD.height + 40);
      ctx.fillStyle = PALETTE.stand;
      ctx.fillRect(0, 0, FIELD.width, FIELD.height);
      drawCrowd(game, t);
      drawPitch();
      drawGoals(game, t);
      for (const p of game.players) drawPlayer(game, p, t, game.controlled);
      drawBall(game);
      drawParticles(game);
      drawScoreboard(game, screen);
      if (screen === SCREEN_PLAY || screen === SCREEN_GOAL || screen === SCREEN_KICKOFF) {
        drawAim(game, chargePower, charging);
      }
      ctx.restore();

      if (screen === SCREEN_TITLE) drawTitle(game, best);
      else if (screen === SCREEN_KICKOFF) {
        const left = Math.max(0, 1.2 - game.phaseT);
        drawBanner('KICK-OFF!', left > 0.6 ? 'Solaris United to start' : 'Play!', '#ffffff', 1);
      } else if (screen === SCREEN_GOAL) {
        const pop = 1 + Math.sin(Math.min(1, game.phaseT * 4) * Math.PI) * 0.12;
        const scorer = TEAMS[game.lastScorer];
        drawBanner('GOAL!', `${scorer.name}  ${game.score[0]} – ${game.score[1]}`, scorer.kit, pop);
      } else if (screen === SCREEN_OVER) drawFullTime(game);
      else if (screen === SCREEN_PAUSED) {
        ctx.fillStyle = 'rgba(6,9,14,0.6)';
        ctx.fillRect(0, 0, FIELD.width, FIELD.height);
        ctx.fillStyle = PALETTE.text;
        ctx.font = `bold 52px ${FONT}`;
        ctx.textAlign = 'center';
        ctx.fillText('PAUSED', FIELD.width / 2, FIELD.height / 2);
      }
      if (screen === SCREEN_PLAY) drawHints();
    },
  };
}
