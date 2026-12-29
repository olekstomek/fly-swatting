// Bug drawing on canvas. Local space: bug radius = 1, head towards +x.
import { isProtected } from './rules.js';

const TAU = Math.PI * 2;

const FLY_SKIN = {
  S: { body: '#2c2a2e', shine: '#5d5a63', eye: '#b3271b' },
  M: { body: '#20413a', shine: '#56a183', eye: '#c93a22' },
  L: { body: '#1c2f5c', shine: '#5a86c9', eye: '#d14a2a' },
};

const GOLD_SKIN = { body: '#d08a0a', shine: '#fff0a0', eye: '#7a1f12', wing: 'rgba(255,226,120,0.6)' };
const CLOCK_SKIN = { body: '#4a2a6b', shine: '#b48ae0', eye: '#e8a91c' };
const QUEEN_SKIN = { body: '#3a1236', shine: '#b04a94', eye: '#e8a91c', wing: 'rgba(240,205,235,0.55)' };
const HORSEFLY_SKIN = { body: '#4b3a2c', shine: '#a08a6c', eye: '#2f9e62' };

function ellipse(c, x, y, rx, ry, rot = 0) {
  c.beginPath();
  c.ellipse(x, y, rx, ry, rot, 0, TAU);
}

function legs(c, bug, color, reach, width) {
  c.strokeStyle = color;
  c.lineWidth = width;
  c.lineCap = 'round';
  c.lineJoin = 'round';
  const air = bug.z > 0.4;
  const moving = bug.state === 'walk';
  c.beginPath();
  for (const side of [-1, 1]) {
    [0.42, 0.12, -0.18].forEach((x, i) => {
      const step = moving ? Math.sin(bug.phase + (i % 2 ? Math.PI : 0) + (side > 0 ? Math.PI : 0)) * 0.2 : 0;
      const spread = [0.55, 0.05, -0.55][i];
      // A resting fly rubs its front legs.
      const rub = bug.state === 'idle' && bug.type === 'fly' && i === 0;
      if (rub) {
        const k = Math.sin(bug.wing * 9) * 0.08;
        c.moveTo(x, side * 0.25);
        c.quadraticCurveTo(x + 0.45, side * 0.42, 1.12 + k * side, side * 0.05);
        return;
      }
      const k = air ? 0.6 : 1;
      const kneeX = x + spread * 0.5 + step * 0.5;
      const footX = x + spread * (air ? 0.4 : 1) + step - (air ? 0.35 : 0);
      c.moveTo(x, side * 0.25);
      c.lineTo(kneeX, side * (0.25 + reach * 0.62 * k));
      c.lineTo(footX, side * (0.25 + reach * k));
    });
  }
  c.stroke();
}

function wing(c, side, angle, len, wid, fill, veins) {
  c.save();
  c.translate(0.12, side * 0.16);
  c.rotate(side * angle);
  c.beginPath();
  c.moveTo(0, 0);
  c.bezierCurveTo(-len * 0.3, side * wid * 1.1, -len * 0.95, side * wid * 1.15, -len, side * wid * 0.3);
  c.bezierCurveTo(-len * 0.98, -side * wid * 0.25, -len * 0.4, -side * wid * 0.25, 0, 0);
  c.fillStyle = fill;
  c.fill();
  if (veins) {
    c.strokeStyle = veins;
    c.lineWidth = 0.035;
    c.stroke();
    c.beginPath();
    c.moveTo(-0.05, 0); c.lineTo(-len * 0.88, side * wid * 0.5);
    c.moveTo(-len * 0.35, side * wid * 0.2); c.lineTo(-len * 0.62, side * wid * 0.85);
    c.moveTo(-0.05, 0); c.lineTo(-len * 0.9, side * wid * 0.08);
    c.stroke();
  }
  c.restore();
}

