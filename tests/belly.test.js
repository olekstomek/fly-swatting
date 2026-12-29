import test from 'node:test';
import assert from 'node:assert/strict';
import { legPose, stride } from '../js/bugs-belly.js';
import { World } from '../js/world.js';
import { ROUNDS } from '../js/config.js';

const LEGS = [-1, 1].flatMap((side) => [0, 1, 2].map((i) => ({ i, side })));
const holding = (bug) => LEGS.filter(({ i, side }) => legPose(bug, i, side).lift === 0).length;

test('a walking bug holds the glass with three legs at a time, a flying one with none', () => {
  for (let phase = 0.05; phase < 13; phase += 0.1) {
    assert.equal(holding({ type: 'fly', state: 'walk', z: 0, phase }), 3, `phase ${phase}`);
  }
  assert.equal(holding({ type: 'fly', state: 'air', z: 1, phase: 1 }), 0);
  assert.equal(holding({ type: 'wasp', state: 'idle', z: 0, phase: 1 }), 6);
  assert.equal(holding({ type: 'fly', state: 'idle', z: 0, phase: 1, wing: 0 }), 4); // it rubs the front ones
});

test('a foot on the glass stays put while the bug walks over it', () => {
  const world = new World({ ...ROUNDS[2], count: {}, specials: [], upgrades: [] }, { w: 1200, h: 760, top: 76 });
  for (const type of ['fly', 'wasp', 'bee', 'ladybug']) {
    world.bugs = [];
    const bug = world.spawn(type);
    // Straight ahead, so that the only thing measured is the step against the distance covered.
    Object.assign(bug, { x: 100, y: 400, z: 0, heading: 0, state: 'walk', timer: 99 });
    world.updateGround(bug, 1 / 60); // sets the speed
    const footX = (i, side) => bug.x + legPose(bug, i, side).foot[0] * bug.r;
    let slip = 0;
    let steps = 0;
    for (let n = 0; n < 60; n++) {
      Object.assign(bug, { heading: 0, target: { x: 1100, y: 400 } });
      const before = LEGS.map(({ i, side }) => ({ i, side, x: footX(i, side), down: legPose(bug, i, side).lift === 0 }));
      const { x } = bug;
      const reach = stride(bug);
      world.updateGround(bug, 1 / 60);
      const moved = bug.x - x;
      for (const { i, side, x: was, down } of before) {
        if (!down || legPose(bug, i, side).lift > 0) continue;
        // A fly changes its pace all the time, and the length of its step with it: leave that part out.
        slip += Math.abs(footX(i, side) - was) - Math.abs(stride(bug) - reach) * bug.r > moved * 0.35 ? 1 : 0;
        steps++;
      }
    }
    assert.ok(steps > 100, `${type}: ${steps}`);
    assert.equal(slip, 0, type);
  }
});
