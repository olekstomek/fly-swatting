import {
  COMBO_LENGTH, COMBO_TEMPO, MENU_ROUND, NAMES, POINTS, ROUNDS, ROUND_SECONDS, STRIKE_COOLDOWN,
} from './config.js';
import { advanceCombo, scoreStrike } from './rules.js';
import { World, unitFor } from './world.js';
import { drawBug, drawBugAt, drawBugShadow, drawEyeGlint } from './bugs-art.js';
import { Swatter } from './swatter.js';
import { Effects, WORDS } from './fx.js';
import { SCENES, drawDarkness, drawGlass } from './scenes.js';
import { Sound } from './audio.js';
import { createStore, normalizeNick } from './store.js';

const $ = (id) => document.getElementById(id);
const pick = (l) => l[Math.floor(Math.random() * l.length)];
const fmt = (n) => String(n).replace('-', '\u2212');
const signed = (n) => (n > 0 ? `+${n}` : fmt(n));
/** plural(2, 'mucha', 'muchy', 'much') -> 'muchy' */
const plural = (n, one, few, many) => {
  const d = n % 10;
  const h = n % 100;
  return n === 1 ? one : d >= 2 && d <= 4 && (h < 12 || h > 14) ? few : many;
};

const FONT = '"Dela Gothic One", "Arial Black", sans-serif';
const HUD_HEIGHT = 76;

const canvas = $('stage');
const ctx = canvas.getContext('2d', { alpha: false });
const store = createStore(safeStorage());
const sound = new Sound();
const fx = new Effects(FONT);
const swatter = new Swatter();
const motion = matchMedia('(prefers-reduced-motion: reduce)');
const syncMotion = () => { fx.reduced = motion.matches; };
motion.addEventListener('change', syncMotion);
syncMotion();

function safeStorage() {
  try { return window.localStorage; } catch { return { getItem: () => null, setItem: () => { throw new Error('brak localStorage'); } }; }
}

// ---------- stan ----------
const view = { w: 0, h: 0, u: 1, dpr: 1 };
const pointer = { x: 0, y: 0, over: false };
const settings = { side: 'front', muted: false, ...store.settings() };

/** screen: menu | intro | count | play | ending | paused | summary | final */
let screen = 'menu';
let round = MENU_ROUND;
let world = null;
let background = null;
let game = null;
let countdown = 0;
let endTimer = 0;
let cooldown = 0;
let sceneTime = 0;

function setScreen(next) {
  screen = next;
  const playing = ['count', 'play', 'ending'].includes(next);
  document.body.dataset.screen = next === 'menu' ? 'menu' : playing ? 'play' : 'dialog';
  $('hud').hidden = next === 'menu';
}

// ---------- rozmiar i tło ----------
function resize() {
  const old = { ...view };
  view.w = Math.max(320, window.innerWidth);
  view.h = Math.max(320, window.innerHeight);
  view.dpr = Math.min(window.devicePixelRatio || 1, 2);
  view.u = unitFor(view.w, view.h);
  canvas.width = Math.round(view.w * view.dpr);
  canvas.height = Math.round(view.h * view.dpr);
  if (!pointer.over && !old.w) { pointer.x = view.w / 2; pointer.y = view.h / 2; }
  for (const d of [...fx.decals, ...fx.falling]) {
    d.x *= view.w / (old.w || view.w);
    d.y *= view.h / (old.h || view.h);
  }
  paintBackground();
  world?.setBounds(boundsFor());
}

const boundsFor = () => ({ w: view.w, h: view.h, top: round === MENU_ROUND ? 0 : HUD_HEIGHT });

function paintBackground() {
  background = document.createElement('canvas');
  background.width = canvas.width;
  background.height = canvas.height;
  const c = background.getContext('2d', { alpha: false });
  c.scale(view.dpr, view.dpr);
  SCENES[round.scene].paint(c, view.w, view.h, view.u);
}

function loadRound(next) {
  round = next;
  world = new World(round, boundsFor(), { attractors: SCENES[round.scene].attractors });
  fx.clear();
  paintBackground();
  document.documentElement.style.setProperty('--accent', round.color);
}