function wings(c, bug, { len, wid, fold, fill, veins }) {
  if (bug.dead) {
    wing(c, 1, 1.0, len, wid, fill, veins);
    wing(c, -1, 0.7, len, wid, fill, veins);
    return;
  }
  if (bug.z <= 0.12) {
    const twitch = bug.state === 'idle' ? Math.max(0, Math.sin(bug.wing * 1.7) - 0.93) * 2 : 0;
    wing(c, 1, fold + twitch, len, wid, fill, veins);
    wing(c, -1, fold + twitch, len, wid, fill, veins);
    return;
  }
  // In flight: a few blended wing phases instead of flicker.
  c.save();
  c.globalAlpha *= 0.5;
  for (const k of [0, 0.35, 0.7]) {
    const a = 0.75 + k + Math.sin(bug.wing + k * 4) * 0.3;
    wing(c, 1, a, len * 0.96, wid, fill, null);
    wing(c, -1, a, len * 0.96, wid, fill, null);
  }
  c.restore();
}

function deadEye(c, x, y, s) {
  c.fillStyle = '#fff8e6';
  ellipse(c, x, y, s * 1.35, s * 1.35);
  c.fill();
  c.strokeStyle = '#1d1b1a';
  c.lineWidth = s * 0.45;
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(x - s * 0.7, y - s * 0.7); c.lineTo(x + s * 0.7, y + s * 0.7);
  c.moveTo(x + s * 0.7, y - s * 0.7); c.lineTo(x - s * 0.7, y + s * 0.7);
  c.stroke();
}

function antennae(c, x, len, color) {
  c.strokeStyle = color;
  c.lineWidth = 0.07;
  c.lineCap = 'round';
  c.beginPath();
  for (const s of [-1, 1]) {
    c.moveTo(x, s * 0.1);
    c.quadraticCurveTo(x + len * 0.6, s * 0.12, x + len, s * 0.42);
  }
  c.stroke();
}

function drawFly(c, bug, skin = FLY_SKIN[bug.size]) {
  const drawWings = () => wings(c, bug, {
    len: 1.42, wid: 0.5, fold: 0.22, fill: skin.wing ?? 'rgba(222,234,240,0.62)', veins: 'rgba(40,45,60,0.6)',
  });
  legs(c, bug, '#1a1819', 0.78, 0.1);
  if (bug.belly) drawWings();
  // abdomen
  let g = c.createRadialGradient(-0.4, -0.15, 0.05, -0.5, 0, 0.75);
  g.addColorStop(0, skin.shine);
  g.addColorStop(1, skin.body);
  c.fillStyle = g;
  ellipse(c, -0.48, 0, 0.6, 0.45);
  c.fill();
  c.strokeStyle = 'rgba(0,0,0,0.35)';
  c.lineWidth = 0.06;
  c.beginPath();
  for (const x of [-0.72, -0.48, -0.24]) {
    c.moveTo(x, -0.36); c.quadraticCurveTo(x - 0.1, 0, x, 0.36);
  }
  c.stroke();
  // thorax
  g = c.createRadialGradient(0.2, -0.14, 0.03, 0.15, 0, 0.5);
  g.addColorStop(0, skin.shine);
  g.addColorStop(1, skin.body);
  c.fillStyle = g;
  ellipse(c, 0.17, 0, 0.42, 0.4);
  c.fill();
  // head and eyes
  c.fillStyle = '#1a1819';
  ellipse(c, 0.62, 0, 0.24, 0.32);
  c.fill();
  if (bug.dead) {
    deadEye(c, 0.68, 0.22, 0.15);
    deadEye(c, 0.68, -0.22, 0.15);
  } else {
    for (const s of [-1, 1]) {
      c.fillStyle = skin.eye;
      ellipse(c, 0.67, s * 0.21, 0.19, 0.2, s * 0.4);
      c.fill();
      c.fillStyle = 'rgba(255,240,220,0.75)';
      ellipse(c, 0.73, s * 0.21 - 0.06, 0.055, 0.05);
      c.fill();
    }
  }
  if (!bug.belly) drawWings();
}

