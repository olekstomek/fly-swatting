// Parts shared by the drawings of bugs from above (bugs-art.js) and from below (bugs-belly.js).
export const TAU = Math.PI * 2;

// belly: the pale underside, seen only from below
export const FLY_SKIN = {
  S: { body: '#2c2a2e', shine: '#5d5a63', eye: '#b3271b', belly: '#9a96a2' },
  M: { body: '#20413a', shine: '#56a183', eye: '#c93a22', belly: '#93c4a8' },
  L: { body: '#1c2f5c', shine: '#5a86c9', eye: '#d14a2a', belly: '#9dbbe6' },
};

export const GOLD_SKIN = { body: '#d08a0a', shine: '#fff0a0', eye: '#7a1f12', belly: '#ffe98a', wing: 'rgba(255,226,120,0.6)' };
export const CLOCK_SKIN = { body: '#4a2a6b', shine: '#b48ae0', eye: '#e8a91c', belly: '#cdb0ee' };
export const QUEEN_SKIN = { body: '#3a1236', shine: '#b04a94', eye: '#e8a91c', belly: '#e0a0d2', wing: 'rgba(240,205,235,0.55)' };
export const HORSEFLY_SKIN = { body: '#4b3a2c', shine: '#a08a6c', eye: '#2f9e62', belly: '#d9b36a' };

/** A horsefly is drawn bigger than its radius. */
export const HORSEFLY_SCALE = 1.16;

export function ellipse(c, x, y, rx, ry, rot = 0) {
  c.beginPath();
  c.ellipse(x, y, rx, ry, rot, 0, TAU);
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

export function wings(c, bug, { len, wid, fold, fill, veins }) {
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

export function deadEye(c, x, y, s) {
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

export function antennae(c, x, len, color) {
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

export function stripes(c, clip, color, xs, width) {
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

export function eyesPlain(c, bug, x, y, s) {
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

/** Turning rays, so that the golden fly stands out in the crowd. */
export function goldGlow(c, bug) {
  if (bug.dead) return;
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

export function stopwatch(c, bug) {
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

/** After the first strike the horsefly wears a plaster. */
export function bigPlaster(c) {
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

export function queenAbdomen(c) {
  c.fillStyle = '#5a1d50';
  ellipse(c, -0.72, 0, 0.78, 0.62);
  c.fill();
  c.strokeStyle = '#e8a91c';
  c.lineWidth = 0.07;
  c.beginPath();
  for (const x of [-1.2, -0.95, -0.7]) { c.moveTo(x, -0.44); c.quadraticCurveTo(x - 0.14, 0, x, 0.44); }
  c.stroke();
}

/** One more with every fifth of her strength gone. */
export function queenPlasters(c, bug) {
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
}

export function crown(c) {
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

/** With the sting. */
export function waspAbdomen(c) {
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
}

export function beeAbdomen(c) {
  const abdomen = () => ellipse(c, -0.5, 0, 0.66, 0.54);
  c.fillStyle = '#e39a1d';
  abdomen(); c.fill();
  stripes(c, abdomen, '#4a2a12', [-0.2, -0.55, -0.9], 0.17);
}

/** Short hairs around the thorax. */
export function beeFur(c) {
  c.strokeStyle = '#d58a22';
  c.lineWidth = 0.07;
  c.lineCap = 'round';
  c.beginPath();
  for (let a = 0; a < TAU; a += TAU / 22) {
    c.moveTo(0.2 + Math.cos(a) * 0.38, Math.sin(a) * 0.4);
    c.lineTo(0.2 + Math.cos(a) * 0.54, Math.sin(a) * 0.56);
  }
  c.stroke();
}

/** The red wing cases of a ladybug. open: 0 = closed, 1 = spread for flight */
export function wingCases(c, open) {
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
}
