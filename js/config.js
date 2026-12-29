// Wszystkie "pokrętła" rozgrywki w jednym miejscu.
// Długości podane są w jednostkach projektowych (ekran ok. 1200x800);
// World mnoży je przez skalę dopasowaną do okna.

export const SIZES = {
  S: { r: 17, weight: 0.4 },
  M: { r: 23, weight: 0.38 },
  L: { r: 31, weight: 0.22 },
};

// Punkty za owada zależnie od wielkości. Ujemne = tego nie klepiemy.
export const POINTS = {
  fly: { S: 10, M: 20, L: 30 },
  ladybug: { S: -15, M: -30, L: -45 },
  wasp: { S: -20, M: -40, L: -60 },
  bee: { S: -25, M: -50, L: -75 },
};

export const NAMES = { fly: 'mucha', ladybug: 'biedronka', wasp: 'osa', bee: 'pszczoła' };

export const MAX_MULTIPLIER = 5;
export const COMBO_LENGTH = 3; // tyle multi-klepnięć pod rząd...
export const COMBO_BONUS_SECONDS = 15; // ...daje tyle dodatkowych sekund
export const ROUND_SECONDS = 60;
export const COMBO_TEMPO = 1.12; // po każdym combo owady w tej rundzie przyspieszają
export const STRIKE_COOLDOWN = 0.2;

// gather: 0..1, jak chętnie owady zbierają się przy jedzeniu i przy sobie (więcej = łatwiej o multi)
// startle: promień płoszenia po klapnięciu, nerves: skłonność do ucieczki spod wiszącej klapki
export const ROUNDS = [
  {
    id: 1,
    name: 'Kuchnia',
    scene: 'kitchen',
    color: '#c8321d',
    rules: ['Klep muchy, ile zdążysz.', 'Kilka much jednym klapnięciem to mnożnik punktów.'],
    cast: ['fly'],
    count: { fly: 9 },
    swatter: { w: 158, h: 182, color: '#1f6b8f' },
    walk: 48, air: 230, flyChance: 0.28,
    gather: 0.3, startle: 0, nerves: 0, dark: false,
  },
  {
    id: 2,
    name: 'Pulpit',
    scene: 'desktop',
    color: '#19696b',
    rules: ['Muchy są płochliwe.', 'Klapnięcie obok nich i odlatują. Po chwili wracają.'],
    cast: ['fly', 'fly'],
    count: { fly: 13 },
    swatter: { w: 150, h: 172, color: '#d2451e' },
    walk: 56, air: 260, flyChance: 0.32,
    gather: 0.5, startle: 250, nerves: 0, dark: false,
  },
  {
    id: 3,
    name: 'Łąka',
    scene: 'garden',
    color: '#3d6b26',
    rules: ['Osy, pszczoły i biedronki są pod ochroną.', 'Trafisz którąś: punkty ujemne, nawet jeśli obok padła mucha.'],
    cast: ['wasp', 'bee', 'ladybug'],
    count: { fly: 12, wasp: 2, bee: 1, ladybug: 2 },
    swatter: { w: 144, h: 166, color: '#c8321d' },
    walk: 60, air: 270, flyChance: 0.32,
    gather: 0.6, startle: 240, nerves: 0, dark: false,
  },
  {
    id: 4,
    name: 'Serwerownia',
    scene: 'servers',
    color: '#8a5a00',
    rules: ['Muchy są szybsze i mają refleks.', 'Nie czaj się z klapką nad jednym miejscem, bo uciekną.'],
    cast: ['fly', 'wasp', 'ladybug'],
    count: { fly: 13, wasp: 3, bee: 1, ladybug: 2 },
    swatter: { w: 138, h: 158, color: '#7a2f86' },
    walk: 74, air: 310, flyChance: 0.36,
    gather: 0.6, startle: 250, nerves: 0.5, dark: false,
  },
  {
    id: 5,
    name: 'Noc',
    scene: 'night',
    color: '#3a3277',
    rules: ['Ktoś zgasił światło. Świeci tylko Twoja latarka.', 'W ciemności muchy zdradza błysk oczu.'],
    cast: ['fly', 'bee', 'fly'],
    count: { fly: 14, wasp: 2, bee: 2, ladybug: 2 },
    swatter: { w: 148, h: 168, color: '#d99a12' },
    walk: 64, air: 280, flyChance: 0.3,
    gather: 0.5, startle: 220, nerves: 0.2, dark: true,
  },
];

// Spokojne muchy w tle menu.
export const MENU_ROUND = { ...ROUNDS[0], count: { fly: 9 } };
