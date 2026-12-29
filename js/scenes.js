// Round backgrounds. A scene is { attractors, paint(c, w, h, u, txt), animate?(c, w, h, u, t) }.
// paint() goes to a buffer once, animate() draws small moving accents every frame.
const TAU = Math.PI * 2;

// Repeatable randomness: the background looks the same after a window resize.
function seeded(a) {
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const disc = (c, x, y, r, fill) => { c.fillStyle = fill; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); };
const oval = (c, x, y, rx, ry, rot, fill) => { c.fillStyle = fill; c.beginPath(); c.ellipse(x, y, rx, ry, rot, 0, TAU); c.fill(); };
const box = (c, x, y, w, h, r, fill) => { c.fillStyle = fill; c.beginPath(); c.roundRect(x, y, w, h, r); c.fill(); };

function shadowed(c, u, fn, dx = 10, dy = 14, blur = 24, color = 'rgba(40,16,8,0.38)') {
  c.save();
  const k = c.getTransform().a; // canvas shadows ignore the DPR scale
  c.shadowColor = color;
  c.shadowBlur = blur * u * k;
  c.shadowOffsetX = dx * u * k;
  c.shadowOffsetY = dy * u * k;
  fn();
  c.restore();
}

function vignette(c, w, h, color = '30,12,6', a = 0.34) {
  const g = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.45, w / 2, h / 2, Math.hypot(w, h) * 0.56);
  g.addColorStop(0, `rgba(${color},0)`);
  g.addColorStop(1, `rgba(${color},${a})`);
  c.fillStyle = g;
  c.fillRect(0, 0, w, h);
}

function blob(c, x, y, r, rnd, fill, wobble = 0.35) {
  const n = 10;
  const p = Array.from({ length: n }, (_, i) => {
    const a = (i / n) * TAU;
    const d = r * (1 - wobble / 2 + rnd() * wobble);
    return [x + Math.cos(a) * d, y + Math.sin(a) * d];
  });
  c.beginPath();
  for (let i = 0; i < n; i++) {
    const [ax, ay] = p[i];
    const [bx, by] = p[(i + 1) % n];
    if (i === 0) c.moveTo((p[n - 1][0] + ax) / 2, (p[n - 1][1] + ay) / 2);
    c.quadraticCurveTo(ax, ay, (ax + bx) / 2, (ay + by) / 2);
  }
  c.fillStyle = fill;
  c.fill();
}

