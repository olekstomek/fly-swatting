import {
  ACHIEVEMENTS, SWATTERS, addProgress, canUse, doneIn, reached, roundProgress, strikeProgress,
} from './achievements.js';
import {
  COMBO_TEMPO, COUNTDOWN_STEP, DURATION, ELECTRIC_SCALE, MENU_ROUND, POINTS, QUEEN_TIME_POINTS, ROUNDS, STRIKE_COOLDOWN, UPGRADES,
} from './config.js';
import { MESSAGES, detectLanguage } from './i18n.js';
import { MODES, planGame } from './modes.js';
import { accuracy, advanceCombo, advanceIdle, advanceMisses, comboBonus, isProtected, scoreStrike, worthSaving } from './rules.js';
import { World, unitFor } from './world.js';
import { drawBug, drawBugAt, drawBugShadow, drawEyeGlint } from './bugs-art.js';
import { drawBadges, drawHealth, drawHoney, drawMist, drawParcel, drawSparks } from './upgrades-art.js';
import { Swatter, drawSwatterIcon } from './swatter.js';
import { Effects } from './fx.js';
import { SCENES, drawDarkness, drawGlass } from './scenes.js';
import { Sound } from './audio.js';
import { Haptics } from './haptics.js';
import { createStore, normalizeNick } from './store.js';
import { DoubleTap } from './touch.js';

const $ = (id) => document.getElementById(id);
const pick = (l) => l[Math.floor(Math.random() * l.length)];
const fmt = (n) => String(n).replace('-', '\u2212');
const signed = (n) => (n > 0 ? `+${n}` : fmt(n));

const FONT = '"Dela Gothic One", "Arial Black", sans-serif';
const HUD_HEIGHT = 76;
const REPAINT_DELAY = 120; // ms without another change of the window size

const canvas = $('stage');
const ctx = canvas.getContext('2d', { alpha: false });
const store = createStore(safeStorage());
const sound = new Sound();
const haptics = new Haptics(navigator);
const fx = new Effects(FONT);
const swatter = new Swatter();
const doubleTap = new DoubleTap();
const touchScreen = matchMedia('(any-pointer: coarse)');
const motion = matchMedia('(prefers-reduced-motion: reduce)');
const syncMotion = () => { fx.reduced = motion.matches; };
motion.addEventListener('change', syncMotion);
syncMotion();

function safeStorage() {
  try { return window.localStorage; } catch { return { getItem: () => null, setItem: () => { throw new Error('localStorage unavailable'); } }; }
}

// ---------- state ----------
const view = { w: 0, h: 0, u: 1, dpr: 1 };
const pointer = { x: 0, y: 0, over: false };
const settings = {
  side: 'front', muted: false, vibration: true, seconds: DURATION.default, mode: 'full', quickRound: ROUNDS[0].scene, swatter: 'classic', language: detectLanguage(navigator.languages),
  ...store.settings(),
};
/** The dictionary of the current language. */
const t = () => MESSAGES[settings.language] ?? MESSAGES.en;
const roundText = (r) => t().rounds[r.scene];

/** screen: menu | intro | count | play | ending | paused | summary | final */
let screen = 'menu';
let round = MENU_ROUND;
let world = null;
let background = null;
let backgroundStale = true; // render() paints it again
let repaintTimer = 0;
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

// ---------- size and background ----------
function resize() {
  const old = { ...view };
  // The real size of the canvas: any other value would draw the swatter away from the pointer.
  view.w = Math.max(1, canvas.clientWidth);
  view.h = Math.max(1, canvas.clientHeight);
  view.dpr = Math.min(window.devicePixelRatio || 1, 2);
  view.u = unitFor(view.w, view.h);
  canvas.width = Math.round(view.w * view.dpr);
  canvas.height = Math.round(view.h * view.dpr);
  if (!pointer.over && !old.w) { pointer.x = view.w / 2; pointer.y = view.h / 2; }
  for (const d of [...fx.decals, ...fx.falling]) {
    d.x *= view.w / (old.w || view.w);
    d.y *= view.h / (old.h || view.h);
  }
  // Painting takes a few frames' time, so while a window is being dragged the old picture is just stretched.
  clearTimeout(repaintTimer);
  repaintTimer = setTimeout(repaintBackground, REPAINT_DELAY);
  world?.setBounds(boundsFor());
}

const boundsFor = () => ({ w: view.w, h: view.h, top: round === MENU_ROUND ? 0 : HUD_HEIGHT });

/** Asks for a new background. However many times it is called, the picture is painted once, in the next frame. */
function repaintBackground() {
  clearTimeout(repaintTimer);
  backgroundStale = true;
}

function paintBackground() {
  backgroundStale = false;
  background = document.createElement('canvas');
  background.width = canvas.width;
  background.height = canvas.height;
  const c = background.getContext('2d', { alpha: false });
  c.scale(view.dpr, view.dpr);
  SCENES[round.scene].paint(c, view.w, view.h, view.u, t().scene);
}

