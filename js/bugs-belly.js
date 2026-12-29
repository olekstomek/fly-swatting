// Bugs seen from below, through the glass they walk on: belly, six legs with joints, and feet that stick to it.
// Local space as in bugs-art.js: bug radius = 1, head towards +x. No DOM here, so the gait can be tested in Node.
import {
  CLOCK_SKIN, FLY_SKIN, GOLD_SKIN, HORSEFLY_SCALE, HORSEFLY_SKIN, QUEEN_SKIN, TAU, antennae, beeAbdomen, beeFur, bigPlaster,
  crown, deadEye, ellipse, eyesPlain, goldGlow, queenAbdomen, queenPlasters, stopwatch, waspAbdomen, wingCases, wings,
} from './bugs-parts.js';

// Front, middle and hind leg: where it starts on the belly and where the foot rests.
const LEGS = [
  { hip: [0.36, 0.1], foot: [0.92, 0.74] },
  { hip: [0.15, 0.13], foot: [0.12, 1.02] },
  { hip: [-0.06, 0.1], foot: [-0.88, 0.86] },
];

/**
 * How far a foot swings to the front and to the back of its resting place. It matches the way the bug covers in half
 * a step (see the phase in World.updateGround), so a foot on the glass stays in one place while the body moves over it.
 */
export function stride(bug) {
  if (!bug.speed || !bug.r) return 0.25;
  const v = bug.speed / bug.r;
  const scale = bug.type === 'horsefly' ? HORSEFLY_SCALE : 1;
  return Math.min(0.42, (Math.PI * v) / (4 + v / 0.35) / 2 / scale);
}

/**
 * Leg `i` (0 = front) on a side (-1 or 1). Insects walk on two sets of three legs: one set holds the glass
 * while the other is in the air. lift: 0 = on the glass, 1 = highest.
 */
export function legPose(bug, i, side, reach = 1) {
  const { hip: [hx, hy], foot: [fx, fy] } = LEGS[i];
  let x = fx;
  let y = fy * reach;
  let lift = 0;
  if (bug.dead) {
    x += 0.22 * Math.sin(i * 2.3 + side); // flattened, every leg its own way
    y *= 1.12;
  } else if (bug.state === 'air' || bug.z > 0.4) {
    // Folded back in flight, and stretched out again just before landing. No foot touches the glass until the bug lands.
    const fold = Math.min(1, bug.z / 0.4);
    x -= (x * 0.45 + 0.32) * fold;
    y *= 1 - 0.38 * fold;
    lift = 1;
  } else if (bug.state === 'walk') {
    const turn = (bug.phase / TAU + ((i + (side > 0 ? 1 : 0)) % 2) / 2) % 1;
    const holds = turn < 0.5;
    x += stride(bug) * (holds ? 1 - 4 * turn : 4 * turn - 3);
    lift = holds ? 0 : Math.sin((turn - 0.5) * TAU);
    y *= 1 - lift * 0.1;
  } else if (bug.state === 'idle' && bug.type === 'fly' && i === 0) {
    x = 1.12 + side * Math.sin(bug.wing * 9) * 0.08; // a resting fly rubs its front legs
    y = 0.07;
    lift = 1;
  }
  const knee = [hx + (x - hx) * 0.42 + (i === 2 ? -0.05 : 0.08), hy + (y - hy) * 0.62 + 0.1];
  return { hip: [hx, side * hy], knee: [knee[0], side * knee[1]], foot: [x, side * y], lift };
}

