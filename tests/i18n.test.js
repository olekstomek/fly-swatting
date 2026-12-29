import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { POINTS, ROUNDS } from '../js/config.js';
import { MESSAGES, detectLanguage, pluralPl } from '../js/i18n.js';

const shape = (v) => (Array.isArray(v) ? `list of ${v.length}` : v && typeof v === 'object'
  ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, shape(v[k])])) : typeof v);

test('both languages have the same keys', () => {
  assert.deepEqual(shape(MESSAGES.pl), shape(MESSAGES.en));
});

test('every round and bug has a name in both languages', () => {
  for (const m of Object.values(MESSAGES)) {
    for (const r of ROUNDS) assert.ok(m.rounds[r.scene].name);
    for (const bug of Object.keys(POINTS)) assert.ok(m.bugs[bug]);
  }
});

test('every key used in the markup is a plain string', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const keys = [...html.matchAll(/data-i18n(?:-label)?="(\w+)"/g)].map((m) => m[1]);
  assert.ok(keys.length > 30);
  for (const m of Object.values(MESSAGES)) for (const k of keys) assert.equal(typeof m[k], 'string', k);
});

test('Polish browsers get Polish, everyone else English', () => {
  assert.equal(detectLanguage(['pl-PL', 'en']), 'pl');
  assert.equal(detectLanguage(['de', 'pl']), 'en');
  assert.equal(detectLanguage(), 'en');
});

test('Polish plurals', () => {
  assert.deepEqual([1, 2, 5, 12, 22, 25].map((n) => pluralPl(n, 'gra', 'gry', 'gier')), ['gra', 'gry', 'gier', 'gier', 'gry', 'gier']);
});
