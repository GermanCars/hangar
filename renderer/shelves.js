'use strict';

// Groups the library into the rows shown under the showroom.
// genresById: game id -> Steam genres; a Steam game with no entry is still loading.
function buildShelves(games, genresById, { favoritesOnly = false, query = '' } = {}) {
  const byRecent = (a, b) => b.lastPlayed - a.lastPlayed || a.name.localeCompare(b.name);
  const q = query.trim().toLowerCase();
  if (q) return [{ key: 'results', title: 'Results', kind: 'cover', games: games.filter((g) => g.name.toLowerCase().includes(q)).sort(byRecent) }];
  if (favoritesOnly) return [{ key: 'favorites', title: 'Favourites', kind: 'cover', games: games.filter((g) => g.favorite).sort(byRecent) }];

  const rows = [];
  const recent = games.filter((g) => g.lastPlayed).sort(byRecent).slice(0, 8);
  if (recent.length) rows.push({ key: 'recent', title: 'Jump back in', kind: 'wide', games: recent });

  const byGenre = new Map();
  for (const g of games) for (const genre of genresById.get(g.id) || []) byGenre.set(genre, [...(byGenre.get(genre) || []), g]);
  const minutes = (list) => list.reduce((sum, g) => sum + g.playtimeMin, 0);
  const genreRows = [...byGenre]
    .filter(([, list]) => list.length >= 2)
    .sort(([a, x], [b, y]) => minutes(y) - minutes(x) || a.localeCompare(b))
    .slice(0, 6);
  for (const [genre, list] of genreRows) rows.push({ key: `genre:${genre}`, title: genre, kind: 'cover', games: list.sort(byRecent) });

  const shown = new Set(genreRows.flatMap(([, list]) => list.map((g) => g.id)));
  const other = games.filter((g) => !shown.has(g.id) && (g.source !== 'steam' || genresById.has(g.id))).sort(byRecent);
  if (other.length) rows.push({ key: 'other', title: 'Other games', kind: 'cover', games: other });

  const favs = games.filter((g) => g.favorite).sort(byRecent);
  if (favs.length) rows.push({ key: 'favorites', title: 'Favourites', kind: 'cover', games: favs });
  rows.push({ key: 'all', title: 'All games', kind: 'cover', games: [...games].sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })) });
  return rows;
}

if (typeof module !== 'undefined') module.exports = { buildShelves };
else globalThis.buildShelves = buildShelves;