function loadRound(next) {
  round = next;
  world = new World(round, boundsFor(), { attractors: SCENES[round.scene].attractors });
  fx.clear();
  repaintBackground();
  document.documentElement.style.setProperty('--accent', round.color);
}

// ---------- game flow ----------
function startGame(nick) {
  game = { id: `${Date.now()}-${Math.random()}`, nick, index: 0, score: 0, results: [], unlocked: [], ...planGame(settings, new Date()) };
  prepareRound();
}

function prepareRound() {
  loadRound(game.rounds[game.index]);
  game.time = game.maxTime = game.seconds;
  game.streak = 0;
  game.misses = 0;
  game.idle = 0;
  game.unlockedBefore = game.unlocked.length;
  game.stats = { points: 0, strikes: 0, hits: 0, flies: 0, best: 0, combos: 0, timePenalties: 0, penalties: 0, specials: 0 };
  refreshHud(true);
  $('introNo').textContent = game.rounds.length > 1 ? round.id : '';
  $('introTitle').textContent = playedName();
  const m = t();
  const rules = [
    ...(game.challenge ? [m.challenges[game.challenge].rule] : []),
    ...roundText(round).rules,
    ...(round.specials.includes(round.introduces) ? [m.specialRules[round.introduces]] : []),
    m.idleRule(round.idleLimit),
    ...(round.dark && touchScreen.matches ? [m.nightTouch] : []),
  ];
  $('introRules').replaceChildren(...rules.map((r) => el('li', r)));
  setScreen('intro');
  $('intro').showModal();
  drawCast($('introArt'), round.cast);
}

// ---------- achievements ----------
let unsaved = {}; // progress since the last write
const progressNow = () => addProgress(store.progress(), unsaved);

/** "Handful (swatter: frying pan)" */
function unlockedName(id) {
  const m = t();
  const swatterId = Object.keys(SWATTERS).find((s) => SWATTERS[s] === id);
  return m.achievements[id].name + (swatterId ? ` (${m.newSwatter(m.swatterNames[swatterId])})` : '');
}

/** Adds progress and celebrates the achievements it completes. */
function progressed(more) {
  const before = doneIn(progressNow());
  unsaved = addProgress(unsaved, more);
  const fresh = doneIn(progressNow()).filter((id) => !before.includes(id));
  if (!fresh.length) return;
  game.unlocked.push(...fresh);
  saveProgress();
  sound.achievement();
  const names = fresh.map(unlockedName);
  names.forEach((name, i) => { // one line each, so that they stay readable on a phone
    fx.word(t().unlocked(name), view.w / 2, view.h * 0.86 - (names.length - 1 - i) * 46, { size: 40, color: '#ffd45c', life: 2.4, rise: 10, tilt: 0, delay: 0.3 });
  });
  $('achieved').textContent = t().unlocked(names.join(', '));
}

/** Lists achievements in a dialog. The words over the game are gone or covered by then. */
function showUnlocked(node, ids) {
  node.hidden = !ids.length;
  node.textContent = t().unlocked(ids.map(unlockedName).join(', '));
}

function saveProgress() {
  if (!Object.keys(unsaved).length) return;
  store.addProgress(unsaved);
  unsaved = {};
}

/** Name of the current round, or of the daily challenge. */
const playedName = () => (game.challenge ? t().challenges[game.challenge].name : roundText(round).name);

function beginCountdown() {
  setScreen('count');
  countdown = 3;
  showCount(3);
}

function showCount(n) {
  sound.count(false);
  fx.unword('count'); // at a low frame rate the previous number may still be fading out
  fx.word(String(n), view.w / 2, view.h / 2, { size: 190, life: COUNTDOWN_STEP * 0.95, rise: 0, tilt: 0, tag: 'count' });
}

function tickCountdown(dt) {
  const before = Math.ceil(countdown);
  countdown -= dt / COUNTDOWN_STEP;
  const now = Math.ceil(countdown);
  if (now === before) return;
  if (now <= 0) {
    setScreen('play');
    sound.count(true);
    fx.unword('count');
    fx.word(t().startWord, view.w / 2, view.h / 2, { size: 150, life: 0.8, rise: 0, color: '#ffd45c' });
  } else showCount(now);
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
  fx.texts = [];
  fx.word(t().timeUp, view.w / 2, view.h / 2, { size: 92, life: 1.6, rise: 0, tilt: -0.05, color: '#ffd45c' });
}

