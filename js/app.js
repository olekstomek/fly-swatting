// What the game (main.js) and the menu (menu.js) share: saved data, settings, sound, texts and small DOM helpers.
import { Sound } from './audio.js';
import { DURATION, ROUNDS } from './config.js';
import { Haptics } from './haptics.js';
import { MESSAGES, detectLanguage } from './i18n.js';
import { createStore } from './store.js';

export const $ = (id) => document.getElementById(id);
export function el(tag, text, cls) {
  const n = document.createElement(tag);
  if (text !== undefined) n.textContent = text;
  if (cls) n.className = cls;
  return n;
}

export const fmt = (n) => String(n).replace('-', '\u2212');
export const signed = (n) => (n > 0 ? `+${n}` : fmt(n));

function safeStorage() {
  try { return window.localStorage; } catch { return { getItem: () => null, setItem: () => { throw new Error('localStorage unavailable'); } }; }
}

export const store = createStore(safeStorage());
export const sound = new Sound();
export const haptics = new Haptics(navigator);
export const touchScreen = matchMedia('(any-pointer: coarse)');

export const settings = {
  side: 'front', muted: false, vibration: true, seconds: DURATION.default, mode: 'full', quickRound: ROUNDS[0].scene, swatter: 'classic', language: detectLanguage(navigator.languages),
  ...store.settings(),
};
/** The dictionary of the current language. */
export const t = () => MESSAGES[settings.language] ?? MESSAGES.en;
export const roundText = (r) => t().rounds[r.scene];
