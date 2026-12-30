import test from 'node:test';
import assert from 'node:assert/strict';
import { Haptics, PATTERNS } from '../js/haptics.js';

const phone = () => {
  const calls = [];
  return { calls, vibrate: (p) => calls.push(p) };
};

test('a strike vibrates, a miss does not', () => {
  const device = phone();
  const h = new Haptics(device);
  h.play('single');
  h.play('miss');
  assert.deepEqual(device.calls, [PATTERNS.single]);
});

test('every kind of strike but a miss has its own pattern', () => {
  for (const kind of ['single', 'multi', 'hurt', 'penalty', 'parcel', 'blocked']) assert.ok(PATTERNS[kind], kind);
});

test('nothing vibrates when it is turned off', () => {
  const device = phone();
  const h = new Haptics(device);
  h.on = false;
  h.play('combo');
  assert.deepEqual(device.calls, []);
});

test('a browser without vibration is not a problem', () => {
  const h = new Haptics({});
  assert.equal(h.supported, false);
  h.play('single');
});
