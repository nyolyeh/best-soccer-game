// Boot and the one loop: input is read every frame, the match advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The match moves between title, kick-off, play, goal and full time.
//
// ?seed=N fixes the random pattern. ?shot=start|play|goal|end (with &seed=N) stages that
// scene instead of running the loop, paints it twice and sets window.__shotReady.

import { STEP } from './config.js';
import { createRandom } from './random.js';
import { PHASE_FULL_TIME, PHASE_GOAL, PHASE_KICKOFF, PHASE_PLAYING, PHASE_TITLE, createMatch, startMatch, stepMatch } from './match.js';
import { ACTION_CONFIRM, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { SCREEN_GOAL, SCREEN_KICKOFF, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, createRenderer } from './renderer.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped. */
const MAX_FRAME = 0.25;

const BEST_KEY = 'floodlight-fc.best-goals';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const game = createMatch(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function phaseToScreen(phase, paused) {
  if (paused) return SCREEN_PAUSED;
  switch (phase) {
    case PHASE_TITLE:
      return SCREEN_TITLE;
    case PHASE_KICKOFF:
      return SCREEN_KICKOFF;
    case PHASE_GOAL:
      return SCREEN_GOAL;
    case PHASE_FULL_TIME:
      return SCREEN_OVER;
    default:
      return SCREEN_PLAY;
  }
}

function playEvent(event) {
  switch (event) {
    case 'pass':
      audio.pass();
      break;
    case 'shoot':
      audio.shoot();
      break;
    case 'tackle':
      audio.tackle();
      break;
    case 'save':
      audio.save();
      break;
    case 'goal':
      audio.goal();
      break;
    case 'crossbar':
      audio.crossbar();
      break;
    case 'whistle':
      audio.whistle(false);
      break;
    case 'whistle-long':
      audio.whistle(true);
      break;
    case 'golden-goal':
      audio.whistle(false);
      break;
    default:
      break;
  }
}

function runShot(name) {
  const scene = stageShot(name, game);
  let painted = 0;
  function paint() {
    renderer.draw(game, scene.screen, 0);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let paused = false;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  function announce(message) {
    status.textContent = message;
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_CONFIRM) {
      audio.unlock();
      if (game.phase === PHASE_TITLE) {
        startMatch(game);
        audio.click();
        announce('Kick-off! Solaris United to start.');
      } else if (game.phase === PHASE_FULL_TIME) {
        startMatch(game);
        audio.click();
        announce('Rematch. Kick-off!');
      }
    }
    if (actions & ACTION_RESTART && game.phase !== PHASE_TITLE) {
      startMatch(game);
      audio.click();
      announce('Rematch. Kick-off!');
    }
    if (actions & ACTION_PAUSE && game.phase === PHASE_PLAYING) {
      paused = !paused;
      announce(paused ? 'Paused.' : 'Playing.');
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    const ctrl = input.takeControl();
    ctrl.shootPower = input.chargePower();
    let first = true;
    while (accumulator >= STEP) {
      // Edges (pass, shoot, tackle, switch) fire once, on the first sub-step.
      const stepCtrl = first ? ctrl : { ...ctrl, pass: false, shootReleased: false, tackle: false, switchMode: null };
      first = false;
      if (!paused && game.phase !== PHASE_TITLE && game.phase !== PHASE_FULL_TIME) {
        const events = stepMatch(game, STEP, stepCtrl);
        for (const event of events) playEvent(event);
      } else if (game.phase === PHASE_TITLE) {
        stepMatch(game, STEP, stepCtrl);
      }
      accumulator -= STEP;
    }
    if (game.phase === PHASE_FULL_TIME && game.score[0] > best) {
      best = game.score[0];
      saveBest(best);
    }
    renderer.draw(game, phaseToScreen(game.phase, paused), best, input.chargePower(), input.charging());
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && game.phase === PHASE_PLAYING) {
      paused = true;
      announce('Paused.');
    }
  });

  announce('Floodlight FC. Press Space or click to kick off.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
