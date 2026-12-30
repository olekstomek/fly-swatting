import test from 'node:test';
import assert from 'node:assert/strict';
import { IDLE_WARNING, ROUNDS } from '../js/config.js';
import { advanceCombo, advanceIdle, advanceMisses, isNeutral, scoreStrike, worthSaving } from '../js/rules.js';

const bug = (type, size) => ({ type, size });

test('a bigger fly is worth more', () => {
  const [s, m, l] = ['S', 'M', 'L'].map((z) => scoreStrike([bug('fly', z)]).points);
  assert.ok(s < m && m < l);
});

test('several flies at once multiply the sum by their number', () => {
  const r = scoreStrike([bug('fly', 'S'), bug('fly', 'L')]);
  assert.equal(r.points, (10 + 30) * 2);
  assert.equal(r.kind, 'multi');
});

test('the multiplier is capped at x5', () => {
  assert.equal(scoreStrike(Array(7).fill(bug('fly', 'S'))).points, 70 * 5);
});

test('a protected bug brings a penalty and voids the points for flies', () => {
  const alone = scoreStrike([bug('bee', 'M')]);
  const withFlies = scoreStrike([bug('fly', 'L'), bug('bee', 'M'), bug('fly', 'L')]);
  assert.ok(alone.points < 0);
  assert.equal(withFlies.points, alone.points);
  assert.equal(withFlies.kind, 'penalty');
});

test('a miss does not change the points', () => {
  assert.equal(scoreStrike([]).points, 0);
});

test('three multi-hits in a row give +15 s and restart the streak', () => {
  let c = advanceCombo(0, 'multi', 0);
  c = advanceCombo(c.streak, 'multi', 0);
  assert.deepEqual(c, { streak: 2, bonusSeconds: 0 });
  assert.deepEqual(advanceCombo(c.streak, 'multi', 0), { streak: 0, bonusSeconds: 15 });
});

test('every next combo in a round gives less time, down to 3 s', () => {
  const bonuses = [0, 1, 2, 3, 4, 20].map((combos) => advanceCombo(2, 'multi', combos).bonusSeconds);
  assert.deepEqual(bonuses, [15, 10, 5, 3, 3, 3]);
});

for (const kind of ['miss', 'single', 'penalty']) {
  test(`${kind} breaks the combo streak`, () => {
    assert.deepEqual(advanceCombo(2, kind, 0), { streak: 0, bonusSeconds: 0 });
  });
}

test('three strikes in a row without a fly cost 5 s and restart the count', () => {
  let m = advanceMisses(0, 0);
  m = advanceMisses(m.misses, 0);
  assert.deepEqual(m, { misses: 2, penaltySeconds: 0 });
  assert.deepEqual(advanceMisses(m.misses, 0), { misses: 0, penaltySeconds: 5 });
});

test('hitting any fly clears the misses', () => {
  assert.deepEqual(advanceMisses(2, 1), { misses: 0, penaltySeconds: 0 });
});

test('idling counts down the last 3 s, costs 5 s and starts again', () => {
  const dt = 1 / 60;
  const warnings = [];
  let state = { idle: 0 };
  let time = 0;
  while (!state.penaltySeconds) {
    state = advanceIdle(state.idle, dt, 8);
    time += dt;
    if (state.warning) warnings.push([state.warning, Math.round(time)]);
  }
  assert.deepEqual(warnings, [[3, 5], [2, 6], [1, 7]]);
  assert.ok(Math.abs(time - 8) < 2 * dt, `${time}`);
  assert.deepEqual(state, { idle: 0, penaltySeconds: 5, warning: 0 });
});

test('every round has an idle limit that leaves time before the warning', () => {
  for (const r of ROUNDS) assert.ok(r.idleLimit > IDLE_WARNING, r.scene);
});

test('a game is worth saving after any strike or finished round', () => {
  assert.equal(worthSaving(null), false);
  assert.equal(worthSaving({ results: [], stats: { strikes: 0 } }), false);
  assert.equal(worthSaving({ results: [], stats: { strikes: 1 } }), true);
  // Between rounds the strike counter is already back at zero.
  assert.equal(worthSaving({ results: [{ points: 5000 }], stats: { strikes: 0 } }), true);
});

test('a clock fly adds 5 s, unless a protected bug was hit too', () => {
  assert.equal(scoreStrike([bug('clock', 'M'), bug('fly', 'S')]).bonusSeconds, 5);
  assert.equal(scoreStrike([bug('clock', 'M'), bug('bee', 'S')]).bonusSeconds, 0);
  assert.equal(scoreStrike([bug('fly', 'S')]).bonusSeconds, 0);
});

test('a horsefly that survives brings no points, but counts as a fly in the strike', () => {
  const alone = scoreStrike([], 1);
  assert.deepEqual([alone.kind, alone.points, alone.flies], ['hurt', 0, 0]);
  const withFly = scoreStrike([bug('fly', 'M')], 1);
  assert.deepEqual([withFly.kind, withFly.points, withFly.flies], ['multi', 40, 1]);
  assert.equal(scoreStrike([bug('wasp', 'S')], 1).kind, 'penalty');
});

test('the queen brings the same points whatever else is under the swatter', () => {
  const queen = bug('queen', 'XL');
  const score = (...others) => { const r = scoreStrike([queen, ...others]); return [r.kind, r.points, r.queen]; };
  assert.deepEqual(score(), ['single', 500, 500]);
  assert.deepEqual(score(bug('fly', 'M'), bug('fly', 'M')), ['multi', 500 + 40 * 3, 500]);
  assert.deepEqual(score(bug('wasp', 'S'), bug('fly', 'M')), ['penalty', 480, 500]);
  assert.equal(scoreStrike([bug('fly', 'M')], 1).queen, 0);
});

test('opening a parcel is not a miss and keeps the streak, but does not add to it', () => {
  const r = scoreStrike([], 0, true);
  assert.deepEqual([r.kind, r.points], ['parcel', 0]);
  assert.deepEqual(advanceCombo(2, r.kind, 0), { streak: 2, bonusSeconds: 0 });
  assert.equal(scoreStrike([bug('fly', 'S')], 0, true).kind, 'single');
  assert.equal(scoreStrike([bug('bee', 'S')], 0, true).kind, 'penalty');
});

test('a strike on the shield of the queen is neither a hit nor a miss', () => {
  const r = scoreStrike([], 0, false, true);
  assert.deepEqual([r.kind, r.points, isNeutral(r.kind)], ['blocked', 0, true]);
  assert.deepEqual(advanceCombo(2, r.kind, 0), { streak: 2, bonusSeconds: 0 });
  assert.equal(scoreStrike([bug('fly', 'S')], 0, false, true).kind, 'single');
  assert.equal(scoreStrike([bug('wasp', 'S')], 0, false, true).kind, 'penalty');
  assert.equal(isNeutral('miss'), false);
});
