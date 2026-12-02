const test = require('node:test');
const assert = require('node:assert/strict');
const { buildShelves } = require('../renderer/shelves.js');

const g = (id, o = {}) => ({ id, name: id, source: 'steam', lastPlayed: 0, playtimeMin: 0, favorite: false, ...o });
const ids = (row) => row.games.map((x) => x.id);
const row = (rows, key) => rows.find((r) => r.key === key);

test('jump back in lists played games newest first, max 8, wide', () => {
  const games = Array.from({ length: 10 }, (_, i) => g(`g${i}`, { lastPlayed: i + 1 }));
  games.push(g('never'));
  const r = row(buildShelves(games, new Map()), 'recent');
  assert.equal(r.title, 'Jump back in');
  assert.equal(r.kind, 'wide');
  assert.deepEqual(ids(r), ['g9', 'g8', 'g7', 'g6', 'g5', 'g4', 'g3', 'g2']);
});

test('no jump back in row when nothing has been played', () => {
  assert.equal(row(buildShelves([g('a'), g('b')], new Map()), 'recent'), undefined);
});

test('genre rows need 2+ games and are ordered by total playtime', () => {
  const games = [g('a', { playtimeMin: 10 }), g('b', { playtimeMin: 10 }), g('c', { playtimeMin: 500 }), g('d', { playtimeMin: 1 })];
  const genres = new Map([
    ['a', ['Racing']],
    ['b', ['Racing', 'Simulation']],
    ['c', ['Simulation']],
    ['d', ['Puzzle']],
  ]);
  const rows = buildShelves(games, genres).filter((r) => r.key.startsWith('genre:'));
  assert.deepEqual(rows.map((r) => r.title), ['Simulation', 'Racing']);
  assert.deepEqual(rows.map((r) => r.kind), ['cover', 'cover']);
  assert.deepEqual(ids(rows[0]).sort(), ['b', 'c']);
});

test('single-game genres fold into Other games, alongside non-Steam games', () => {
  const games = [g('a'), g('b'), g('solo'), g('fortnite', { source: 'epic' }), g('mc', { source: 'minecraft' })];
  const genres = new Map([
    ['a', ['Racing']],
    ['b', ['Racing']],
    ['solo', ['Puzzle']],
  ]);
  const other = row(buildShelves(games, genres), 'other');
  assert.equal(other.title, 'Other games');
  assert.deepEqual(ids(other).sort(), ['fortnite', 'mc', 'solo']);
});

test('steam games without details are left out of Other games', () => {
  const other = row(buildShelves([g('pending'), g('epic', { source: 'epic' })], new Map()), 'other');
  assert.deepEqual(ids(other), ['epic']);
});

test('a steam game whose details have no genres goes to Other games', () => {
  const other = row(buildShelves([g('bare')], new Map([['bare', []]])), 'other');
  assert.deepEqual(ids(other), ['bare']);
});

test('favourites row only when there are favourites', () => {
  assert.equal(row(buildShelves([g('a')], new Map()), 'favorites'), undefined);
  const fav = row(buildShelves([g('a', { favorite: true }), g('b')], new Map()), 'favorites');
  assert.equal(fav.title, 'Favourites');
  assert.deepEqual(ids(fav), ['a']);
});

test('all games is A–Z and comes last', () => {
  const rows = buildShelves([g('beta'), g('Alpha'), g('gamma')], new Map());
  const all = rows.at(-1);
  assert.equal(all.key, 'all');
  assert.equal(all.title, 'All games');
  assert.deepEqual(ids(all), ['Alpha', 'beta', 'gamma']);
});

test('query gives one Results row of matches', () => {
  const rows = buildShelves([g('BeamNG.drive', { lastPlayed: 5 }), g('Assetto Corsa'), g('Beam Rider')], new Map(), { query: ' beam ' });
  assert.equal(rows.length, 1);
  assert.equal(rows[0].title, 'Results');
  assert.deepEqual(ids(rows[0]), ['BeamNG.drive', 'Beam Rider']);
});

test('query with no matches gives one empty Results row', () => {
  const rows = buildShelves([g('a')], new Map(), { query: 'zzz' });
  assert.equal(rows.length, 1);
  assert.deepEqual(rows[0].games, []);
});

test('favoritesOnly gives one Favourites row', () => {
  const rows = buildShelves([g('a', { favorite: true, lastPlayed: 1 }), g('b', { favorite: true, lastPlayed: 9 }), g('c')], new Map(), { favoritesOnly: true });
  assert.equal(rows.length, 1);
  assert.equal(rows[0].title, 'Favourites');
  assert.deepEqual(ids(rows[0]), ['b', 'a']);
});
