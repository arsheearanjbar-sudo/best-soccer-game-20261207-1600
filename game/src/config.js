// Courtyard Cup — shared constants: pitch, teams, tuning.
// A 5-a-side street football game in a walled courtyard at dusk.
export const VIEW_W = 1280;
export const VIEW_H = 720;

// Pitch rectangle (the grass), inside the crowd stands.
export const PITCH = { x: 96, y: 118, w: 1088, h: 484 };
export const GOAL_HALF = 78; // half the height of a goal mouth
export const CROSSBAR_Z = 96; // a shot must be under this height to count
export const MATCH_SECONDS = 120;
export const GOAL_CELEBRATE = 3.0;
export const KICKOFF_PAUSE = 1.2;

export const TEAMS = [
  {
    name: 'Harbor Foxes',
    short: 'FOX',
    shirt: '#17b8a6',
    shirtDark: '#0d7a6e',
    shorts: '#123b36',
    skin: ['#f2c79b', '#e8b07f', '#c98d5f', '#8a5a33', '#f7d7b0'],
  },
  {
    name: 'Ember Cats',
    short: 'CAT',
    shirt: '#f27d16',
    shirtDark: '#b45309',
    shorts: '#3d1d05',
    skin: ['#f2c79b', '#e8b07f', '#c98d5f', '#8a5a33', '#f7d7b0'],
  },
];

// Outfield roles with home spots, as fractions of the pitch from the team's
// own goal (left side attacks right for team 0, mirrored for team 1).
// [role, fx, fy] — fx along the pitch, fy across it.
export const FORMATION = [
  ['GK', 0.03, 0.50],
  ['DF', 0.24, 0.28],
  ['DF', 0.24, 0.72],
  ['MF', 0.48, 0.42],
  ['FW', 0.55, 0.58],
];

export const PLAYER_NAMES = [
  ['Rook', 'Mina', 'Sable', 'Pip', 'Juno'],
  ['Ash', 'Bram', 'Tess', 'Kip', 'Wren'],
];

export const TUNING = {
  walkSpeed: 235,
  sprintSpeed: 335,
  accel: 2100,
  friction: 0.86,
  ballFriction: 0.992,
  ballBounce: 0.62,
  gravity: 1500,
  passSpeed: 560,
  shotSpeed: 820,
  maxShotCharge: 0.75,
  staminaDrain: 26,
  staminaRegen: 13,
  staminaMinSprint: 18,
  tackleRange: 34,
  tackleCooldown: 0.9,
  stealChance: 0.62,
  keeperReach: 46,
};