// ---------- przebieg gry ----------
function startGame(nick) {
  game = { nick, index: 0, score: 0, results: [], saved: false };
  prepareRound();
}

function prepareRound() {
  loadRound(ROUNDS[game.index]);
  game.time = game.maxTime = ROUND_SECONDS;
  game.streak = 0;
  game.stats = { points: 0, strikes: 0, hits: 0, flies: 0, best: 0, combos: 0, penalties: 0 };
  refreshHud(true);
  $('introNo').textContent = round.id;
  $('introTitle').textContent = round.name;
  $('introRules').replaceChildren(...round.rules.map((r) => el('li', r)));
  setScreen('intro');
  $('intro').showModal();
  drawCast($('introArt'), round.cast);
}

function beginCountdown() {
  setScreen('count');
  countdown = 3;
  sound.count(false);
  fx.word('3', view.w / 2, view.h / 2, { size: 190, life: 0.9, rise: 0, tilt: 0 });
}

function tickCountdown(dt) {
  const before = Math.ceil(countdown);
  countdown -= dt;
  const now = Math.ceil(countdown);
  if (now === before) return;
  if (now <= 0) {
    setScreen('play');
    sound.count(true);
    fx.word('KLEP!', view.w / 2, view.h / 2, { size: 150, life: 0.8, rise: 0, color: '#ffd45c' });
  } else {
    sound.count(false);
    fx.word(String(now), view.w / 2, view.h / 2, { size: 190, life: 0.9, rise: 0, tilt: 0 });
  }
}

function tickTime(dt) {
  const before = Math.ceil(game.time);
  game.time = Math.max(0, game.time - dt);
  const now = Math.ceil(game.time);
  if (now !== before && now <= 10 && now > 0) sound.tick(now <= 3);
  if (game.time > 0) return;
  setScreen('ending');
  endTimer = 1.5;
  sound.gong();
  fx.word('KONIEC CZASU', view.w / 2, view.h / 2, { size: 92, life: 1.6, rise: 0, tilt: -0.05, color: '#ffd45c' });
}

function endRound() {
  fx.texts = [];
  const s = game.stats;
  game.results.push({ name: round.name, points: s.points });
  const last = game.index === ROUNDS.length - 1;
  $('summaryTitle').textContent = `${round.name}: koniec rundy`;
  $('summaryPoints').textContent = signed(s.points);
  fillStats($('summaryStats'), [
    ['Klepnięte muchy', s.flies],
    ['Celność', s.strikes ? `${Math.round((s.hits / s.strikes) * 100)}%` : 'brak klapnięć'],
    ['Najwięcej much naraz', s.best],
    ['Combo +15 s', s.combos],
    ...(Object.keys(round.count).length > 1 ? [['Trafione owady chronione', s.penalties]] : []),
    ['Razem punktów', fmt(game.score)],
  ]);
  $('summaryNext').textContent = last ? 'Zobacz wynik' : `Dalej: ${ROUNDS[game.index + 1].name}`;
  setScreen('summary');
  $('summary').showModal();
}

function saveGame() {
  if (!game || game.saved) return null;
  game.saved = true;
  return store.saveResult(game.nick, game.score, game.index + 1);
}

function finishGame() {
  const res = saveGame();
  $('finalTitle').textContent = finalTitle(game.score);
  $('finalPoints').textContent = `${fmt(game.score)} pkt`;
  $('finalNote').textContent = !res.saved
    ? 'Przeglądarka nie pozwoliła zapisać wyniku (tryb prywatny lub brak miejsca).'
    : res.record
      ? `${game.nick}, to Twój nowy rekord. Miejsce ${res.rank} w rankingu.`
      : `${game.nick}, Twój rekord to nadal ${fmt(store.find(game.nick).best)} pkt.`;
  fillStats($('finalRounds'), game.results.map((r) => [r.name, signed(r.points)]));
  setScreen('final');
  $('final').showModal();
  if (res.record && game.score > 0) { fx.confetti(view.w, view.u); sound.combo(); }
}