function legs(c, bug, { color, joint, reach = 1, width = 0.13 }) {
  const poses = [];
  for (const side of [-1, 1]) for (let i = 0; i < 3; i++) poses.push(legPose(bug, i, side, reach));
  c.lineCap = 'round';
  c.lineJoin = 'round';
  // feet pressed to the glass
  c.fillStyle = 'rgba(255,250,232,0.6)';
  for (const { foot: [x, y], lift } of poses) {
    if (lift > 0) continue;
    ellipse(c, x, y, 0.17, 0.14);
    c.fill();
  }
  // a thin light edge keeps the legs visible on the dark belly and on dark scenes
  for (const [style, extra] of [['rgba(255,246,224,0.5)', 0.07], [color, 0]]) {
    c.strokeStyle = style;
    c.lineWidth = width + extra;
    c.beginPath();
    for (const { hip, knee } of poses) { c.moveTo(...hip); c.lineTo(...knee); }
    c.stroke();
    c.lineWidth = width * 0.62 + extra;
    c.beginPath();
    for (const { knee, foot } of poses) { c.moveTo(...knee); c.lineTo(...foot); }
    c.stroke();
  }
  c.fillStyle = color;
  for (const { foot: [x, y], lift } of poses) { ellipse(c, x, y, lift > 0 ? 0.06 : 0.095, lift > 0 ? 0.06 : 0.08); c.fill(); }
  c.fillStyle = joint;
  for (const { hip, knee } of poses) {
    ellipse(c, hip[0], hip[1], width * 0.62, width * 0.52);
    c.fill();
    ellipse(c, knee[0], knee[1], width * 0.42, width * 0.42);
    c.fill();
  }
}

/** Soft plates across a belly. */
function plates(c, xs, half, color) {
  c.strokeStyle = color;
  c.lineWidth = 0.055;
  c.lineCap = 'round';
  c.beginPath();
  for (const x of xs) { c.moveTo(x, -half); c.quadraticCurveTo(x + 0.09, 0, x, half); }
  c.stroke();
}

function flyBody(c, bug, skin) {
  wings(c, bug, { len: 1.46, wid: 0.5, fold: 0.36, fill: skin.wing ?? 'rgba(222,234,240,0.62)', veins: 'rgba(40,45,60,0.6)' });
  c.fillStyle = skin.body;
  ellipse(c, -0.5, 0, 0.62, 0.48);
  c.fill();
  ellipse(c, 0.17, 0, 0.43, 0.41);
  c.fill();
  // the pale underside, with a dark rim left around it
  const g = c.createRadialGradient(-0.5, 0, 0.1, -0.5, 0, 0.56);
  g.addColorStop(0, skin.belly);
  g.addColorStop(1, skin.shine);
  c.fillStyle = g;
  ellipse(c, -0.5, 0, 0.5, 0.35);
  c.fill();
  plates(c, [-0.8, -0.6, -0.4, -0.2], 0.26, skin.body);
  // head: big eyes on the sides and the mouth in the middle
  c.fillStyle = '#1a1819';
  ellipse(c, 0.62, 0, 0.24, 0.32);
  c.fill();
  for (const s of [-1, 1]) {
    if (bug.dead) { deadEye(c, 0.68, s * 0.23, 0.15); continue; }
    c.fillStyle = skin.eye;
    ellipse(c, 0.66, s * 0.25, 0.18, 0.17, s * 0.4);
    c.fill();
  }
  const reach = bug.state === 'idle' ? 0.05 * Math.sin(bug.wing * 3) : 0; // it tastes the glass
  c.strokeStyle = '#d9b48a';
  c.lineWidth = 0.09;
  c.lineCap = 'round';
  c.beginPath(); c.moveTo(0.56, 0); c.lineTo(0.76 + reach, 0); c.stroke();
  c.fillStyle = '#d9b48a';
  ellipse(c, 0.8 + reach, 0, 0.07, 0.11);
  c.fill();
}

const flyLegs = (c, bug, skin) => legs(c, bug, { color: '#1a1819', joint: skin.belly });

function drawFly(c, bug, skin = FLY_SKIN[bug.size]) {
  flyBody(c, bug, skin);
  flyLegs(c, bug, skin);
}

function drawGoldFly(c, bug) {
  goldGlow(c, bug);
  drawFly(c, bug, GOLD_SKIN);
}

/** On this side the stopwatch hangs under the belly: on the back it would be hidden, and it tells what the fly brings. */
function drawClockFly(c, bug) {
  flyBody(c, bug, CLOCK_SKIN);
  stopwatch(c, bug);
  flyLegs(c, bug, CLOCK_SKIN);
}

function drawHorsefly(c, bug) {
  c.save();
  c.scale(HORSEFLY_SCALE, HORSEFLY_SCALE);
  flyBody(c, bug, HORSEFLY_SKIN);
  if (bug.hitsLeft < 2) bigPlaster(c);
  flyLegs(c, bug, HORSEFLY_SKIN);
  c.restore();
}

function drawQueen(c, bug) {
  queenAbdomen(c);
  flyBody(c, bug, QUEEN_SKIN);
  queenPlasters(c, bug);
  flyLegs(c, bug, QUEEN_SKIN);
  crown(c);
}

