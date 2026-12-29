import test from 'node:test';
import assert from 'node:assert/strict';
import { createStore, normalizeNick } from '../js/store.js';

const memory = (initial) => {
  const m = new Map(initial);
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) };
};

test('a nick is unique regardless of case and keeps its best score', () => {
  const s = createStore(memory());
  s.saveResult('Żuk', 100, 3, 60);
  assert.equal(s.saveResult(' żuk ', 50, 5, 60).record, false);
  assert.equal(s.ranking(60).length, 1);
  assert.equal(s.find('ŻUK').bests[60].score, 100);
  assert.equal(s.find('ŻUK').games, 2);
});

test('negative scores are saved too', () => {
  const s = createStore(memory());
  assert.equal(s.saveResult('Unlucky', -120, 3, 60).record, true);
  assert.equal(s.find('Unlucky').bests[60].score, -120);
});

test('the ranking is sorted and reports the rank', () => {
  const s = createStore(memory());
  s.saveResult('a', 10, 1, 60);
  s.saveResult('b', 30, 1, 60);
  assert.equal(s.saveResult('c', 20, 1, 60).rank, 2);
  assert.deepEqual(s.ranking(60).map((p) => p.nick), ['b', 'c', 'a']);
});

test('every round length has its own ranking', () => {
  const s = createStore(memory());
  s.saveResult('a', 10, 5, 30);
  assert.equal(s.saveResult('a', 5, 5, 120).record, true);
  assert.deepEqual(s.ranking(30).map((p) => p.score), [10]);
  assert.deepEqual(s.ranking(120).map((p) => p.score), [5]);
  assert.deepEqual(s.ranking(60), []);
});

test('the old ranking is left alone: players and settings move to the new one, scores do not', () => {
  const players = {
    '@ola': { nick: 'Ola', best: 420, rounds: 5, at: 1, games: 3 }, // the very first format
    '@jan': { nick: 'Jan', games: 7, last: 2, bests: { 60: { score: 90000, rounds: 5, at: 2 } } },
  };
  const old = JSON.stringify({ players, settings: { side: 'inside' }, lastNick: 'Jan', unfinished: { g1: { nick: 'Jan', score: 80000, rounds: 1, seconds: 60, at: 3 } } });
  const mem = memory([['klap.v1', old]]);
  const s = createStore(mem);
  assert.deepEqual(s.ranking(60), []);
  assert.equal(s.settings().side, 'inside');
  assert.equal(s.lastNick(), 'Jan');
  assert.equal(s.saveResult('jan', 100, 5, 60).record, true);
  assert.equal(s.find('Jan').games, 8);
  assert.equal(s.find('Ola').games, 3);
  assert.equal(createStore(mem).find('Jan').bests[60].score, 100);
  assert.equal(mem.getItem('klap.v1'), old);
});

test('data survives a page reload', () => {
  const mem = memory();
  const s = createStore(mem);
  s.saveSettings({ language: 'pl' });
  s.saveResult('Tola', 77, 2, 60);
  assert.equal(createStore(mem).find('tola').bests[60].score, 77);
  assert.equal(createStore(mem).lastNick(), 'Tola');
  assert.equal(createStore(mem).settings().language, 'pl');
});

test('corrupted or blocked storage does not break the game', () => {
  const broken = { getItem: () => '{oops', setItem: () => { throw new Error('quota'); } };
  assert.equal(createStore(broken).saveResult('x', 1, 1, 60).saved, false);
});

test('odd nicks are safe', () => {
  const s = createStore(memory());
  assert.equal(s.find('__proto__'), null);
  s.saveResult('__proto__', 5, 1, 60);
  assert.equal(s.ranking(60).length, 1);
  assert.equal(normalizeNick('  a   b  '), 'a b');
});

test('the player list is capped by dropping the one idle the longest', () => {
  const s = createStore(memory());
  for (let i = 0; i <= 100; i++) s.saveResult(`p${i}`, i, 1, 60, i);
  assert.equal(s.ranking(60).length, 100);
  assert.equal(s.find('p0'), null);
});

