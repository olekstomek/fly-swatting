// Bug simulation: walking, flying, landing, startling and hits.
// It never touches the DOM, so it runs in Node too (tests/world.test.js).
import {
  HIDEOUT, HITS_NEEDED, HONEY, PARCEL_EVERY, PARCEL_STAY, POINTS, QUEEN_CALLS, SHIELD_SECONDS, SIZES, SPECIAL_EVERY, SPRAY_TEMPO, STAY,
  UPGRADES, queenHits,
} from './config.js';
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
  queen: { walk: 1, air: 0.85, turn: 4, jitter: 2.5, idle: [0.4, 1], airTime: [0.8, 1.8] },
  wasp: { walk: 0.8, air: 1.05, turn: 9, jitter: 9, idle: [0.2, 0.8], airTime: [1.5, 4] },
  bee: { walk: 0.55, air: 0.7, turn: 4, jitter: 3, idle: [0.6, 1.8], airTime: [1.5, 3.5] },
  ladybug: { walk: 0.5, air: 0.6, turn: 3, jitter: 1.5, idle: [0.5, 2], airTime: [1, 2] },
};

const FLYING_CORE = 0.6; // only the middle of the swatter catches a flying bug
const likesHoney = (b) => !isProtected(b.type) && b.type !== 'queen';

