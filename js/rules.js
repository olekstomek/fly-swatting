// Czysta logika punktacji, bez DOM i bez stanu globalnego (testy: tests/rules.test.js).
import { COMBO_BONUS_SECONDS, COMBO_LENGTH, MAX_MULTIPLIER, POINTS } from './config.js';

export const isProtected = (type) => type !== 'fly';

/**
 * Liczy wynik jednego klapnięcia.
 * Trafienie choć jednego owada pod ochroną kasuje punkty za muchy: zostają same kary.
 */
export function scoreStrike(hits) {
  const flies = hits.filter((b) => !isProtected(b.type));
  const guarded = hits.filter((b) => isProtected(b.type));
  const sum = (list) => list.reduce((acc, b) => acc + POINTS[b.type][b.size], 0);

  if (guarded.length > 0) {
    return { kind: 'penalty', points: sum(guarded), multiplier: 1, flies: flies.length, guarded: guarded.length };
  }
  if (flies.length === 0) {
    return { kind: 'miss', points: 0, multiplier: 1, flies: 0, guarded: 0 };
  }
  const multiplier = Math.min(flies.length, MAX_MULTIPLIER);
  return {
    kind: flies.length > 1 ? 'multi' : 'single',
    points: sum(flies) * multiplier,
    multiplier,
    flies: flies.length,
    guarded: 0,
  };
}

/** Seria multi-klepnięć. Każde inne klapnięcie (pudło, jedna mucha, kara) ją zeruje. */
export function advanceCombo(streak, strikeKind) {
  if (strikeKind !== 'multi') return { streak: 0, bonusSeconds: 0 };
  const next = streak + 1;
  return next >= COMBO_LENGTH
    ? { streak: 0, bonusSeconds: COMBO_BONUS_SECONDS }
    : { streak: next, bonusSeconds: 0 };
}
