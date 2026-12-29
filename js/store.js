// Wyniki i ustawienia w localStorage. Nick jest unikalnym kluczem gracza
// (bez rozróżniania wielkości liter), a zapisany wynik to jego rekord.
const KEY = 'klap.v1';
const MAX_PLAYERS = 100;

export function createStore(storage) {
  const read = () => {
    try {
      const d = JSON.parse(storage.getItem(KEY));
      if (d && typeof d === 'object') {
        return { players: d.players ?? {}, settings: d.settings ?? {}, lastNick: d.lastNick ?? '' };
      }
    } catch { /* uszkodzone lub niedostępne dane: zaczynamy od zera */ }
    return { players: {}, settings: {}, lastNick: '' };
  };
  let data = read();
  const write = () => {
    try { storage.setItem(KEY, JSON.stringify(data)); return true; } catch { return false; }
  };
  // Prefiks chroni przed nickami w stylu "__proto__".
  const keyOf = (nick) => `@${normalizeNick(nick).toLocaleLowerCase('pl')}`;
  const ranking = () => Object.values(data.players).sort((a, b) => b.best - a.best || a.at - b.at);

  return {
    find: (nick) => data.players[keyOf(nick)] ?? null,
    lastNick: () => data.lastNick,
    settings: () => data.settings,
    saveSettings(patch) { data.settings = { ...data.settings, ...patch }; return write(); },
    ranking,
    /** Zapisuje wynik gry. Zwraca { record, rank, saved }. */
    saveResult(nick, score, rounds, now = Date.now()) {
      data = read(); // inna karta mogła w międzyczasie coś dopisać
      const clean = normalizeNick(nick);
      const k = keyOf(clean);
      const prev = data.players[k];
      const record = !prev || score > prev.best;
      data.players[k] = {
        nick: prev?.nick ?? clean,
        best: record ? score : prev.best,
        rounds: record ? rounds : prev.rounds,
        at: record ? now : prev.at,
        games: (prev?.games ?? 0) + 1,
      };
      data.lastNick = data.players[k].nick;
      const order = ranking();
      const rank = order.indexOf(data.players[k]) + 1;
      if (order.length > MAX_PLAYERS) {
        const drop = order.filter((p) => p !== data.players[k]).at(-1);
        delete data.players[keyOf(drop.nick)];
      }
      return { record, rank, saved: write() };
    },
  };
}

export const normalizeNick = (nick) => String(nick).normalize('NFC').trim().replace(/\s+/g, ' ').slice(0, 16);
