import test from 'node:test';
import assert from 'node:assert/strict';
import { HIDEOUT, ROUNDS, SHIELD_SECONDS } from '../js/config.js';
import { isProtected } from '../js/rules.js';
import { World, isUnderSwatter } from '../js/world.js';

const seeded = (a) => () => {
  a = (a + 0x6d2b79f5) | 0;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const bounds = { w: 1440, h: 810, top: 76 };
const attractors = [{ x: 0.25, y: 0.6 }, { x: 0.72, y: 0.35 }, { x: 0.8, y: 0.8 }];
const make = (i, seed = 1) => new World(ROUNDS[i], bounds, { attractors, rng: seeded(seed) });
const head = (w, i) => ({ w: ROUNDS[i].swatter.w * w.u, h: ROUNDS[i].swatter.h * w.u, angle: -0.35 });
/** The boss round with a queen that every strike hurts. */
const OPEN_BOSS = { ...ROUNDS[5], hideouts: 0, shieldChance: 0 };
const run = (w, seconds, dt = 1 / 60) => { for (let t = 0; t < seconds; t += dt) w.update(dt); };

test('rounds 1 and 2 have flies only, protected bugs join from round 3', () => {
  ROUNDS.forEach((r, i) => {
    const guarded = make(i).bugs.filter((b) => isProtected(b.type));
    assert.equal(guarded.length > 0, i >= 2, r.scene);
  });
});

test('bugs walk and fly, stay on screen and keep finite positions', () => {
  ROUNDS.forEach((_, i) => {
    const w = make(i, 7);
    const seen = new Set();
    for (let k = 0; k < 60 * 60; k++) {
      w.update(1 / 60);
      for (const b of w.bugs) {
        seen.add(b.state);
        assert.ok(Number.isFinite(b.x) && Number.isFinite(b.y) && Number.isFinite(b.heading));
        if (b.state !== 'air') {
          assert.ok(b.x > -5 && b.x < bounds.w + 5 && b.y > bounds.top - 5 && b.y < bounds.h + 5);
        }
      }
    }
    assert.deepEqual([...seen].sort(), ['air', 'idle', 'walk']);
  });
});

test('no bug is lost off screen after the window changed its size, also when it was just landing', () => {
  const portrait = { w: 412, h: 915, top: 76 };
  const landscape = { w: 915, h: 412, top: 76 };
  for (const [from, to] of [[portrait, landscape], [landscape, portrait]]) {
    for (let seed = 1; seed <= 20; seed++) {
      const w = new World(ROUNDS[5], from, { attractors, rng: seeded(seed) });
      run(w, 5);
      w.setBounds(to);
      const missing = new Set(w.bugs.filter((b) => b.stay === Infinity));
      for (let k = 0; k < 60 * 20 && missing.size; k++) {
        w.update(1 / 60);
        for (const b of missing) if (b.state !== 'air' && b.x > 0 && b.x < to.w && b.y > to.top && b.y < to.h) missing.delete(b);
      }
      assert.deepEqual([...missing].map((b) => b.type), [], `seed ${seed}`);
    }
  }
});

test('a hit bug leaves the world, so it cannot score twice, and a new one flies in', () => {
  const w = make(0);
  run(w, 3);
  const total = w.bugs.length;
  const prey = w.bugs.find((b) => b.z === 0);
  const first = w.strike(prey.x, prey.y, head(w, 0));
  assert.ok(first.hits.includes(prey));
  assert.ok(!w.strike(prey.x, prey.y, head(w, 0)).hits.includes(prey));
  run(w, 3);
  assert.equal(w.bugs.length, total);
});

test('round 1 does not startle, round 2 startles nearby flies and they come back', () => {
  const calm = make(0);
  run(calm, 3);
  assert.equal(calm.strike(700, 400, head(calm, 0)).startled, 0);

  const w = make(1);
  run(w, 3);
  const near = w.bugs[0];
  Object.assign(near, { x: 700 + 200 * w.u, y: 400, z: 0, state: 'walk' });
  const { hits, startled } = w.strike(700, 400, head(w, 1));
  assert.ok(!hits.includes(near) && startled >= 1);
  assert.equal(near.state, 'air');
  let landed = false;
  for (let t = 0; t < 15 && !landed; t += 1 / 60) { w.update(1 / 60); landed = near.state !== 'air'; }
  assert.ok(landed);
});

test('only the middle of the swatter catches a flying bug', () => {
  const h = { w: 100, h: 100, angle: 0 };
  assert.ok(isUnderSwatter({ x: 45, y: 0, z: 0, r: 10 }, 0, 0, h));
  assert.ok(!isUnderSwatter({ x: 45, y: 0, z: 1, r: 10 }, 0, 0, h));
  assert.ok(isUnderSwatter({ x: 20, y: 0, z: 1, r: 10 }, 0, 0, h));
});

test('every round regularly offers two flies under one swatter', () => {
  ROUNDS.forEach((r, i) => {
    let samples = 0;
    let withPair = 0;
    for (let seed = 1; seed <= 5; seed++) {
      const w = make(i, seed);
      for (let t = 0; t < 60; t += 0.5) {
        run(w, 0.5, 1 / 30);
        const h = head(w, i);
        samples++;
        if (w.bugs.some((b) => {
          const under = w.bugs.filter((o) => isUnderSwatter(o, b.x, b.y, h));
          return under.length > 1 && under.every((o) => !isProtected(o.type));
        })) withPair++;
      }
    }
    const share = withPair / samples;
    console.log(`# ${r.scene}: a pair of flies is available ${Math.round(share * 100)}% of the time`);
    assert.ok(share > 0.35, `${r.scene}: ${share}`);
  });
});

/** Skips the wait and returns the special bug of the given type, standing still in the middle. */
function special(w, type) {
  for (let i = 0; i < 1000; i++) {
    w.specialIn = 0;
    const b = w.update(1 / 60);
    if (b?.type === type) return Object.assign(b, { x: 700, y: 400, z: 0, state: 'idle', timer: 9 });
    w.bugs = w.bugs.filter((o) => o !== b);
  }
  throw new Error(`${type} never came`);
}

test('special bugs visit one at a time and only in rounds that list them', () => {
  ROUNDS.forEach((r, i) => {
    const w = make(i, 3);
    const seen = new Set();
    for (let t = 0; t < 180; t += 1 / 30) {
      const b = w.update(1 / 30);
      if (!b) continue;
      seen.add(b.type);
      assert.equal(w.bugs.filter((o) => o.type === b.type).length, 1);
    }
    assert.deepEqual([...seen].sort(), [...r.specials].sort(), r.scene);
  });
});

test('a golden fly leaves after a few seconds, a horsefly stays', () => {
  const w = make(3);
  const horsefly = special(w, 'horsefly');
  const gold = special(w, 'gold');
  for (let t = 0; t < 6; t += 1 / 60) { w.specialIn = 9; w.update(1 / 60); }
  assert.ok(w.bugs.includes(gold));
  for (let t = 0; t < 9; t += 1 / 60) { w.specialIn = 9; w.update(1 / 60); }
  assert.ok(!w.bugs.includes(gold));
  assert.ok(w.bugs.includes(horsefly));
});

test('a horsefly flies off after the first strike and is swatted by the second', () => {
  const w = make(3);
  const b = special(w, 'horsefly');
  const first = w.strike(700, 400, head(w, 3));
  assert.deepEqual([first.hurt, first.hits.includes(b), b.state], [[b], false, 'air']);
  Object.assign(b, { x: 700, y: 400, z: 0, state: 'idle' });
  assert.ok(w.strike(700, 400, head(w, 3)).hits.includes(b));
  assert.ok(!w.bugs.includes(b));
  assert.ok(!w.pending.some((p) => p.type === 'horsefly'), 'it does not come straight back');
});

const parcel = (w, type) => { w.parcel = { type, x: 700, y: 400, r: 30, left: 5 }; };

test('parcels come only with the upgrades of the round and disappear when nobody takes them', () => {
  ROUNDS.forEach((r, i) => {
    const w = make(i, 5);
    const seen = new Set();
    let longest = 0;
    let shown = 0;
    for (let t = 0; t < 240; t += 1 / 30) {
      w.update(1 / 30);
      shown = w.parcel ? shown + 1 / 30 : 0;
      longest = Math.max(longest, shown);
      if (w.parcel) seen.add(w.parcel.type);
    }
    assert.deepEqual([...seen].sort(), [...r.upgrades].sort(), r.scene);
    assert.ok(longest < 6.2);
  });
});

test('honey traps flies, but not the protected bugs, and lets them go when it dries up', () => {
  const w = make(3, 2);
  run(w, 2);
  parcel(w, 'honey');
  assert.equal(w.strike(700, 400, head(w, 3)).opened, 'honey');
  run(w, 4);
  const stuck = w.bugs.filter((b) => b.stuck);
  assert.ok(stuck.length >= 3, `${stuck.length}`);
  assert.ok(stuck.every((b) => !isProtected(b.type)));
  w.startle(700, 400);
  assert.ok(stuck.every((b) => b.state !== 'air'), 'a trapped fly cannot flee');
  run(w, 3);
  assert.ok(!w.honey && w.bugs.every((b) => !b.stuck));
});

test('a strike that opens honey does not scare flies away from it', () => {
  const w = make(3, 2);
  run(w, 2);
  parcel(w, 'honey');
  const near = w.spawn('fly');
  Object.assign(near, { x: 700 + head(w, 3).w, y: 400, z: 0, state: 'idle', timer: 9 });
  assert.ok(w.strike(700, 400, head(w, 3)).startled > 0, 'the strike itself is as loud as any other');
  assert.ok(!near.panic && near.timer < 1, 'it lands again soon');
});

test('flies called by the queen scatter in all directions and are not scared', () => {
  const headings = [];
  for (let seed = 1; seed <= 10; seed++) {
    const w = new World({ ...OPEN_BOSS, queenHits: 7 }, bounds, { attractors, rng: seeded(seed) });
    const queen = w.bugs.find((b) => b.type === 'queen');
    w.bugs = [queen];
    Object.assign(queen, { x: 700, y: 400, z: 0, state: 'idle', timer: 9 });
    assert.equal(w.strike(690, 390, head(w, 5)).called, 3);
    const flies = w.bugs.filter((b) => b.called);
    assert.ok(flies.every((b) => !b.panic));
    headings.push(...flies.map((b) => b.heading));
  }
  assert.ok(Math.max(...headings) - Math.min(...headings) > Math.PI);
});

test('the electric swatter catches a flying bug with its edge', () => {
  const w = make(3);
  const hit = () => {
    const b = w.spawn('fly');
    Object.assign(b, { x: 700 + head(w, 3).w * 0.42, y: 400, z: 1, state: 'air', timer: 9 });
    return w.strike(700, 400, { ...head(w, 3), angle: 0 }).hits.includes(b);
  };
  assert.equal(hit(), false);
  w.use('electric', { x: 0, y: 0 });
  assert.equal(hit(), true);
  run(w, 9);
  assert.equal(hit(), false);
});

test('the spray slows bugs down, but not its own timer', () => {
  const travel = (spray) => {
    const w = make(3, 9);
    if (spray) w.use('spray', { x: 0, y: 0 });
    let sum = 0;
    for (let t = 0; t < 5; t += 1 / 60) {
      const before = new Map(w.bugs.map((b) => [b, [b.x, b.y]]));
      w.update(1 / 60);
      for (const [b, [x, y]] of before) sum += Math.hypot(b.x - x, b.y - y);
    }
    return sum;
  };
  assert.ok(travel(true) < travel(false) * 0.65);
  const w = make(3);
  w.use('spray', { x: 0, y: 0 });
  run(w, 7.1);
  assert.equal(w.active.spray, undefined);
});

test('the queen calls flies that do not come back, stays on screen and falls after enough strikes', () => {
  const w = new World({ ...OPEN_BOSS, queenHits: 6 }, bounds, { attractors, rng: seeded(4) });
  const queen = w.bugs.find((b) => b.type === 'queen');
  let called = 0;
  for (let n = 1; n <= 6; n++) {
    w.bugs = w.bugs.filter((b) => b === queen || b.called);
    Object.assign(queen, { x: 700, y: 400, z: 0, state: 'idle', timer: 9 });
    const s = w.strike(700, 400, head(w, 5));
    called += s.called;
    assert.equal(s.hits.includes(queen), n === 6);
    for (let t = 0; t < 2; t += 1 / 60) {
      w.update(1 / 60);
      assert.ok(queen.x > -140 * w.u && queen.x < bounds.w + 140 * w.u);
    }
  }
  assert.equal(called, 6);
  w.pending = [];
  w.bugs = w.bugs.filter((b) => b.called);
  const fly = w.bugs[0];
  Object.assign(fly, { x: 700, y: 400, z: 0, state: 'idle', timer: 9 });
  assert.ok(w.strike(700, 400, head(w, 5)).hits.includes(fly));
  assert.ok(!w.pending.length);
});

/** The queen alone, standing still in the given spot. */
function court(round, seed = 1, at = { x: 700, y: 400 }) {
  const w = new World({ ...ROUNDS[5], queenHits: 99, ...round }, bounds, { attractors, rng: seeded(seed) });
  const queen = w.bugs.find((b) => b.type === 'queen');
  w.bugs = [queen];
  w.pending = [];
  const pose = (to = at) => Object.assign(queen, { ...to, z: 0, state: 'idle', timer: 9, target: null, landing: null });
  pose();
  return { w, queen, pose, strike: () => w.strike(queen.x, queen.y, head(w, 5)) };
}

test('in a hideout strikes do not hurt the queen, but they do swat the flies around her', () => {
  const { w, queen, pose, strike } = court({ shieldChance: 0 });
  pose(w.hideouts[0]);
  const fly = Object.assign(w.spawn('fly'), { x: queen.x + 5, y: queen.y, z: 0, state: 'idle', timer: 9 });
  const s = strike();
  assert.deepEqual([s.blocked, s.hurt, s.hits, queen.hitsLeft], ['hideout', [], [fly], 99]);
  w.hideouts = [];
  assert.deepEqual([strike().blocked, queen.hitsLeft], [null, 98]);
});

test('the shield stays up for a moment, and the next strike after it always hurts', () => {
  const { w, queen, pose, strike } = court({ hideouts: 0, shieldChance: 1 });
  for (let i = 1; i <= 5; i++) {
    pose();
    assert.equal(strike().blocked, 'shield');
    pose();
    assert.equal(strike().blocked, 'shield', 'it is still up');
    run(w, SHIELD_SECONDS + 0.1);
    pose();
    const s = strike();
    assert.deepEqual([s.blocked, s.hurt, queen.hitsLeft], [null, [queen], 99 - i]);
    w.bugs = [queen];
  }
});

test('the shield takes a random part of the strikes', () => {
  const { w, queen, pose, strike } = court({ hideouts: 0, queenHits: 9999 });
  let blocked = 0;
  for (let i = 0; i < 1000; i++) {
    pose();
    w.bugs = [queen];
    if (strike().blocked) blocked++;
    queen.shield = 0;
  }
  // 35% of the strikes that may be blocked, and one that may not after each block: 0.35 / 1.35
  assert.ok(blocked > 210 && blocked < 310, `${blocked}`);
});

test('the queen uses her hideouts, but never sits in one for long', () => {
  let hidden = 0;
  let total = 0;
  for (let seed = 1; seed <= 10; seed++) {
    const { w, queen } = court({}, seed);
    let stay = 0;
    for (let t = 0; t < 60; t += 1 / 60) {
      w.update(1 / 60);
      const safe = w.isHidden(queen);
      stay = safe ? stay + 1 / 60 : 0;
      total++;
      if (safe) hidden++;
      assert.ok(stay < HIDEOUT.stay + 2.5, `seed ${seed}: ${stay} s`);
    }
  }
  assert.ok(hidden / total > 0.15 && hidden / total < 0.5, `${hidden / total}`);
});

test('the spray does not keep the queen in a hideout for longer', () => {
  let long = 0;
  let stays = 0;
  for (let seed = 1; seed <= 40; seed++) {
    const { w, queen } = court({ upgrades: [], specials: [] }, seed);
    let stay = 0;
    for (let t = 0; t < 60; t += 1 / 60) {
      w.active.spray = 5;
      w.update(1 / 60);
      if (w.isHidden(queen)) { stay += 1 / 60; continue; }
      if (stay) stays++;
      if (stay > HIDEOUT.stay + 1.5) long++;
      stay = 0;
    }
  }
  assert.ok(stays > 80 && long / stays < 0.1, `${long} of ${stays}`);
});

test('hideouts fit on every screen without overlapping, only in the boss round, also after it was turned', () => {
  const wide = { w: 915, h: 412, top: 76 };
  const tall = { w: 412, h: 780, top: 76 };
  ROUNDS.forEach((r, i) => assert.equal(make(i).hideouts.length, r.boss ? 2 : 0));
  for (const [from, to] of [[wide, tall], [tall, wide], [bounds, bounds]]) {
    for (let seed = 1; seed <= 20; seed++) {
      const w = new World(ROUNDS[5], from, { attractors, rng: seeded(seed) });
      const fit = () => {
        const { w: right, h: bottom, top } = w.bounds;
        const [a, b] = w.hideouts;
        return Math.hypot(a.x - b.x, a.y - b.y) >= a.r + b.r
          && w.hideouts.every(({ x, y, r }) => x >= r && x <= right - r && y >= top + r && y <= bottom - r);
      };
      assert.ok(fit(), `seed ${seed}`);
      w.setBounds(to);
      assert.ok(fit(), `seed ${seed}, turned`);
    }
  }
});