export class World {
  constructor(round, bounds, { attractors = [], rng = Math.random } = {}) {
    this.round = round;
    this.rng = rng;
    this.bugs = [];
    this.pending = []; // bugs waiting to fly in
    this.specialEvery = round.specialEvery ?? SPECIAL_EVERY;
    this.specialIn = this.range(...this.specialEvery);
    this.parcel = null; // { type, x, y, r, left }
    this.parcelIn = this.range(...PARCEL_EVERY);
    this.active = {}; // working upgrades and the seconds they have left
    this.honey = null; // { x, y, r }
    this.hideouts = []; // { x, y, r }, where the queen is safe
    this.nextId = 1;
    this.hoverTime = 0;
    this.tempo = round.tempo ?? 1;
    this.setBounds(bounds, attractors);
    for (let i = 0; i < (round.hideouts ?? 0); i++) this.addHideout();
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
      // Both were picked for the old size and may be off the new screen, where the bug would circle for good.
      b.target = null;
      b.landing = null;
    }
    for (const thing of [this.parcel, this.honey, ...this.hideouts]) {
      if (!thing) continue;
      thing.x *= bounds.w / old.w;
      thing.y *= bounds.h / old.h;
      thing.r *= this.u / unitFor(old.w, old.h);
    }
    this.fitHideouts();
  }

  /** Where the middle of a hideout may be: all of it on screen and, if there is room, below the health bar. */
  hideoutArea() {
    const { w, h, top } = this.bounds;
    const r = HIDEOUT.r * this.u;
    return { r, left: r, right: w - r, top: Math.min(top + 110 + r, h - r), bottom: h - r };
  }

  /** Puts a hideout away from the others, or as far from them as it can be found when there is little room. */
  addHideout() {
    const { r, left, right, top, bottom } = this.hideoutArea();
    let best = null;
    let room = -1;
    for (let i = 0; i < 30 && room <= r * 2.5; i++) {
      const spot = { x: this.range(left, right), y: this.range(top, bottom), r };
      const gap = Math.min(...this.hideouts.map((o) => Math.hypot(o.x - spot.x, o.y - spot.y)));
      if (gap > room) { best = spot; room = gap; }
    }
    this.hideouts.push(best);
  }

  /** After a change of the screen size: moves hideouts back on screen, and one that now overlaps another elsewhere. */
  fitHideouts() {
    const { left, right, top, bottom } = this.hideoutArea();
    const all = this.hideouts;
    this.hideouts = [];
    for (const o of all) {
      o.x = clamp(o.x, left, right);
      o.y = clamp(o.y, top, bottom);
      if (this.hideouts.some((p) => Math.hypot(p.x - o.x, p.y - o.y) < p.r + o.r)) this.addHideout();
      else this.hideouts.push(o);
    }
  }

  isHidden({ x, y }) { return this.hideouts.some((o) => Math.hypot(o.x - x, o.y - y) < o.r); }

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
      hitsLeft: type === 'queen' ? this.round.queenHits ?? queenHits(60) : HITS_NEEDED[type] ?? 1, stuck: false, called: false,
      shield: 0, shieldSpent: false, hiddenFor: 0, hideIn: 0, // the queen only, see blockOf() and updateHiding()
      stay: STAY[type] ?? Infinity,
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
    bug.full = bug.hitsLeft;
    this.bugs.push(bug);
    return bug;
  }

  /** Sends in a special bug that is not on screen yet. Returns it, or null when they are all here. */
  spawnSpecial() {
    const absent = this.round.specials.filter((type) => !this.bugs.some((b) => b.type === type));
    return absent.length ? this.spawn(this.pick(absent)) : null;
  }

  /** Where a bug feels like going next. Flies are drawn to food and to each other, the queen to her hideouts. */
  pickTarget(bug) {
    if (bug.type !== 'queen' || !this.hideouts.length) return this.pickSpot(bug);
    if (bug.hideIn <= 0 && this.rng() < HIDEOUT.pull) {
      const { x, y, r } = this.pick(this.hideouts);
      const ang = this.range(0, TAU);
      const d = r * 0.5 * this.rng();
      return { x: x + Math.cos(ang) * d, y: y + Math.sin(ang) * d };
    }
    let spot = this.pickSpot(bug);
    for (let i = 0; i < 10 && this.isHidden(spot); i++) spot = this.pickSpot(bug);
    return spot;
  }

  pickSpot(bug) {
    const { w, h, top } = this.bounds;
    const m = bug.r * 2;
    const roll = this.rng();
    const { gather } = this.round;
    let x = this.range(m, w - m);
    let y = this.range(top + m, h - m);
    if (this.honey && likesHoney(bug) && this.rng() < HONEY.pull) {
      const ang = this.range(0, TAU);
      const d = this.honey.r * 0.85 * Math.sqrt(this.rng());
      return { x: this.honey.x + Math.cos(ang) * d, y: this.honey.y + Math.sin(ang) * d };
    }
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
      if (!MOVES[b.type].skittish || b.stuck || Math.hypot(b.x - x, b.y - y) > reach) continue;
      this.takeOff(b, this.range(1.2, 4.5), true);
      b.heading = Math.atan2(b.y - y, b.x - x) + this.range(-0.5, 0.5);
      b.speed = this.round.air * this.u * 1.6;
      count++;
    }
    return count;
  }

  /** What saves the queen from this strike: 'hideout', 'shield' or nothing. After a shield the next strike gets through. */
  blockOf(queen) {
    if (this.isHidden(queen)) return 'hideout';
    if (queen.shield > 0) return 'shield';
    const { shieldChance = 0 } = this.round;
    if (!queen.shieldSpent && shieldChance && this.rng() < shieldChance) {
      queen.shield = SHIELD_SECONDS;
      queen.shieldSpent = true;
      return 'shield';
    }
    queen.shieldSpent = false;
    return null;
  }

  /**
   * A strike: removes the swatted bugs (`hits`) from the world. Bugs that need another strike stay in it (`hurt`),
   * but it knocks them off the ground. Also returns the number of startled flies, the type of the upgrade
   * when the strike opened a parcel, the flies called by the queen, and what saved her if she was under the swatter
   * but came to no harm (`blocked`).
   */
  strike(x, y, head) {
    const core = this.active.electric ? 1 : FLYING_CORE;
    const under = this.bugs.filter((b) => isUnderSwatter(b, x, y, head, core));
    const target = under.find((b) => b.type === 'queen');
    const blocked = target ? this.blockOf(target) : null;
    if (blocked) under.splice(under.indexOf(target), 1);
    for (const b of under) b.hitsLeft--;
    const hits = under.filter((b) => b.hitsLeft <= 0);
    const hurt = under.filter((b) => b.hitsLeft > 0);
    for (const b of blocked === 'shield' ? [...hurt, target] : hurt) {
      b.stuck = false;
      this.takeOff(b, this.range(0.7, 1.4), b.type !== 'queen'); // the queen does not leave the screen
      b.speed = this.round.air * this.u;
    }
    if (hits.length) {
      this.bugs = this.bugs.filter((b) => !hits.includes(b));
      for (const b of hits) {
        // Special bugs come back on their own schedule, the queen and the flies she called do not.
        if (!(b.type in this.round.count) || b.type === 'queen' || b.called) continue;
        this.pending.push({ type: b.type, in: this.range(0.3, isProtected(b.type) ? 4 : 1.4) });
      }
    }
    // Before the call and the parcel: the called flies are not scared, and honey lures even the ones that are.
    const startled = this.startle(x, y);
    const queen = hurt.find((b) => b.type === 'queen');
    const called = queen && queen.hitsLeft % QUEEN_CALLS.every === 0 ? this.callFlies(queen) : 0;
    let opened = null;
    if (this.parcel && isUnderSwatter({ ...this.parcel, z: 0 }, x, y, head)) {
      opened = this.parcel.type;
      this.use(opened, this.parcel);
      this.parcel = null;
    }
    return { hits, hurt, opened, called, startled, blocked };
  }

  callFlies(queen) {
    const flies = this.bugs.filter((b) => b.type === 'fly').length;
    const n = Math.max(0, Math.min(QUEEN_CALLS.flies, QUEEN_CALLS.limit - flies));
    for (let i = 0; i < n; i++) {
      const b = this.spawn('fly');
      Object.assign(b, { called: true, x: queen.x, y: queen.y, heading: this.range(0, TAU) });
    }
    return n;
  }

  /** Starts an upgrade, or starts it again if it is still working. */
  use(type, { x, y }) {
    this.active[type] = UPGRADES[type];
    if (type !== 'honey') return;
    const { w, h, top } = this.bounds;
    const r = HONEY.r * this.u;
    this.honey = { x: clamp(x, r, w - r), y: clamp(y, top + r, h - r), r };
    // Everybody smells it at once: flies take off and choose where to land again.
    for (const b of this.bugs) {
      if (likesHoney(b)) { b.stuck = false; this.takeOff(b, this.range(0.1, 0.8)); }
    }
  }

  updateUpgrades(dt) {
    for (const type of Object.keys(this.active)) {
      if ((this.active[type] -= dt) <= 0) delete this.active[type];
    }
    if (this.honey && !this.active.honey) {
      this.honey = null;
      for (const b of this.bugs) b.stuck = false;
    }
    if (this.parcel && (this.parcel.left -= dt) <= 0) this.parcel = null;
    if (!this.round.upgrades.length || (this.parcelIn -= dt) > 0) return;
    this.parcelIn = this.range(...PARCEL_EVERY);
    const { w, h, top } = this.bounds;
    const r = 34 * this.u;
    this.parcel = {
      type: this.pick(this.round.upgrades), r, left: PARCEL_STAY,
      x: this.range(r * 2, w - r * 2), y: this.range(top + 70 + r, h - r * 2),
    };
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

    this.updateUpgrades(dt);
    this.updateNerves(dt, pointer);
    const slow = this.active.spray ? dt * SPRAY_TEMPO : dt; // for bugs only, the timers above keep real time
    for (const b of this.bugs) {
      if (b.type === 'queen') this.updateHiding(b, dt);
      // The mist does not slow the queen on her way out of a hideout, or it would keep her safe for longer.
      const pace = b.hideIn > 0 && this.isHidden(b) ? dt : slow;
      if ((b.stay -= dt) <= 0) this.leave(b, pace);
      else if (b.state === 'air') this.updateAir(b, pace);
      else this.updateGround(b, pace);
    }
    this.bugs = this.bugs.filter((b) => !b.gone);
    this.separate(dt);
    return arrived;
  }

  /** The queen cannot sit in a hideout for long, and once out she stays out for a while. */
  updateHiding(queen, dt) {
    queen.shield = Math.max(0, queen.shield - dt);
    queen.hideIn = Math.max(0, queen.hideIn - dt);
    queen.hiddenFor = this.isHidden(queen) ? queen.hiddenFor + dt : 0;
    if (queen.hiddenFor < HIDEOUT.stay) return;
    queen.hiddenFor = 0;
    queen.hideIn = HIDEOUT.rest;
    this.takeOff(queen, this.range(...MOVES.queen.airTime));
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
      if (!MOVES[b.type].skittish || b.stuck || b.state === 'air') continue;
      if (Math.hypot(b.x - pointer.x, b.y - pointer.y) > 110 * this.u) continue;
      if (this.rng() < this.round.nerves * dt * 2) this.takeOff(b, this.range(0.8, 2.2), true);
    }
  }

  updateGround(b, dt) {
    const mv = MOVES[b.type];
    b.z = Math.max(0, b.z - dt * 5);
    b.timer -= dt;
    if (this.honey && likesHoney(b) && Math.hypot(b.x - this.honey.x, b.y - this.honey.y) < this.honey.r) {
      Object.assign(b, { stuck: true, state: 'idle', speed: 0, target: null });
      b.timer = Math.max(b.timer, 0.3);
      b.wing += dt * 6; // it struggles
      return;
    }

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
    const g = this.bugs.filter((b) => b.state !== 'air' && !b.stuck);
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
export function isUnderSwatter(bug, x, y, head, core = FLYING_CORE) {
  const c = Math.cos(-head.angle);
  const s = Math.sin(-head.angle);
  const dx = bug.x - x;
  const dy = bug.y - y;
  const lx = Math.abs(dx * c - dy * s);
  const ly = Math.abs(dx * s + dy * c);
  const flying = bug.z > 0.4;
  const k = flying ? core : 1;
  const margin = flying ? 0 : bug.r * 0.45;
  return lx <= (head.w / 2) * k + margin && ly <= (head.h / 2) * k + margin;
}
