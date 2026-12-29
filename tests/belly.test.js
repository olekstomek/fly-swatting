import test from 'node:test';
import assert from 'node:assert/strict';
import { legPose } from '../js/bugs-belly.js';
import { HORSEFLY_SCALE } from '../js/bugs-parts.js';
import { World } from '../js/world.js';
import { POINTS, ROUNDS } from '../js/config.js';

const LEGS = [-1, 1].flatMap((side) => [0, 1, 2].map((i) => ({ i, side })));
const holding = (bug) => LEGS.filter(({ i, side }) => legPose(bug, i, side).lift === 0).length;

test('a walking bug holds the glass with three legs at a time, a flying one with none', () => {
  for (let phase = 0.05; phase < 13; phase += 0.1) {
    assert.equal(holding({ type: 'fly', state: 'walk', z: 0, phase }), 3, `phase ${phase}`);
  }
  assert.equal(holding({ type: 'fly', state: 'air', z: 1, phase: 1 }), 0);
  // No foot is on the glass right after the take-off and just before the landing, when the bug is already close to it.
  for (const z of [0, 0.15, 0.39]) assert.equal(holding({ type: 'fly', state: 'air', z, phase: 1 }), 0, `z ${z}`);
  assert.equal(holding({ type: 'wasp', state: 'idle', z: 0, phase: 1 }), 6);
  assert.equal(holding({ type: 'fly', state: 'idle', z: 0, phase: 1, wing: 0 }), 4); // it rubs the front ones
});

test('a foot on the glass stays put while the bug walks over it', () => {
  const world = new World({ ...ROUNDS[2], count: {}, specials: [], upgrades: [] }, { w: 1200, h: 760, top: 76 });
  for (const type of Object.keys(POINTS)) {
    world.bugs = [];
    const bug = world.spawn(type);
    const size = bug.r * (type === 'horsefly' ? HORSEFLY_SCALE : 1);
    // Straight ahead, so that the only thing measured is the step against the distance covered.
    const ahead = () => Object.assign(bug, { heading: 0, target: { x: 9999, y: 400 } });
    Object.assign(bug, { x: 100, y: 400, z: 0, state: 'walk', timer: 99 });
    ahead();
    world.updateGround(bug, 1 / 60); // sets the speed
    const feet = () => LEGS.map(({ i, side }) => {
      const { foot, lift } = legPose(bug, i, side);
      return { x: bug.x + foot[0] * size, down: lift === 0 };
    });
    let slip = 0;
    let walked = 0;
    for (let n = 0; n < 600; n++) {
      ahead();
      const { x } = bug;
      const before = feet();
      world.updateGround(bug, 1 / 60);
      feet().forEach((foot, k) => {
        if (!foot.down || !before[k].down) return;
        slip += foot.x - before[k].x;
        walked += bug.x - x;
      });
    }
    assert.ok(walked > 0, type);
    assert.ok(Math.abs(slip / walked) < 0.08, `${type} slips by ${(100 * slip / walked).toFixed(1)}% of the way`);
  }
});
