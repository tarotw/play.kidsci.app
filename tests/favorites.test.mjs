import test from 'node:test';
import assert from 'node:assert/strict';
import { loadFavorites, saveFavorites, toggleFavorite, isFavorite, removeFavorite, FAVORITES_KEY } from '../favorites.js';

function memory(initial) {
  const data = new Map(initial === undefined ? [] : [[FAVORITES_KEY, initial]]);
  return { getItem: (k) => (data.has(k) ? data.get(k) : null), setItem: (k, v) => data.set(k, String(v)), data };
}

test('missing, blocked or damaged favorites never stop the site', () => {
  for (const value of [undefined, 'null', '{bad', '12', '"217"', JSON.stringify({ a: 1 })]) assert.deepEqual(loadFavorites(memory(value)), []);
  assert.deepEqual(loadFavorites({ getItem() { throw new Error('blocked'); } }), []);
  assert.equal(saveFavorites(['1'], { setItem() { throw new Error('full'); } }), false);
});

test('only real episode codes are kept, without duplicates', () => {
  const s = memory(JSON.stringify(['217', '217', null, 12, '', 'c65', 'x'.repeat(40)]));
  assert.deepEqual(loadFavorites(s), ['217', 'c65']);
});

test('toggling adds the newest first and removes again', () => {
  const s = memory();
  assert.equal(toggleFavorite('127', s).on, true);
  assert.equal(toggleFavorite('hd8', s).on, true);
  assert.deepEqual(loadFavorites(s), ['hd8', '127']);
  assert.equal(isFavorite('127', s), true);
  const off = toggleFavorite('127', s);
  assert.equal(off.on, false);
  assert.equal(off.saved, true);
  assert.deepEqual(loadFavorites(s), ['hd8']);
  removeFavorite('hd8', s);
  removeFavorite('hd8', s);
  assert.deepEqual(loadFavorites(s), []);
});

test('a blocked storage still reports the change so the button can say it was not saved', () => {
  const r = toggleFavorite('59', { getItem: () => null, setItem() { throw new Error('blocked'); } });
  assert.deepEqual([r.on, r.saved], [true, false]);
});