// ---------- 1. Kitchen: checked oilcloth, cake, jam and coffee ----------
const kitchen = {
  attractors: [{ x: 0.2, y: 0.66, r: 95 }, { x: 0.73, y: 0.34, r: 70 }, { x: 0.83, y: 0.78, r: 90 }],
  paint(c, w, h, u, txt) {
    const rnd = seeded(11);
    c.fillStyle = '#f7ead0';
    c.fillRect(0, 0, w, h);
    const s = 92 * u;
    c.fillStyle = 'rgba(203,58,38,0.42)';
    for (let x = -s / 2; x < w; x += s) c.fillRect(x, 0, s / 2, h);
    for (let y = -s / 2; y < h; y += s) c.fillRect(0, y, w, s / 2);
    c.strokeStyle = 'rgba(255,248,232,0.35)';
    c.lineWidth = 1;
    c.beginPath();
    for (let x = 0; x < w + h; x += 7 * u) { c.moveTo(x, 0); c.lineTo(x - h, h); }
    c.stroke();

    // plate with cheesecake
    const px = w * 0.2;
    const py = h * 0.66;
    const pr = 150 * u;
    shadowed(c, u, () => disc(c, px, py, pr, '#fdfaf1'));
    disc(c, px, py, pr * 0.97, '#f4ecdc');
    c.strokeStyle = '#2f6f8f';
    c.lineWidth = 5 * u;
    c.beginPath(); c.arc(px, py, pr * 0.88, 0, TAU); c.stroke();
    disc(c, px, py, pr * 0.68, '#fbf6ea');
    c.save();
    c.translate(px - 6 * u, py + 4 * u);
    c.rotate(-0.4);
    shadowed(c, u, () => {
      c.fillStyle = '#c98a3c';
      c.beginPath(); c.moveTo(-88 * u, 0); c.lineTo(78 * u, -58 * u); c.lineTo(78 * u, 58 * u); c.closePath(); c.fill();
    }, 5, 7, 10);
    c.fillStyle = '#f8dc8c';
    c.beginPath(); c.moveTo(-72 * u, 0); c.lineTo(68 * u, -48 * u); c.lineTo(68 * u, 48 * u); c.closePath(); c.fill();
    c.fillStyle = 'rgba(255,255,255,0.55)';
    c.beginPath(); c.moveTo(-60 * u, -2 * u); c.lineTo(60 * u, -42 * u); c.lineTo(60 * u, -28 * u); c.closePath(); c.fill();
    for (const [x, y] of [[20, -12], [44, 18], [8, 9], [50, -20]]) {
      disc(c, x * u, y * u, 9 * u, '#8d1f3c');
      disc(c, (x - 3) * u, (y - 3) * u, 2.6 * u, 'rgba(255,255,255,0.7)');
    }
    c.restore();

    // spilled jam and its lid
    const jx = w * 0.73;
    const jy = h * 0.34;
    shadowed(c, u, () => blob(c, jx, jy, 74 * u, rnd, '#a31632'), 2, 3, 5);
    blob(c, jx - 8 * u, jy - 8 * u, 48 * u, rnd, '#c9284a');
    oval(c, jx - 24 * u, jy - 26 * u, 15 * u, 7 * u, -0.6, 'rgba(255,255,255,0.65)');
    blob(c, jx + 96 * u, jy + 44 * u, 13 * u, rnd, '#a31632');
    const lx = jx + 130 * u;
    const ly = jy - 46 * u;
    shadowed(c, u, () => disc(c, lx, ly, 56 * u, '#e6b23a'));
    disc(c, lx, ly, 46 * u, '#f3cf6b');
    c.strokeStyle = '#c48f1d';
    c.lineWidth = 4 * u;
    c.beginPath();
    for (let a = 0; a < TAU; a += TAU / 28) {
      c.moveTo(lx + Math.cos(a) * 49 * u, ly + Math.sin(a) * 49 * u);
      c.lineTo(lx + Math.cos(a) * 55 * u, ly + Math.sin(a) * 55 * u);
    }
    c.stroke();
    c.fillStyle = '#8f5f0c';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = `700 ${17 * u}px "Barlow Semi Condensed", sans-serif`;
    c.fillText(txt.jam, lx, ly - 7 * u);
    c.fillText('1987', lx, ly + 12 * u);

    // coffee
    const kx = w * 0.83;
    const ky = h * 0.78;
    c.strokeStyle = 'rgba(110,62,24,0.35)';
    c.lineWidth = 6 * u;
    c.beginPath(); c.arc(kx - 165 * u, ky + 22 * u, 52 * u, 0.4, 5.6); c.stroke();
    shadowed(c, u, () => disc(c, kx, ky, 104 * u, '#fdfaf1'));
    disc(c, kx, ky, 78 * u, '#ece2cf');
    shadowed(c, u, () => {
      c.strokeStyle = '#1f6b8f';
      c.lineWidth = 16 * u;
      c.beginPath(); c.arc(kx + 62 * u, ky - 40 * u, 26 * u, 0, TAU); c.stroke();
      disc(c, kx, ky, 64 * u, '#1f6b8f');
    }, 6, 9, 12);
    disc(c, kx, ky, 55 * u, '#fdfaf1');
    disc(c, kx, ky, 50 * u, '#5b3216');
    disc(c, kx - 6 * u, ky - 6 * u, 38 * u, '#7a4823');
    oval(c, kx - 18 * u, ky - 20 * u, 16 * u, 6 * u, -0.7, 'rgba(255,230,190,0.45)');

    // crumbs
    for (let i = 0; i < 70; i++) {
      const near = i < 46;
      const a = rnd() * TAU;
      const d = (150 + rnd() * 130) * u;
      const x = near ? px + Math.cos(a) * d : rnd() * w;
      const y = near ? py + Math.sin(a) * d : rnd() * h;
      oval(c, x + 1.5 * u, y + 2 * u, 4 * u, 3 * u, a, 'rgba(60,20,5,0.25)');
      oval(c, x, y, (2 + rnd() * 3) * u, (1.5 + rnd() * 2) * u, a, rnd() < 0.5 ? '#c98a3c' : '#e3b566');
    }
    vignette(c, w, h);
  },
};

// ---------- 2. An old computer desktop ----------
function windowFrame(c, u, x, y, w, h, title, color) {
  shadowed(c, u, () => box(c, x, y, w, h, 7 * u, '#d9d4c5'), 8, 10, 18, 'rgba(8,30,34,0.45)');
  c.fillStyle = color;
  c.beginPath(); c.roundRect(x + 4 * u, y + 4 * u, w - 8 * u, 30 * u, [5 * u, 5 * u, 0, 0]); c.fill();
  c.fillStyle = '#fff';
  c.font = `700 ${16 * u}px "Barlow Semi Condensed", sans-serif`;
  c.textAlign = 'left';
  c.textBaseline = 'middle';
  c.fillText(title, x + 14 * u, y + 20 * u);
  ['#d9d4c5', '#d9d4c5', '#e4694a'].forEach((f, i) => box(c, x + w - (76 - i * 23) * u, y + 10 * u, 18 * u, 18 * u, 3 * u, f));
  c.strokeStyle = '#2b2a28';
  c.lineWidth = 2 * u;
  c.beginPath();
  c.moveTo(x + w - 72 * u, y + 23 * u); c.lineTo(x + w - 62 * u, y + 23 * u);
  c.rect(x + w - 49 * u, y + 14 * u, 10 * u, 10 * u);
  c.moveTo(x + w - 26 * u, y + 14 * u); c.lineTo(x + w - 16 * u, y + 24 * u);
  c.moveTo(x + w - 16 * u, y + 14 * u); c.lineTo(x + w - 26 * u, y + 24 * u);
  c.stroke();
}