test('changing a setting keeps the results saved by another tab', () => {
  const mem = memory();
  const [a, b] = [createStore(mem), createStore(mem)];
  a.saveResult('Ann', 900, 5, 60);
  b.saveSettings({ language: 'pl' });
  assert.equal(createStore(mem).find('Ann').bests[60].score, 900);
  assert.equal(createStore(mem).settings().language, 'pl');
});

test('saving a result keeps the settings changed in another tab', () => {
  const mem = memory();
  const [a, b] = [createStore(mem), createStore(mem)];
  b.saveSettings({ muted: true });
  a.saveResult('Ann', 900, 5, 60);
  assert.equal(createStore(mem).settings().muted, true);
});

test('blocked storage still keeps the ranking until the page is closed', () => {
  const s = createStore({ getItem: () => null, setItem: () => { throw new Error('blocked'); } });
  s.saveResult('Ann', 900, 5, 60);
  assert.equal(s.saveSettings({ seconds: 60 }), false);
  s.saveResult('Bob', 100, 5, 60);
  assert.deepEqual(s.ranking(60).map((p) => p.nick), ['Ann', 'Bob']);
});

test('an abandoned game becomes a result on the next visit, once', () => {
  const mem = memory();
  const s = createStore(mem);
  s.saveUnfinished('g1', { nick: 'Ann', score: 300, rounds: 1, board: '60' });
  s.saveUnfinished('g1', { nick: 'Ann', score: 500, rounds: 2, board: '60' });
  assert.equal(s.find('Ann'), null);
  for (let visit = 0; visit < 2; visit++) {
    const next = createStore(mem);
    assert.equal(next.find('Ann').bests[60].score, 500);
    assert.equal(next.find('Ann').games, 1);
  }
});

test('a game that was resumed and finished counts once, with its final score', () => {
  const mem = memory();
  const s = createStore(mem);
  s.saveUnfinished('g1', { nick: 'Ann', score: 500, rounds: 2, board: '60' });
  s.dropUnfinished('g1');
  assert.equal(s.saveResult('Ann', 200, 5, 60).record, true);
  const next = createStore(mem);
  assert.equal(next.find('Ann').games, 1);
  assert.equal(next.find('Ann').bests[60].score, 200);
});

test('a game going on in another tab counts once, with its final score', () => {
  const mem = memory();
  const playing = createStore(mem);
  playing.saveUnfinished('g1', { nick: 'Ann', score: 900, rounds: 2, board: 'full-60' }); // its tab was hidden
  const other = createStore(mem);
  assert.deepEqual([other.find('Ann').games, other.ranking('full-60')[0].score, other.lastNick()], [1, 900, 'Ann']);
  other.saveSettings({ muted: true });

  playing.dropUnfinished('g1');
  assert.equal(playing.saveResult('Ann', 700, 6, 'full-60').record, true);
  for (const s of [playing, createStore(mem)]) {
    assert.equal(s.find('Ann').games, 1);
    assert.equal(s.find('Ann').bests['full-60'].score, 700);
  }
});

test('a result under an unfinished one is not a record, but it stays when that game ends lower', () => {
  const mem = memory();
  const playing = createStore(mem);
  playing.saveUnfinished('g1', { nick: 'Ann', score: 900, rounds: 2, board: 'full-60' });
  const other = createStore(mem);
  assert.equal(other.saveResult('Ann', 500, 6, 'full-60').record, false);
  playing.dropUnfinished('g1');
  playing.saveResult('Ann', 100, 6, 'full-60');
  assert.equal(playing.find('Ann').games, 2);
  assert.equal(playing.find('Ann').bests['full-60'].score, 500);
});

