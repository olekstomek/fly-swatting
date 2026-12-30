// Every gameplay knob in one place.
// Lengths are in design units (a screen of about 1200x800);
// World multiplies them by a scale fitted to the window.

export const SIZES = {
  S: { r: 17, weight: 0.4 },
  M: { r: 23, weight: 0.38 },
  L: { r: 31, weight: 0.22 },
  XL: { r: 64 }, // the queen only
};

// Points per bug by size. Negative = do not swat this one. Special bugs come in one size only.
export const POINTS = {
  fly: { S: 10, M: 20, L: 30 },
  gold: { S: 100 },
  clock: { M: 20 },
  horsefly: { L: 80 },
  queen: { XL: 500 },
  ladybug: { S: -15, M: -30, L: -45 },
  wasp: { S: -20, M: -40, L: -60 },
  bee: { S: -25, M: -50, L: -75 },
};

// Special bugs drop in one at a time, on top of the regular ones.
export const SPECIAL_EVERY = [7, 12]; // seconds between visits, drawn at random
export const STAY = { gold: 7, clock: 8 }; // seconds before they leave for good; the others stay until swatted
export const HITS_NEEDED = { horsefly: 2 };
export const CLOCK_SECONDS = 5; // extra time for swatting a clock fly

// Parcels with an upgrade: swat one to use it at once. The values say how many seconds the upgrade works.
export const UPGRADES = { honey: 6, electric: 8, spray: 7 };
export const PARCEL_EVERY = [11, 16]; // seconds between parcels, drawn at random
export const PARCEL_STAY = 6; // seconds before a parcel disappears
export const HONEY = { r: 115, pull: 0.4 }; // size of the puddle and the share of flies that go for it
export const ELECTRIC_SCALE = 1.3; // the electric swatter is bigger and also catches flying bugs with its edges
export const SPRAY_TEMPO = 0.45; // how fast bugs move in the mist

// The boss round. The queen needs more strikes in longer rounds.
export const queenHits = (seconds) => Math.max(6, Math.round(seconds / 5));
export const QUEEN_CALLS = { every: 2, flies: 3, limit: 20 }; // every second hit she calls flies, up to this many on screen
// Safe places of the queen: size, how keenly she heads for one, seconds before she has to leave it and before she may return.
export const HIDEOUT = { r: 130, pull: 0.5, stay: 3, rest: 4 };
export const SHIELD_SECONDS = 1.2; // how long the shield stays up after it took a strike
export const QUEEN_TIME_POINTS = 10; // for every second left after she falls

export const MAX_MULTIPLIER = 5;
// this many multi-hits in a row...
export const COMBO_LENGTH = 3;
// ...earn extra seconds. The bonus shrinks with every combo in the round and stays at the last value,
// because a constant one let a good player keep a 60 s round going for over 6 minutes.
export const COMBO_BONUS_SECONDS = [15, 10, 5, 3];
// this many strikes in a row without hitting a fly...
export const MISS_LIMIT = 3;
export const TIME_PENALTY_SECONDS = 5; // ...cost this many seconds, and so does idling (idleLimit below)
export const IDLE_WARNING = 3; // the last seconds before the idle penalty are counted down on screen
// Round length in seconds, chosen by the player.
export const DURATION = { min: 30, max: 120, step: 15, default: 60 };
export const DAILY_SECONDS = 60; // the daily challenge has one length, so that its scores can be compared
export const COMBO_TEMPO = 1.12; // bugs speed up after each combo in the round
export const STRIKE_COOLDOWN = 0.2;
export const COUNTDOWN_STEP = 0.4; // seconds per number in the 3, 2, 1 before a round