function tickIdle(dt) {
  const { idle, penaltySeconds, warning } = advanceIdle(game.idle, dt, round.idleLimit);
  const m = t();
  game.idle = idle;
  if (warning) {
    sound.count(false);
    fx.word(m.idleWarning(warning), view.w / 2, view.h * 0.32, { size: 72, color: '#ffd45c', life: 0.9, rise: 0, tilt: 0, tag: 'idle' });
  }
  if (penaltySeconds) {
    loseTime(penaltySeconds, m.idleSaid(penaltySeconds));
    fx.word(m.idleWord, view.w / 2, view.h * 0.32 + 80 * view.u, { size: 48, color: '#fff3d6', life: 1.3, rise: -20, tilt: 0.04, delay: 0.12 });
  }
}

function addTime(seconds) {
  game.time += seconds;
  game.maxTime = Math.max(game.maxTime, game.time);
}

function loseTime(seconds, said) {
  game.stats.timePenalties++;
  game.time = Math.max(0, game.time - seconds);
  sound.lostTime();
  haptics.play('lostTime');
  fx.word(t().lostTime(seconds), view.w / 2, view.h * 0.32, { size: 84, color: '#ff8266', life: 1.3, rise: -20, tilt: 0.04, delay: 0.12 });
  $('announcer').textContent = said;
}

function roundStats() {
  const s = game.stats;
  const m = t();
  return [
    [m.statFlies, s.flies],
    [m.statAccuracy, s.strikes ? `${accuracy(s)}%` : m.statNone],
    [m.statBest, s.best],
    [m.statCombos, s.combos],
    [m.statSpecials, s.specials],
    [m.statLost, s.timePenalties],
    ...(round.boss ? [[m.statQueen, s.queen ? m.queenDown : m.queenLeft(queenOf(world.bugs).hitsLeft)]] : []),
    ...(Object.keys(round.count).length > 1 ? [[m.statProtected, s.penalties]] : []),
  ];
}

function endRound() {
  fx.texts = [];
  progressed(roundProgress(game.stats, {
    guarded: Object.keys(round.count).some(isProtected),
    day: game.challenge ? game.board.slice('daily-'.length) : null,
  }));
  saveProgress();
  const m = t();
  game.results.push({ scene: round.scene, points: game.stats.points });
  if (game.rounds.length === 1) return finishGame();
  const last = game.index === game.rounds.length - 1;
  $('summaryTitle').textContent = m.roundOver(roundText(round).name);
  $('summaryPoints').textContent = signed(game.stats.points);
  fillStats($('summaryStats'), [...roundStats(), [m.statTotal, fmt(game.score)]]);
  showUnlocked($('summaryNew'), game.unlocked.slice(game.unlockedBefore));
  $('summaryNext').textContent = last ? m.seeResult : m.next(roundText(game.rounds[game.index + 1]).name);
  setScreen('summary');
  $('summary').showModal();
}

/** The page may never come back, or it may return from the back/forward cache and play on. */
function keepUnfinished() {
  saveProgress();
  if (screen === 'final' || !worthSaving(game)) return;
  store.saveUnfinished(game.id, { nick: game.nick, score: game.score, rounds: game.index + 1, board: game.board });
}

function finishGame() {
  if (game.score < 0) progressed({ debt: 1 });
  saveProgress();
  store.dropUnfinished(game.id);
  const res = store.saveResult(game.nick, game.score, game.index + 1, game.board);
  const m = t();
  $('finalTitle').textContent = m.verdicts[verdict(game)];
  $('finalPoints').textContent = `${fmt(game.score)} ${m.points}`;
  $('finalNote').textContent = !res.saved
    ? m.notSaved
    : res.record
      ? m.newRecord(game.nick, res.rank)
      : m.oldRecord(game.nick, fmt(store.find(game.nick).bests[game.board].score));
  fillStats($('finalRounds'), game.rounds.length === 1 ? roundStats() : game.results.map((r) => [m.rounds[r.scene].name, signed(r.points)]));
  showUnlocked($('finalNew'), game.unlocked);
  setScreen('final');
  $('final').showModal();
  if (res.record && game.score > 0) { fx.confetti(view.w, view.u); sound.combo(); }
}

/** Index of the closing line; thresholds are points per 60 s round. */
function verdict({ score, seconds, rounds }) {
  if (score < 0) return 0;
  const perRound = (score * 60) / seconds / rounds.length;
  return 1 + [300, 1200, 2400].filter((limit) => perRound >= limit).length;
}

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
  drawHero(); // the window may have changed its size during the game
  renderTrophiesButton();
  renderMode(); // the daily challenge may have changed at midnight
}

// Esc closes a dialog without a choice (returnValue ''): the default action applies.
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
    game.results.push({ scene: round.scene, points: game.stats.points });
    finishGame();
  } else setScreen(game.resumeTo);
});
onDialog('summary', () => {
  if (game.index === game.rounds.length - 1) return finishGame();
  game.index++;
  prepareRound();
});
onDialog('final', (v) => (v === 'again' ? startGame(game.nick) : toMenu()));

