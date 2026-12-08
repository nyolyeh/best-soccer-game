// Every tuning number and colour in one place. The playfield is a fixed 1280x720 logical area;
// the renderer scales it to the window, so no rule below depends on the screen size.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** A match lasts two minutes of playing time; a draw goes to golden goal. */
export const MATCH_SECONDS = 120;

/** Stands frame the pitch: 110px on the sides, 80px top and bottom. */
export const STAND = { side: 110, top: 80 };

/** The pitch rectangle in the middle of the stands. */
export const PITCH = { x: 110, y: 80, width: 1060, height: 560 };

/** Goals sit inside the pitch ends: 116px mouth, 18px deep net. */
export const GOAL = { mouth: 116, depth: 18, crossbar: 46, crossbarBand: 8 };

export const BALL_R = 9;
export const PLAYER_R = 15;

/** Solaris United (amber, player) vs Cobalt Athletic (blue, AI). */
export const TEAMS = [
  { name: 'SOLARIS UNITED', short: 'SOL', kit: '#f59e0b', trim: '#0f2a4a', shorts: '#0f2a4a', gkKit: '#84cc16', number: '#1a1206' },
  { name: 'COBALT ATHLETIC', short: 'COB', kit: '#2563eb', trim: '#ffffff', shorts: '#f4f7fb', gkKit: '#f43f5e', number: '#081226' },
];

/** 2-1-1 diamond + goalkeeper. Home spots are pitch-relative (0..1 across the pitch). */
export const FORMATION = [
  { role: 'GK', x: 0.03, y: 0.5 },
  { role: 'DF', x: 0.2, y: 0.26 },
  { role: 'DF', x: 0.2, y: 0.74 },
  { role: 'MF', x: 0.4, y: 0.5 },
  { role: 'FW', x: 0.58, y: 0.5 },
];

export const PLAYER = {
  speed: 250,
  sprint: 375,
  accel: 2600,
  carrierFactor: 0.88,
  tiredFactor: 0.7,
  staminaDrain: 28,
  staminaRegenJog: 8,
  staminaRegenIdle: 24,
  tackleCost: 12,
  tackleCooldown: 0.45,
  tackleRange: 30,
  tackleLunge: 0.18,
  tackleSpeed: 520,
  kickRange: 30,
  passSpeed: 520,
  passMagnetDeg: 14,
  shotSpeedMin: 560,
  shotSpeedMax: 780,
  shotVzMin: 160,
  shotVzMax: 340,
  chargeMin: 0.1,
  chargeMax: 0.65,
  catchCooldown: 0.3,
  tiredThreshold: 25,
  tiredShotFactor: 0.8,
};

export const BALL = {
  groundFriction: 0.9,
  airFriction: 0.15,
  stopSpeed: 14,
  maxSpeed: 950,
  gravity: 680,
};

export const CROWD_COUNT = 220;

export const PALETTE = {
  backdrop: '#0a0e14',
  stand: '#141a26',
  standEdge: '#232c3d',
  pitchA: '#2f9e44',
  pitchB: '#2a8a3c',
  line: '#f4f7f2',
  panel: '#10151f',
  panelEdge: '#2a3345',
  text: '#eef1f5',
  muted: '#9aa5b5',
  gold: '#f2c94c',
  shadow: 'rgba(0,0,0,0.35)',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