const finalTitle = (score) => (score < 0 ? 'Pszczoły składają skargę'
  : score < 1500 ? 'Muchy dziękują za masaż'
    : score < 6000 ? 'Solidna klapka'
      : score < 12000 ? 'Postrach parapetu'
        : 'Arcymistrz klapki');

function pauseGame() {
  if (!['play', 'count'].includes(screen)) return;
  game.resumeTo = screen;
  setScreen('paused');
  $('pause').showModal();
}

function toMenu() {
  game = null;
  loadRound(MENU_ROUND);
  setScreen('menu');
  renderBoard();
  updateNickHint();
}

// Esc zamyka okno bez wyboru (returnValue ''): wtedy działa opcja domyślna.
function onDialog(id, handler) {
  $(id).addEventListener('close', () => {
    const v = $(id).returnValue;
    $(id).returnValue = '';
    handler(v);
  });
}
onDialog('intro', beginCountdown);
onDialog('pause', (v) => {
  if (v === 'quit') {
    game.results.push({ name: round.name, points: game.stats.points });
    finishGame();
  } else setScreen(game.resumeTo);
});
onDialog('summary', () => {
  if (game.index === ROUNDS.length - 1) return finishGame();
  game.index++;
  prepareRound();
});
onDialog('final', (v) => (v === 'again' ? startGame(game.nick) : toMenu()));

// ---------- uderzenie ----------
function strike() {
  if (screen !== 'play' || cooldown > 0) return;
  cooldown = STRIKE_COOLDOWN;
  swatter.hit();
  const { x, y } = pointer;
  const { u } = view;
  const inside = settings.side === 'inside';
  const { hits, startled } = world.strike(x, y, Swatter.head(round.swatter, u, settings.side));
  const res = scoreStrike(hits);
  const combo = advanceCombo(game.streak, res.kind);
  const s = game.stats;

  s.strikes++;
  if (hits.length) s.hits++;
  s.flies += res.flies;
  s.best = Math.max(s.best, res.flies);
  s.penalties += res.guarded;
  s.points += res.points;
  game.score += res.points;
  game.streak = combo.streak;

  sound.slap(inside);
  fx.impact(x, y, u, res.kind);
  for (const b of hits) {
    fx.killed(b, u, view.h, view.dpr);
    fx.burst(b.x, b.y, u, b.type === 'fly' ? ['#7c8e26', '#a9b84a', '#5d6b1c'] : ['#ffd45c', '#fff3d6', '#e8a91c'], 12);
  }

  const top = y - round.swatter.h * u * 0.62;
  if (res.kind === 'miss') {
    sound.whoosh();
    fx.word(pick(WORDS.miss), x, top, { size: 26, color: '#fff3d6', life: 0.5 });
  } else if (res.kind === 'penalty') {
    sound.penalty();
    fx.word(pick(WORDS.penalty), x, top, { size: 58, color: '#ff8266' });
    fx.word(fmt(res.points), x, y, { size: 46, color: '#ff8266', life: 1.1, tilt: 0, delay: 0.1 });
  } else {
    sound.squish(res.flies);
    sound.points(res.multiplier);
    const multi = res.kind === 'multi';
    fx.word(pick(WORDS[res.kind]), x, top, { size: multi ? 74 : 46, color: multi ? '#ffd45c' : '#fff8e8', life: multi ? 0.95 : 0.7 });
    fx.word(`+${res.points}`, x, y, { size: multi ? 52 : 36, color: '#d6f08a', life: 1, tilt: 0, delay: 0.08 });
    if (multi) fx.word(`×${res.multiplier}`, x + 110 * u, y - 20 * u, { size: 50, color: '#ff9a5c', life: 0.95, delay: 0.14 });
  }
  if (startled) sound.scatter();

  if (combo.bonusSeconds) {
    s.combos++;
    game.time += combo.bonusSeconds;
    game.maxTime = Math.max(game.maxTime, game.time);
    world.tempo *= COMBO_TEMPO;
    sound.combo();
    fx.confetti(view.w, u);
    fx.word('COMBO!', view.w / 2, view.h * 0.32, { size: 130, color: '#ffd45c', life: 1.5, rise: 20, tilt: -0.06, delay: 0.15 });
    fx.word(`+${combo.bonusSeconds} sekund`, view.w / 2, view.h * 0.32 + 105 * u, { size: 56, color: '#d6f08a', life: 1.5, rise: 20, tilt: -0.06, delay: 0.25 });
    $('announcer').textContent = `Combo, plus ${combo.bonusSeconds} sekund`;
    $('hudCombo').classList.add('fired');
    setTimeout(() => $('hudCombo').classList.remove('fired'), 900);
  }
  refreshHud();
  if (res.points) {
    const out = $('hudScore');
    out.classList.remove('bump');
    void out.offsetWidth; // restart animacji
    out.classList.add('bump');
  }
}

