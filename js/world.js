// Bug simulation: walking, flying, landing, startling and hits.
// It never touches the DOM, so it runs in Node too (tests/world.test.js).
import { HITS_NEEDED, POINTS, SIZES, SPECIAL_EVERY, STAY } from './config.js';
import { isProtected } from './rules.js';

const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const angleDiff = (a, b) => ((((a - b) % TAU) + TAU * 1.5) % TAU) - Math.PI;

// How each species moves. The skittish ones flee from strikes and from a hovering swatter.
const MOVES = {
  fly: { walk: 1, air: 1, turn: 7, jitter: 5.5, idle: [0.25, 1.3], airTime: [0.8, 2.6], skittish: true },
  gold: { walk: 1.7, air: 1.3, turn: 9, jitter: 6, idle: [0.3, 0.9], airTime: [0.6, 1.4], skittish: true },
  clock: { walk: 1.2, air: 1.1, turn: 7, jitter: 5, idle: [0.3, 1.1], airTime: [0.7, 1.8], skittish: true },
  horsefly: { walk: 0.8, air: 1.1, turn: 5, jitter: 4, idle: [0.5, 1.6], airTime: [0.8, 2] },
  wasp: { walk: 0.8, air: 1.05, turn: 9, jitter: 9, idle: [0.2, 0.8], airTime: [1.5, 4] },
  bee: { walk: 0.55, air: 0.7, turn: 4, jitter: 3, idle: [0.6, 1.8], airTime: [1.5, 3.5] },
  ladybug: { walk: 0.5, air: 0.6, turn: 3, jitter: 1.5, idle: [0.5, 2], airTime: [1, 2] },
};

const FLYING_CORE = 0.6; // only the middle of the swatter catches a flying bug

export class World {
  constructor(round, bounds, { attractors = [], rng = Math.random } = {}) {
    this.round = round;
    this.rng = rng;
    this.bugs = [];
    this.pending = []; // bugs waiting to fly in
    this.specialEvery = round.specialEvery ?? SPECIAL_EVERY;
    this.specialIn = this.range(...this.specialEvery);
    this.nextId = 1;
    this.hoverTime = 0;
    this.tempo = round.tempo ?? 1;
    this.setBounds(bounds, attractors);
    for (const [type, n] of Object.entries(round.count)) {
      for (let i = 0; i < n; i++) this.spawn(type, true);
    }
  }

  /** bounds: { w, h, top } in pixels; attractors: 0..1 points that bugs like. */
  setBounds(bounds, attractors = this.attractorsNorm) {
    const old = this.bounds;
    this.bounds = bounds;
    this.u = unitFor(bounds.w, bounds.h);
    this.attractorsNorm = attractors;
    this.attractors = attractors.map((a) => ({
      x: a.x * bounds.w,
      y: Math.max(a.y * bounds.h, bounds.top + 40 * this.u),
      r: (a.r ?? 70) * this.u,
    }));
    if (!old) return;
    for (const b of this.bugs) {
      b.x *= bounds.w / old.w;
      b.y *= bounds.h / old.h;
      b.r = SIZES[b.size].r * this.u;
      b.target = null;
    }
  }

  range(a, b) { return a + (b - a) * this.rng(); }
  pick(list) { return list[Math.floor(this.rng() * list.length)]; }

  pickSize(type) {
    const sizes = Object.keys(POINTS[type]);
    if (sizes.length === 1) return sizes[0];
    if (type === 'fly' && this.round.flySize) return this.round.flySize;
    let roll = this.rng();
    for (const key of sizes) {
      if ((roll -= SIZES[key].weight) <= 0) return key;
    }
    return 'M';
  }

