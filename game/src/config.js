/**
 * Match configuration, pitch geometry, team identities, and physics tuning.
 * All names, colors, and constants are original to Pitchcraft Soccer.
 */

export const CANVAS_WIDTH = 1280;
export const CANVAS_HEIGHT = 720;

export const PITCH = {
  x: 110,
  y: 94,
  width: 1060,
  height: 556,
  get right() { return this.x + this.width; },
  get bottom() { return this.y + this.height; },
  get centerX() { return this.x + this.width / 2; },
  get centerY() { return this.y + this.height / 2; },
  goalWidth: 136,
  goalDepth: 34,
  goalHeight: 42,
  penaltyBoxWidth: 164,
  penaltyBoxHeight: 300,
  sixYardWidth: 58,
  sixYardHeight: 184,
  centerCircleRadius: 72,
  penaltySpotOffset: 116,
  cornerRadius: 16,
};

export const MATCH_DURATION_SECONDS = 90; // 90 real seconds = 90:00 match clock
export const GOAL_CELEBRATION_SECONDS = 2.6;

export const PHYSICS = {
  gravity: 680,
  ballRadius: 8.5,
  playerRadius: 14,
  turfDrag: 0.985,
  airDrag: 0.996,
  bounceRestitution: 0.62,
  dribbleDistance: 19,
  passMinSpeed: 360,
  passMaxSpeed: 610,
  shotMinSpeed: 400,
  shotMaxSpeed: 660,
  shotMaxLoft: 250,
  tackleReach: 28,
  tackleSpeedBoost: 1.45,
  tackleCooldown: 0.75,
};

export const PLAYER_STATS = {
  baseSpeed: 185,
  sprintMultiplier: 1.38,
  dribbleSpeedFactor: 0.91,
  staminaDrainPerSec: 34,
  staminaRegenPerSec: 22,
  staminaMinToSprint: 12,
};

export const TEAMS = {
  home: {
    id: 'home',
    name: 'SUNDIAL FC',
    shortName: 'SUN',
    primary: '#d9383a',
    secondary: '#f6c445',
    shorts: '#ffffff',
    gkPrimary: '#19a974',
    gkSecondary: '#d9f99d',
    attackDir: 1,
    roster: [
      { num: 1, role: 'GK', name: 'Varela', homeX: 0.035, homeY: 0.5 },
      { num: 4, role: 'DEF', name: 'Okafor', homeX: 0.22, homeY: 0.5 },
      { num: 8, role: 'MID', name: 'Lindqvist', homeX: 0.36, homeY: 0.26 },
      { num: 10, role: 'MID', name: 'Solano', homeX: 0.38, homeY: 0.74 },
      { num: 9, role: 'FWD', name: 'Kowalski', homeX: 0.47, homeY: 0.5 },
    ],
  },
  away: {
    id: 'away',
    name: 'IRONVALE UTD',
    shortName: 'IRN',
    primary: '#2563eb',
    secondary: '#e0f2fe',
    shorts: '#0f172a',
    gkPrimary: '#f59e0b',
    gkSecondary: '#fef3c7',
    attackDir: -1,
    roster: [
      { num: 1, role: 'GK', name: 'Bauer', homeX: 0.965, homeY: 0.5 },
      { num: 5, role: 'DEF', name: 'Takahashi', homeX: 0.78, homeY: 0.5 },
      { num: 6, role: 'MID', name: 'Mensah', homeX: 0.64, homeY: 0.26 },
      { num: 7, role: 'MID', name: 'Rousseau', homeX: 0.62, homeY: 0.74 },
      { num: 11, role: 'FWD', name: 'Keller', homeX: 0.53, homeY: 0.5 },
    ],
  },
};