const CODE = [
  [['@RestController', '#8a6d00']],
  [['class ', '#9b2393'], ['FlyController', '#1c5f8a'], ['(', '#333'], ['val ', '#9b2393'], ['swatter: Swatter) {', '#333']],
  [],
  [['    // TODO: find the bug', '#77836f']],
  [['    @PostMapping', '#8a6d00'], ['(', '#333'], ['"/swat"', '#2c7a2c'], [')', '#333']],
  [['    fun ', '#9b2393'], ['swat', '#1c5f8a'], ['(fly: Fly) = ', '#333'], ['when', '#9b2393'], [' {', '#333']],
  [['        fly.isAirborne -> ', '#333'], ['retry', '#1c5f8a'], ['(times = ', '#333'], ['3', '#b1500b'], [')', '#333']],
  [['        else', '#9b2393'], [' -> swatter.', '#333'], ['hit', '#1c5f8a'], ['(fly)', '#333']],
  [['    }', '#333']],
  [['}', '#333']],
];

const desktop = {
  attractors: [{ x: 0.35, y: 0.42, r: 120 }, { x: 0.76, y: 0.64, r: 90 }, { x: 0.7, y: 0.25, r: 70 }],
  paint(c, w, h, u, txt) {
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#8fc9c1');
    g.addColorStop(1, '#d6e3b9');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    disc(c, w * 0.82, h * 0.24, 74 * u, '#fbe9a9');
    for (const [y, a, col] of [[0.66, 34, '#7fb58c'], [0.76, 46, '#5f9f78'], [0.87, 26, '#468763']]) {
      c.fillStyle = col;
      c.beginPath();
      c.moveTo(0, h);
      for (let x = 0; x <= w + 20; x += 20) c.lineTo(x, h * y + Math.sin(x / (190 * u) + y * 20) * a * u);
      c.lineTo(w, h);
      c.fill();
    }

    // icons
    const icon = (i, label, draw) => {
      const x = 62 * u;
      const y = (142 + i * 116) * u;
      if (y > h - 120 * u) return;
      c.save(); c.translate(x, y); shadowed(c, u, () => draw(), 2, 3, 5); c.restore();
      c.font = `700 ${15 * u}px "Barlow Semi Condensed", sans-serif`;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillStyle = '#17383a';
      c.fillText(label, x, y + 44 * u);
    };
    icon(0, txt.bin, () => {
      c.fillStyle = '#e8e4d8';
      c.beginPath(); c.moveTo(-20 * u, -18 * u); c.lineTo(20 * u, -18 * u); c.lineTo(14 * u, 26 * u); c.lineTo(-14 * u, 26 * u); c.fill();
      box(c, -24 * u, -26 * u, 48 * u, 8 * u, 3 * u, '#b9b3a2');
    });
    icon(1, txt.transfers, () => {
      box(c, -20 * u, -26 * u, 40 * u, 52 * u, 3 * u, '#fdfaf1');
      c.fillStyle = '#2f8a4c';
      c.fillRect(-20 * u, -26 * u, 40 * u, 13 * u);
      for (let k = 0; k < 3; k++) c.fillRect(-14 * u, (-6 + k * 10) * u, 28 * u, 3 * u);
    });
    icon(2, txt.router, () => {
      box(c, -28 * u, 0, 56 * u, 20 * u, 4 * u, '#2f3a44');
      c.fillStyle = '#2f3a44';
      c.fillRect(-21 * u, -26 * u, 4 * u, 28 * u);
      c.fillRect(17 * u, -26 * u, 4 * u, 28 * u);
      for (let k = 0; k < 4; k++) disc(c, (-15 + k * 10) * u, 10 * u, 2.5 * u, '#7be08a');
    });
    icon(3, txt.folder, () => {
      box(c, -28 * u, -20 * u, 26 * u, 10 * u, 3 * u, '#d99a12');
      box(c, -28 * u, -15 * u, 56 * u, 38 * u, 4 * u, '#f3c44b');
    });

    // code editor
    const ex = w * 0.13;
    const ey = h * 0.17;
    const ew = Math.min(610 * u, w * 0.5);
    const eh = 372 * u;
    windowFrame(c, u, ex, ey, ew, eh, 'FlyController.kt', '#1f6b8f');
    c.save();
    c.beginPath(); c.rect(ex + 6 * u, ey + 36 * u, ew - 12 * u, eh - 42 * u); c.clip();
    c.fillStyle = '#fffdf6';
    c.fillRect(ex, ey, ew, eh);
    c.fillStyle = '#efe9da';
    c.fillRect(ex, ey, 48 * u, eh);
    c.font = `${17 * u}px ui-monospace, Consolas, Menlo, monospace`;
    c.textBaseline = 'middle';
    CODE.forEach((line, i) => {
      const y = ey + (62 + i * 31) * u;
      c.textAlign = 'right';
      c.fillStyle = '#a39c88';
      c.fillText(i + 1, ex + 38 * u, y);
      c.textAlign = 'left';
      let x = ex + 60 * u;
      for (const [txt, col] of line) { c.fillStyle = col; c.fillText(txt, x, y); x += c.measureText(txt).width; }
    });
    c.restore();

    // the "antivirus"
    const ax = w * 0.61;
    const ay = h * 0.5;
    const aw = Math.min(400 * u, w * 0.34);
    windowFrame(c, u, ax, ay, aw, 214 * u, txt.antivirus, '#b03a22');
    c.fillStyle = '#f4f0e4';
    c.fillRect(ax + 6 * u, ay + 36 * u, aw - 12 * u, 172 * u);
    c.fillStyle = '#e8a91c';
    c.beginPath(); c.moveTo(ax + 56 * u, ay + 60 * u); c.lineTo(ax + 90 * u, ay + 118 * u); c.lineTo(ax + 22 * u, ay + 118 * u); c.closePath(); c.fill();
    c.fillStyle = '#1d1b1a';
    c.textAlign = 'center';
    c.font = `700 ${36 * u}px "Barlow Semi Condensed", sans-serif`;
    c.fillText('!', ax + 56 * u, ay + 98 * u);
    c.textAlign = 'left';
    c.font = `700 ${20 * u}px "Barlow Semi Condensed", sans-serif`;
    c.fillText(txt.alert, ax + 106 * u, ay + 76 * u, aw - 122 * u);
    c.font = `500 ${17 * u}px "Barlow Semi Condensed", sans-serif`;
    c.fillText(txt.advice, ax + 106 * u, ay + 104 * u, aw - 122 * u);
    box(c, ax + 24 * u, ay + 148 * u, aw - 48 * u, 24 * u, 3 * u, '#cfc8b5');
    box(c, ax + 26 * u, ay + 150 * u, (aw - 52 * u) * 0.99, 20 * u, 3 * u, '#3d8b37');

    // taskbar
    c.fillStyle = '#d9d4c5';
    c.fillRect(0, h - 46 * u, w, 46 * u);
    c.fillStyle = '#f6f2e6';
    c.fillRect(0, h - 46 * u, w, 2 * u);
    box(c, 8 * u, h - 38 * u, 88 * u, 30 * u, 4 * u, '#3d8b37');
    c.fillStyle = '#fff';
    c.font = `700 ${18 * u}px "Barlow Semi Condensed", sans-serif`;
    c.textAlign = 'center';
    c.fillText(txt.start, 52 * u, h - 22 * u);
    ['FlyController.kt', txt.antivirus].forEach((label, i) => {
      box(c, (108 + i * 190) * u, h - 38 * u, 180 * u, 30 * u, 4 * u, '#c5bfae');
      c.fillStyle = '#2b2a28';
      c.font = `500 ${16 * u}px "Barlow Semi Condensed", sans-serif`;
      c.textAlign = 'left';
      c.fillText(label, (120 + i * 190) * u, h - 22 * u);
    });
    // glare of an old CRT
    const s = c.createLinearGradient(0, 0, w * 0.6, h);
    s.addColorStop(0, 'rgba(255,255,255,0.2)');
    s.addColorStop(0.45, 'rgba(255,255,255,0)');
    c.fillStyle = s;
    c.fillRect(0, 0, w, h);
    vignette(c, w, h, '6,30,34', 0.36);
  },
};