function drawWasp(c, bug) {
  wings(c, bug, { len: 1.35, wid: 0.27, fold: 0.6, fill: 'rgba(255,226,170,0.6)', veins: 'rgba(90,60,20,0.6)' });
  waspAbdomen(c);
  c.fillStyle = '#1d1512';
  ellipse(c, 0.22, 0, 0.4, 0.31);
  c.fill();
  c.fillStyle = '#ffd21c';
  for (const s of [-1, 1]) { ellipse(c, 0.4, s * 0.16, 0.1, 0.06, s * 0.5); c.fill(); }
  ellipse(c, 0.72, 0, 0.21, 0.29);
  c.fill();
  antennae(c, 0.85, 0.45, '#1d1512');
  eyesPlain(c, bug, 0.74, 0.22, 0.09);
  jaws(c, 0.86);
  legs(c, bug, { color: '#8a5a10', joint: '#ffd21c', reach: 1.06, width: 0.11 });
}

function jaws(c, x) {
  c.strokeStyle = '#1d1512';
  c.lineWidth = 0.06;
  c.lineCap = 'round';
  c.beginPath();
  for (const s of [-1, 1]) { c.moveTo(x - 0.08, s * 0.1); c.quadraticCurveTo(x + 0.06, s * 0.1, x + 0.06, s * 0.02); }
  c.stroke();
}

function drawBee(c, bug) {
  wings(c, bug, { len: 1.05, wid: 0.36, fold: 0.75, fill: 'rgba(235,246,250,0.72)', veins: 'rgba(80,60,40,0.45)' });
  beeAbdomen(c);
  beeFur(c);
  c.fillStyle = '#c98a35';
  ellipse(c, 0.2, 0, 0.45, 0.46);
  c.fill();
  c.fillStyle = '#4a2a12';
  ellipse(c, 0.72, 0, 0.23, 0.3);
  c.fill();
  antennae(c, 0.85, 0.34, '#3a2412');
  eyesPlain(c, bug, 0.76, 0.22, 0.09);
  legs(c, bug, { color: '#3a2412', joint: '#e39a1d', reach: 0.86, width: 0.14 });
  // pollen baskets on the hind legs
  c.fillStyle = '#ffcf33';
  c.strokeStyle = '#a86a10';
  c.lineWidth = 0.04;
  for (const s of [-1, 1]) {
    const { knee, foot } = legPose(bug, 2, s, 0.86);
    ellipse(c, (knee[0] + foot[0]) / 2, (knee[1] + foot[1]) / 2, 0.17, 0.12, s * 2.6);
    c.fill();
    c.stroke();
  }
}

/** The belly of a real ladybug is black. The wing cases show around it, so that it is not taken for a fly. */
function drawLadybug(c, bug) {
  const open = bug.z > 0.12 ? Math.min(1, bug.z * 1.4) : 0;
  wingCases(c, open);
  if (open) wings(c, bug, { len: 1.35, wid: 0.36, fold: 0.5, fill: 'rgba(230,220,200,0.7)', veins: null });
  c.fillStyle = '#1d1512';
  ellipse(c, 0.72, 0, 0.3, 0.38);
  c.fill();
  antennae(c, 0.9, 0.3, '#1d1512');
  c.fillStyle = '#fff3dc';
  for (const s of [-1, 1]) { ellipse(c, 0.7, s * 0.27, 0.13, 0.09, s * 0.5); c.fill(); }
  if (bug.dead) { deadEye(c, 0.86, 0.17, 0.1); deadEye(c, 0.86, -0.17, 0.1); }
  c.fillStyle = '#2a201d';
  ellipse(c, -0.08, 0, 0.5, 0.3);
  c.fill();
  plates(c, [-0.42, -0.28, -0.14], 0.17, '#8a6a58');
  legs(c, bug, { color: '#1d1512', joint: '#8a6a58', reach: 0.98, width: 0.1 });
}

export const BELLY_ART = {
  fly: (c, bug) => drawFly(c, bug), gold: drawGoldFly, clock: drawClockFly, horsefly: drawHorsefly, queen: drawQueen,
  wasp: drawWasp, bee: drawBee, ladybug: drawLadybug,
};
