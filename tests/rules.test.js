import test from 'node:test';
import assert from 'node:assert/strict';
import { advanceCombo, scoreStrike } from '../js/rules.js';

const bug = (type, size) => ({ type, size });

test('większa mucha daje więcej punktów', () => {
  const [s, m, l] = ['S', 'M', 'L'].map((z) => scoreStrike([bug('fly', z)]).points);
  assert.ok(s < m && m < l);
});

test('kilka much naraz mnoży sumę przez ich liczbę', () => {
  const r = scoreStrike([bug('fly', 'S'), bug('fly', 'L')]);
  assert.equal(r.points, (10 + 30) * 2);
  assert.equal(r.kind, 'multi');
});

test('mnożnik ma sufit x5', () => {
  assert.equal(scoreStrike(Array(7).fill(bug('fly', 'S'))).points, 70 * 5);
});

test('owad pod ochroną daje karę i kasuje punkty za muchy', () => {
  const alone = scoreStrike([bug('bee', 'M')]);
  const withFlies = scoreStrike([bug('fly', 'L'), bug('bee', 'M'), bug('fly', 'L')]);
  assert.ok(alone.points < 0);
  assert.equal(withFlies.points, alone.points);
  assert.equal(withFlies.kind, 'penalty');
});

test('pudło nic nie zmienia w punktach', () => {
  assert.equal(scoreStrike([]).points, 0);
});

test('trzy multi pod rząd to +15 s i seria od nowa', () => {
  let c = advanceCombo(0, 'multi');
  c = advanceCombo(c.streak, 'multi');
  assert.deepEqual(c, { streak: 2, bonusSeconds: 0 });
  assert.deepEqual(advanceCombo(c.streak, 'multi'), { streak: 0, bonusSeconds: 15 });
});

for (const kind of ['miss', 'single', 'penalty']) {
  test(`${kind} przerywa serię`, () => {
    assert.deepEqual(advanceCombo(2, kind), { streak: 0, bonusSeconds: 0 });
  });
}
