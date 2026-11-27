// Every tuning number and colour in one place. The playfield is a fixed 1280x720 logical
// area; the renderer scales it to the window, so no rule below depends on screen size.
// Distances are metres; the world scrolls at PX_PER_M pixels per metre.

export const FIELD = { width: 1280, height: 720, groundY: 620 };

export const PX_PER_M = 40;

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** How far the turkey must run to reach the river and freedom. */
export const ESCAPE_DISTANCE = 1300;

export const TURKEY = {
  x: 280,
  width: 56,
  standHeight: 64,
  slideHeight: 36,
  jumpVelocity: 1150,
  gravity: 2500,
  slideTime: 0.55,
  invulnerable: 1.5,
  stumbleTime: 0.8,
};

export const CONFIG = {
  speed: {
    /** Metres per second at a steady run — just slower than the farmer, so the */
    /** turkey must sprint in bursts to stay ahead. */
    base: 7.8,
    sprintBonus: 3.6,
    stumble: 3.8,
    mud: 5.0,
    featherBonus: 1.5,
  },
  stamina: { max: 100, drain: 30, refill: 14, engage: 15 },
  farmer: { baseSpeed: 8.3, perPhase: 0.25, dogBonus: 2.5, startGap: 25, maxGap: 45 },
  lives: 3,
  combo: { window: 2.5, max: 5 },
  featherTime: 3,
  nearMissGap: 60,
  nearMissPoints: 25,
  escapeBonusPerLife: 500,
};

/** The four legs of the escape. Each phase raises speed, spawn rate and farmer pace. */
export const PHASES = [
  { name: 'Barnyard', distance: 0, speedBonus: 0, spawnInterval: 1.35, sky: 0 },
  { name: 'Cornfield', distance: 300, speedBonus: 0.4, spawnInterval: 1.25, sky: 1 },
  { name: 'Forest', distance: 650, speedBonus: 0.8, spawnInterval: 1.15, sky: 2 },
  { name: 'Riverbank', distance: 1000, speedBonus: 1.2, spawnInterval: 1.05, sky: 3 },
];

export const PALETTE = {
  backdrop: '#1c1410',
  skyTop: ['#f7b267', '#f4845f', '#e76f51', '#5b8c5a'],
  skyBottom: ['#f4845f', '#e76f51', '#c1443c', '#2a6f97'],
  sun: '#ffd97a',
  cloud: 'rgba(255, 244, 214, 0.85)',
  hillFar: ['#b5651d', '#a85b18', '#6a994e', '#386641'],
  hillNear: ['#8a5a2b', '#7d4f22', '#4c956c', '#2d6a4f'],
  ground: '#7a4a21',
  grass: ['#c9a227', '#d9a441', '#6a994e', '#386641'],
  dirt: '#5e3a1a',
  turkeyBody: '#8a5a2b',
  turkeyDark: '#5e3a1a',
  turkeyTail: ['#a0522d', '#d2691e', '#e8a33c', '#c1443c'],
  turkeyHead: '#4a6fa5',
  turkeyWattle: '#e5534b',
  turkeyBeak: '#f2c94c',
  turkeyLeg: '#e07b39',
  farmerHat: '#f2c94c',
  farmerShirt: '#c1443c',
  farmerOveralls: '#3a5a8c',
  farmerSkin: '#e8b98a',
  dog: '#6b4a2f',
  hay: '#e8b93c',
  hayDark: '#c9a227',
  fence: '#8a5a2b',
  oven: '#2b2b2e',
  ovenGlow: '#ff7b24',
  flame: ['#ffd97a', '#ff9f1c', '#e85d04'],
  knife: '#d7dce3',
  knifeHandle: '#5e3a1a',
  mud: '#4a2f16',
  corn: '#f2c94c',
  goldenCorn: '#ffd700',
  feather: '#f5f0e6',
  pie: '#d2691e',
  panel: 'rgba(28, 20, 16, 0.92)',
  panelEdge: '#e8a33c',
  text: '#fdf6e3',
  muted: '#d8c9a3',
  danger: '#ff5d3b',
  stamina: '#7bc96f',
  staminaEmpty: '#5a4632',
  heart: '#e5534b',
  heartEmpty: 'rgba(253, 246, 227, 0.25)',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'turkey-run.best';