// ---------- strike ----------
const PROTECTED_BURST = ['#ffd45c', '#fff3d6', '#e8a91c'];
const BURST = {
  fly: ['#7c8e26', '#a9b84a', '#5d6b1c'], gold: ['#ffd45c', '#fff3b0', '#e8a91c', '#ffffff'],
  wasp: PROTECTED_BURST, bee: PROTECTED_BURST, ladybug: PROTECTED_BURST,
};

/** The swatter of this round, bigger while the electric upgrade works. */
function currentSwatter() {
  const { swatter: base } = round;
  if (!world.active.electric) return base;
  return { w: base.w * ELECTRIC_SCALE, h: base.h * ELECTRIC_SCALE, color: '#2b7fd1' };
}
const queenOf = (bugs) => bugs.find((b) => b.type === 'queen');

function strike() {
  if (screen !== 'play' || cooldown > 0) return;
  cooldown = STRIKE_COOLDOWN;
  swatter.hit();
  const { x, y } = pointer;
  const { u } = view;
  const inside = settings.side === 'inside';
  const cfg = currentSwatter();
  const electric = Boolean(world.active.electric);
  const { hits, hurt, opened, startled } = world.strike(x, y, Swatter.head(cfg, u, settings.side));
  const res = scoreStrike(hits, hurt.length, Boolean(opened));
  const combo = advanceCombo(game.streak, res.kind, game.stats.combos);
  const missed = res.kind === 'parcel' ? { misses: game.misses, penaltySeconds: 0 } : advanceMisses(game.misses, res.flies + hurt.length);
  const s = game.stats;
  const m = t();

  s.strikes++;
  if (res.flies || hurt.length || opened) s.hits++;
  s.flies += res.flies;
  s.best = Math.max(s.best, res.flies);
  s.penalties += res.guarded;
  s.specials += hits.filter((b) => round.specials.includes(b.type)).length;
  s.points += res.points;
  game.score += res.points;
  game.streak = combo.streak;
  game.misses = missed.misses;
  game.idle = 0;
  fx.unword('idle');

  sound.slap(inside);
  if (electric) sound.zap();
  fx.impact(x, y, u, res.kind);
  for (const b of hits) {
    fx.killed({ ...b, belly: inside }, u, view.h, view.dpr);
    fx.burst(b.x, b.y, u, BURST[b.type] ?? BURST.fly, b.type === 'gold' ? 40 : 12);
  }
  for (const b of hurt) fx.burst(b.x, b.y, u, ['#fff3d6', '#ffd45c', '#ffffff'], 16);

  const top = y - cfg.h * u * 0.62;
  if (res.kind === 'miss') {
    sound.whoosh();
    fx.word(pick(m.words.miss), x, top, { size: 26, color: '#fff3d6', life: 0.5 });
  } else if (res.kind === 'penalty') {
    sound.penalty();
    fx.word(pick(m.words.penalty), x, top, { size: 58, color: '#ff8266' });
    fx.word(fmt(res.points), x, y, { size: 46, color: '#ff8266', life: 1.1, tilt: 0, delay: 0.1 });
  } else if (res.points === 0) {
    if (hurt.length) fx.word(pick(m.words.hurt), x, top, { size: 46, color: '#fff8e8' }); // a horsefly or the queen, not swatted yet
  } else {
    sound.squish(res.flies);
    sound.points(res.multiplier);
    const multi = res.kind === 'multi';
    const gold = hits.some((b) => b.type === 'gold');
    if (gold) sound.jackpot();
    fx.word(pick(m.words[gold ? 'gold' : res.kind]), x, top, { size: multi ? 74 : 46, color: multi ? '#ffd45c' : '#fff8e8', life: multi ? 0.95 : 0.7 });
    fx.word(`+${res.points}`, x, y, { size: multi ? 52 : 36, color: '#d6f08a', life: 1, tilt: 0, delay: 0.08 });
    if (multi) fx.word(`×${res.multiplier}`, x + 110 * u, y - 20 * u, { size: 50, color: '#ff9a5c', life: 0.95, delay: 0.14 });
  }
  if (queenOf(hurt)) sound.queenHit();
  else if (hurt.length) sound.clang();
  if (startled) sound.scatter();
  const said = []; // one strike can bring both bonuses, and the announcer reads only its last text
  if (res.bonusSeconds) {
    addTime(res.bonusSeconds);
    sound.bonusTime();
    fx.word(m.bonusTime(res.bonusSeconds), x, y + 62 * u, { size: 40, color: '#d9b8ff', life: 1.2, delay: 0.2, tilt: 0 });
    said.push(m.clockSaid(res.bonusSeconds));
  }

  if (opened) {
    sound.upgrade(opened);
    fx.word(m.upgrades[opened], x, top - 40 * u, { size: 64, color: '#ffd45c', life: 1, delay: 0.05 });
    fx.burst(x, y, u, ['#c98d4e', '#e9c790', '#fff3d6'], 24);
    said.push(m.upgradeSaid[opened]);
  }

  if (combo.bonusSeconds) {
    s.combos++;
    addTime(combo.bonusSeconds);
    world.tempo *= COMBO_TEMPO;
    sound.combo();
    fx.confetti(view.w, u);
    fx.word(m.combo, view.w / 2, view.h * 0.32, { size: 130, color: '#ffd45c', life: 1.5, rise: 20, tilt: -0.06, delay: 0.15 });
    fx.word(m.bonusTime(combo.bonusSeconds), view.w / 2, view.h * 0.32 + 105 * u, { size: 56, color: '#d6f08a', life: 1.5, rise: 20, tilt: -0.06, delay: 0.25 });
    said.push(m.comboSaid(combo.bonusSeconds));
    flash($('hudCombo'));
  }
  if (said.length) $('announcer').textContent = said.join('. ');
  if (missed.penaltySeconds) {
    loseTime(missed.penaltySeconds, m.lostSaid(missed.penaltySeconds));
    flash($('hudMiss'));
  }
  if (!missed.penaltySeconds) haptics.play(combo.bonusSeconds ? 'combo' : res.kind);
  refreshHud();
  if (res.points) {
    const out = $('hudScore');
    out.classList.remove('bump');
    void out.offsetWidth; // restart the animation
    out.classList.add('bump');
  }
  const queen = queenOf(hits);
  if (queen) queenFell(queen, res);
  progressed(strikeProgress({ hits, flies: res.flies, opened }));
}

