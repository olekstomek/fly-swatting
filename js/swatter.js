// The swatter: drawing and strike animation.
// side 'front'  = on the player's side, hits the screen (drawn above the bugs),
// side 'inside' = in the monitor, flies up from the scene and hits the glass from within (mirrored, below the bugs).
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

  /** style: one of the looks in SWATTERS (achievements.js) */
  draw(c, x, y, cfg, u, side, style = 'classic') {
    const p = this.press;
    const inside = side === 'inside';
    const scale = inside ? 0.8 + 0.2 * p : 1.13 - 0.13 * p;
    const { w, h, angle } = Swatter.head(cfg, u, side);

    if (!inside) {
      // The shadow closes in as the swatter lands.
      const lift = 1 - p;
      c.save();
      c.globalAlpha = 0.16 + 0.16 * p;
      c.translate(x + (6 + 26 * lift) * u, y + (8 + 36 * lift) * u);
      c.rotate(angle);
      paint(c, w, h, u, '#120c08', true, style, p);
      c.restore();
    } else {
      // The shadow stays on the scene: it moves away and blurs as the swatter leaves for the glass.
      c.save();
      c.globalAlpha = 0.09 - 0.025 * p;
      c.translate(x + (9 + 15 * p) * u, y + (13 + 21 * p) * u);
      c.rotate(angle);
      c.scale(scale, scale);
      for (const k of [-1, 0, 1]) {
        c.save();
        c.translate(k * (2 + 5 * p) * u, k * (1 + 3 * p) * u);
        paint(c, w, h, u, '#120c08', true, style, p);
        c.restore();
      }
      c.restore();
    }
    c.save();
    c.translate(x, y);
    c.rotate(angle);
    c.scale(scale, scale);
    if (inside) c.globalAlpha = 0.72 + 0.28 * p;
    paint(c, w, h, u, cfg.color, false, style, p);
    c.restore();
  }
}

const STYLES = { classic: paintClassic, golden: paintGolden, slipper: paintSlipper, pan: paintPan, newspaper: paintNewspaper, racket: paintRacket };

/** `flat` draws a one-colour shadow. Solid swatters are see-through until they land, so the player can aim. */
function paint(c, w, h, u, color, flat, style, press) {
  (STYLES[style] ?? paintClassic)(c, w, h, u, color, flat, 0.45 + 0.5 * press);
}

/** Swatter alone, for the picker in the menu: fits a box of the given height, head at the top. */
export function drawSwatterIcon(c, style, x, y, size, color) {
  const u = size / 330;
  c.save();
  c.translate(x, y - size * 0.16);
  paint(c, 150 * u, 172 * u, u, color, false, style, 1);
  c.restore();
}

function handle(c, h, u, color, flat, { from = 0, width = 24 } = {}) {
  c.lineCap = 'round';
  c.strokeStyle = color;
  c.lineWidth = width * u;
  c.beginPath();
  c.moveTo(0, h / 2 + from * u);
  c.lineTo(0, h / 2 + 1500 * u);
  c.stroke();
  if (flat) return;
  c.strokeStyle = 'rgba(255,255,255,0.3)';
  c.lineWidth = 5 * u;
  c.beginPath();
  c.moveTo(-width * 0.2 * u, h / 2 + from * u);
  c.lineTo(-width * 0.2 * u, h / 2 + 1500 * u);
  c.stroke();
}

function paintGolden(c, w, h, u, color, flat) {
  paintClassic(c, w, h, u, flat ? color : '#e0a010', flat);
  if (flat) return;
  c.fillStyle = '#c8321d';
  for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    c.beginPath(); c.arc(x * (w / 2 - 9 * u), y * (h / 2 - 9 * u), 8 * u, 0, Math.PI * 2); c.fill();
  }
  c.fillStyle = '#fff3b0';
  c.strokeStyle = '#8a5a00';
  c.lineWidth = 3 * u;
  c.beginPath();
  for (const [x, y] of [[-30, 0], [-36, -34], [-15, -17], [0, -42], [15, -17], [36, -34], [30, 0]]) c.lineTo(x * u, -h / 2 + (y + 2) * u);
  c.closePath();
  c.fill();
  c.stroke();
}

