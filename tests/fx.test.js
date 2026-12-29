import test from 'node:test';
import assert from 'node:assert/strict';
import { Effects } from '../js/fx.js';

const shake = (kind) => {
  const fx = new Effects('sans-serif');
  fx.impact(0, 0, 1, kind);
  return fx.shake;
};

test('hurting a horsefly shakes the screen no more than swatting a single fly', () => {
  assert.equal(shake('hurt'), shake('single'));
  assert.ok(shake('multi') > shake('single'));
  assert.equal(shake('miss'), 0);
});