/** The boss round ends at once, and the time left turns into points. `strike` is the score of the last strike. */
function queenFell(queen, strike) {
  const m = t();
  const others = strike.points - strike.queen; // flies or protected bugs under the same strike
  const points = Math.ceil(game.time) * QUEEN_TIME_POINTS;
  game.stats.queen = true;
  game.stats.points += points;
  game.score += points;
  refreshHud();
  setScreen('ending');
  endTimer = 3;
  sound.victory();
  fx.texts = [];
  haptics.play('combo');
  fx.burst(queen.x, queen.y, view.u, ['#ffd45c', '#b04a94', '#fff3b0', '#c8321d'], 90, 1.6);
  fx.confetti(view.w, view.u);
  fx.word(m.queenFell, view.w / 2, view.h * 0.42, { size: 84, life: 2.8, rise: 0, tilt: -0.05, color: '#ffd45c', delay: 0.3 });
  const lines = [m.queenPoints(signed(strike.queen)), ...(others ? [m.queenOthers(signed(others))] : []), m.queenTime(signed(points))];
  lines.forEach((line, i) => {
    fx.word(line, view.w / 2, view.h * 0.42 + (90 + i * 62) * view.u, { size: 46, life: 2.6, rise: 0, tilt: 0, color: '#d6f08a', delay: 0.5 });
  });
  $('announcer').textContent = [m.queenSaid, ...lines].join('. ');
}

function flash(node) {
  node.classList.add('fired');
  setTimeout(() => node.classList.remove('fired'), 900);
}

// ---------- HUD ----------
function showStreak(node, count, label) {
  node.querySelectorAll('.pips i').forEach((p, i) => p.classList.toggle('on', i < count));
  node.setAttribute('aria-label', label);
}

let shownTime = null;
function refreshHud(full = false) {
  $('hudScore').textContent = fmt(game.score);
  $('hudScore').classList.toggle('neg', game.score < 0);
  $('hudComboLabel').textContent = t().hudCombo(comboBonus(game.stats.combos));
  showStreak($('hudCombo'), game.streak, t().comboLabel(game.streak));
  showStreak($('hudMiss'), game.misses, t().missLabel(game.misses));
  if (full) {
    $('hudNick').textContent = game.nick;
    $('hudRoundNo').textContent = game.rounds.length > 1
      ? t().roundOf(round.id, game.rounds.length) : t()[game.mode === 'daily' ? 'modeDaily' : 'modeQuick'];
    $('hudRoundName').textContent = playedName();
  }
  refreshTime();
}

function refreshTime() {
  $('match').style.setProperty('--p', (game.time / game.maxTime).toFixed(4));
  const left = Math.ceil(game.time);
  if (left === shownTime) return;
  shownTime = left;
  $('hudTime').textContent = left;
  $('hudTime').parentElement.classList.toggle('low', left <= 10);
}