// gather: 0..1, how keenly bugs cluster around food and each other (higher = easier multi-hits)
// startle: scare radius of a strike, nerves: how readily flies flee a hovering swatter
// specials: special bugs that may visit the round; each round introduces at most one new kind
// introduces: that new kind; its rule is shown before the round, unless a daily challenge keeps the bug away
// Daily challenges may also set flySize, specialEvery and tempo (see modes.js).
// upgrades: what parcels may bring in the round
// hideouts: places on screen where strikes do not hurt the queen
// shieldChance: how often she takes a strike on her shield; the first strike after that always gets through
// idleLimit: seconds without a strike before the time penalty. In simulated rounds the longest wait for two flies
// under one swatter was 3.4 s in the first round and 1.5 s in the others, so no limit here forces a bad strike.
// It is looser in the first round and in the dark.
export const ROUNDS = [
  {
    id: 1,
    scene: 'kitchen',
    color: '#c8321d',
    cast: ['fly', 'gold'],
    count: { fly: 9 }, specials: ['gold'], introduces: 'gold', upgrades: [],
    swatter: { w: 158, h: 182, color: '#1f6b8f' },
    walk: 48, air: 230, flyChance: 0.28,
    gather: 0.3, startle: 0, nerves: 0, dark: false, idleLimit: 10,
  },
  {
    id: 2,
    scene: 'desktop',
    color: '#19696b',
    cast: ['fly', 'clock'],
    count: { fly: 13 }, specials: ['gold', 'clock'], introduces: 'clock', upgrades: ['spray'],
    swatter: { w: 150, h: 172, color: '#d2451e' },
    walk: 56, air: 260, flyChance: 0.32,
    gather: 0.5, startle: 250, nerves: 0, dark: false, idleLimit: 8,
  },
  {
    id: 3,
    scene: 'garden',
    color: '#3d6b26',
    cast: ['wasp', 'bee', 'ladybug'],
    count: { fly: 12, wasp: 2, bee: 1, ladybug: 2 }, specials: ['gold', 'clock'], upgrades: ['spray', 'electric'],
    swatter: { w: 144, h: 166, color: '#c8321d' },
    walk: 60, air: 270, flyChance: 0.32,
    gather: 0.6, startle: 240, nerves: 0, dark: false, idleLimit: 8,
  },
  {
    id: 4,
    scene: 'servers',
    color: '#8a5a00',
    cast: ['fly', 'horsefly', 'wasp'],
    count: { fly: 13, wasp: 3, bee: 1, ladybug: 2 }, specials: ['gold', 'clock', 'horsefly'], introduces: 'horsefly',
    upgrades: ['honey', 'electric', 'spray'],
    swatter: { w: 138, h: 158, color: '#7a2f86' },
    walk: 74, air: 310, flyChance: 0.36,
    gather: 0.6, startle: 250, nerves: 0.5, dark: false, idleLimit: 6,
  },
  {
    id: 5,
    scene: 'night',
    color: '#3a3277',
    cast: ['fly', 'bee', 'fly'],
    count: { fly: 14, wasp: 2, bee: 2, ladybug: 2 }, specials: ['gold', 'clock', 'horsefly'],
    upgrades: ['honey', 'electric', 'spray'],
    swatter: { w: 148, h: 168, color: '#d99a12' },
    walk: 64, air: 280, flyChance: 0.3,
    gather: 0.5, startle: 220, nerves: 0.2, dark: true, idleLimit: 10,
  },
  {
    id: 6,
    scene: 'dump',
    color: '#8a2f5c',
    boss: true, hideouts: 2, shieldChance: 0.35,
    cast: ['queen'],
    count: { queen: 1, fly: 8, wasp: 2, ladybug: 1 }, specials: ['clock'],
    upgrades: ['honey', 'electric', 'spray'],
    swatter: { w: 150, h: 170, color: '#1f6b8f' },
    walk: 62, air: 280, flyChance: 0.32,
    gather: 0.5, startle: 220, nerves: 0.2, dark: false, idleLimit: 8,
  },
];

// Calm flies behind the menu.
export const MENU_ROUND = { ...ROUNDS[0], count: { fly: 9 }, specials: [], upgrades: [] };
