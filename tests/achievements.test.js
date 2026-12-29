import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ACHIEVEMENTS, SWATTERS, addProgress, canUse, doneIn, isDone, reached, roundProgress, strikeProgress,
} from '../js/achievements.js';
import { MESSAGES } from '../js/i18n.js';

const strike = (types, opened) => strikeProgress({ hits: types.map((type) => ({ type })), flies: types.length, opened });
const all = (list) => list.reduce(addProgress, {});

test('a new player has no achievements and only the classic swatter', () => {
  assert.deepEqual(doneIn({}), []);
  assert.deepEqual(Object.keys(SWATTERS).filter((s) => canUse(s, {})), ['classic']);
  assert.equal(canUse('unknown', {}), false);
});

test('flies add up over many strikes, while flies in one strike do not', () => {
  const p = all(Array.from({ length: 50 }, () => strike(['fly', 'fly'])));
  assert.ok(isDone('hundred', p) && !isDone('handful', p));
  assert.equal(reached('thousand', p), 100);
  assert.ok(isDone('handful', addProgress(p, strike(Array(5).fill('fly')))));
});

test('special bugs, the queen and upgrades count for their own achievements', () => {
  assert.ok(isDone('gold', strike(['gold'])));
  assert.ok(isDone('queen', strike(['queen'])));
  assert.ok(!isDone('toolkit', all([strike([], 'honey'), strike([], 'honey'), strike([], 'spray')])));
  assert.ok(isDone('toolkit', all([strike([], 'honey'), strike([], 'electric'), strike([], 'spray')])));
});

test('round achievements need enough strikes and flies', () => {
  const stats = { combos: 4, strikes: 20, hits: 18, flies: 25, penalties: 0 };
  const done = (more, where = { guarded: true }) => doneIn(roundProgress({ ...stats, ...more }, where));
  assert.deepEqual(done({}), ['combos', 'sharp', 'friend']);
  assert.ok(!done({ hits: 17 }).includes('sharp'));
  assert.ok(!done({ strikes: 10, hits: 10 }).includes('sharp'));
  assert.ok(!done({ penalties: 1 }).includes('friend'));
  assert.ok(!done({ flies: 9 }).includes('friend'));
  assert.ok(!done({}, { guarded: false }).includes('friend'));
});

test('the daily challenge counts once a day', () => {
  const day = (d) => roundProgress({ combos: 0, strikes: 0, hits: 0, flies: 0, penalties: 0 }, { day: d });
  assert.equal(reached('regular', all([day('2026-01-01'), day('2026-01-01'), day('2026-01-02')])), 2);
  assert.ok(isDone('regular', all([day('2026-01-01'), day('2026-01-02'), day('2026-01-09')])));
});

test('every achievement and swatter has texts in both languages and every swatter can be unlocked', () => {
  for (const m of Object.values(MESSAGES)) {
    assert.deepEqual(Object.keys(m.achievements), Object.keys(ACHIEVEMENTS));
    assert.deepEqual(Object.keys(m.swatterNames), Object.keys(SWATTERS));
  }
  for (const [id, needs] of Object.entries(SWATTERS)) assert.ok(id === 'classic' || needs in ACHIEVEMENTS, id);
});
