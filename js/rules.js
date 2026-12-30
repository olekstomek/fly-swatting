// Pure scoring logic, no DOM and no global state (see tests/rules.test.js).
import {
  CLOCK_SECONDS, COMBO_BONUS_SECONDS, COMBO_LENGTH, IDLE_WARNING, MAX_MULTIPLIER, MISS_LIMIT, TIME_PENALTY_SECONDS, POINTS,
} from './config.js';

const PROTECTED = new Set(['ladybug', 'wasp', 'bee']);
export const isProtected = (type) => PROTECTED.has(type);

/**
 * Scores a single strike.
 * Hitting even one protected bug voids the points for flies: only the penalties remain.
 * The queen always brings the same points: neither the multiplier nor a protected bug changes them.
 * She still counts as a fly for the multiplier of the others.
 * `hurt` is the number of bugs that were hit but survived. They bring no points yet, but they count as flies
 * for the multiplier and the streaks. A strike that only opened a parcel (`opened`) is not a miss.
 * Neither is one that the queen took on her shield (`shielded`): the player could not see that coming.
 * In the result `flies` is the number of bugs that were swatted, `points` is the total and `queen` is her share of it.
 */
export function scoreStrike(hits, hurt = 0, opened = false, shielded = false) {
  const flies = hits.filter((b) => !isProtected(b.type));
  const guarded = hits.filter((b) => isProtected(b.type));
  const sum = (list) => list.reduce((acc, b) => acc + POINTS[b.type][b.size], 0);
  const queen = sum(flies.filter((b) => b.type === 'queen'));

  if (guarded.length > 0) {
    return {
      kind: 'penalty', points: sum(guarded) + queen, queen, multiplier: 1, flies: flies.length, guarded: guarded.length, bonusSeconds: 0,
    };
  }
  const caught = flies.length + hurt;
  if (caught === 0) {
    return { kind: opened ? 'parcel' : shielded ? 'blocked' : 'miss', points: 0, queen: 0, multiplier: 1, flies: 0, guarded: 0, bonusSeconds: 0 };
  }
  const multiplier = Math.min(caught, MAX_MULTIPLIER);
  return {
    kind: caught > 1 ? 'multi' : hurt ? 'hurt' : 'single',
    points: (sum(flies) - queen) * multiplier + queen,
    queen,
    multiplier,
    flies: flies.length,
    guarded: 0,
    bonusSeconds: flies.filter((b) => b.type === 'clock').length * CLOCK_SECONDS,
  };
}

/** Seconds for the next combo in a round that already had this many. */
export const comboBonus = (combos) => COMBO_BONUS_SECONDS[Math.min(combos, COMBO_BONUS_SECONDS.length - 1)];

/** A strike that leaves both streaks, the multi-hits and the misses, as they were. */
export const isNeutral = (strikeKind) => strikeKind === 'parcel' || strikeKind === 'blocked';

/**
 * Streak of multi-hits. Any other strike (miss, a single bug, penalty) resets it,
 * except for a neutral one.
 * `combos` is the number of combos already made in this round.
 */
export function advanceCombo(streak, strikeKind, combos) {
  if (isNeutral(strikeKind)) return { streak, bonusSeconds: 0 };
  if (strikeKind !== 'multi') return { streak: 0, bonusSeconds: 0 };
  const next = streak + 1;
  return next >= COMBO_LENGTH
    ? { streak: 0, bonusSeconds: comboBonus(combos) }
    : { streak: next, bonusSeconds: 0 };
}

/** Strikes in a row that hit no fly. Swatting only a protected bug counts as a miss too, hurting a horsefly does not. */
export function advanceMisses(misses, fliesHit) {
  if (fliesHit > 0) return { misses: 0, penaltySeconds: 0 };
  const next = misses + 1;
  return next >= MISS_LIMIT
    ? { misses: 0, penaltySeconds: TIME_PENALTY_SECONDS }
    : { misses: next, penaltySeconds: 0 };
}

/**
 * Time since the last strike; the caller sets it back to zero on every strike.
 * `warning` is the number to show when the countdown to the penalty reaches a new second, otherwise 0.
 */
export function advanceIdle(idle, dt, limit) {
  const next = idle + dt;
  if (next >= limit) return { idle: 0, penaltySeconds: TIME_PENALTY_SECONDS, warning: 0 };
  const left = Math.ceil(limit - next);
  const newSecond = left < Math.ceil(limit - idle);
  return { idle: next, penaltySeconds: 0, warning: newSecond && left <= IDLE_WARNING ? left : 0 };
}

/** Strikes that hit something, in whole percent as the player sees it, or null without any strike. */
export const accuracy = ({ strikes, hits }) => (strikes ? Math.round((hits / strikes) * 100) : null);

/** Is there anything to lose if the player leaves now? A new round starts with zero strikes. */
export const worthSaving = (game) => Boolean(game && (game.results.length || game.stats?.strikes));
