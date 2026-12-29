// Game modes: which rounds a game consists of and which ranking it counts for. No DOM (see tests/modes.test.js).
import { DAILY_SECONDS, ROUNDS } from './config.js';

export const MODES = ['full', 'quick', 'daily'];

const moreFlies = (r, times) => ({ ...r.count, fly: Math.round(r.count.fly * times) });

// What a daily challenge changes in an ordinary round. The names and rules shown to the player are in i18n.js.
export const CHALLENGES = {
  tiny: (r) => ({ flySize: 'S', count: moreFlies(r, 1.3) }),
  giants: () => ({ flySize: 'L', startle: 250, nerves: 0.5 }),
  swarm: (r) => ({ count: moreFlies(r, 1.8) }),
  rush: () => ({ tempo: 1.5 }),
  gold: () => ({ specials: ['gold'], specialEvery: [3, 5], cast: ['fly', 'gold'] }),
  smallSwatter: (r) => ({ swatter: { ...r.swatter, w: r.swatter.w * 0.7, h: r.swatter.h * 0.7 } }),
  reserve: (r) => ({ count: { fly: r.count.fly, wasp: 4, bee: 3, ladybug: 4 }, cast: ['wasp', 'bee', 'ladybug'] }),
  blackout: () => ({ dark: true, idleLimit: 10 }),
};

const two = (n) => String(n).padStart(2, '0');
/** The player's own calendar day, such as 2026-12-29. */
export const dayOf = (date) => `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;

/** The same for everybody on the given day, and different from the day before. */
export function dailyChallenge(date) {
  const day = dayOf(date);
  const n = Date.parse(`${day}T00:00:00Z`) / 86400000;
  const ids = Object.keys(CHALLENGES);
  const id = ids[n % ids.length];
  // The night is dark already. The other four scenes need a slower step, because 4 and 8 share a divisor.
  const base = id === 'blackout'
    ? ROUNDS.filter((r) => !r.dark)[Math.floor(n / ids.length) % 4]
    : ROUNDS[n % ROUNDS.length];
  return { day, id, round: { ...base, ...CHALLENGES[id](base) } };
}

/** { mode, board, seconds, rounds, challenge }; `board` is the key of the ranking. */
export function planGame({ mode, seconds, quickRound }, date) {
  if (mode === 'daily') {
    const { day, id, round } = dailyChallenge(date);
    return { mode, board: `daily-${day}`, seconds: DAILY_SECONDS, rounds: [round], challenge: id };
  }
  if (mode === 'quick') {
    const round = ROUNDS.find((r) => r.scene === quickRound) ?? ROUNDS[0];
    return { mode, board: `${round.scene}-${seconds}`, seconds, rounds: [round], challenge: null };
  }
  return { mode: 'full', board: String(seconds), seconds, rounds: ROUNDS, challenge: null };
}