// ---------- 3. Meadow with a picnic blanket ----------
function flower(c, x, y, r, petals, col, mid, rot) {
  oval(c, x + r * 0.25, y + r * 0.35, r, r * 0.9, 0, 'rgba(20,50,10,0.25)');
  c.save();
  c.translate(x, y);
  c.rotate(rot);
  for (let i = 0; i < petals; i++) {
    c.rotate(TAU / petals);
    oval(c, r * 0.6, 0, r * 0.48, r * (petals > 6 ? 0.2 : 0.42), 0, col);
  }
  c.restore();
  disc(c, x, y, r * 0.3, mid);
}

const garden = {
  attractors: [{ x: 0.18, y: 0.32, r: 85 }, { x: 0.56, y: 0.72, r: 90 }, { x: 0.84, y: 0.42, r: 85 }],
  paint(c, w, h, u, txt) {
    const rnd = seeded(33);
    const g = c.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, '#b5cf62');
    g.addColorStop(1, '#86b24a');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 26; i++) {
      blob(c, rnd() * w, rnd() * h, (60 + rnd() * 120) * u, rnd, rnd() < 0.5 ? 'rgba(206,224,122,0.3)' : 'rgba(92,146,52,0.2)');
    }
    c.lineCap = 'round';
    for (let i = 0; i < 1300; i++) {
      const x = rnd() * w;
      const y = rnd() * h;
      const l = (7 + rnd() * 15) * u;
      c.strokeStyle = ['rgba(78,128,40,0.5)', 'rgba(222,236,140,0.5)', 'rgba(104,154,56,0.55)'][i % 3];
      c.lineWidth = (1 + rnd() * 1.6) * u;
      c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + rnd() * 5 * u, y - l * 0.6, x + (rnd() - 0.4) * 13 * u, y - l); c.stroke();
    }

    // blanket corner with a watermelon
    c.save();
    c.translate(w * 0.84, h * 0.98);
    c.rotate(-0.16);
    const bw = 470 * u;
    const bh = 330 * u;
    shadowed(c, u, () => box(c, -bw / 2, -bh / 2, bw, bh, 6 * u, '#f8efd8'), 6, 9, 14, 'rgba(20,50,10,0.45)');
    c.beginPath(); c.rect(-bw / 2, -bh / 2, bw, bh); c.clip();
    c.fillStyle = 'rgba(47,111,143,0.45)';
    for (let x = -bw / 2; x < bw / 2; x += 62 * u) c.fillRect(x, -bh / 2, 31 * u, bh);
    for (let y = -bh / 2; y < bh / 2; y += 62 * u) c.fillRect(-bw / 2, y, bw, 31 * u);
    c.restore();
    c.save();
    c.translate(w * 0.86, h * 0.9);
    c.rotate(-0.5);
    const half = (r, f) => { c.fillStyle = f; c.beginPath(); c.arc(0, 0, r * u, 0, Math.PI); c.closePath(); c.fill(); };
    shadowed(c, u, () => half(92, '#2f7a35'));
    half(85, '#e9f2c4');
    half(77, '#e5423c');
    for (const [x, y] of [[-40, 18], [-14, 38], [16, 20], [42, 26], [4, 56], [-28, 48]]) oval(c, x * u, y * u, 3.5 * u, 6 * u, 0.2, '#2a1713');
    c.restore();

    // flowers, densest where bugs like to land
    for (const a of garden.attractors) {
      for (let i = 0; i < 9; i++) {
        const ang = rnd() * TAU;
        const d = Math.sqrt(rnd()) * 150 * u;
        const kind = Math.floor(rnd() * 3);
        const x = a.x * w + Math.cos(ang) * d;
        const y = a.y * h + Math.sin(ang) * d;
        if (kind === 0) flower(c, x, y, (19 + rnd() * 9) * u, 12, '#fffaf0', '#f0b429', rnd());
        if (kind === 1) flower(c, x, y, (21 + rnd() * 9) * u, 5, '#e8553a', '#3a1c14', rnd());
        if (kind === 2) flower(c, x, y, (15 + rnd() * 6) * u, 6, '#8f7fd0', '#f7e08a', rnd());
      }
    }
    for (let i = 0; i < 34; i++) {
      flower(c, rnd() * w, rnd() * h, (8 + rnd() * 6) * u, 9, '#fffaf0', '#f0b429', rnd());
    }
    // leaf shadows from above
    for (let i = 0; i < 9; i++) blob(c, rnd() * w, rnd() * h * 0.25, (60 + rnd() * 80) * u, rnd, 'rgba(30,70,20,0.13)', 0.7);
    vignette(c, w, h, '24,52,10', 0.32);
  },
};

