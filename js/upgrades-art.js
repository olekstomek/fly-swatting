// Drawing of parcels, working upgrades and what belongs to the queen: hideouts, the shield and the health bar.
const TAU = Math.PI * 2;
const INK = '#1d1b1a';

const COLORS = { honey: '#e8a91c', electric: '#7fd8ff', spray: '#9bd46a' };

/** Icon in a square of side 2 around the origin. */
function icon(c, type) {
  c.lineJoin = 'round';
  c.lineCap = 'round';
  c.strokeStyle = INK;
  c.lineWidth = 0.16;
  c.fillStyle = COLORS[type];
  c.beginPath();
  if (type === 'honey') {
    c.moveTo(0, -0.85);
    c.bezierCurveTo(0.3, -0.3, 0.68, 0.02, 0.68, 0.35);
    c.arc(0, 0.3, 0.68, 0.07, Math.PI - 0.07);
    c.bezierCurveTo(-0.68, 0.02, -0.3, -0.3, 0, -0.85);
  } else if (type === 'electric') {
    for (const [x, y] of [[0.2, -0.9], [-0.55, 0.12], [-0.05, 0.12], [-0.2, 0.9], [0.55, -0.18], [0.05, -0.18]]) c.lineTo(x, y);
    c.closePath();
  } else {
    c.roundRect(-0.35, -0.3, 0.7, 1.15, 0.12);
    c.roundRect(-0.18, -0.72, 0.36, 0.42, 0.06);
  }
  c.fill();
  c.stroke();
  if (type === 'spray') {
    c.beginPath();
    for (const y of [-0.85, -0.55, -0.25]) { c.moveTo(-0.45, -0.55); c.lineTo(-0.85, y); }
    c.stroke();
  }
}

export function drawParcel(c, parcel, time, still) {
  const { x, y, r, type, left } = parcel;
  if (left < 1.5 && !still && Math.sin(time * 22) > 0.3) return; // blinks before it disappears
  c.save();
  c.translate(x, y);
  c.fillStyle = 'rgba(255,240,170,0.5)';
  c.beginPath(); c.arc(0, 0, r * 1.5, 0, TAU); c.fill();
  if (!still) c.rotate(Math.sin(time * 5) * 0.08);
  c.scale(r, r);
  c.fillStyle = '#c98d4e';
  c.strokeStyle = INK;
  c.lineWidth = 0.1;
  c.beginPath(); c.roundRect(-1, -0.85, 2, 1.7, 0.08); c.fill(); c.stroke();
  c.fillStyle = '#e9c790';
  c.fillRect(-0.95, -0.8, 1.9, 0.3);
  c.fillStyle = '#f7ead0';
  c.beginPath(); c.arc(0, 0.12, 0.62, 0, TAU); c.fill(); c.stroke();
  c.translate(0, 0.12);
  c.scale(0.46, 0.46);
  icon(c, type);
  c.restore();
}

export function drawHoney(c, honey, left) {
  const { x, y, r } = honey;
  c.save();
  c.translate(x, y);
  c.globalAlpha = Math.min(1, left * 2) * 0.82;
  const g = c.createRadialGradient(-r * 0.3, -r * 0.35, r * 0.1, 0, 0, r * 1.05);
  g.addColorStop(0, '#ffd968');
  g.addColorStop(1, '#c97a0c');
  c.fillStyle = g;
  c.strokeStyle = 'rgba(120,64,4,0.8)';
  c.lineWidth = r * 0.03;
  c.beginPath();
  for (let i = 0; i <= 40; i++) {
    const a = (i / 40) * TAU;
    const d = r * (1 + Math.sin(a * 5) * 0.05 + Math.sin(a * 3 + 1) * 0.05);
    c.lineTo(Math.cos(a) * d, Math.sin(a) * d);
  }
  c.closePath();
  c.fill();
  c.stroke();
  c.fillStyle = 'rgba(255,255,255,0.5)';
  c.beginPath(); c.ellipse(-r * 0.4, -r * 0.5, r * 0.24, r * 0.09, -0.6, 0, TAU); c.fill();
  c.restore();
}

/** Green mist over the whole screen while the spray works. */
export function drawMist(c, w, h, left) {
  c.fillStyle = `rgba(150,215,110,${0.2 * Math.min(1, left)})`;
  c.fillRect(0, 0, w, h);
}

/** Sparks around the head of the electric swatter; `still` keeps them from flickering. */
export function drawSparks(c, x, y, head, u, still) {
  c.save();
  c.translate(x, y);
  c.rotate(head.angle);
  c.strokeStyle = '#bff0ff';
  c.lineWidth = 3 * u;
  c.lineJoin = 'round';
  c.shadowColor = '#3fc3ff';
  c.shadowBlur = 12 * u;
  const jitter = () => (still ? 0 : (Math.random() - 0.5) * 16 * u);
  c.beginPath();
  for (const [ax, ay, bx, by] of [[-1, -1, 1, -1], [1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1]]) {
    for (let i = 0; i <= 6; i++) {
      const k = i / 6;
      const px = (ax + (bx - ax) * k) * head.w * 0.5 + jitter();
      const py = (ay + (by - ay) * k) * head.h * 0.5 + jitter();
      if (i) c.lineTo(px, py); else c.moveTo(px, py);
    }
  }
  c.stroke();
  c.restore();
}