// ---------- rendering ----------
function render() {
  const { w, h, u, dpr } = view;
  const active = ['count', 'play', 'ending'].includes(screen);
  // A lifted finger ends the hover at once, but the strike should still be seen.
  const showSwatter = active && (pointer.over || swatter.striking);
  const inside = settings.side === 'inside' && screen !== 'menu';
  const cfg = currentSwatter();

  if (backgroundStale) paintBackground();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.drawImage(background, 0, 0, w, h);
  if (fx.shake > 0) {
    const k = fx.shake * fx.shake * 9 * u;
    ctx.translate((Math.random() - 0.5) * k, (Math.random() - 0.5) * k);
    ctx.drawImage(background, 0, 0, w, h);
  }
  SCENES[round.scene].animate?.(ctx, w, h, u, fx.reduced ? 0 : sceneTime);
  // From inside the monitor the swatter sits behind the bugs, and dead ones stick to the glass in front of it.
  if (showSwatter && inside) swatter.draw(ctx, pointer.x, pointer.y, cfg, u, 'inside', settings.swatter);
  for (const b of world.bugs) b.belly = inside;
  const drawShadows = () => { for (const b of world.bugs) drawBugShadow(ctx, b, u); };
  if (inside) drawShadows(); // they fall on the scene, far behind the marks on the glass
  fx.drawBelow(ctx);
  if (world.honey) drawHoney(ctx, world.honey, world.active.honey ?? 0);

  if (!inside) drawShadows();
  // Flying bugs are closer to the player, but from inside the monitor it is the walking ones that sit on the glass.
  const flying = world.bugs.filter((b) => b.z >= 0.4);
  const walking = world.bugs.filter((b) => b.z < 0.4);
  for (const b of inside ? [...flying, ...walking] : [...walking, ...flying]) drawBug(ctx, b);

  if (inside) drawGlass(ctx, w, h);
  fx.drawAbove(ctx, u);
  if (showSwatter && !inside) swatter.draw(ctx, pointer.x, pointer.y, cfg, u, 'front', settings.swatter);
  if (showSwatter && world.active.electric) {
    drawSparks(ctx, pointer.x, pointer.y, Swatter.head(cfg, u, settings.side), u, fx.reduced);
  }
  if (world.active.spray) drawMist(ctx, w, h, world.active.spray);
  if (round.dark) {
    drawDarkness(ctx, pointer.x, pointer.y, w, h, u);
    for (const b of world.bugs) drawEyeGlint(ctx, b);
  }
  if (world.parcel) drawParcel(ctx, world.parcel, sceneTime, fx.reduced); // above the darkness, so it can be found at night
  drawBadges(ctx, world.active, UPGRADES, w, HUD_HEIGHT);
  const queen = active && round.boss && queenOf(world.bugs);
  if (queen) drawHealth(ctx, t().queen, queen.hitsLeft / queen.full, w, HUD_HEIGHT + (w > 620 ? 24 : 78), FONT);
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
    const waiting = world.parcel;
    const arrived = world.update(dt, screen === 'play' && pointer.over ? pointer : null);
    if (arrived && screen === 'play') sound.arrival(arrived.type);
    if (world.parcel && !waiting && screen === 'play') sound.arrival('parcel');
    fx.update(dt);
    swatter.update(dt);
    if (screen === 'count') tickCountdown(dt);
    else if (screen === 'play') { tickIdle(dt); tickTime(dt); refreshTime(); }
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
  const { mode, board, seconds, rounds } = planGame(settings, new Date());
  const m = t();
  $('boardTitle').textContent = mode === 'daily' ? m.boardDaily : mode === 'quick' ? m.boardQuick(roundText(rounds[0]).name, seconds) : m.board(seconds);
  const top = store.ranking(board).slice(0, 8);
  const mine = store.lastNick();
  $('board').replaceChildren(...(top.length ? top.map((p, i) => {
    const li = el('li', undefined, p.nick === mine ? 'me' : '');
    li.append(el('span', `${i + 1}.`), el('span', p.nick, 'who'), el('b', fmt(p.score)));
    return li;
  }) : [el('li', t().boardEmpty, 'empty')]));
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
/** For the labels that teach what is what: the side of the bug that the player will see in the game. */
const seen = (type, size) => model(type, size, { belly: settings.side === 'inside' });

function renderPrices() {
  $('prices').replaceChildren(...Object.entries(POINTS).map(([type, pts]) => {
    const tr = el('tr', undefined, isProtected(type) ? 'minus' : '');
    const th = el('th');
    th.scope = 'row';
    const cv = el('canvas');
    cv.setAttribute('aria-hidden', 'true');
    drawBugAt(sketchCanvas(cv, 40, 34), seen(type, 'M'), 21, 17, 12, 0);
    th.append(cv, t().bugs[type]);
    tr.append(th, ...['S', 'M', 'L'].map((s) => el('td', s in pts ? signed(pts[s]) : s === 'L' && pts.XL ? signed(pts.XL) : '')));
    return tr;
  }));
}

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
  drawBugAt(c, model('fly', 'M', { z: 1, wing: 1 }), w * 0.15, h * 0.4, h * 0.075, 0.5);
  drawBugAt(c, model('fly', 'L', { z: 1, wing: 2 }), w * 0.92, h * 0.86, h * 0.075, -2.4);
}