// ---------- 4. Server room ----------
function rackLayout(w, h, u) {
  const n = w > 1000 * u ? 3 : 2;
  const gap = 26 * u;
  const rw = (w - gap * (n + 1)) / n;
  const unit = 52 * u;
  return { n, gap, rw, unit, rows: Math.ceil(h / unit) + 1 };
}
const RACK_KINDS = ['switch', 'server', 'patch', 'server', 'olt', 'vent', 'patch', 'server', 'switch', 'vent'];

const servers = {
  attractors: [{ x: 0.17, y: 0.55, r: 100 }, { x: 0.5, y: 0.35, r: 100 }, { x: 0.83, y: 0.65, r: 100 }],
  paint(c, w, h, u, txt) {
    const rnd = seeded(44);
    c.fillStyle = '#4b5560';
    c.fillRect(0, 0, w, h);
    const { n, gap, rw, unit, rows } = rackLayout(w, h, u);
    const ports = [];
    for (let k = 0; k < n; k++) {
      const x = gap + k * (rw + gap);
      shadowed(c, u, () => { c.fillStyle = '#8f9aa3'; c.fillRect(x, 0, rw, h); }, 6, 0, 16, 'rgba(0,0,0,0.5)');
      for (let r = 0; r < rows; r++) {
        const y = r * unit;
        const kind = RACK_KINDS[(r + k * 3) % RACK_KINDS.length];
        const ix = x + 24 * u;
        const iw = rw - 48 * u;
        for (const sx of [x + 12 * u, x + rw - 12 * u]) {
          disc(c, sx, y + 14 * u, 3.5 * u, '#5b656e');
          disc(c, sx, y + unit - 14 * u, 3.5 * u, '#5b656e');
        }
        const face = { switch: '#c3d3d8', server: '#dcdfdc', patch: '#d3cdbd', olt: '#e2d3a6', vent: '#bcc5ca' }[kind];
        box(c, ix, y + 3 * u, iw, unit - 6 * u, 3 * u, face);
        c.fillStyle = 'rgba(255,255,255,0.5)';
        c.fillRect(ix, y + 3 * u, iw, 2 * u);
        c.fillStyle = '#4b5560';
        c.font = `700 ${13 * u}px "Barlow Semi Condensed", sans-serif`;
        c.textAlign = 'left';
        c.textBaseline = 'middle';
        const cy = y + unit / 2;
        if (kind === 'vent') {
          c.fillStyle = '#7d8991';
          for (let vx = ix + 14 * u; vx < ix + iw - 14 * u; vx += 11 * u) box(c, vx, y + 12 * u, 5 * u, unit - 24 * u, 2 * u, '#87939b');
        } else if (kind === 'server') {
          for (let i = 0; i < 4; i++) box(c, ix + (12 + i * 56) * u, y + 11 * u, 50 * u, unit - 22 * u, 2 * u, '#bfc6c4');
          if (iw > 330 * u) c.fillText(['db-payments', 'spring-boot', 'kafka-02', 'backup?'][(r + k) % 4], ix + iw - 88 * u, cy);
        } else {
          c.fillText({ switch: 'OpenWrt', patch: 'ODF 24F', olt: 'OLT GPON' }[kind], ix + 9 * u, cy);
          const sc = kind !== 'switch';
          for (let px = ix + 78 * u; px < ix + iw - (sc ? 22 : 40) * u; px += 24 * u) {
            box(c, px, cy - 8 * u, 16 * u, 16 * u, 2 * u, sc ? '#2f8a5b' : '#39434c');
            if (sc) box(c, px + 4 * u, cy - 4 * u, 8 * u, 8 * u, 1 * u, '#d9f0df');
            else box(c, px + 3 * u, cy - 2 * u, 10 * u, 7 * u, 1 * u, '#11161b');
            if (sc) ports.push([px + 8 * u, cy]);
          }
        }
      }
    }
    // yellow fibre patch cords
    c.lineCap = 'round';
    for (let i = 0; i < 17 && ports.length > 2; i++) {
      const [ax, ay] = ports[Math.floor(rnd() * ports.length)];
      const [bx, by] = ports[Math.floor(rnd() * ports.length)];
      if (Math.abs(ax - bx) > rw * 1.3) continue;
      const sag = Math.max(ay, by) + (50 + rnd() * 120) * u;
      const path = (o) => { c.beginPath(); c.moveTo(ax, ay + o); c.bezierCurveTo(ax, sag + o, bx, sag + o, bx, by + o); c.stroke(); };
      c.strokeStyle = 'rgba(20,26,32,0.28)'; c.lineWidth = 6 * u; path(6 * u);
      c.strokeStyle = '#dca511'; c.lineWidth = 5 * u; path(0);
      c.strokeStyle = 'rgba(255,240,170,0.7)'; c.lineWidth = 1.4 * u; path(-1 * u);
      for (const [x, y] of [[ax, ay], [bx, by]]) box(c, x - 5 * u, y - 3 * u, 10 * u, 17 * u, 2 * u, '#3fae74');
    }
    vignette(c, w, h, '10,16,24', 0.42);
  },
  animate(c, w, h, u, t) {
    const { n, gap, rw, unit, rows } = rackLayout(w, h, u);
    for (let k = 0; k < n; k++) {
      for (let r = 0; r < rows; r++) {
        const kind = RACK_KINDS[(r + k * 3) % RACK_KINDS.length];
        if (kind !== 'server' && kind !== 'switch') continue;
        const x = gap + k * (rw + gap) + rw - 34 * u;
        const y = r * unit + unit / 2;
        for (let i = 0; i < 2; i++) {
          // slow LED pulse, no strobing
          const on = 0.5 + 0.5 * Math.sin(t * (1.6 + ((r * 7 + k * 3 + i) % 5) * 0.5) + r * 2 + i);
          c.globalAlpha = 0.35 + on * 0.65;
          disc(c, x, y + (i * 12 - 6) * u, 3.4 * u, i ? '#ffab2e' : '#26c25e');
        }
      }
    }
    c.globalAlpha = 1;
  },
};