  spawn(type, initial = false) {
    const { w, h, top } = this.bounds;
    const size = this.pickSize(type);
    const r = SIZES[size].r * this.u;
    const bug = {
      id: this.nextId++, type, size, r,
      heading: this.range(0, TAU),
      speed: 0, z: 0, phase: this.range(0, 10), wing: this.range(0, 10),
      state: 'walk', timer: this.range(0.5, 4), target: null, panic: false,
      hitsLeft: HITS_NEEDED[type] ?? 1, stay: STAY[type] ?? Infinity,
      variant: this.rng(), x: 0, y: 0,
    };
    if (initial && this.rng() < 0.6) {
      bug.x = this.range(r * 2, w - r * 2);
      bug.y = this.range(top + r * 2, h - r * 2);
    } else {
      const side = Math.floor(this.rng() * 4);
      bug.x = side === 0 ? -r * 3 : side === 1 ? w + r * 3 : this.range(0, w);
      bug.y = side === 2 ? -r * 3 : side === 3 ? h + r * 3 : this.range(top, h);
      bug.heading = Math.atan2(h / 2 - bug.y, w / 2 - bug.x);
      this.takeOff(bug, this.range(0.2, 1.2));
      bug.z = 1;
    }
    this.bugs.push(bug);
    return bug;
  }

  /** Sends in a special bug that is not on screen yet. Returns it, or null when they are all here. */
  spawnSpecial() {
    const absent = this.round.specials.filter((type) => !this.bugs.some((b) => b.type === type));
    return absent.length ? this.spawn(this.pick(absent)) : null;
  }

  /** Where a bug feels like going next. Flies are drawn to food and to each other. */
  pickTarget(bug) {
    const { w, h, top } = this.bounds;
    const m = bug.r * 2;
    const roll = this.rng();
    const { gather } = this.round;
    let x = this.range(m, w - m);
    let y = this.range(top + m, h - m);
    if (roll < gather && this.attractors.length) {
      const a = this.pick(this.attractors);
      const ang = this.range(0, TAU);
      const d = a.r * Math.sqrt(this.rng());
      x = a.x + Math.cos(ang) * d;
      y = a.y + Math.sin(ang) * d;
    } else if (roll < gather * 1.4 && bug.type === 'fly') {
      const mates = this.bugs.filter((b) => b !== bug && b.type === 'fly' && b.z < 0.2);
      if (mates.length) {
        const mate = this.pick(mates);
        x = mate.x + this.range(-60, 60) * this.u;
        y = mate.y + this.range(-60, 60) * this.u;
      }
    }
    return { x: clamp(x, m, w - m), y: clamp(y, top + m, h - m) };
  }

  takeOff(bug, airTime, panic = false) {
    bug.state = 'air';
    bug.panic = panic;
    bug.timer = airTime;
    bug.target = null;
  }

  /** Skittish bugs close to a strike take off for a random time. */
  startle(x, y) {
    const reach = this.round.startle * this.u;
    if (!reach) return 0;
    let count = 0;
    for (const b of this.bugs) {
      if (!MOVES[b.type].skittish || Math.hypot(b.x - x, b.y - y) > reach) continue;
      this.takeOff(b, this.range(1.2, 4.5), true);
      b.heading = Math.atan2(b.y - y, b.x - x) + this.range(-0.5, 0.5);
      b.speed = this.round.air * this.u * 1.6;
      count++;
    }
    return count;
  }

  /**
   * A strike: removes the swatted bugs (`hits`) from the world. Bugs that need another strike stay in it (`hurt`),
   * but it knocks them off the ground. Also returns the number of startled flies.
   */
  strike(x, y, head) {
    const under = this.bugs.filter((b) => isUnderSwatter(b, x, y, head));
    for (const b of under) b.hitsLeft--;
    const hits = under.filter((b) => b.hitsLeft <= 0);
    const hurt = under.filter((b) => b.hitsLeft > 0);
    for (const b of hurt) {
      this.takeOff(b, this.range(0.7, 1.4), true);
      b.speed = this.round.air * this.u;
    }
    if (hits.length) {
      this.bugs = this.bugs.filter((b) => !hits.includes(b));
      for (const b of hits) {
        if (!(b.type in this.round.count)) continue; // special bugs come back on their own schedule
        this.pending.push({ type: b.type, in: this.range(0.3, isProtected(b.type) ? 4 : 1.4) });
      }
    }
    return { hits, hurt, startled: this.startle(x, y) };
  }

