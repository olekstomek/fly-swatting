import test from 'node:test';
import assert from 'node:assert/strict';
import { ROUNDS } from '../js/config.js';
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
const run = (w, seconds, dt = 1 / 60) => { for (let t = 0; t < seconds; t += dt) w.update(dt); };

test('w rundach 1 i 2 są wyłącznie muchy, od 3 także owady pod ochroną', () => {
  ROUNDS.forEach((r, i) => {
    const guarded = make(i).bugs.filter((b) => isProtected(b.type));
    assert.equal(guarded.length > 0, i >= 2, r.name);
  });
});

test('owady żyją w granicach ekranu, chodzą i latają, a pozycje są liczbami', () => {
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

test('trafiony owad znika ze świata, więc nie policzy się drugi raz, a potem wlatuje nowy', () => {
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

test('runda 1 nie płoszy, runda 2 płoszy sąsiadki, a te wracają na ekran', () => {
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

test('lecącego owada łapie tylko środek klapki', () => {
  const h = { w: 100, h: 100, angle: 0 };
  assert.ok(isUnderSwatter({ x: 45, y: 0, z: 0, r: 10 }, 0, 0, h));
  assert.ok(!isUnderSwatter({ x: 45, y: 0, z: 1, r: 10 }, 0, 0, h));
  assert.ok(isUnderSwatter({ x: 20, y: 0, z: 1, r: 10 }, 0, 0, h));
});

test('w każdej rundzie regularnie zdarzają się dwie muchy pod jedną klapką', () => {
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
    console.log(`# ${r.name}: para much dostępna przez ${Math.round(share * 100)}% czasu`);
    assert.ok(share > 0.35, `${r.name}: ${share}`);
  });
});