// ---------- 5. Wall at night ----------
const night = {
  attractors: [{ x: 0.24, y: 0.42, r: 95 }, { x: 0.55, y: 0.68, r: 90 }, { x: 0.8, y: 0.38, r: 90 }],
  paint(c, w, h, u, txt) {
    const rnd = seeded(55);
    c.fillStyle = '#b9a3d6';
    c.fillRect(0, 0, w, h);
    const s = 74 * u;
    c.fillStyle = '#a78fca';
    for (let x = 0; x < w; x += s * 2) c.fillRect(x, 0, s, h);
    for (let y = 40 * u, row = 0; y < h; y += 88 * u, row++) {
      for (let x = s / 2 + (row % 2) * s; x < w; x += s * 2) {
        disc(c, x, y, 13 * u, '#f0dfae');
        disc(c, x + 6 * u, y - 4 * u, 11 * u, row % 2 ? '#b9a3d6' : '#a78fca');
      }
    }
    const frame = (x, y, fw, fh, rot, draw) => {
      c.save(); c.translate(x, y); c.rotate(rot);
      shadowed(c, u, () => box(c, -fw / 2, -fh / 2, fw, fh, 4 * u, '#7a4a22'));
      c.fillStyle = '#f7eed8';
      c.fillRect(-fw / 2 + 13 * u, -fh / 2 + 13 * u, fw - 26 * u, fh - 26 * u);
      draw();
      c.restore();
    };
    // window with the moon
    frame(w * 0.24, h * 0.42, 262 * u, 330 * u, 0, () => {
      c.fillStyle = '#22305f';
      c.fillRect(-116 * u, -150 * u, 232 * u, 300 * u);
      disc(c, 34 * u, -70 * u, 34 * u, '#fdf1c4');
      disc(c, 48 * u, -80 * u, 29 * u, '#22305f');
      for (let i = 0; i < 32; i++) disc(c, (rnd() * 222 - 111) * u, (rnd() * 290 - 145) * u, (0.8 + rnd() * 1.5) * u, '#dfe6ff');
      c.fillStyle = '#7a4a22';
      c.fillRect(-6 * u, -150 * u, 12 * u, 300 * u);
      c.fillRect(-116 * u, -6 * u, 232 * u, 12 * u);
    });
    // "Fly of the year" portrait
    frame(w * 0.8, h * 0.38, 210 * u, 250 * u, 0.04, () => {
      c.fillStyle = '#e8a91c';
      c.fillRect(-92 * u, -112 * u, 184 * u, 180 * u);
      c.save();
      c.translate(0, -10 * u);
      oval(c, 0, 30 * u, 44 * u, 40 * u, 0, '#2c2a2e');
      oval(c, 0, -20 * u, 40 * u, 34 * u, 0, '#1a1819');
      for (const k of [-1, 1]) {
        oval(c, k * 25 * u, -26 * u, 22 * u, 26 * u, k * 0.25, '#c93a22');
        oval(c, k * 25 * u - 6 * u, -36 * u, 6 * u, 5 * u, 0, 'rgba(255,240,220,0.8)');
      }
      box(c, -31 * u, -78 * u, 62 * u, 24 * u, 3 * u, '#1d1b1a');
      box(c, -44 * u, -56 * u, 88 * u, 8 * u, 3 * u, '#1d1b1a');
      c.restore();
      c.fillStyle = '#1d1b1a';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.font = `700 ${19 * u}px "Barlow Semi Condensed", sans-serif`;
      c.fillText(txt.portrait, 0, 91 * u);
    });
    // chest of drawers with a lamp (switched off)
    const y = h * 0.9;
    shadowed(c, u, () => { c.fillStyle = '#8a5528'; c.fillRect(w * 0.38, y, w * 0.36, h - y + 5); }, 0, -4, 20);
    c.fillStyle = '#a86a34';
    c.fillRect(w * 0.375, y - 8 * u, w * 0.37, 16 * u);
    const lx = w * 0.55;
    box(c, lx - 6 * u, y - 100 * u, 12 * u, 94 * u, 3 * u, '#5f5a55');
    oval(c, lx, y - 10 * u, 46 * u, 9 * u, 0, '#5f5a55');
    shadowed(c, u, () => {
      c.fillStyle = '#d2653f';
      c.beginPath(); c.moveTo(lx - 40 * u, y - 180 * u); c.lineTo(lx + 40 * u, y - 180 * u); c.lineTo(lx + 78 * u, y - 88 * u); c.lineTo(lx - 78 * u, y - 88 * u); c.closePath(); c.fill();
    });
    vignette(c, w, h, '20,10,40', 0.4);
  },
};