test('an unfinished game becomes a result for good after a week', () => {
  const mem = memory();
  const day = 86400000;
  const s = createStore(mem);
  s.saveUnfinished('new', { nick: 'Ann', score: 300, rounds: 1, board: 'full-60' }, Date.now() - 6 * day);
  s.saveUnfinished('old', { nick: 'Ann', score: 500, rounds: 2, board: 'full-60' }, Date.now() - 8 * day);
  const next = createStore(mem);
  assert.deepEqual(Object.keys(JSON.parse(mem.getItem('klap.v2')).unfinished), ['new']);
  assert.equal(next.find('Ann').games, 2);
  assert.equal(next.find('Ann').bests['full-60'].score, 500);
});

test('damaged unfinished games do not stop the game from starting', () => {
  const g1 = { nick: 'Ann', score: 500, rounds: 2, board: 'full-60', at: 1 };
  const s = createStore(memory([['klap.v2', JSON.stringify({ unfinished: { a: null, b: 7, c: { nick: 'Bob' }, g1 } })]]));
  assert.deepEqual(s.ranking('full-60').map((p) => p.nick), ['Ann']);
});

test('damaged parts of the saved data are left out and the rest is kept', () => {
  const ann = { nick: 'Ann', games: 1, last: 1, bests: { 60: { score: 50, rounds: 5, at: 1 } } };
  const open = (data) => createStore(memory([['klap.v2', JSON.stringify(data)]]));

  const s = open({ players: { '@bob': null, '@ann': ann }, settings: null, lastNick: null, unfinished: null });
  assert.deepEqual(s.ranking(60).map((p) => p.nick), ['Ann']);
  assert.deepEqual([s.settings(), s.lastNick()], [{}, '']);

  const none = open({ players: null, settings: { side: 'inside' } });
  assert.deepEqual(none.ranking(60), []);
  assert.deepEqual(none.settings(), { side: 'inside' });
  assert.equal(none.saveResult('Ann', 10, 5, 60).record, true);
});

test('an abandoned game saved before the rankings got names still counts', () => {
  const g1 = { nick: 'Ann', score: 500, rounds: 2, seconds: 60, at: 1 };
  const s = createStore(memory([['klap.v2', JSON.stringify({ unfinished: { g1 } })]]));
  assert.equal(s.find('Ann').bests[60].score, 500);
});

test('a daily challenge finished weeks later still has its ranking', () => {
  const s = createStore(memory());
  const at = (d) => Date.UTC(2026, 11, d, 12);
  s.saveResult('Ann', 900, 1, 'daily-2026-12-01', at(1));
  assert.deepEqual(s.saveResult('Ann', 10, 1, 'daily-2026-12-01', at(20)), { record: false, rank: 1, saved: true });
  assert.equal(s.find('Ann').bests['daily-2026-12-01'].score, 900);
});

test('results of old daily challenges are dropped, everything else stays', () => {
  const s = createStore(memory());
  const at = (d) => Date.UTC(2026, 11, d, 12);
  s.saveResult('Ann', 10, 1, 'daily-2026-12-01', at(1));
  s.saveResult('Ann', 20, 1, 'garden-60', at(1));
  s.saveResult('Ann', 30, 1, 'daily-2026-12-20', at(20));
  s.saveResult('Bob', 40, 1, 'daily-2026-12-29', at(29));
  assert.deepEqual(Object.keys(s.find('Ann').bests).sort(), ['daily-2026-12-20', 'garden-60']);
  assert.deepEqual(s.ranking('daily-2026-12-29').map((p) => p.nick), ['Bob']);
});

test('progress towards achievements survives a reload, adds up between tabs and ignores damaged fields', () => {
  const storage = memory();
  const a = createStore(storage);
  const b = createStore(storage);
  a.addProgress({ flies: 3, strike: 3, days: ['2026-01-01'] });
  b.addProgress({ flies: 2, strike: 2, days: ['2026-01-02'] });
  assert.deepEqual(createStore(storage).progress(), { flies: 5, strike: 3, days: ['2026-01-01', '2026-01-02'] });
  const damaged = memory([['klap.v2', JSON.stringify({ progress: { flies: 'x', days: 7, gold: 1 } })]]);
  assert.deepEqual(createStore(damaged).progress(), { gold: 1 });
});