function drawCast(cv, cast) {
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
    drawBugAt(c, seen(type, ['S', 'L', 'M'][i]), x + r * 0.2, y, r, -0.5 + i * 0.25);
  });
}

function updateNickHint() {
  const known = store.find($('nick').value);
  const hint = $('nickHint');
  $('nick').removeAttribute('aria-invalid');
  hint.classList.remove('bad');
  const best = known?.bests[planGame(settings, new Date()).board]?.score;
  hint.textContent = known
    ? t().nickKnown(known.games, best === undefined ? null : fmt(best))
    : t().nickHint;
}

$('nick').addEventListener('input', updateNickHint);
$('startForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const nick = normalizeNick($('nick').value);
  if (!nick) {
    $('nickHint').textContent = t().nickMissing;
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
  renderPrices();
}
document.querySelectorAll('input[name="side"]').forEach((r) => r.addEventListener('change', () => setSide(r.value)));
const swapSide = () => setSide(settings.side === 'inside' ? 'front' : 'inside');

function setMuted(muted) {
  settings.muted = muted;
  store.saveSettings({ muted });
  sound.setMuted(muted);
  document.querySelector('[data-act="mute"]').setAttribute('aria-pressed', String(muted));
}

const vibrationBoxes = document.querySelectorAll('[data-vibration] input');
function setVibration(on) {
  settings.vibration = on;
  store.saveSettings({ vibration: on });
  haptics.on = on;
  for (const box of vibrationBoxes) box.checked = on;
}
vibrationBoxes.forEach((box) => box.addEventListener('change', () => setVibration(box.checked)));
// Desktop Chrome has the API too, but nothing to vibrate with.
for (const label of document.querySelectorAll('[data-vibration]')) label.hidden = !(haptics.supported && touchScreen.matches);

// ---------- achievements and swatters in the menu ----------
function setSwatter(id) {
  settings.swatter = canUse(id, progressNow()) ? id : 'classic';
  store.saveSettings({ swatter: settings.swatter });
}

function renderTrophiesButton() {
  $('trophiesBtn').textContent = t().trophiesOpen(doneIn(progressNow()).length, Object.keys(ACHIEVEMENTS).length);
}

function renderTrophies() {
  const m = t();
  const progress = progressNow();
  $('swatterList').replaceChildren(...Object.entries(SWATTERS).map(([id, needs]) => {
    const label = el('label');
    const input = el('input');
    Object.assign(input, { type: 'radio', name: 'swatter', value: id, checked: id === settings.swatter, disabled: !canUse(id, progress) });
    input.addEventListener('change', () => setSwatter(id));
    const card = el('span', undefined, 'card');
    const cv = el('canvas');
    cv.setAttribute('aria-hidden', 'true');
    drawSwatterIcon(sketchCanvas(cv, 72, 84), id, 36, 42, 84, '#1f6b8f');
    card.append(cv, m.swatterNames[id]);
    if (input.disabled) card.append(el('small', m.achievements[needs].name));
    label.append(input, card);
    return label;
  }));
  $('trophyList').replaceChildren(...Object.entries(ACHIEVEMENTS).map(([id, { goal }]) => {
    const now = reached(id, progress);
    const li = el('li', undefined, now >= goal ? 'done' : '');
    const text = el('div');
    text.append(el('b', m.achievements[id].name), el('p', m.achievements[id].how));
    li.append(text, el('span', `${now}/${goal}`, 'count'));
    if (now < goal && goal > 1) {
      const bar = el('progress');
      Object.assign(bar, { max: goal, value: now });
      bar.setAttribute('aria-label', m.achievements[id].name);
      li.append(bar);
    }
    return li;
  }));
}
$('trophiesBtn').addEventListener('click', () => {
  renderTrophies();
  $('trophies').showModal();
  $('trophies').scrollTop = 0;
});

function setSeconds(value) {
  const { min, max, step } = DURATION;
  const wanted = Number(value) || DURATION.default;
  settings.seconds = Math.min(max, Math.max(min, Math.round(wanted / step) * step));
  store.saveSettings({ seconds: settings.seconds });
  $('duration').value = settings.seconds;
  $('durationValue').textContent = t().seconds(settings.seconds);
  $('duration').setAttribute('aria-valuetext', t().seconds(settings.seconds));
  renderMode();
}
/** Everything in the menu that depends on the mode, the round and the length. */
function renderMode() {
  const { mode, seconds, rounds, challenge } = planGame(settings, new Date());
  const m = t();
  const scene = roundText(rounds[0]).name;
  $('quickRow').hidden = mode !== 'quick';
  $('durationRow').hidden = mode === 'daily';
  $('lead').textContent = mode === 'daily' ? m.leadDaily(m.challenges[challenge].name, scene, m.challenges[challenge].rule, seconds)
    : mode === 'quick' ? m.leadQuick(seconds) : m.lead(seconds);
  renderBoard();
  updateNickHint();
}

function setMode(patch) {
  Object.assign(settings, patch);
  if (!MODES.includes(settings.mode)) settings.mode = 'full';
  if (!ROUNDS.some((r) => r.scene === settings.quickRound)) settings.quickRound = ROUNDS[0].scene;
  store.saveSettings({ mode: settings.mode, quickRound: settings.quickRound });
  document.querySelector(`input[name="mode"][value="${settings.mode}"]`).checked = true;
  $('quickRound').value = settings.quickRound;
  renderMode();
}
document.querySelectorAll('input[name="mode"]').forEach((r) => r.addEventListener('change', () => setMode({ mode: r.value })));
$('quickRound').addEventListener('change', () => setMode({ quickRound: $('quickRound').value }));

$('duration').addEventListener('input', () => setSeconds($('duration').value));

/** Fills every piece of static text; the rest is read from t() when it is shown. */
function setLanguage(language) {
  settings.language = MESSAGES[language] ? language : 'en';
  const m = t();
  document.documentElement.lang = settings.language;
  document.title = m.docTitle;
  document.querySelector('meta[name="description"]').content = m.docDescription;
  for (const n of document.querySelectorAll('[data-i18n]')) n.textContent = m[n.dataset.i18n];
  for (const n of document.querySelectorAll('[data-i18n-label]')) n.setAttribute('aria-label', m[n.dataset.i18nLabel]);
  for (const b of document.querySelectorAll('[data-language]')) {
    b.setAttribute('aria-pressed', String(b.dataset.language === settings.language));
  }
  renderPrices();
  renderTrophiesButton();
  $('quickRound').replaceChildren(...ROUNDS.map((r) => {
    const o = el('option', roundText(r).name);
    o.value = r.scene;
    return o;
  }));
  $('quickRound').value = settings.quickRound;
  setSeconds(settings.seconds);
  repaintBackground();
}
document.querySelectorAll('[data-language]').forEach((b) => b.addEventListener('click', () => {
  setLanguage(b.dataset.language);
  store.saveSettings({ language: settings.language });
}));

// ---------- controls ----------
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
  if (round.dark && e.pointerType === 'touch' && !doubleTap.tap(e.clientX, e.clientY, e.timeStamp)) return;
  strike();
});
canvas.addEventListener('contextmenu', (e) => { if (screen !== 'menu') e.preventDefault(); });