// ---------- pasek gry ----------
let shownTime = null;
function refreshHud(full = false) {
  $('hudScore').textContent = fmt(game.score);
  $('hudScore').classList.toggle('neg', game.score < 0);
  $('hudCombo').querySelectorAll('.pips i').forEach((p, i) => p.classList.toggle('on', i < game.streak));
  $('hudCombo').setAttribute('aria-label', `Seria ${game.streak} z ${COMBO_LENGTH}`);
  if (full) {
    $('hudNick').textContent = game.nick;
    $('hudRoundNo').textContent = `Runda ${round.id} z ${ROUNDS.length}`;
    $('hudRoundName').textContent = round.name;
  }
  refreshTime();
}

function refreshTime() {
  $('match').style.setProperty('--p', (game.time / game.maxTime).toFixed(4));
  const t = Math.ceil(game.time);
  if (t === shownTime) return;
  shownTime = t;
  $('hudTime').textContent = t;
  $('hudTime').parentElement.classList.toggle('low', t <= 10);
}

// ---------- rysowanie ----------
function render() {
  const { w, h, u, dpr } = view;
  const active = ['count', 'play', 'ending'].includes(screen);
  const showSwatter = active && pointer.over;
  const inside = settings.side === 'inside' && screen !== 'menu';

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.drawImage(background, 0, 0, w, h);
  if (fx.shake > 0) {
    const k = fx.shake * fx.shake * 9 * u;
    ctx.translate((Math.random() - 0.5) * k, (Math.random() - 0.5) * k);
    ctx.drawImage(background, 0, 0, w, h);
  }
  SCENES[round.scene].animate?.(ctx, w, h, u, fx.reduced ? 0 : sceneTime);
  // Od środka monitora klapka jest za owadami, a trupki przyklejają się do szyby przed nią.
  if (showSwatter && inside) swatter.draw(ctx, pointer.x, pointer.y, round.swatter, u, 'inside');
  fx.drawBelow(ctx);

  for (const b of world.bugs) { b.belly = inside; drawBugShadow(ctx, b, u); }
  for (const b of world.bugs) if (b.z < 0.4) drawBug(ctx, b);
  for (const b of world.bugs) if (b.z >= 0.4) drawBug(ctx, b);

  if (inside) drawGlass(ctx, w, h);
  fx.drawAbove(ctx, u);
  if (showSwatter && !inside) swatter.draw(ctx, pointer.x, pointer.y, round.swatter, u, 'front');
  if (round.dark) {
    drawDarkness(ctx, pointer.x, pointer.y, w, h, u);
    for (const b of world.bugs) drawEyeGlint(ctx, b);
  }
  fx.drawTexts(ctx, u, w, HUD_HEIGHT);
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  step(dt);
  render();
  requestAnimationFrame(frame);
}

function step(dt) {
  const frozen = ['paused', 'intro', 'summary'].includes(screen);
  if (!frozen) {
    sceneTime += dt;
    cooldown = Math.max(0, cooldown - dt);
    world.update(dt, screen === 'play' && pointer.over ? pointer : null);
    fx.update(dt);
    swatter.update(dt);
    if (screen === 'count') tickCountdown(dt);
    else if (screen === 'play') { tickTime(dt); refreshTime(); }
    else if (screen === 'ending' && (endTimer -= dt) <= 0) endRound();
  }
  if (sound.ctx) {
    if (['play', 'count', 'ending'].includes(screen)) sound.buzz(world.bugs, pointer, view.w);
    else sound.quiet();
  }
}