function paintSlipper(c, w, h, u, color, flat, alpha) {
  const sole = () => {
    c.beginPath();
    c.moveTo(-w * 0.34, h * 0.5);
    c.bezierCurveTo(-w * 0.42, h * 0.1, -w * 0.52, -h * 0.05, -w * 0.5, -h * 0.25);
    c.bezierCurveTo(-w * 0.46, -h * 0.58, w * 0.46, -h * 0.58, w * 0.5, -h * 0.25);
    c.bezierCurveTo(w * 0.52, -h * 0.05, w * 0.42, h * 0.1, w * 0.34, h * 0.5);
    c.bezierCurveTo(w * 0.3, h * 0.78, -w * 0.3, h * 0.78, -w * 0.34, h * 0.5);
  };
  c.save();
  sole();
  if (flat) { c.fillStyle = color; c.fill(); c.restore(); return; }
  c.save();
  c.globalAlpha *= alpha;
  c.fillStyle = '#e9c790';
  c.fill();
  c.clip();
  c.fillStyle = color;
  c.beginPath();
  c.moveTo(-w, -h * 0.22);
  c.quadraticCurveTo(0, -h * 0.42, w, -h * 0.22);
  c.lineTo(w, h * 0.12);
  c.quadraticCurveTo(0, -h * 0.06, -w, h * 0.12);
  c.fill();
  c.fillStyle = 'rgba(255,248,232,0.85)';
  for (const x of [-0.3, 0, 0.3]) { c.beginPath(); c.arc(w * x, -h * (0.13 + 0.04 * (x === 0)), 11 * u, 0, Math.PI * 2); c.fill(); }
  c.restore();
  sole();
  c.strokeStyle = '#5b3a1e';
  c.lineWidth = 8 * u;
  c.stroke();
  c.restore();
}

function paintPan(c, w, h, u, color, flat, alpha) {
  handle(c, h, u, flat ? color : '#2c2a2e', flat, { from: 4, width: 30 });
  c.beginPath();
  c.ellipse(0, 0, w * 0.54, h * 0.52, 0, 0, Math.PI * 2);
  if (flat) { c.fillStyle = color; c.fill(); return; }
  c.save();
  c.globalAlpha *= alpha;
  c.fillStyle = '#3d4148';
  c.fill();
  c.restore();
  c.strokeStyle = '#1d1b1a';
  c.lineWidth = 11 * u;
  c.stroke();
  c.strokeStyle = 'rgba(255,255,255,0.35)';
  c.lineWidth = 5 * u;
  c.beginPath(); c.ellipse(0, 0, w * 0.42, h * 0.4, 0, 3.4, 4.9); c.stroke();
}

function paintNewspaper(c, w, h, u, color, flat, alpha) {
  handle(c, h, u, flat ? color : '#d9d2c2', flat, { width: 46 });
  c.beginPath();
  c.rect(-w / 2, -h / 2, w, h);
  if (flat) { c.fillStyle = color; c.fill(); return; }
  c.save();
  c.globalAlpha *= alpha;
  c.fillStyle = '#f4efe2';
  c.fill();
  c.fillStyle = '#1d1b1a';
  c.fillRect(-w * 0.42, -h * 0.42, w * 0.84, h * 0.13);
  c.fillStyle = 'rgba(29,27,26,0.55)';
  for (let i = 0; i < 6; i++) {
    c.fillRect(-w * 0.42, -h * 0.2 + i * h * 0.105, w * 0.38, h * 0.035);
    if (i > 2) c.fillRect(w * 0.04, -h * 0.2 + i * h * 0.105, w * 0.38, h * 0.035);
  }
  c.fillStyle = color;
  c.fillRect(w * 0.04, -h * 0.2, w * 0.38, h * 0.25);
  c.restore();
  c.strokeStyle = '#6e675a';
  c.lineWidth = 5 * u;
  c.strokeRect(-w / 2, -h / 2, w, h);
}

function paintRacket(c, w, h, u, color, flat) {
  handle(c, h, u, flat ? color : '#5b3a1e', flat, { from: 70, width: 30 });
  c.strokeStyle = color;
  c.lineWidth = 11 * u;
  c.beginPath();
  c.moveTo(-w * 0.3, h * 0.4); c.lineTo(0, h / 2 + 80 * u); c.lineTo(w * 0.3, h * 0.4);
  c.stroke();
  const head = () => { c.beginPath(); c.ellipse(0, 0, w * 0.54, h * 0.52, 0, 0, Math.PI * 2); };
  c.save();
  head();
  c.clip();
  c.strokeStyle = flat ? color : '#fff8e8';
  c.lineWidth = 2.6 * u;
  c.beginPath();
  for (let i = -5; i <= 5; i++) {
    c.moveTo(i * w * 0.1, -h); c.lineTo(i * w * 0.1, h);
    c.moveTo(-w, i * h * 0.1); c.lineTo(w, i * h * 0.1);
  }
  c.stroke();
  c.restore();
  head();
  c.strokeStyle = color;
  c.lineWidth = 14 * u;
  c.stroke();
  if (flat) return;
  c.strokeStyle = 'rgba(255,255,255,0.4)';
  c.lineWidth = 3 * u;
  c.stroke();
}

function paintClassic(c, w, h, u, color, flat) {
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