  /** Returns the special bug that has just arrived, if any. */
  update(dt, pointer = null) {
    let arrived = null;
    if ((this.specialIn -= dt) <= 0) {
      this.specialIn = this.range(...this.specialEvery);
      arrived = this.spawnSpecial();
    }
    for (const p of this.pending) p.in -= dt;
    for (const p of this.pending.filter((p) => p.in <= 0)) this.spawn(p.type);
    this.pending = this.pending.filter((p) => p.in > 0);

    this.updateNerves(dt, pointer);
    for (const b of this.bugs) {
      if ((b.stay -= dt) <= 0) this.leave(b, dt);
      else if (b.state === 'air') this.updateAir(b, dt);
      else this.updateGround(b, dt);
    }
    this.bugs = this.bugs.filter((b) => !b.gone);
    this.separate(dt);
    return arrived;
  }

  /** A special bug whose time is up flies straight off the nearest side and does not come back. */
  leave(b, dt) {
    const { w } = this.bounds;
    if (b.state !== 'air') this.takeOff(b, Infinity);
    b.wing += dt * 60;
    b.z = Math.min(1, b.z + dt * 6);
    b.speed = this.round.air * MOVES[b.type].air * this.u;
    b.heading = b.x < w / 2 ? Math.PI : 0;
    b.x += Math.cos(b.heading) * b.speed * dt;
    b.gone = b.x < -b.r * 3 || b.x > w + b.r * 3;
  }

  /** From round 4: a swatter hovering in one place for too long scares the flies below it. */
  updateNerves(dt, pointer) {
    if (!this.round.nerves || !pointer) { this.hoverTime = 0; return; }
    const last = this.lastPointer;
    const still = last && Math.hypot(pointer.x - last.x, pointer.y - last.y) < 500 * this.u * dt;
    this.hoverTime = still ? this.hoverTime + dt : 0;
    this.lastPointer = { x: pointer.x, y: pointer.y };
    if (this.hoverTime < 0.7) return;
    for (const b of this.bugs) {
      if (!MOVES[b.type].skittish || b.state === 'air') continue;
      if (Math.hypot(b.x - pointer.x, b.y - pointer.y) > 110 * this.u) continue;
      if (this.rng() < this.round.nerves * dt * 2) this.takeOff(b, this.range(0.8, 2.2), true);
    }
  }

  updateGround(b, dt) {
    const mv = MOVES[b.type];
    b.z = Math.max(0, b.z - dt * 5);
    b.timer -= dt;

    if (b.state === 'idle') {
      b.speed = 0;
      b.wing += dt * 2;
      if (b.timer <= 0) {
        if (this.rng() < this.round.flyChance) this.takeOff(b, this.range(...mv.airTime));
        else { b.state = 'walk'; b.timer = this.range(0.8, 3.5); b.target = null; }
      }
      return;
    }

    b.target ??= this.pickTarget(b);
    const dx = b.target.x - b.x;
    const dy = b.target.y - b.y;
    const want = Math.atan2(dy, dx) + Math.sin(b.phase * 0.35 + b.id) * 0.9;
    b.heading += clamp(angleDiff(want, b.heading), -mv.turn * dt * 0.6, mv.turn * dt * 0.6);
    // Flies walk in bursts, the others steadily.
    const burst = b.type === 'fly' ? 0.65 + 0.75 * Math.max(0, Math.sin(b.phase * 0.5 + b.id * 2)) : 1;
    b.speed = this.tempo * this.round.walk * mv.walk * burst * this.u;
    b.x += Math.cos(b.heading) * b.speed * dt;
    b.y += Math.sin(b.heading) * b.speed * dt;
    b.phase += dt * (4 + b.speed / (b.r * 0.35));
    if (b.timer <= 0 || Math.hypot(dx, dy) < b.r) {
      b.state = 'idle';
      b.timer = this.range(...mv.idle);
    }
  }

