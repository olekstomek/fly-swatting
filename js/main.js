import { SWATTERS, addProgress, doneIn, roundProgress, strikeProgress } from './achievements.js';
import { $, el, fmt, haptics, roundText, settings, signed, sound, store, t, touchScreen } from './app.js';
import {
  COMBO_TEMPO, COUNTDOWN_STEP, ELECTRIC_SCALE, MENU_ROUND, QUEEN_TIME_POINTS, SHIELD_SECONDS, STRIKE_COOLDOWN, UPGRADES,
} from './config.js';
import { drawCast } from './label-art.js';
import { drawMenuArt, initMenu, refreshMenu, renderMode, setMuted, swapSide } from './menu.js';
import { planGame } from './modes.js';
import { accuracy, advanceCombo, advanceIdle, advanceMisses, comboBonus, isNeutral, isProtected, scoreStrike, worthSaving } from './rules.js';
import { World, unitFor } from './world.js';
import { drawBug, drawBugShadow, drawEyeGlint } from './bugs-art.js';
import {
  drawBadges, drawHealth, drawHideout, drawHoney, drawMist, drawParcel, drawSafeBubble, drawShield, drawSparks,
} from './upgrades-art.js';
import { Swatter } from './swatter.js';
import { Effects } from './fx.js';
import { SCENES, drawDarkness, drawGlass } from './scenes.js';
import { DoubleTap } from './touch.js';

const pick = (l) => l[Math.floor(Math.random() * l.length)];

const FONT = '"Dela Gothic One", "Arial Black", sans-serif';
const HUD_HEIGHT = 76;
const REPAINT_DELAY = 120; // ms without another change of the window size

const canvas = $('stage');
const ctx = canvas.getContext('2d', { alpha: false });
const fx = new Effects(FONT);
const swatter = new Swatter();
const doubleTap = new DoubleTap();
const motion = matchMedia('(prefers-reduced-motion: reduce)');
const syncMotion = () => { fx.reduced = motion.matches; };
motion.addEventListener('change', syncMotion);
syncMotion();

// ---------- state ----------
const view = { w: 0, h: 0, u: 1, dpr: 1 };
const pointer = { x: 0, y: 0, over: false };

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
  game.stats = { points: 0, strikes: 0, hits: 0, flies: 0, best: 0, combos: 0, timePenalties: 0, penalties: 0, specials: 0, shield: 0, hideout: 0 };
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
  drawCast($('introArt'), round.cast, settings.side === 'inside');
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
    ...(round.boss ? [
      [m.statQueen, s.queen ? m.queenDown : m.queenLeft(queenOf(world.bugs).hitsLeft)],
      [m.statShield, s.shield],
      [m.statHideout, s.hideout],
    ] : []),
    ...(Object.keys(round.count).length > 1 ? [[m.statProtected, s.penalties]] : []),
  ];
}

function fillStats(dl, rows) {
  dl.replaceChildren(...rows.map(([k, v]) => {
    const d = el('div');
    d.append(el('dt', k), el('dd', String(v)));
    return d;
  }));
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
  refreshMenu();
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
  const { hits, hurt, opened, startled, blocked } = world.strike(x, y, Swatter.head(cfg, u, settings.side));
  const res = scoreStrike(hits, hurt.length, Boolean(opened), blocked === 'shield');
  const combo = advanceCombo(game.streak, res.kind, game.stats.combos);
  const missed = isNeutral(res.kind) ? { misses: game.misses, penaltySeconds: 0 } : advanceMisses(game.misses, res.flies + hurt.length);
  const s = game.stats;
  const m = t();

  if (res.kind !== 'blocked') s.strikes++; // a strike on the shield alone says nothing about the player's aim
  if (res.flies || hurt.length || opened) s.hits++;
  if (blocked) s[blocked]++; // strikes that the queen took on her shield or in a hideout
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
  if (blocked) {
    // Said higher up when the strike also did something else, which has its own word: a big one for a parcel.
    const alone = res.kind === 'blocked' || res.kind === 'miss';
    fx.word(pick(m.words[blocked]), x, top - (opened ? 115 : alone ? 0 : 60) * u, { size: 46, color: blocked === 'shield' ? '#cfe3f2' : '#efc4ff' });
    if (blocked === 'shield') {
      sound.clang();
      fx.burst(x, y, u, ['#ffffff', '#cfe3f2', '#ffd45c'], 20);
    } else sound.muffled();
  }
  if (res.kind === 'miss' && !blocked) {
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
  for (const hideout of world.hideouts) drawHideout(ctx, hideout, sceneTime, fx.reduced);
  if (world.honey) drawHoney(ctx, world.honey, world.active.honey ?? 0);

  if (!inside) drawShadows();
  // Flying bugs are closer to the player, but from inside the monitor it is the walking ones that sit on the glass.
  const flying = world.bugs.filter((b) => b.z >= 0.4);
  const walking = world.bugs.filter((b) => b.z < 0.4);
  for (const b of inside ? [...flying, ...walking] : [...walking, ...flying]) drawBug(ctx, b);
  const boss = round.boss && queenOf(world.bugs);
  if (boss && world.isHidden(boss)) drawSafeBubble(ctx, boss);
  if (boss?.shield > 0) drawShield(ctx, boss, boss.shield / SHIELD_SECONDS);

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
  if (active && boss) drawHealth(ctx, t().queen, boss.hitsLeft / boss.full, w, HUD_HEIGHT + (w > 620 ? 24 : 78), FONT);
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
window.addEventListener('resize', () => { resize(); if (screen === 'menu') drawMenuArt(); });

// ---------- start ----------
view.w = 0;
loadInitial();
function loadInitial() {
  resize();
  loadRound(MENU_ROUND);
  initMenu({ onPlay: startGame, onLanguage: repaintBackground });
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
