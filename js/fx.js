// Effects: comic words, particles, impact ring, falling bugs and marks left on the screen.
import { drawBugAt, makeDecal } from './bugs-art.js';
import { isProtected } from './rules.js';

const TAU = Math.PI * 2;
const rand = (a, b) => a + (b - a) * Math.random();
const pick = (l) => l[Math.floor(Math.random() * l.length)];
const MAX_DECALS = 34;

export class Effects {
  constructor(font) {
    this.font = font;
    this.reduced = false;
    this.clear();
  }

  clear() {
    this.texts = [];
    this.parts = [];
    this.rings = [];
    this.falling = [];
    this.decals = [];
    this.shake = 0;
  }

  word(text, x, y, { size = 44, color = '#fff', stroke = '#1d1b1a', life = 0.75, rise = 40, tilt = rand(-0.2, 0.2), delay = 0, tag = '' } = {}) {
    this.texts.push({ text, x, y, size, color, stroke, life, max: life, rise, tilt, delay, tag });
  }

  /** Removes the words shown with this tag before they fade out. */
  unword(tag) {
    this.texts = this.texts.filter((t) => t.tag !== tag);
  }

  impact(x, y, u, kind) {
    this.rings.push({ x, y, t: 0, r: (kind === 'miss' ? 90 : 140) * u, soft: kind === 'miss' });
    if (!this.reduced && kind !== 'miss') this.shake = ['single', 'hurt', 'blocked'].includes(kind) ? 0.45 : 1;
  }

  burst(x, y, u, colors, n, power = 1) {
    if (this.reduced) n = Math.ceil(n / 3);
    for (let i = 0; i < n; i++) {
      const a = rand(0, TAU);
      const v = rand(80, 420) * u * power;
      this.parts.push({
        x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60 * u,
        r: rand(2, 6) * u, color: pick(colors), life: rand(0.35, 0.8), max: 0.8, g: 700 * u, rect: false, rot: 0, vr: 0,
      });
    }
  }

  confetti(w, u) {
    const n = this.reduced ? 20 : 110;
    for (let i = 0; i < n; i++) {
      this.parts.push({
        x: rand(0, w), y: rand(-160, -10) * u, vx: rand(-60, 60) * u, vy: rand(120, 340) * u,
        r: rand(4, 9) * u, color: pick(['#d2371f', '#e8a91c', '#1f6b8f', '#3d8b37', '#fff3d6']),
        life: rand(1.6, 3), max: 3, g: 60 * u, rect: true, rot: rand(0, TAU), vr: rand(-8, 8),
      });
    }
  }

  /** A hit bug either drops to the bottom or stays stuck to the screen, at random. */
  killed(bug, u, floor, dpr) {
    const splat = !isProtected(bug.type);
    if (Math.random() < 0.5) {
      this.falling.push({
        bug: { ...bug, dead: true, state: 'dead', z: 0 }, x: bug.x, y: bug.y, rot: bug.heading,
        vx: rand(-130, 130) * u, vy: rand(-420, -180) * u, vr: rand(-9, 9),
        floor: floor - bug.r * rand(0.5, 1.5), bounces: 0, g: 1700 * u, dpr,
        stuck: bug.belly ? 0.18 : 0, // squashed against the glass for a moment before it drops
      });
      if (splat) this.addDecal(bug, bug.x, bug.y, { splat: true, dpr, ghost: true });
    } else {
      this.addDecal(bug, bug.x, bug.y, { splat, dpr });
    }
  }

  addDecal(bug, x, y, { splat, dpr, ghost = false }) {
    // ghost: just the small stain of a bug that fell off
    const d = ghost
      ? { ghost, r: bug.r * 0.5, spots: Array.from({ length: 5 }, () => [rand(-1.6, 1.6), rand(-1.6, 1.6), rand(0.25, 0.8)]) }
      : makeDecal(bug, { splat, dpr });
    this.decals.push({ ...d, x, y, age: 0, fade: 0 });
  }

