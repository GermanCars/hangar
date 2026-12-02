const fs = require('fs/promises');
const fssync = require('fs');
const path = require('path');
const { execFile } = require('child_process');
const { pathToFileURL } = require('url');
const { parseVdf, get } = require('./vdf');

// Installed "apps" that are not games: redistributables and runtimes.
const SKIP_NAME = /redistributable|steam linux runtime|^proton |steamworks common/i;
const CDN = (id) => `https://cdn.cloudflare.steamstatic.com/steam/apps/${id}`;

function regQuery(key, value) {
  return new Promise((resolve) => {
    execFile('reg', ['query', key, '/v', value], { windowsHide: true }, (err, out) => {
      if (err) return resolve(null);
      const m = out.match(new RegExp(`${value}\\s+REG_\\w+\\s+(.+)`));
      resolve(m ? m[1].trim() : null);
    });
  });
}

async function findSteamPath() {
  const fromReg =
    (await regQuery('HKCU\\Software\\Valve\\Steam', 'SteamPath')) ||
    (await regQuery('HKLM\\SOFTWARE\\WOW6432Node\\Valve\\Steam', 'InstallPath'));
  const candidates = [fromReg, 'C:\\Program Files (x86)\\Steam'].filter(Boolean).map((p) => path.normalize(p));
  return candidates.find((c) => fssync.existsSync(path.join(c, 'steamapps'))) || null;
}

async function readVdf(file) {
  try {
    return parseVdf(await fs.readFile(file, 'utf8'));
  } catch {
    return null;
  }
}

async function libraryPaths(steamPath) {
  const v = await readVdf(path.join(steamPath, 'steamapps', 'libraryfolders.vdf'));
  const folders = get(v, 'libraryfolders') || {};
  const paths = Object.values(folders)
    .map((f) => (typeof f === 'object' ? get(f, 'path') : f))
    .filter((p) => typeof p === 'string' && p)
    .map((p) => path.normalize(p));
  const seen = new Set();
  return [path.normalize(steamPath), ...paths].filter((p) => {
    const k = p.toLowerCase();
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

// Playtime (minutes) and last played, summed over every Steam account on this PC.
async function playtimes(steamPath) {
  const out = {};
  let users = [];
  try {
    users = await fs.readdir(path.join(steamPath, 'userdata'));
  } catch {}
  for (const u of users) {
    const v = await readVdf(path.join(steamPath, 'userdata', u, 'config', 'localconfig.vdf'));
    const apps = get(v, 'UserLocalConfigStore', 'Software', 'Valve', 'Steam', 'apps') || {};
    for (const [id, a] of Object.entries(apps)) {
      const minutes = Number(get(a, 'Playtime')) || 0;
      const last = Number(get(a, 'LastPlayed')) || 0;
      if (!minutes && !last) continue;
      const o = (out[id] ||= { minutes: 0, lastPlayed: 0 });
      o.minutes += minutes;
      o.lastPlayed = Math.max(o.lastPlayed, last * 1000);
    }
  }
  return out;
}

// Artwork Steam already downloaded for its own library view.
async function localArt(steamPath, appid) {
  const cache = path.join(steamPath, 'appcache', 'librarycache');
  const found = {};
  async function walk(dir, depth) {
    let entries;
    try {
      entries = await fs.readdir(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) {
        if (depth < 2) await walk(p, depth + 1);
        continue;
      }
      const n = e.name.toLowerCase();
      if (n === 'library_hero.jpg' || n === 'library_hero.png') found.hero ||= p;
      else if (n === 'logo.png') found.logo ||= p;
      else if (n.startsWith('library_capsule') || n === 'library_600x900.jpg' || n === 'library_600x900_2x.jpg') found.cover ||= p;
      else if (n === 'library_header.jpg' || n === 'header.jpg') found.header ||= p;
      else if (depth === 0 && /^[0-9a-f]{40}\.jpg$/.test(n)) found.icon ||= p;
    }
  }
  await walk(path.join(cache, appid), 0);
  // Older Steam versions keep flat files: <appid>_library_hero.jpg
  const flat = (suffix) => {
    const p = path.join(cache, `${appid}_${suffix}`);
    return fssync.existsSync(p) ? p : null;
  };
  found.hero ||= flat('library_hero.jpg');
  found.logo ||= flat('logo.png');
  found.cover ||= flat('library_600x900.jpg');
  found.header ||= flat('header.jpg');
  found.icon ||= flat('icon.jpg');
  const url = (p) => (p ? pathToFileURL(p).href : null);
  return {
    hero: [url(found.hero), `${CDN(appid)}/library_hero.jpg`, `${CDN(appid)}/header.jpg`],
    logo: [url(found.logo), `${CDN(appid)}/logo.png`],
    cover: [url(found.cover), `${CDN(appid)}/library_600x900.jpg`],
    header: [url(found.header), `${CDN(appid)}/header.jpg`],
    icon: [url(found.icon), url(found.cover), `${CDN(appid)}/library_600x900.jpg`],
  };
}

async function scanSteam() {
  const steamPath = await findSteamPath();
  if (!steamPath) return [];
  const [libs, times] = await Promise.all([libraryPaths(steamPath), playtimes(steamPath)]);
  const games = [];
  for (const lib of libs) {
    const appsDir = path.join(lib, 'steamapps');
    let files = [];
    try {
      files = (await fs.readdir(appsDir)).filter((f) => /^appmanifest_\d+\.acf$/i.test(f));
    } catch {
      continue;
    }
    for (const f of files) {
      const st = get(await readVdf(path.join(appsDir, f)), 'AppState');
      if (!st) continue;
      const appid = String(get(st, 'appid'));
      const name = get(st, 'name') || `App ${appid}`;
      if (SKIP_NAME.test(name) || games.some((g) => g.appid === appid)) continue;
      const t = times[appid] || {};
      games.push({
        id: `steam:${appid}`,
        source: 'steam',
        sourceLabel: 'Steam',
        appid,
        name,
        installDir: path.join(appsDir, 'common', get(st, 'installdir') || ''),
        sizeOnDisk: Number(get(st, 'SizeOnDisk')) || 0,
        playtimeMin: t.minutes || 0,
        lastPlayed: t.lastPlayed || 0,
        art: await localArt(steamPath, appid),
      });
    }
  }
  return games;
}

module.exports = { scanSteam };
