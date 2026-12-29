// Results and settings in localStorage. The nick is the player's unique key
// (case-insensitive); each player keeps one best result per round length.
const KEY = 'klap.v2';
// Scores from before the shrinking combo bonus cannot be beaten under the current rules, so v2 starts
// a new ranking. The old data is only read here and stays in the browser untouched.
const OLD_KEY = 'klap.v1';
const MAX_PLAYERS = 100;

const empty = () => ({ players: {}, settings: {}, lastNick: '', unfinished: {} });

/** Players and settings from the old ranking, without its scores. */
function fromOld(d) {
  const players = Object.entries(d.players ?? {})
    .map(([k, p]) => [k, { nick: p.nick, games: p.games, last: p.last ?? p.at, bests: {} }]);
  return { ...empty(), players: Object.fromEntries(players), settings: d.settings ?? {}, lastNick: d.lastNick ?? '' };
}

/** Saved data with any missing or damaged parts left out, so that they cannot stop the game from starting. */
function intact(d) {
  const players = Object.entries(d.players ?? {}).filter(([, p]) => p?.bests);
  return { players: Object.fromEntries(players), settings: d.settings ?? {}, lastNick: d.lastNick ?? '', unfinished: d.unfinished ?? {} };
}

export function createStore(storage) {
  const read = () => {
    try {
      const d = JSON.parse(storage.getItem(KEY));
      if (d && typeof d === 'object') return intact(d);
      const old = JSON.parse(storage.getItem(OLD_KEY));
      if (old && typeof old === 'object') return fromOld(old);
    } catch { /* corrupted or unavailable data: start from scratch */ }
    return empty();
  };
  let data = read();
  let blocked = false; // the last write failed, so only the copy in memory is up to date
  const write = () => {
    try { storage.setItem(KEY, JSON.stringify(data)); blocked = false; } catch { blocked = true; }
    return !blocked;
  };
  /** Call before every change: another tab may have written in the meantime. */
  const refresh = () => { if (!blocked) data = read(); };
  // The prefix guards against nicks like "__proto__".
  const keyOf = (nick) => `@${normalizeNick(nick).toLocaleLowerCase('pl')}`;

  /** Longer rounds earn more points, so every round length has its own ranking. */
  const ranking = (seconds) => Object.values(data.players)
    .filter((p) => p.bests[seconds])
    .map((p) => ({ nick: p.nick, ...p.bests[seconds] }))
    .sort((a, b) => b.score - a.score || a.at - b.at);

  const store = {
    find: (nick) => data.players[keyOf(nick)] ?? null,
    lastNick: () => data.lastNick,
    settings: () => data.settings,
    saveSettings(patch) {
      refresh();
      data.settings = { ...data.settings, ...patch };
      return write();
    },
    ranking,
    /** Saves a game result. Returns { record, rank, saved }. */
    saveResult(nick, score, rounds, seconds, now = Date.now()) {
      refresh();
      const key = keyOf(nick);
      const player = data.players[key] ??= { nick: normalizeNick(nick), games: 0, bests: {} };
      const prev = player.bests[seconds];
      const record = !prev || score > prev.score;
      if (record) player.bests[seconds] = { score, rounds, at: now };
      player.games++;
      player.last = now;
      data.lastNick = player.nick;

      const everyone = Object.entries(data.players);
      if (everyone.length > MAX_PLAYERS) {
        const [idle] = everyone.filter(([k]) => k !== key).sort(([, a], [, b]) => a.last - b.last)[0];
        delete data.players[idle];
      }
      const rank = ranking(seconds).findIndex((p) => p.nick === player.nick) + 1;
      return { record, rank, saved: write() };
    },
    /**
     * Keeps the state of a game that the player may not come back to. The next createStore()
     * turns it into a result, unless dropUnfinished() is called first.
     */
    saveUnfinished(id, { nick, score, rounds, seconds }, now = Date.now()) {
      refresh();
      data.unfinished[id] = { nick, score, rounds, seconds, at: now };
      return write();
    },
    dropUnfinished(id) {
      refresh();
      if (!(id in data.unfinished)) return;
      delete data.unfinished[id];
      write();
    },
  };

  for (const [id, r] of Object.entries(data.unfinished)) {
    store.dropUnfinished(id);
    store.saveResult(r.nick, r.score, r.rounds, r.seconds, r.at);
  }
  return store;
}

export const normalizeNick = (nick) => String(nick).normalize('NFC').trim().replace(/\s+/g, ' ').slice(0, 16);
