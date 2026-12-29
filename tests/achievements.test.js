import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ACHIEVEMENTS, CLEAN_FLIES, SHARP, SWATTERS, addProgress, canUse, doneIn, isDone, reached, roundProgress, strikeProgress,
} from '../js/achievements.js';
import { MESSAGES } from '../js/i18n.js';
import { accuracy } from '../js/rules.js';

const strike = (types, opened) => strikeProgress({ hits: types.map((type) => ({ type })), flies: types.length, opened });
const all = (list) => list.reduce(addProgress, {});

test('a new player has no achievements and only the classic swatter', () => {
  assert.deepEqual(doneIn({}), []);
  assert.deepEqual(Object.keys(SWATTERS).filter((s) => canUse(s, {})), ['classic']);
  for (const id of ['unknown', 'toString', 'constructor']) assert.equal(canUse(id, {}), false, id);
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

test('the accuracy that the player sees is the one that counts', () => {
  const sharp = (strikes, hits) => {
    const stats = { combos: 0, strikes, hits, flies: 0, penalties: 0 };
    return [accuracy(stats), isDone('sharp', roundProgress(stats, {}))];
  };
  assert.deepEqual(sharp(48, 43), [90, true]); // 89.58%
  assert.deepEqual(sharp(19, 17), [89, false]); // 89.47%
  assert.equal(accuracy({ strikes: 0, hits: 0 }), null);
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

test('descriptions of the round achievements give the limits that the code checks', () => {
  const numbers = (text) => text.match(/\d+/g).map(Number);
  for (const { achievements } of Object.values(MESSAGES)) {
    assert.deepEqual(numbers(achievements.sharp.how), [SHARP.strikes, SHARP.accuracy]);
    assert.deepEqual(numbers(achievements.friend.how), [CLEAN_FLIES]);
  }
});