// ---------- menu ----------
function el(tag, text, cls) {
  const n = document.createElement(tag);
  if (text !== undefined) n.textContent = text;
  if (cls) n.className = cls;
  return n;
}

function fillStats(dl, rows) {
  dl.replaceChildren(...rows.map(([k, v]) => {
    const d = el('div');
    d.append(el('dt', k), el('dd', String(v)));
    return d;
  }));
}

function renderBoard() {
  const top = store.ranking().slice(0, 8);
  const mine = store.lastNick();
  $('board').replaceChildren(...(top.length ? top.map((p, i) => {
    const li = el('li', undefined, p.nick === mine ? 'me' : '');
    li.append(el('span', `${i + 1}.`), el('span', p.nick, 'who'), el('b', fmt(p.best)));
    return li;
  }) : [el('li', 'Jeszcze nikt nie grał. Pierwsze miejsce czeka.', 'empty')]));
}

function sketchCanvas(cv, w, h) {
  const d = Math.min(window.devicePixelRatio || 1, 2);
  cv.width = w * d;
  cv.height = h * d;
  const c = cv.getContext('2d');
  c.scale(d, d);
  return c;
}
const model = (type, size, extra = {}) => ({ type, size, z: 0, state: 'walk', phase: 0.8, wing: 0, id: 1, ...extra });

function renderPrices() {
  $('prices').replaceChildren(...Object.entries(POINTS).map(([type, pts]) => {
    const tr = el('tr', undefined, pts.S < 0 ? 'minus' : '');
    const th = el('th');
    th.scope = 'row';
    const cv = el('canvas');
    cv.setAttribute('aria-hidden', 'true');
    drawBugAt(sketchCanvas(cv, 40, 34), model(type, 'M'), 21, 17, 12, 0);
    th.append(cv, NAMES[type]);
    tr.append(th, ...['S', 'M', 'L'].map((s) => el('td', signed(pts[s]))));
    return tr;
  }));
}

/** Promienie w tle etykiety. */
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

function drawHero() {
  const cv = $('heroArt');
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
  drawBugAt(c, model('fly', 'M', { z: 1, wing: 1 }), w * 0.13, h * 0.24, h * 0.07, 0.5);
  drawBugAt(c, model('fly', 'L', { z: 1, wing: 2 }), w * 0.92, h * 0.86, h * 0.075, -2.4);
}

function drawCast(cv, cast) {
  const { clientWidth: w, clientHeight: h } = cv.parentElement;
  const c = sketchCanvas(cv, w, h);
  sunburst(c, w, h, w * 0.6, h * 0.5);
  cast.forEach((type, i) => {
    const x = w * (cast.length === 1 ? 0.64 : 0.42 + (i * 0.44) / (cast.length - 1));
    const y = h * (cast.length === 1 ? 0.5 : i % 2 ? 0.36 : 0.6);
    const r = h * (cast.length === 1 ? 0.3 : cast.length === 2 ? 0.22 : 0.15);
    c.fillStyle = '#f7ead0';
    c.beginPath(); c.arc(x, y, r * 1.62, 0, Math.PI * 2); c.fill();
    c.strokeStyle = '#1d1b1a'; c.lineWidth = 3; c.stroke();
    drawBugAt(c, model(type, ['S', 'L', 'M'][i]), x + r * 0.2, y, r, -0.5 + i * 0.25);
  });
}

function updateNickHint() {
  const known = store.find($('nick').value);
  const hint = $('nickHint');
  $('nick').removeAttribute('aria-invalid');
  hint.classList.remove('bad');
  hint.textContent = known
    ? `Ten nick już gra, rekord: ${fmt(known.best)} pkt (${known.games} ${plural(known.games, 'gra', 'gry', 'gier')}). Jeśli to nie Ty, wybierz inny.`
    : 'Pod tym nickiem zapiszemy Twój rekord.';
}