/** Working upgrades in the top right corner, each with a ring that shows the time left. */
export function drawBadges(c, active, full, w, top) {
  Object.entries(active).forEach(([type, left], i) => {
    const x = w - 32 - i * 52;
    const y = top + 34;
    c.save();
    c.translate(x, y);
    c.fillStyle = '#f7ead0';
    c.strokeStyle = INK;
    c.lineWidth = 3;
    c.beginPath(); c.arc(0, 0, 20, 0, TAU); c.fill(); c.stroke();
    c.strokeStyle = COLORS[type];
    c.lineWidth = 5;
    c.beginPath(); c.arc(0, 0, 16, -TAU / 4, -TAU / 4 + TAU * Math.min(1, left / full[type])); c.stroke();
    c.scale(10, 10);
    icon(c, type);
    c.restore();
  });
}

/** Outline of a shield about 2 high around the origin. */
function shieldPath(c) {
  c.beginPath();
  c.moveTo(0, -1);
  c.quadraticCurveTo(0.45, -0.72, 0.85, -0.74);
  c.bezierCurveTo(0.9, 0.1, 0.6, 0.72, 0, 1.05);
  c.bezierCurveTo(-0.6, 0.72, -0.9, 0.1, -0.85, -0.74);
  c.quadraticCurveTo(-0.45, -0.72, 0, -1);
  c.closePath();
}

/** A purple cloud with a dashed edge and a shield in the middle. */
export function drawHideout(c, { x, y, r }, time, still) {
  c.save();
  c.translate(x, y);
  const g = c.createRadialGradient(0, 0, r * 0.2, 0, 0, r);
  g.addColorStop(0, 'rgba(92,34,120,0.3)');
  g.addColorStop(1, 'rgba(92,34,120,0.68)');
  c.fillStyle = g;
  c.beginPath(); c.arc(0, 0, r, 0, TAU); c.fill();
  c.save();
  c.scale(r * 0.3, r * 0.3);
  shieldPath(c);
  c.fillStyle = 'rgba(240,205,255,0.5)';
  c.fill();
  c.restore();
  c.lineWidth = r * 0.05;
  c.strokeStyle = INK;
  c.beginPath(); c.arc(0, 0, r, 0, TAU); c.stroke();
  if (!still) c.rotate(time * 0.25);
  c.strokeStyle = '#efc4ff';
  c.setLineDash([(r * TAU) / 32, (r * TAU) / 32]);
  c.beginPath(); c.arc(0, 0, r, 0, TAU); c.stroke();
  c.restore();
}

/** A bubble around the queen while she is safe in a hideout. */
export function drawSafeBubble(c, { x, y, r }) {
  c.save();
  c.translate(x, y);
  const g = c.createRadialGradient(0, 0, r * 0.7, 0, 0, r * 1.7);
  g.addColorStop(0, 'rgba(214,140,255,0.08)');
  g.addColorStop(1, 'rgba(214,140,255,0.6)');
  c.fillStyle = g;
  c.strokeStyle = '#f6dcff';
  c.lineWidth = r * 0.07;
  c.beginPath(); c.arc(0, 0, r * 1.7, 0, TAU); c.fill(); c.stroke();
  c.strokeStyle = 'rgba(255,255,255,0.85)';
  c.lineWidth = r * 0.12;
  c.lineCap = 'round';
  c.beginPath(); c.arc(0, 0, r * 1.42, -2.6, -1.9); c.stroke();
  c.restore();
}

/** The shield the queen has just raised; `left` runs from 1 to 0 and the shield fades at the end. */
export function drawShield(c, { x, y, r }, left) {
  c.save();
  c.translate(x, y);
  c.globalAlpha = Math.min(1, left * 5);
  c.scale(r * 1.3, r * 1.3);
  shieldPath(c);
  const g = c.createLinearGradient(-0.8, -0.8, 0.8, 0.8);
  g.addColorStop(0, '#f4f7fa');
  g.addColorStop(0.5, '#a9b6c2');
  g.addColorStop(1, '#6d7c8a');
  c.fillStyle = g;
  c.strokeStyle = INK;
  c.lineWidth = 0.09;
  c.lineJoin = 'round';
  c.fill();
  c.stroke();
  c.save();
  c.scale(0.8, 0.8);
  shieldPath(c);
  c.strokeStyle = '#b04a94';
  c.stroke();
  c.restore();
  // a crown in the middle
  c.fillStyle = '#ffd45c';
  c.lineWidth = 0.06;
  c.beginPath();
  for (const [px, py] of [[-0.38, 0.22], [-0.46, -0.28], [-0.19, -0.04], [0, -0.4], [0.19, -0.04], [0.46, -0.28], [0.38, 0.22]]) c.lineTo(px, py);
  c.closePath();
  c.fill();
  c.stroke();
  c.restore();
}

export function drawHealth(c, name, share, w, y, font) {
  const width = Math.min(420, w - 48);
  const x = (w - width) / 2;
  c.save();
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.lineJoin = 'round';
  c.font = `17px ${font}`;
  c.strokeStyle = INK;
  c.lineWidth = 5;
  c.strokeText(name, w / 2, y);
  c.fillStyle = '#ffd45c';
  c.fillText(name, w / 2, y);
  c.fillStyle = INK;
  c.fillRect(x, y + 13, width, 18);
  c.fillStyle = '#6e5f51';
  c.fillRect(x + 3, y + 16, width - 6, 12);
  c.fillStyle = '#c8321d';
  c.fillRect(x + 3, y + 16, (width - 6) * share, 12);
  c.restore();
}