  update(dt) {
    this.shake = Math.max(0, this.shake - dt * 5);
    for (const t of this.texts) { if (t.delay > 0) t.delay -= dt; else t.life -= dt; }
    this.texts = this.texts.filter((t) => t.life > 0);
    for (const p of this.parts) {
      p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt; p.rot += p.vr * dt;
    }
    this.parts = this.parts.filter((p) => p.life > 0);
    for (const r of this.rings) r.t += dt / 0.32;
    this.rings = this.rings.filter((r) => r.t < 1);

    for (const f of this.falling) {
      if ((f.stuck -= dt) > 0) continue;
      f.vy += f.g * dt; f.x += f.vx * dt; f.y += f.vy * dt; f.rot += f.vr * dt;
      if (f.y > f.floor && f.vy > 0) {
        f.y = f.floor; f.vy *= -0.32; f.vx *= 0.5; f.vr *= 0.4;
        f.done = ++f.bounces > 2;
        if (f.done) this.addDecal({ ...f.bug, heading: f.rot }, f.x, f.y, { splat: false, dpr: f.dpr });
      }
    }
    this.falling = this.falling.filter((f) => !f.done);

    // The oldest marks fade so they do not hide live flies.
    const extra = this.decals.length - MAX_DECALS;
    this.decals.forEach((d, i) => { d.age += dt; if (i < extra || d.age > 25) d.fade += dt; });
    this.decals = this.decals.filter((d) => d.fade < 1);
  }

  drawBelow(c) {
    for (const d of this.decals) {
      const settled = d.age > 1.2 ? 0.72 : 1; // crisp when fresh, then recedes
      c.globalAlpha = settled * (1 - d.fade);
      if (d.ghost) {
        c.fillStyle = 'rgba(124,142,38,0.7)';
        for (const [sx, sy, s] of d.spots) {
          c.beginPath(); c.arc(d.x + sx * d.r, d.y + sy * d.r, d.r * s, 0, TAU); c.fill();
        }
      } else {
        c.drawImage(d.image, d.x - d.size / 2, d.y - d.size / 2, d.size, d.size);
      }
    }
    c.globalAlpha = 1;
  }

  drawAbove(c, u) {
    for (const r of this.rings) {
      c.strokeStyle = `rgba(255,248,226,${(1 - r.t) * (r.soft ? 0.45 : 0.9)})`;
      c.lineWidth = (1 - r.t) * 14 * u + 1;
      c.beginPath(); c.arc(r.x, r.y, r.r * (0.45 + 0.75 * Math.sqrt(r.t)), 0, TAU); c.stroke();
    }
    for (const f of this.falling) drawBugAt(c, f.bug, f.x, f.y, f.bug.r, f.rot);
    for (const p of this.parts) {
      c.globalAlpha = Math.min(1, p.life / 0.3);
      c.fillStyle = p.color;
      if (p.rect) {
        c.save(); c.translate(p.x, p.y); c.rotate(p.rot);
        c.fillRect(-p.r, -p.r * 0.5, p.r * 2, p.r); c.restore();
      } else {
        c.beginPath(); c.arc(p.x, p.y, p.r, 0, TAU); c.fill();
      }
    }
    c.globalAlpha = 1;
  }

  drawTexts(c, u, w, top = 0) {
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.lineJoin = 'round';
    for (const t of this.texts) {
      if (t.delay > 0) continue;
      const age = 1 - t.life / t.max;
      const pop = this.reduced ? 1 : age < 0.18 ? 0.5 + (age / 0.18) * 0.65 : 1.15 - Math.min(0.15, (age - 0.18) * 0.6);
      c.save();
      c.font = `${t.size * u}px ${this.font}`;
      const stroke = t.size * u * 0.24;
      const full = c.measureText(t.text).width * 1.15 + stroke;
      const fit = Math.min(1, (w - 24) / full); // long words shrink on narrow screens
      const half = (full * fit) / 2 + 8;
      const x = Math.max(half, Math.min(w - half, t.x)); // keep the word inside the screen
      c.translate(x, Math.max(top + t.size * u * 0.7, t.y - age * t.rise * u));
      c.rotate(t.tilt);
      c.scale(pop * fit, pop * fit);
      c.globalAlpha = Math.min(1, t.life / (t.max * 0.35));
      c.strokeStyle = t.stroke;
      c.lineWidth = stroke;
      c.strokeText(t.text, 0, 0);
      c.fillStyle = t.color;
      c.fillText(t.text, 0, 0);
      c.restore();
    }
  }
}
