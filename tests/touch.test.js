import test from 'node:test';
import assert from 'node:assert/strict';
import { DoubleTap } from '../js/touch.js';

test('a quick second tap in the same spot is a double tap', () => {
  const d = new DoubleTap();
  assert.equal(d.tap(100, 100, 1000), false);
  assert.equal(d.tap(110, 95, 1200), true);
});

test('a third tap starts a new pair', () => {
  const d = new DoubleTap();
  assert.deepEqual([0, 150, 300, 450].map((time) => d.tap(100, 100, time)), [false, true, false, true]);
});

test('a slow or distant second tap only moves the torch, and may start a new pair', () => {
  const slow = new DoubleTap();
  slow.tap(100, 100, 0);
  assert.equal(slow.tap(100, 100, 600), false);
  assert.equal(slow.tap(100, 100, 800), true);

  const distant = new DoubleTap();
  distant.tap(100, 100, 0);
  assert.equal(distant.tap(300, 100, 100), false);
  assert.equal(distant.tap(300, 100, 200), true);
});