function drawGoldFly(c, bug) {
  if (!bug.dead) {
    // a glow with turning rays, so it stands out in the crowd
    const g = c.createRadialGradient(0, 0, 0.3, 0, 0, 1.9);
    g.addColorStop(0, 'rgba(255,222,90,0.75)');
    g.addColorStop(1, 'rgba(255,222,90,0)');
    c.fillStyle = g;
    ellipse(c, 0, 0, 1.9, 1.9);
    c.fill();
    c.strokeStyle = 'rgba(255,240,170,0.85)';
    c.lineWidth = 0.09;
    c.lineCap = 'round';
    c.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU + bug.phase * 0.08;
      const far = i % 2 ? 1.65 : 1.95;
      c.moveTo(Math.cos(a) * 1.35, Math.sin(a) * 1.35);
      c.lineTo(Math.cos(a) * far, Math.sin(a) * far);
    }
    c.stroke();
  }
  drawFly(c, bug, GOLD_SKIN);
}

/** A fly with a stopwatch strapped to its back. */
function drawClockFly(c, bug) {
  drawFly(c, bug, CLOCK_SKIN);
  c.fillStyle = '#e8a91c';
  c.strokeStyle = '#1d1512';
  c.lineWidth = 0.08;
  c.beginPath(); c.roundRect(0.18, -0.13, 0.28, 0.26, 0.05); c.fill(); c.stroke();
  c.fillStyle = '#fffaf0';
  c.lineWidth = 0.13;
  ellipse(c, -0.36, 0, 0.6, 0.6);
  c.fill();
  c.stroke();
  c.lineWidth = 0.07;
  c.lineCap = 'round';
  c.beginPath();
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU;
    c.moveTo(-0.36 + Math.cos(a) * 0.4, Math.sin(a) * 0.4);
    c.lineTo(-0.36 + Math.cos(a) * 0.48, Math.sin(a) * 0.48);
  }
  c.stroke();
  const a = bug.dead ? 0.6 : bug.phase * 0.35;
  c.lineWidth = 0.1;
  c.beginPath(); c.moveTo(-0.36, 0); c.lineTo(-0.36 + Math.cos(a) * 0.38, Math.sin(a) * 0.38); c.stroke();
  c.strokeStyle = '#c8321d';
  c.beginPath(); c.moveTo(-0.36, 0); c.lineTo(-0.36, -0.26); c.stroke();
}

/** Bigger, striped and green-eyed. After the first strike it wears a plaster. */
function drawHorsefly(c, bug) {
  c.save();
  c.scale(1.16, 1.16);
  drawFly(c, bug, HORSEFLY_SKIN);
  c.fillStyle = '#d9b36a';
  for (const s of [-1, 1]) { ellipse(c, 0.2, s * 0.13, 0.26, 0.05); c.fill(); }
  if (bug.hitsLeft < 2) {
    c.save();
    c.translate(-0.42, 0);
    c.fillStyle = '#ffe3c2';
    c.strokeStyle = '#1d1512';
    c.lineWidth = 0.05;
    for (const a of [0.8, -0.8]) {
      c.save();
      c.rotate(a);
      c.beginPath(); c.roundRect(-0.52, -0.15, 1.04, 0.3, 0.13); c.fill(); c.stroke();
      c.restore();
    }
    c.restore();
  }
  c.restore();
}