document.querySelector('[data-act="side"]').addEventListener('click', (e) => { swapSide(); e.currentTarget.blur(); });
document.querySelector('[data-act="mute"]').addEventListener('click', (e) => { setMuted(!settings.muted); e.currentTarget.blur(); });
$('pauseBtn').addEventListener('click', (e) => { e.currentTarget.blur(); pauseGame(); });

window.addEventListener('keydown', (e) => {
  // Letters typed into the nick, or into the list of rounds to find one, are not shortcuts.
  if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || e.target.matches?.('input[name="nick"], select')) return;
  const playing = ['play', 'count'].includes(screen);
  if (e.code === 'KeyM' && playing) swapSide();
  else if (e.code === 'KeyS' || e.code === 'KeyD') setMuted(!settings.muted);
  else if (playing && (e.code === 'Escape' || e.code === 'KeyP')) { e.preventDefault(); pauseGame(); }
  else if (playing && e.code === 'Space' && !e.target.closest?.('button')) { e.preventDefault(); strike(); }
});
window.addEventListener('blur', pauseGame);
// A hidden tab can be killed without another event, which is common on phones.
document.addEventListener('visibilitychange', () => { if (document.hidden) { pauseGame(); keepUnfinished(); } else if (screen === 'menu') renderMode(); });
window.addEventListener('pagehide', keepUnfinished);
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
  setVibration(Boolean(settings.vibration));
  setMode({});
  setSwatter(settings.swatter);
  setLanguage(settings.language);
  drawHero();
  setScreen('menu');
  requestAnimationFrame(frame);
}
// Canvas does not wait for fonts, so repaint the background once they are in.
// The samples include Polish letters to pull in the latin-ext files too.
Promise.all([
  document.fonts.load(`40px ${FONT}`, 'SWATŁĄ0'),
  document.fonts.load('700 16px "Barlow Semi Condensed"', 'DŻEMA'),
  document.fonts.load('500 16px "Barlow Semi Condensed"', 'ąłA'),
]).then(repaintBackground).catch(() => {});

// Game state for the console and browser tests, only with ?debug in the address.
if (new URLSearchParams(location.search).has('debug')) {
  window.klap = {
    view, pointer, fx, store, sound,
    get world() { return world; },
    get game() { return game; },
    get screen() { return screen; },
    get round() { return round; },
  };
}
