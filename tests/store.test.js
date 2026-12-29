import test from 'node:test';
import assert from 'node:assert/strict';
import { createStore, normalizeNick } from '../js/store.js';

const memory = () => {
  const m = new Map();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) };
};

test('nick jest unikalny bez względu na wielkość liter, liczy się rekord', () => {
  const s = createStore(memory());
  s.saveResult('Żuk', 100, 3);
  assert.equal(s.saveResult(' żuk ', 50, 5).record, false);
  assert.equal(s.ranking().length, 1);
  assert.equal(s.find('ŻUK').best, 100);
  assert.equal(s.find('ŻUK').games, 2);
});

test('wynik ujemny też się zapisuje', () => {
  const s = createStore(memory());
  assert.equal(s.saveResult('Pechowiec', -120, 3).record, true);
  assert.equal(s.find('Pechowiec').best, -120);
});

test('ranking sortuje malejąco i podaje miejsce', () => {
  const s = createStore(memory());
  s.saveResult('a', 10, 1);
  s.saveResult('b', 30, 1);
  assert.equal(s.saveResult('c', 20, 1).rank, 2);
  assert.deepEqual(s.ranking().map((p) => p.nick), ['b', 'c', 'a']);
});

test('dane przeżywają odświeżenie strony', () => {
  const mem = memory();
  createStore(mem).saveResult('Tola', 77, 2);
  assert.equal(createStore(mem).find('tola').best, 77);
  assert.equal(createStore(mem).lastNick(), 'Tola');
});

test('uszkodzony lub zablokowany storage nie wywraca gry', () => {
  const broken = { getItem: () => '{oops', setItem: () => { throw new Error('quota'); } };
  const s = createStore(broken);
  assert.equal(s.saveResult('x', 1, 1).saved, false);
});

test('dziwne nicki są bezpieczne', () => {
  const s = createStore(memory());
  assert.equal(s.find('__proto__'), null);
  s.saveResult('__proto__', 5, 1);
  assert.equal(s.ranking().length, 1);
  assert.equal(normalizeNick('  a   b  '), 'a b');
});
