// The menu: nick, game mode and other settings, ranking, price list, achievements and language.
import { ACHIEVEMENTS, SWATTERS, canUse, doneIn, reached } from './achievements.js';
import { $, el, fmt, haptics, roundText, settings, signed, sound, store, t, touchScreen } from './app.js';
import { drawBugAt } from './bugs-art.js';
import { DURATION, POINTS, ROUNDS } from './config.js';
import { MESSAGES } from './i18n.js';
import { drawHero, model, sketchCanvas } from './label-art.js';
import { MODES, planGame } from './modes.js';
import { isProtected } from './rules.js';
import { normalizeNick } from './store.js';
import { drawSwatterIcon } from './swatter.js';

let play; // starts a game under the given nick
let languageChanged;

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
  }) : [el('li', m.boardEmpty, 'empty')]));
}

/** The pictures teach what is what, so they show the side of the bug that the player will see in the game. */
function renderPrices() {
  $('prices').replaceChildren(...Object.entries(POINTS).map(([type, pts]) => {
    const tr = el('tr', undefined, isProtected(type) ? 'minus' : '');
    const th = el('th');
    th.scope = 'row';
    const cv = el('canvas');
    cv.setAttribute('aria-hidden', 'true');
    drawBugAt(sketchCanvas(cv, 40, 34), model(type, 'M', { belly: settings.side === 'inside' }), 21, 17, 12, 0);
    th.append(cv, t().bugs[type]);
    tr.append(th, ...['S', 'M', 'L'].map((s) => el('td', s in pts ? signed(pts[s]) : s === 'L' && pts.XL ? signed(pts.XL) : '')));
    return tr;
  }));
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
  play(store.find(nick)?.nick ?? nick);
});

export function setSide(side) {
  settings.side = side;
  store.saveSettings({ side });
  document.querySelector(`input[name="side"][value="${side}"]`).checked = true;
  renderPrices();
}
document.querySelectorAll('input[name="side"]').forEach((r) => r.addEventListener('change', () => setSide(r.value)));
export const swapSide = () => setSide(settings.side === 'inside' ? 'front' : 'inside');

export function setMuted(muted) {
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
  settings.swatter = canUse(id, store.progress()) ? id : 'classic';
  store.saveSettings({ swatter: settings.swatter });
}

function renderTrophiesButton() {
  $('trophiesBtn').textContent = t().trophiesOpen(doneIn(store.progress()).length, Object.keys(ACHIEVEMENTS).length);
}

function renderTrophies() {
  const m = t();
  const progress = store.progress();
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
export function renderMode() {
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
  languageChanged();
}
document.querySelectorAll('[data-language]').forEach((b) => b.addEventListener('click', () => {
  setLanguage(b.dataset.language);
  store.saveSettings({ language: settings.language });
}));

/** The label may have changed its size since the last time. */
export const drawMenuArt = () => drawHero($('heroArt'));

/** Everything that may have changed during a game. */
export function refreshMenu() {
  drawMenuArt();
  renderTrophiesButton();
  renderMode(); // the daily challenge may have changed at midnight
}

/** Shows the saved settings. `onPlay` gets the nick; `onLanguage` is called after every change of the language. */
export function initMenu({ onPlay, onLanguage }) {
  play = onPlay;
  languageChanged = onLanguage;
  $('nick').value = store.lastNick();
  setSide(settings.side === 'inside' ? 'inside' : 'front');
  setMuted(Boolean(settings.muted));
  setVibration(Boolean(settings.vibration));
  setMode({});
  setSwatter(settings.swatter);
  setLanguage(settings.language);
  drawMenuArt();
}