  updateAir(b, dt) {
    const mv = MOVES[b.type];
    const { w, h, top } = this.bounds;
    b.timer -= dt;
    b.wing += dt * 60;
    const landing = b.timer <= 0;

    if (landing && !b.landing) { b.landing = this.pickTarget(b); b.panic = false; }
    if (!landing) {
      b.landing = null;
      // Startled flies may leave the screen, the others circle within it.
      if (!b.target || Math.hypot(b.target.x - b.x, b.target.y - b.y) < 60 * this.u) {
        b.target = { x: this.range(0, w), y: this.range(top, h) };
        if (b.panic) {
          const d = 420 * this.u;
          b.target = { x: b.x + Math.cos(b.heading) * d, y: b.y + Math.sin(b.heading) * d };
        }
      }
    }
    const t = landing ? b.landing : b.target;
    const dist = Math.hypot(t.x - b.x, t.y - b.y);
    const near = landing ? clamp(dist / (130 * this.u), 0.22, 1) : 1;
    b.z += clamp((landing && dist < 90 * this.u ? 0.15 : 1) - b.z, -dt * 4, dt * 6);

    const cruise = this.tempo * this.round.air * mv.air * this.u * (b.panic ? 1.7 : 1) * near;
    b.speed += (cruise - b.speed) * Math.min(1, dt * 6);
    const want = Math.atan2(t.y - b.y, t.x - b.x);
    const turn = mv.turn * (landing ? 1.6 : 0.8) * dt;
    b.heading += clamp(angleDiff(want, b.heading), -turn, turn);
    b.heading += this.range(-1, 1) * mv.jitter * Math.sqrt(dt) * 0.35 * near;
    b.x += Math.cos(b.heading) * b.speed * dt;
    b.y += Math.sin(b.heading) * b.speed * dt;

    // Do not fly off forever.
    const pad = 140 * this.u;
    b.x = clamp(b.x, -pad, w + pad);
    b.y = clamp(b.y, -pad, h + pad);

    if (landing && dist < Math.max(10 * this.u, b.speed * dt * 1.5)) {
      b.state = 'idle';
      b.timer = this.range(0.2, 0.9);
      b.landing = null;
      b.target = null;
    }
  }

  /** Grounded bugs gently push apart so they do not stand on one another. */
  separate(dt) {
    const g = this.bugs.filter((b) => b.state !== 'air');
    for (let i = 0; i < g.length; i++) {
      for (let j = i + 1; j < g.length; j++) {
        const a = g[i];
        const b = g[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy) || 1;
        const min = (a.r + b.r) * 1.15;
        if (d >= min) continue;
        const push = Math.min((min - d) * 0.5, 60 * this.u * dt);
        a.x -= (dx / d) * push; a.y -= (dy / d) * push;
        b.x += (dx / d) * push; b.y += (dy / d) * push;
      }
    }
  }
}

export const unitFor = (w, h) => clamp(Math.min(w / 1200, h / 760), 0.55, 1.6);

/** head: { w, h, angle } in pixels. Tested in the local space of the swatter head. */
export function isUnderSwatter(bug, x, y, head) {
  const c = Math.cos(-head.angle);
  const s = Math.sin(-head.angle);
  const dx = bug.x - x;
  const dy = bug.y - y;
  const lx = Math.abs(dx * c - dy * s);
  const ly = Math.abs(dx * s + dy * c);
  const flying = bug.z > 0.4;
  const k = flying ? FLYING_CORE : 1;
  const margin = flying ? 0 : bug.r * 0.45;
  return lx <= (head.w / 2) * k + margin && ly <= (head.h / 2) * k + margin;
}
