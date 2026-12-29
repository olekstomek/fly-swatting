// The swatter: drawing and strike animation.
// side 'front'  = on the player's side, hits the screen (drawn above the bugs),
// side 'inside' = in the monitor, hits the glass from within (mirrored, below the bugs).
export const TILT = 0.36;

export class Swatter {
  constructor() { this.t = 1; }

  hit() { this.t = 0; }

  update(dt) { this.t = Math.min(1, this.t + dt / 0.26); }

  get striking() { return this.t < 1; }

  /** 0 = raised, 1 = pressed against the screen */
  get press() {
    if (this.t >= 1) return 0;
    if (this.t < 0.12) return this.t / 0.12;
    if (this.t < 0.42) return 1;
    const k = (this.t - 0.42) / 0.58;
    return 1 - k * k * (3 - 2 * k);
  }

  static head(cfg, u, side) {
    return { w: cfg.w * u, h: cfg.h * u, angle: side === 'inside' ? TILT : -TILT };
  }

  draw(c, x, y, cfg, u, side) {
    const p = this.press;
    const inside = side === 'inside';
    const scale = inside ? 0.86 + 0.14 * p : 1.13 - 0.13 * p;
    const { w, h, angle } = Swatter.head(cfg, u, side);

    if (!inside) {
      // The shadow closes in as the swatter lands.
      const lift = 1 - p;
      c.save();
      c.globalAlpha = 0.16 + 0.16 * p;
      c.translate(x + (6 + 26 * lift) * u, y + (8 + 36 * lift) * u);
      c.rotate(angle);
      paint(c, w, h, u, '#120c08', true);
      c.restore();
    }
    c.save();
    c.translate(x, y);
    c.rotate(angle);
    c.scale(scale, scale);
    if (inside) c.globalAlpha = 0.72 + 0.28 * p;
    paint(c, w, h, u, cfg.color, false);
    c.restore();
  }
}

function paint(c, w, h, u, color, flat) {
  const rr = 26 * u;
  const headPath = () => { c.beginPath(); c.roundRect(-w / 2, -h / 2, w, h, rr); };
  c.lineCap = 'round';

  // wire and handle
  c.strokeStyle = flat ? color : '#8d8a86';
  c.lineWidth = 7 * u;
  c.beginPath();
  c.moveTo(-w * 0.2, h / 2 - 2 * u);
  c.quadraticCurveTo(0, h / 2 + 30 * u, 0, h / 2 + 70 * u);
  c.moveTo(w * 0.2, h / 2 - 2 * u);
  c.quadraticCurveTo(0, h / 2 + 30 * u, 0, h / 2 + 70 * u);
  c.lineTo(0, h / 2 + 330 * u);
  c.stroke();
  c.strokeStyle = color;
  c.lineWidth = 24 * u;
  c.beginPath();
  c.moveTo(0, h / 2 + 250 * u);
  c.lineTo(0, h / 2 + 1500 * u);
  c.stroke();
  if (!flat) {
    c.strokeStyle = 'rgba(255,255,255,0.35)';
    c.lineWidth = 5 * u;
    c.beginPath();
    c.moveTo(-5 * u, h / 2 + 252 * u);
    c.lineTo(-5 * u, h / 2 + 1500 * u);
    c.stroke();
  }

  // mesh: see-through, so you can tell what you are aiming at
  c.save();
  headPath();
  c.clip();
  if (!flat) {
    c.fillStyle = color;
    c.save(); c.globalAlpha *= 0.13; c.fillRect(-w / 2, -h / 2, w, h); c.restore();
  }
  c.strokeStyle = color;
  c.lineWidth = (flat ? 4 : 3.4) * u;
  const n = 8;
  c.beginPath();
  for (let i = 1; i < n; i++) {
    const gx = -w / 2 + (w * i) / n;
    c.moveTo(gx, -h / 2); c.lineTo(gx, h / 2);
  }
  for (let i = 1; i < n + 1; i++) {
    const gy = -h / 2 + (h * i) / (n + 1);
    c.moveTo(-w / 2, gy); c.lineTo(w / 2, gy);
  }
  c.stroke();
  c.restore();

  // frame
  c.strokeStyle = color;
  c.lineWidth = 12 * u;
  headPath();
  c.stroke();
  if (!flat) {
    c.strokeStyle = 'rgba(255,255,255,0.4)';
    c.lineWidth = 2.5 * u;
    c.beginPath();
    c.roundRect(-w / 2 - 2 * u, -h / 2 - 2 * u, w + 4 * u, h + 4 * u, rr);
    c.stroke();
    c.fillStyle = color;
    c.beginPath();
    c.moveTo(-w * 0.3, h / 2);
    c.lineTo(w * 0.3, h / 2);
    c.lineTo(9 * u, h / 2 + 44 * u);
    c.lineTo(-9 * u, h / 2 + 44 * u);
    c.closePath();
    c.fill();
  }
}