/** The queen: a heavy striped abdomen, a crown, and more plasters with every strike. */
function drawQueen(c, bug) {
  c.fillStyle = '#5a1d50';
  ellipse(c, -0.72, 0, 0.78, 0.62);
  c.fill();
  c.strokeStyle = '#e8a91c';
  c.lineWidth = 0.07;
  c.beginPath();
  for (const x of [-1.2, -0.95, -0.7]) { c.moveTo(x, -0.44); c.quadraticCurveTo(x - 0.14, 0, x, 0.44); }
  c.stroke();
  drawFly(c, bug, QUEEN_SKIN);
  const wounds = bug.full ? Math.floor((1 - bug.hitsLeft / bug.full) * 5) : 0;
  for (const [x, y, a] of [[-0.3, 0.2, 0.7], [-0.75, -0.25, -0.5], [0.18, -0.16, 0.3], [-0.95, 0.22, 1]].slice(0, wounds)) {
    c.save();
    c.translate(x, y);
    c.rotate(a);
    c.fillStyle = '#ffe3c2';
    c.strokeStyle = '#1d1512';
    c.lineWidth = 0.035;
    c.beginPath(); c.roundRect(-0.24, -0.075, 0.48, 0.15, 0.06); c.fill(); c.stroke();
    c.restore();
  }
  c.fillStyle = '#ffd45c';
  c.strokeStyle = '#1d1512';
  c.lineWidth = 0.05;
  c.lineJoin = 'round';
  c.beginPath();
  for (const [x, y] of [[0.78, -0.3], [1.2, -0.36], [1.02, -0.16], [1.3, 0], [1.02, 0.16], [1.2, 0.36], [0.78, 0.3]]) c.lineTo(x, y);
  c.closePath();
  c.fill();
  c.stroke();
  c.fillStyle = '#c8321d';
  for (const y of [-0.17, 0, 0.17]) { ellipse(c, 0.89, y, 0.045, 0.045); c.fill(); }
}

function stripes(c, clip, color, xs, width) {
  c.save();
  clip();
  c.clip();
  c.strokeStyle = color;
  c.lineWidth = width;
  c.beginPath();
  for (const x of xs) {
    c.moveTo(x, -0.8); c.quadraticCurveTo(x - 0.16, 0, x, 0.8);
  }
  c.stroke();
  c.restore();
}

function eyesPlain(c, bug, x, y, s) {
  for (const k of [-1, 1]) {
    if (bug.dead) deadEye(c, x, k * y, s);
    else {
      c.fillStyle = '#1d1512';
      ellipse(c, x, k * y, s, s * 1.25);
      c.fill();
      c.fillStyle = 'rgba(255,255,255,0.8)';
      ellipse(c, x + s * 0.3, k * y - s * 0.4, s * 0.3, s * 0.3);
      c.fill();
    }
  }
}

function drawWasp(c, bug) {
  legs(c, bug, '#8a5a10', 0.85, 0.08);
  const abdomen = () => {
    c.beginPath();
    c.moveTo(-0.12, 0);
    c.bezierCurveTo(-0.3, -0.52, -0.95, -0.46, -1.42, 0);
    c.bezierCurveTo(-0.95, 0.46, -0.3, 0.52, -0.12, 0);
  };
  c.strokeStyle = '#1d1512';
  c.lineWidth = 0.09;
  c.beginPath(); c.moveTo(-1.36, 0); c.lineTo(-1.66, 0); c.stroke();
  c.fillStyle = '#ffd21c';
  abdomen(); c.fill();
  stripes(c, abdomen, '#1d1512', [-0.3, -0.62, -0.92, -1.2], 0.15);
  c.strokeStyle = 'rgba(29,21,18,0.8)';
  c.lineWidth = 0.05;
  abdomen(); c.stroke();
  c.fillStyle = '#1d1512';
  ellipse(c, 0.22, 0, 0.4, 0.31);
  c.fill();
  c.strokeStyle = '#ffd21c';
  c.lineWidth = 0.08;
  c.beginPath(); c.arc(0.1, 0, 0.22, -0.9, 0.9); c.stroke();
  c.fillStyle = '#ffd21c';
  ellipse(c, 0.72, 0, 0.21, 0.29);
  c.fill();
  antennae(c, 0.85, 0.45, '#1d1512');
  eyesPlain(c, bug, 0.76, 0.2, 0.1);
  wings(c, bug, { len: 1.35, wid: 0.27, fold: 0.42, fill: 'rgba(255,226,170,0.6)', veins: 'rgba(90,60,20,0.6)' });
}

