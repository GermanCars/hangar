const fs = require('fs/promises');
const path = require('path');

const EPIC_DATA = path.join(process.env.ProgramData || 'C:\\ProgramData', 'Epic', 'EpicGamesLauncher', 'Data');

// The Epic launcher caches its store catalog (titles, descriptions, artwork) as base64 JSON.
async function readCatalog() {
  const map = new Map();
  try {
    const raw = await fs.readFile(path.join(EPIC_DATA, 'Catalog', 'catcache.bin'), 'utf8');
    const items = JSON.parse(Buffer.from(raw.trim(), 'base64').toString('utf8'));
    for (const it of items) map.set(`${it.namespace}:${it.id}`, it);
  } catch {}
  return map;
}

async function scanEpic() {
  const dir = path.join(EPIC_DATA, 'Manifests');
  let files;
  try {
    files = (await fs.readdir(dir)).filter((f) => f.endsWith('.item'));
  } catch {
    return [];
  }
  const catalog = await readCatalog();
  const games = [];
  for (const f of files) {
    let m;
    try {
      m = JSON.parse(await fs.readFile(path.join(dir, f), 'utf8'));
    } catch {
      continue;
    }
    if (m.bIsIncompleteInstall) continue;
    if (Array.isArray(m.AppCategories) && !m.AppCategories.includes('games')) continue; // engines, tools
    if (m.MainGameAppName && m.MainGameAppName !== m.AppName) continue; // DLC
    const c = catalog.get(`${m.CatalogNamespace}:${m.CatalogItemId}`) || {};
    const img = (type) => (c.keyImages || []).find((k) => k.type === type)?.url || null;
    const appRef = encodeURIComponent(`${m.CatalogNamespace}:${m.CatalogItemId}:${m.AppName}`);
    games.push({
      id: `epic:${m.AppName}`,
      source: 'epic',
      sourceLabel: 'Epic Games',
      name: m.DisplayName,
      installDir: m.InstallLocation,
      sizeOnDisk: Number(m.InstallSize) || 0,
      playtimeMin: 0,
      lastPlayed: 0,
      description: c.description || '',
      developer: c.developer || '',
      launchUri: `com.epicgames.launcher://apps/${appRef}?action=launch&silent=true`,
      storeUrl: `https://store.epicgames.com/browse?q=${encodeURIComponent(m.DisplayName)}`,
      art: {
        hero: [img('DieselGameBox'), img('Featured')],
        logo: [img('DieselGameBoxLogo')],
        cover: [img('DieselGameBoxTall'), img('OfferImageTall')],
        header: [img('DieselGameBox')],
        icon: [img('AndroidIcon'), img('Thumbnail'), img('DieselGameBoxTall')],
        media: [img('DieselGameBox'), img('Featured')].filter(Boolean),
      },
    });
  }
  return games;
}

module.exports = { scanEpic };
