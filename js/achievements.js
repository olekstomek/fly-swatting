// Achievements and the swatters they unlock. No DOM (see tests/achievements.test.js).
// Everything is worked out from the player's progress, so a new achievement also counts what was done before.
// Names and descriptions are in i18n.js.
import { accuracy } from './rules.js';

const MAX = ['strike', 'roundCombos']; // best single result
const SETS = ['days']; // different values seen so far
// every other field is a running total

export const ACHIEVEMENTS = {
  first: { goal: 1, value: (p) => p.flies },
  hundred: { goal: 100, value: (p) => p.flies },
  thousand: { goal: 1000, value: (p) => p.flies },
  handful: { goal: 5, value: (p) => p.strike },
  combos: { goal: 4, value: (p) => p.roundCombos },
  gold: { goal: 1, value: (p) => p.gold },
  treasure: { goal: 10, value: (p) => p.gold },
  time: { goal: 10, value: (p) => p.clock },
  horseflies: { goal: 5, value: (p) => p.horsefly },
  toolkit: { goal: 3, value: (p) => ['honey', 'electric', 'spray'].filter((k) => p[k]).length },
  sharp: { goal: 1, value: (p) => p.sharp },
  friend: { goal: 1, value: (p) => p.clean },
  queen: { goal: 1, value: (p) => p.queen },
  regular: { goal: 3, value: (p) => p.days?.length },
  debt: { goal: 1, value: (p) => p.debt },
};

/** Looks of the swatter and the achievement each one needs. They all hit the same area. */
export const SWATTERS = {
  classic: null, slipper: 'hundred', pan: 'handful', newspaper: 'toolkit', racket: 'regular', golden: 'queen',
};

export function addProgress(a, b) {
  const sum = { ...a };
  for (const [key, v] of Object.entries(b)) {
    if (SETS.includes(key)) sum[key] = [...new Set([...(a[key] ?? []), ...v])];
    else if (MAX.includes(key)) sum[key] = Math.max(a[key] ?? 0, v);
    else sum[key] = (a[key] ?? 0) + v;
  }
  return sum;
}

/** Saved progress without damaged fields. */
export const intactProgress = (p) => Object.fromEntries(Object.entries(p ?? {})
  .filter(([key, v]) => (SETS.includes(key) ? Array.isArray(v) : Number.isFinite(v))));

/** How far the player is, from 0 to the goal. */
export const reached = (id, progress) => Math.min(ACHIEVEMENTS[id].goal, ACHIEVEMENTS[id].value(progress) ?? 0);
export const isDone = (id, progress) => reached(id, progress) >= ACHIEVEMENTS[id].goal;
export const doneIn = (progress) => Object.keys(ACHIEVEMENTS).filter((id) => isDone(id, progress));
export const canUse = (swatter, progress) => Object.hasOwn(SWATTERS, swatter)
  && (!SWATTERS[swatter] || isDone(SWATTERS[swatter], progress));

export const SHARP = { strikes: 15, accuracy: 90 };
export const CLEAN_FLIES = 10;

/** What one strike adds. */
export function strikeProgress({ hits, flies, opened }) {
  const p = { flies, strike: flies };
  for (const type of ['gold', 'clock', 'horsefly', 'queen']) {
    const n = hits.filter((b) => b.type === type).length;
    if (n) p[type] = n;
  }
  if (opened) p[opened] = 1;
  return p;
}

/** What a round played to the end adds. */
export function roundProgress(stats, { guarded, day }) {
  return {
    roundCombos: stats.combos,
    sharp: stats.strikes >= SHARP.strikes && accuracy(stats) >= SHARP.accuracy ? 1 : 0,
    clean: guarded && stats.flies >= CLEAN_FLIES && !stats.penalties ? 1 : 0,
    ...(day ? { days: [day] } : {}),
  };
}