function drawBee(c, bug) {
  legs(c, bug, '#3a2412', 0.6, 0.11);
  const abdomen = () => ellipse(c, -0.5, 0, 0.66, 0.54);
  c.fillStyle = '#e39a1d';
  abdomen(); c.fill();
  stripes(c, abdomen, '#4a2a12', [-0.2, -0.55, -0.9], 0.17);
  // fur: short hairs around the thorax
  c.strokeStyle = '#d58a22';
  c.lineWidth = 0.07;
  c.lineCap = 'round';
  c.beginPath();
  for (let a = 0; a < TAU; a += TAU / 22) {
    c.moveTo(0.2 + Math.cos(a) * 0.38, Math.sin(a) * 0.4);
    c.lineTo(0.2 + Math.cos(a) * 0.54, Math.sin(a) * 0.56);
  }
  c.stroke();
  const g = c.createRadialGradient(0.2, -0.1, 0.05, 0.2, 0, 0.5);
  g.addColorStop(0, '#f6c768');
  g.addColorStop(1, '#c47a1c');
  c.fillStyle = g;
  ellipse(c, 0.2, 0, 0.45, 0.46);
  c.fill();
  c.fillStyle = '#4a2a12';
  ellipse(c, 0.72, 0, 0.23, 0.3);
  c.fill();
  antennae(c, 0.85, 0.34, '#3a2412');
  eyesPlain(c, bug, 0.78, 0.2, 0.1);
  wings(c, bug, { len: 1.05, wid: 0.36, fold: 0.5, fill: 'rgba(235,246,250,0.72)', veins: 'rgba(80,60,40,0.45)' });
}

function drawLadybug(c, bug) {
  legs(c, bug, '#1d1512', 0.72, 0.1);
  c.fillStyle = '#1d1512';
  ellipse(c, 0.72, 0, 0.3, 0.38);
  c.fill();
  antennae(c, 0.9, 0.3, '#1d1512');
  c.fillStyle = '#fff3dc';
  for (const s of [-1, 1]) { ellipse(c, 0.66, s * 0.27, 0.13, 0.09, s * 0.5); c.fill(); }
  if (bug.dead) { deadEye(c, 0.86, 0.17, 0.1); deadEye(c, 0.86, -0.17, 0.1); }
  const open = bug.z > 0.12 ? Math.min(1, bug.z * 1.4) : 0;
  if (open) {
    c.fillStyle = '#2a201d';
    ellipse(c, -0.15, 0, 0.72, 0.45);
    c.fill();
    wings(c, bug, { len: 1.35, wid: 0.36, fold: 0.5, fill: 'rgba(230,220,200,0.7)', veins: null });
  }
  for (const s of [-1, 1]) {
    c.save();
    c.translate(0.52, 0);
    c.rotate(s * -open * 0.85);
    c.translate(-0.52, 0);
    c.beginPath();
    c.moveTo(0.52, 0);
    c.bezierCurveTo(0.6, s * 0.95, -0.95, s * 1.15, -0.98, 0);
    c.closePath();
    const g = c.createRadialGradient(0, s * 0.25, 0.05, -0.2, s * 0.3, 1);
    g.addColorStop(0, '#ff5a3c');
    g.addColorStop(1, '#b8160f');
    c.fillStyle = g;
    c.fill();
    c.strokeStyle = 'rgba(29,21,18,0.85)';
    c.lineWidth = 0.05;
    c.stroke();
    c.fillStyle = '#1d1512';
    for (const [x, y, r] of [[0.2, 0.42, 0.14], [-0.25, 0.3, 0.15], [-0.6, 0.42, 0.12]]) {
      ellipse(c, x, s * y, r, r * 0.95);
      c.fill();
    }
    c.restore();
  }
  if (!open) {
    c.fillStyle = '#1d1512';
    ellipse(c, 0.42, 0, 0.13, 0.15);
    c.fill();
  }
}