// ---------- 6. Rubbish dump at dusk: the queen's court ----------
const dump = {
  attractors: [{ x: 0.2, y: 0.72, r: 90 }, { x: 0.52, y: 0.5, r: 100 }, { x: 0.82, y: 0.68, r: 90 }],
  paint(c, w, h, u, txt) {
    const rnd = seeded(66);
    const sky = c.createLinearGradient(0, 0, 0, h * 0.6);
    sky.addColorStop(0, '#8c5a9c');
    sky.addColorStop(0.6, '#e58a72');
    sky.addColorStop(1, '#f7c27a');
    c.fillStyle = sky;
    c.fillRect(0, 0, w, h);
    disc(c, w * 0.74, h * 0.27, 62 * u, '#ffe3a3');
    // heaps, the nearest one the darkest
    [['#b98379', 0.36, 0.05], ['#97685f', 0.5, 0.06], ['#7a534c', 0.66, 0.04]].forEach(([fill, level, wave], k) => {
      c.fillStyle = fill;
      c.beginPath();
      c.moveTo(0, h);
      for (let x = 0; x <= w + 40 * u; x += 40 * u) c.lineTo(x, h * (level + wave * Math.sin((x / w) * 7 + k * 2)) + rnd() * 14 * u);
      c.lineTo(w, h);
      c.fill();
    });
    const at = (x, y, rot, draw) => { c.save(); c.translate(w * x, h * y); c.rotate(rot); shadowed(c, u, draw, 6, 9, 14); c.restore(); };
    const bag = (x, y, k, fill) => {
      at(x, y, 0, () => blob(c, 0, 0, 88 * u * k, rnd, fill, 0.25));
      at(x, y, 0.2, () => { c.fillStyle = fill; c.beginPath(); c.moveTo(-14 * u, -70 * u * k); c.lineTo(-28 * u, -112 * u * k); c.lineTo(26 * u, -108 * u * k); c.lineTo(12 * u, -70 * u * k); c.fill(); });
      oval(c, w * x - 26 * u * k, h * y - 26 * u * k, 22 * u * k, 9 * u * k, -0.7, 'rgba(255,255,255,0.2)');
    };
    bag(0.13, 0.55, 1, '#4c5a78');
    bag(0.9, 0.52, 1.1, '#5d4a6e');
    bag(0.31, 0.88, 0.9, '#3f6b63');
    // tin can
    at(0.7, 0.86, -0.3, () => {
      box(c, -34 * u, -46 * u, 68 * u, 92 * u, 6 * u, '#c9c4bb');
      c.fillStyle = '#c8321d'; c.fillRect(-34 * u, -24 * u, 68 * u, 48 * u);
      oval(c, 0, -46 * u, 34 * u, 10 * u, 0, '#8d8a86');
    });
    c.save();
    c.translate(w * 0.7, h * 0.86); c.rotate(-0.3);
    c.fillStyle = '#fff8e8'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.font = `700 ${19 * u}px "Barlow Semi Condensed", sans-serif`;
    c.fillText(txt.tin, 0, 0);
    c.restore();
    // fish bone
    at(0.48, 0.75, 0.25, () => {
      c.strokeStyle = '#f7eed8'; c.lineWidth = 7 * u; c.lineCap = 'round';
      c.beginPath(); c.moveTo(-70 * u, 0); c.lineTo(62 * u, 0);
      for (let i = -2; i <= 2; i++) { c.moveTo(i * 23 * u, -26 * u); c.lineTo(i * 23 * u - 9 * u, 26 * u); }
      c.stroke();
      c.fillStyle = '#f7eed8';
      c.beginPath(); c.moveTo(60 * u, -26 * u); c.lineTo(106 * u, 0); c.lineTo(60 * u, 26 * u); c.fill();
      c.beginPath(); c.moveTo(-66 * u, 0); c.lineTo(-100 * u, -26 * u); c.lineTo(-100 * u, 26 * u); c.fill();
    });
    disc(c, w * 0.48 + 74 * u, h * 0.75 + 12 * u, 5 * u, '#1d1b1a');
    // apple core and a banana peel
    at(0.2, 0.75, -0.2, () => {
      oval(c, 0, -34 * u, 30 * u, 15 * u, 0, '#c8321d');
      oval(c, 0, 34 * u, 28 * u, 14 * u, 0, '#c8321d');
      box(c, -13 * u, -34 * u, 26 * u, 68 * u, 10 * u, '#f7ead0');
      box(c, -3 * u, -62 * u, 6 * u, 24 * u, 3 * u, '#5b3a1e');
    });
    at(0.84, 0.77, 0.1, () => {
      for (const a of [-1.1, -0.2, 0.7]) {
        c.save(); c.rotate(a);
        c.fillStyle = '#f0c52e';
        c.beginPath(); c.moveTo(-12 * u, 0); c.quadraticCurveTo(-28 * u, 56 * u, 8 * u, 94 * u); c.quadraticCurveTo(22 * u, 46 * u, 12 * u, 0); c.fill();
        c.restore();
      }
      disc(c, 0, 0, 15 * u, '#a5791a');
    });
    // the throne: a worn cushion in the middle
    at(0.52, 0.5, 0, () => blob(c, 0, 0, 112 * u, seeded(7), '#a8324a', 0.12));
    at(0.52, 0.5, 0, () => blob(c, 0, -5 * u, 88 * u, seeded(8), '#c84a62', 0.12));
    for (const [dx, dy] of [[-104, -34], [104, -34], [-86, 66], [86, 66]]) disc(c, w * 0.52 + dx * u, h * 0.5 + dy * u, 11 * u, '#e8a91c');
    vignette(c, w, h, '40,10,30', 0.38);
  },
};

export const SCENES = { kitchen, desktop, garden, servers, night, dump };

/** Darkness with a pool of torchlight around the swatter. */
export function drawDarkness(c, x, y, w, h, u) {
  const r = 265 * u;
  const g = c.createRadialGradient(x, y, r * 0.35, x, y, r);
  g.addColorStop(0, 'rgba(255,226,150,0.10)');
  g.addColorStop(0.55, 'rgba(30,18,50,0.35)');
  g.addColorStop(1, 'rgba(12,8,28,0.93)');
  c.fillStyle = g;
  c.fillRect(0, 0, w, h);
}

/** Glass glare for when the swatter strikes from inside the monitor. */
export function drawGlass(c, w, h) {
  c.fillStyle = 'rgba(255,255,255,0.09)';
  for (const [a, b] of [[0.08, 0.2], [0.23, 0.26], [0.7, 0.86]]) {
    c.beginPath();
    c.moveTo(w * a, 0); c.lineTo(w * b, 0); c.lineTo(w * (b - 0.16), h); c.lineTo(w * (a - 0.16), h);
    c.closePath(); c.fill();
  }
}