$('nick').addEventListener('input', updateNickHint);
$('startForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const nick = normalizeNick($('nick').value);
  if (!nick) {
    $('nickHint').textContent = 'Wpisz nick, żeby zacząć.';
    $('nickHint').classList.add('bad');
    $('nick').setAttribute('aria-invalid', 'true');
    $('nick').focus();
    return;
  }
  sound.unlock();
  startGame(store.find(nick)?.nick ?? nick);
});

function setSide(side) {
  settings.side = side;
  store.saveSettings({ side });
  document.querySelector(`input[name="side"][value="${side}"]`).checked = true;
}
document.querySelectorAll('input[name="side"]').forEach((r) => r.addEventListener('change', () => setSide(r.value)));
const swapSide = () => setSide(settings.side === 'inside' ? 'front' : 'inside');

function setMuted(muted) {
  settings.muted = muted;
  store.saveSettings({ muted });
  sound.setMuted(muted);
  document.querySelector('[data-act="mute"]').setAttribute('aria-pressed', String(muted));
}

// ---------- sterowanie ----------
window.addEventListener('pointermove', (e) => {
  pointer.x = e.clientX;
  pointer.y = e.clientY;
  pointer.over = e.target === canvas;
});
document.documentElement.addEventListener('pointerleave', () => { pointer.over = false; });
canvas.addEventListener('pointerdown', (e) => {
  if (e.button !== 0) return;
  pointer.x = e.clientX;
  pointer.y = e.clientY;
  pointer.over = true;
  sound.unlock();
  strike();
});
canvas.addEventListener('contextmenu', (e) => { if (screen !== 'menu') e.preventDefault(); });

document.querySelector('[data-act="side"]').addEventListener('click', (e) => { swapSide(); e.currentTarget.blur(); });
document.querySelector('[data-act="mute"]').addEventListener('click', (e) => { setMuted(!settings.muted); e.currentTarget.blur(); });
$('pauseBtn').addEventListener('click', pauseGame);

window.addEventListener('keydown', (e) => {
  if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || e.target.matches?.('input[name="nick"]')) return;
  const playing = ['play', 'count'].includes(screen);
  if (e.code === 'KeyM' && playing) swapSide();
  else if (e.code === 'KeyD') setMuted(!settings.muted);
  else if (playing && (e.code === 'Escape' || e.code === 'KeyP')) { e.preventDefault(); pauseGame(); }
  else if (playing && e.code === 'Space' && !e.target.closest?.('button')) { e.preventDefault(); strike(); }
});
window.addEventListener('blur', pauseGame);
document.addEventListener('visibilitychange', () => { if (document.hidden) pauseGame(); });
window.addEventListener('pagehide', () => { if (screen !== 'final' && game?.stats?.strikes) saveGame(); });
window.addEventListener('resize', () => { resize(); if (screen === 'menu') drawHero(); });

// ---------- start ----------
view.w = 0;
loadInitial();
function loadInitial() {
  resize();
  loadRound(MENU_ROUND);
  $('nick').value = store.lastNick();
  setSide(settings.side === 'inside' ? 'inside' : 'front');
  setMuted(Boolean(settings.muted));
  renderBoard();
  renderPrices();
  updateNickHint();
  drawHero();
  setScreen('menu');
  requestAnimationFrame(frame);
}
// Canvas nie czeka na fonty sam z siebie, więc po ich wczytaniu malujemy tło jeszcze raz.
Promise.all([
  document.fonts.load(`40px ${FONT}`, 'KLAPŁĄ0'),
  document.fonts.load('700 16px "Barlow Semi Condensed"', 'DŻEM'),
  document.fonts.load('500 16px "Barlow Semi Condensed"', 'ąłA'),
]).then(paintBackground).catch(() => {});

// Podgląd stanu gry w konsoli i dla testów w przeglądarce, tylko z ?debug w adresie.
if (new URLSearchParams(location.search).has('debug')) {
  window.klap = {
    view, pointer, fx, store, sound,
    get world() { return world; },
    get game() { return game; },
    get screen() { return screen; },
    get round() { return round; },
  };
}