const ART = {
  fly: (c, bug) => drawFly(c, bug), gold: drawGoldFly, clock: drawClockFly, horsefly: drawHorsefly, queen: drawQueen,
  wasp: drawWasp, bee: drawBee, ladybug: drawLadybug,
};

/** Draws a bug at (x, y) with radius r. Used by labels, decals and the game itself. */
export function drawBugAt(c, bug, x, y, r, heading) {
  c.save();
  c.translate(x, y);
  c.rotate(heading);
  c.scale(r, r);
  ART[bug.type](c, bug);
  c.restore();
}

export function drawBugShadow(c, bug, u) {
  c.fillStyle = `rgba(20,14,10,${0.3 - bug.z * 0.16})`;
  c.save();
  c.translate(bug.x + (4 + bug.z * 30) * u, bug.y + (5 + bug.z * 42) * u);
  c.rotate(bug.heading);
  ellipse(c, -bug.r * 0.15, 0, bug.r * 1.05, bug.r * 0.6);
  c.fill();
  c.restore();
}

export function drawBug(c, bug) {
  drawBugAt(c, bug, bug.x, bug.y, bug.r * (1 + bug.z * 0.28), bug.heading);
}

const GLINT = {
  fly: 'rgba(255,92,60,0.75)', gold: 'rgba(255,214,70,0.95)', clock: 'rgba(196,150,255,0.9)', horsefly: 'rgba(90,230,150,0.85)', queen: 'rgba(255,214,70,0.95)',
};

/** Eye glint in the dark (night round), drawn above the darkness. */
export function drawEyeGlint(c, bug) {
  if (isProtected(bug.type)) return;
  const cos = Math.cos(bug.heading);
  const sin = Math.sin(bug.heading);
  c.fillStyle = GLINT[bug.type];
  for (const s of [-1, 1]) {
    const lx = 0.68 * bug.r;
    const ly = s * 0.24 * bug.r;
    ellipse(c, bug.x + lx * cos - ly * sin, bug.y + lx * sin + ly * cos, bug.r * 0.13, bug.r * 0.13);
    c.fill();
  }
}

/** Pre-rendered dead bug with its splat, so it is not redrawn every frame. */
export function makeDecal(bug, { splat, dpr, rng = Math.random }) {
  const size = Math.ceil(bug.r * 6);
  const cv = document.createElement('canvas');
  cv.width = cv.height = Math.ceil(size * dpr);
  const c = cv.getContext('2d');
  c.scale(dpr, dpr);
  c.translate(size / 2, size / 2);
  if (splat) {
    const n = 11;
    const pts = Array.from({ length: n }, (_, i) => {
      const a = (i / n) * TAU;
      const d = bug.r * (i % 2 ? 1 + rng() * 0.35 : 1.45 + rng() * 0.9);
      return [Math.cos(a) * d, Math.sin(a) * d];
    });
    c.fillStyle = 'rgba(124,142,38,0.72)';
    c.beginPath();
    pts.forEach(([x, y], i) => {
      const [nx, ny] = pts[(i + 1) % n];
      if (i === 0) c.moveTo((x + nx) / 2, (y + ny) / 2);
      const [mx, my] = pts[(i + 2) % n];
      c.quadraticCurveTo(nx, ny, (nx + mx) / 2, (ny + my) / 2);
    });
    c.fill();
    for (let i = 0; i < 6; i++) {
      const a = rng() * TAU;
      const d = bug.r * (1.7 + rng());
      ellipse(c, Math.cos(a) * d, Math.sin(a) * d, bug.r * (0.06 + rng() * 0.12), bug.r * 0.1);
      c.fill();
    }
  }
  drawBugAt(c, { ...bug, z: 0, state: 'dead', dead: true }, 0, 0, bug.r, bug.heading);
  return { image: cv, size };
}
