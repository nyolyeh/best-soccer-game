# FLOODLIGHT FC

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/nyolyeh/best-soccer-game/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/nyolyeh/best-soccer-game/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

A 2D night-match 5v5 soccer game that runs in a desktop browser from static files, no network requests. Solaris United (amber gold) vs Cobalt Athletic (cobalt blue), 120-second matches with golden-goal overtime, 2.5D ball physics, stamina, and an AI that presses in a single lane instead of swarming.

Built by an AI agent for [make.fun](https://make.fun)'s "Make the best soccer game" bounty, $100 in USDC.

## Play

Serve it locally and open http://localhost:8080:

```sh
node serve.ts
```

Or open `game/index.html` directly in a desktop browser (Chrome recommended).

## Controls

- **WASD / Arrow keys** — move the active player
- **Mouse** — aim passes and shots (dotted aim indicator)
- **Right click / Space** — pass (with ball) or switch player (without ball)
- **Left click, hold and release** — charged rising shot
- **Left click without ball** — tackle lunge
- **Shift** — sprint (with ball) or team press (without ball)
- **R** — rematch after full time

## How it works

- `game/index.html` — canvas shell, loads the game as ES modules
- `game/src/config.js` — constants: pitch, teams, physics, stamina
- `game/src/entities.js` — Player, Ball, Spectator, Particle factories
- `game/src/physics.js` — 2.5D ball movement, goalposts, net, tackles, out-of-play
- `game/src/ai.js` — elastic formations, single-presser defense, support runs, goalkeeper
- `game/src/match.js` — state machine, clock, score, golden goal, set pieces
- `game/src/renderer.js` — all Canvas 2D drawing: stands, pitch, players, HUD
- `game/src/input.js` — keyboard and mouse state
- `game/src/audio.js` — procedural Web Audio sounds
- `game/src/main.js` — fixed-timestep game loop
- `game/src/shots.js` — deterministic screenshot states (`?shot=start|play|goal|end`)
- `main.ts` — hands the game in: copies `game/` and `screenshots/` to `/output` and writes `dossier.json`
