// Pictures on the paper labels: the menu and the introduction to a round.
import { drawBugAt } from './bugs-art.js';

/** Sizes a canvas for sharp drawing and returns its context, which works in CSS pixels. */
export function sketchCanvas(cv, w, h) {
  const d = Math.min(window.devicePixelRatio || 1, 2);
  cv.width = w * d;
  cv.height = h * d;
  const c = cv.getContext('2d');
  c.scale(d, d);
  return c;
}

/** A bug that is not in any world, just to be drawn. */
export const model = (type, size, extra = {}) => ({ type, size, z: 0, state: 'walk', phase: 0.8, wing: 0, id: 1, ...extra });

/** Sunrays behind the label art. */
function sunburst(c, w, h, cx, cy) {
  c.fillStyle = 'rgba(255,240,205,0.16)';
  const R = Math.hypot(w, h);
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2;
    c.beginPath(); c.moveTo(cx, cy);
    c.lineTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R);
    c.lineTo(cx + Math.cos(a + 0.17) * R, cy + Math.sin(a + 0.17) * R);
    c.fill();
  }
}

/** The picture at the top of the menu. */
export function drawHero(cv) {
  const { clientWidth: w, clientHeight: h } = cv.parentElement;
  const c = sketchCanvas(cv, w, h);
  const cx = w * 0.63;
  const cy = h * 0.42;
  sunburst(c, w, h, cx, cy);
  c.fillStyle = '#e8a91c';
  c.beginPath(); c.arc(cx, cy, h * 0.36, 0, Math.PI * 2); c.fill();
  c.strokeStyle = '#1d1b1a';
  c.lineWidth = 3;
  c.stroke();
  drawBugAt(c, model('fly', 'S'), cx + 4, cy + 4, h * 0.255, -0.62);
  drawBugAt(c, model('fly', 'M', { z: 1, wing: 1 }), w * 0.15, h * 0.4, h * 0.075, 0.5);
  drawBugAt(c, model('fly', 'L', { z: 1, wing: 2 }), w * 0.92, h * 0.86, h * 0.075, -2.4);
}

/** The bugs that a round introduces, from the side that the player will see in the game. */
export function drawCast(cv, cast, belly) {
  const { clientWidth: w, clientHeight: h } = cv.parentElement;
  const c = sketchCanvas(cv, w, h);
  sunburst(c, w, h, w * 0.6, h * 0.5);
  cast.forEach((type, i) => {
    const x = w * (cast.length === 1 ? 0.64 : 0.42 + (i * (cast.length === 2 ? 0.36 : 0.44)) / (cast.length - 1));
    const y = h * (cast.length === 1 ? 0.5 : i % 2 ? 0.36 : 0.6);
    const r = h * (cast.length === 1 ? 0.3 : cast.length === 2 ? 0.22 : 0.15);
    c.fillStyle = '#f7ead0';
    c.beginPath(); c.arc(x, y, r * 1.62, 0, Math.PI * 2); c.fill();
    c.strokeStyle = '#1d1b1a'; c.lineWidth = 3; c.stroke();
    drawBugAt(c, model(type, ['S', 'L', 'M'][i], { belly }), x + r * 0.2, y, r, -0.5 + i * 0.25);
  });
}
