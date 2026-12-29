// Results and settings in localStorage. The nick is the player's unique key
// (case-insensitive); each player keeps one best result per board. A board is a separate ranking,
// such as one round length of the full game or one daily challenge (see modes.js).
import { addProgress, intactProgress } from './achievements.js';

const KEY = 'klap.v2';
// Scores from before the shrinking combo bonus cannot be beaten under the current rules, so v2 starts
// a new ranking. The old data is only read here and stays in the browser untouched.
const OLD_KEY = 'klap.v1';
const MAX_PLAYERS = 100;
const DAY = 86400000; // ms
const DAILY_KEPT = 14; // days after which the results of a daily challenge are dropped
const RESUMABLE = 7; // days in which the page of an unfinished game may still come back and finish it

const empty = () => ({ players: {}, settings: {}, lastNick: '', unfinished: {}, progress: {} });

/** Players and settings from the old ranking, without its scores. */
function fromOld(d) {
  const players = Object.entries(d.players ?? {})
    .map(([k, p]) => [k, { nick: p.nick, games: p.games, last: p.last ?? p.at, bests: {} }]);
  return { ...empty(), players: Object.fromEntries(players), settings: d.settings ?? {}, lastNick: d.lastNick ?? '' };
}

/** Saved data with any missing or damaged parts left out, so that they cannot stop the game from starting. */
function intact(d) {
  const players = Object.entries(d.players ?? {}).filter(([, p]) => p?.bests);
  const unfinished = Object.entries(d.unfinished ?? {}).filter(([, r]) => r?.nick && Number.isFinite(r.score));
  return {
    players: Object.fromEntries(players), settings: d.settings ?? {}, lastNick: d.lastNick ?? '',
    unfinished: Object.fromEntries(unfinished), progress: intactProgress(d.progress),
  };
}

// The prefix guards against nicks like "__proto__".
const keyOf = (nick) => `@${normalizeNick(nick).toLocaleLowerCase('pl')}`;

/** An unfinished game as a result. Games saved before the rankings got names have only the round length. */
const resultOf = (r) => ({ ...r, board: r.board ?? r.seconds });

/** Adds a result to `players` and returns the player. */
function addResult(players, { nick, score, rounds, board, at }) {
  const player = players[keyOf(nick)] ??= { nick: normalizeNick(nick), games: 0, bests: {} };
  const best = player.bests[board];
  if (!best || score > best.score) player.bests[board] = { score, rounds, at };
  player.games++;
  player.last = at;
  return player;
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

  const own = new Set(); // unfinished games of this very page: they count only for others
  /**
   * Players with the unfinished games of other pages counted in. Those games are not turned into results yet,
   * because such a page may be just another tab, which will finish its game with a different score.
   */
  const players = () => {
    const all = structuredClone(data.players);
    for (const [id, r] of Object.entries(data.unfinished)) if (!own.has(id)) addResult(all, resultOf(r));
    return all;
  };

  const ranking = (board) => Object.values(players())
    .filter((p) => p.bests[board])
    .map((p) => ({ nick: p.nick, ...p.bests[board] }))
    .sort((a, b) => b.score - a.score || a.at - b.at);

  const store = {
    find: (nick) => players()[keyOf(nick)] ?? null,
    lastNick: () => data.lastNick,
    settings: () => data.settings,
    saveSettings(patch) {
      refresh();
      data.settings = { ...data.settings, ...patch };
      return write();
    },
    /** Progress towards achievements. It belongs to the browser, not to a nick. */
    progress: () => data.progress,
    addProgress(more) {
      refresh();
      data.progress = addProgress(data.progress, more);
      return write();
    },
    ranking,
    /** Saves a game result. Returns { record, rank, saved }. */
    saveResult(nick, score, rounds, board, now = Date.now()) {
      refresh();
      const key = keyOf(nick);
      const prev = store.find(nick)?.bests[board];
      const record = !prev || score > prev.score;
      const player = addResult(data.players, { nick, score, rounds, board, at: now });
      data.lastNick = player.nick;

      const everyone = Object.entries(data.players);
      if (everyone.length > MAX_PLAYERS) {
        const [idle] = everyone.filter(([k]) => k !== key).sort(([, a], [, b]) => a.last - b.last)[0];
        delete data.players[idle];
      }
      const oldest = `daily-${new Date(now - DAILY_KEPT * DAY).toISOString().slice(0, 10)}`;
      for (const { bests } of Object.values(data.players)) {
        // The board of this very game stays: a game paused for weeks still shows its ranking when it ends.
        for (const k of Object.keys(bests)) if (k !== board && k.startsWith('daily-') && k < oldest) delete bests[k];
      }
      const rank = ranking(board).findIndex((p) => p.nick === player.nick) + 1;
      return { record, rank, saved: write() };
    },
    /**
     * Keeps the state of a game that the player may not come back to. From the next createStore() on it counts
     * as a result, until dropUnfinished() is called.
     */
    saveUnfinished(id, { nick, score, rounds, board }, now = Date.now()) {
      refresh();
      own.add(id);
      data.unfinished[id] = { nick, score, rounds, board, at: now };
      data.lastNick = nick;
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
    if (Date.now() - r.at < RESUMABLE * DAY) continue;
    store.dropUnfinished(id);
    const { nick, score, rounds, board, at } = resultOf(r);
    store.saveResult(nick, score, rounds, board, at);
  }
  return store;
}

export const normalizeNick = (nick) => String(nick).normalize('NFC').trim().replace(/\s+/g, ' ').slice(0, 16);
