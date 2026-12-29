import test from 'node:test';
import assert from 'node:assert/strict';
import { IDLE_WARNING, ROUNDS } from '../js/config.js';
import { advanceCombo, advanceIdle, advanceMisses, scoreStrike, worthSaving } from '../js/rules.js';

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
