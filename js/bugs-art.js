// Bug drawing on canvas. Local space: bug radius = 1, head towards +x.
// The drawings here show bugs from above. A bug with `belly` set is on the other side of the glass: see bugs-belly.js.
import { BELLY_ART } from './bugs-belly.js';
import {
  CLOCK_SKIN, FLY_SKIN, GOLD_SKIN, HORSEFLY_SCALE, HORSEFLY_SKIN, QUEEN_SKIN, TAU, antennae, beeAbdomen, beeFur, bigPlaster,
  crown, deadEye, ellipse, eyesPlain, goldGlow, queenAbdomen, queenPlasters, stopwatch, waspAbdomen, wingCases, wings,
} from './bugs-parts.js';
import { isProtected } from './rules.js';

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

function drawFly(c, bug, skin = FLY_SKIN[bug.size]) {
  legs(c, bug, '#1a1819', 0.78, 0.1);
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
  wings(c, bug, { len: 1.42, wid: 0.5, fold: 0.22, fill: skin.wing ?? 'rgba(222,234,240,0.62)', veins: 'rgba(40,45,60,0.6)' });
}

function drawGoldFly(c, bug) {
  goldGlow(c, bug);
  drawFly(c, bug, GOLD_SKIN);
}

/** A fly with a stopwatch strapped to its back. */
function drawClockFly(c, bug) {
  drawFly(c, bug, CLOCK_SKIN);
  stopwatch(c, bug);
}

/** Bigger, striped and green-eyed. After the first strike it wears a plaster. */
function drawHorsefly(c, bug) {
  c.save();
  c.scale(HORSEFLY_SCALE, HORSEFLY_SCALE);
  drawFly(c, bug, HORSEFLY_SKIN);
  c.fillStyle = '#d9b36a';
  for (const s of [-1, 1]) { ellipse(c, 0.2, s * 0.13, 0.26, 0.05); c.fill(); }
  if (bug.hitsLeft < 2) bigPlaster(c);
  c.restore();
}

/** The queen: a heavy striped abdomen, a crown, and more plasters with every strike. */
function drawQueen(c, bug) {
  queenAbdomen(c);
  drawFly(c, bug, QUEEN_SKIN);
  queenPlasters(c, bug);
  crown(c);
}

function drawWasp(c, bug) {
  legs(c, bug, '#8a5a10', 0.85, 0.08);
  waspAbdomen(c);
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
  beeAbdomen(c);
  beeFur(c);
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
  wingCases(c, open);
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
  if (bug.belly && bug.dead) c.scale(1.08, 1.2); // squashed against the glass
  (bug.belly ? BELLY_ART : ART)[bug.type](c, bug);
  c.restore();
}

export function drawBugShadow(c, bug, u) {
  if (bug.belly) { drawDeepShadow(c, bug, u); return; }
  c.fillStyle = `rgba(20,14,10,${0.3 - bug.z * 0.16})`;
  c.save();
  c.translate(bug.x + (4 + bug.z * 30) * u, bug.y + (5 + bug.z * 42) * u);
  c.rotate(bug.heading);
  ellipse(c, -bug.r * 0.15, 0, bug.r * 1.05, bug.r * 0.6);
  c.fill();
  c.restore();
}

/** Behind the glass the scene is far away, so the shadow is too, and it is blurred. In flight the bug gets closer to it. */
function drawDeepShadow(c, bug, u) {
  const dark = 0.34 + bug.z * 0.08;
  c.save();
  c.translate(bug.x + (20 - bug.z * 11) * u, bug.y + (29 - bug.z * 16) * u);
  c.rotate(bug.heading);
  c.scale(bug.r * 1.5, bug.r * 1.05);
  const g = c.createRadialGradient(-0.1, 0, 0.15 + bug.z * 0.35, -0.1, 0, 1);
  g.addColorStop(0, `rgba(20,14,10,${dark})`);
  g.addColorStop(1, 'rgba(20,14,10,0)');
  c.fillStyle = g;
  ellipse(c, -0.1, 0, 1, 1);
  c.fill();
  c.restore();
}

/** A flying bug comes closer to the player, or moves away when it takes off from the other side of the glass. */
export function drawBug(c, bug) {
  drawBugAt(c, bug, bug.x, bug.y, bug.r * (1 + bug.z * (bug.belly ? -0.12 : 0.28)), bug.heading);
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

/** On the other side of the glass some of the splat is squeezed between the bug and the player. */
function smears(c, r, rng) {
  for (let i = 0; i < 5; i++) {
    const a = rng() * TAU;
    const d = r * (0.3 + rng() * 0.75);
    c.fillStyle = 'rgba(150,170,56,0.5)';
    ellipse(c, Math.cos(a) * d, Math.sin(a) * d, r * (0.14 + rng() * 0.16), r * (0.1 + rng() * 0.1), a);
    c.fill();
    c.fillStyle = 'rgba(255,255,240,0.55)';
    ellipse(c, Math.cos(a) * d - r * 0.05, Math.sin(a) * d - r * 0.05, r * 0.05, r * 0.03, a);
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
  if (splat && bug.belly) smears(c, bug.r, rng);
  return { image: cv, size };
}
