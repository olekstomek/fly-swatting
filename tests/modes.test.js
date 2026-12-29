import test from 'node:test';
import assert from 'node:assert/strict';
import { DAILY_SECONDS, ROUNDS } from '../js/config.js';
import { MESSAGES } from '../js/i18n.js';
import { CHALLENGES, dailyChallenge, planGame } from '../js/modes.js';
import { World } from '../js/world.js';

const day = (n) => new Date(2026, 11, 29 + n, 12);
const settings = { mode: 'full', seconds: 90, quickRound: 'garden' };

test('the full game has all rounds and a ranking for its length', () => {
  const g = planGame(settings, day(0));
  assert.deepEqual([g.rounds.map((r) => r.id), g.board, g.seconds], [ROUNDS.map((r) => r.id), 'full-90', 90]);
});

test('a quick game is one chosen round with its own ranking', () => {
  const g = planGame({ ...settings, mode: 'quick' }, day(0));
  assert.deepEqual([g.rounds.map((r) => r.scene), g.board, g.seconds], [['garden'], 'garden-90', 90]);
  assert.equal(planGame({ ...settings, mode: 'quick', quickRound: 'gone' }, day(0)).rounds[0], ROUNDS[0]);
});

test('the queen needs more strikes in longer rounds', () => {
  const hits = (seconds) => planGame({ ...settings, seconds }, day(0)).rounds.at(-1).queenHits;
  assert.ok(hits(30) < hits(60) && hits(60) < hits(120));
  assert.equal(planGame({ mode: 'quick', seconds: 60, quickRound: 'dump' }, day(0)).rounds[0].queenHits, hits(60));
});

test('the daily challenge ignores the chosen length and has a ranking for the day', () => {
  const g = planGame({ ...settings, mode: 'daily' }, day(0));
  assert.deepEqual([g.rounds.length, g.board, g.seconds], [1, 'daily-2026-12-29', DAILY_SECONDS]);
});

test('the challenge is the same all day and changes at local midnight', () => {
  const at = (h, m) => dailyChallenge(new Date(2026, 11, 29, h, m));
  assert.deepEqual(at(0, 0), at(23, 59));
  assert.notEqual(at(23, 59).id, dailyChallenge(new Date(2026, 11, 30, 0, 0)).id);
});

test('challenges and scenes do not repeat for a month', () => {
  const seen = new Set();
  for (let n = 0; n < 32; n++) {
    const { id, round } = dailyChallenge(day(n));
    seen.add(`${id} ${round.scene}`);
    assert.ok(!round.boss);
    if (id === 'blackout') assert.notEqual(round.scene, 'night', 'it is already dark there');
  }
  assert.equal(seen.size, 32);
});

test('every challenge has texts and changes the round it is played in', () => {
  const bounds = { w: 1440, h: 810, top: 76 };
  for (const [id, change] of Object.entries(CHALLENGES)) {
    for (const m of Object.values(MESSAGES)) assert.ok(m.challenges[id].name && m.challenges[id].rule, id);
    for (const r of ROUNDS) {
      if (id === 'blackout' && r.dark) continue;
      const round = { ...r, ...change(r) };
      assert.notDeepEqual(round, r);
      const w = new World(round, bounds);
      for (let t = 0; t < 10; t += 1 / 30) w.update(1 / 30);
      assert.ok(w.bugs.length >= r.count.fly, `${id} ${r.scene}`);
      if (round.flySize) assert.ok(w.bugs.every((b) => b.type !== 'fly' || b.size === round.flySize));
    }
  }
});

test('the picture before a round shows only bugs that can come', () => {
  for (const [id, change] of [['none', () => ({})], ...Object.entries(CHALLENGES)]) {
    for (const r of ROUNDS) {
      const { cast, count, specials } = { ...r, ...change(r) };
      for (const type of cast) assert.ok(type in count || specials.includes(type), `${id} ${r.scene}: ${type}`);
    }
  }
});

test('the rule of every special bug is shown in the round that introduces it', () => {
  const introduced = ROUNDS.map((r) => r.introduces).filter(Boolean);
  for (const r of ROUNDS) if (r.introduces) assert.ok(r.specials.includes(r.introduces), r.scene);
  for (const m of Object.values(MESSAGES)) assert.deepEqual(Object.keys(m.specialRules).sort(), [...introduced].sort());
});
