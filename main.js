const { app, BrowserWindow, ipcMain, shell, dialog, Menu } = require('electron');
const path = require('path');
const { spawn } = require('child_process');
const { scanSteam } = require('./lib/steam');
const { scanEpic } = require('./lib/epic');
const { scanMinecraft } = require('./lib/minecraft');
const { getSteamDetails } = require('./lib/steam-store');
const userStore = require('./lib/user-store');
const { accentFor } = require('./lib/accent');

let win;
// The main process keeps the scanned library; the page only ever sends a game id,
// so it can never ask us to run an arbitrary path.
let games = new Map();

async function scanAll() {
  const scanners = { steam: scanSteam, epic: scanEpic, minecraft: scanMinecraft };
  const list = [];
  const results = await Promise.allSettled(Object.values(scanners).map((fn) => fn()));
  results.forEach((r, i) => {
    if (r.status === 'fulfilled') list.push(...r.value);
    else console.error(`${Object.keys(scanners)[i]} scan failed:`, r.reason);
  });

  const saved = userStore.get();
  for (const c of saved.custom) {
    list.push({
      ...c,
      source: 'custom',
      sourceLabel: 'My games',
      installDir: path.dirname(c.exe),
      sizeOnDisk: 0,
      playtimeMin: 0,
      lastPlayed: 0,
      art: { icon: [c.icon] },
    });
  }
  for (const g of list) {
    const t = saved.tracked[g.id];
    if (t) {
      g.playtimeMin += t.minutes;
      g.lastPlayed = Math.max(g.lastPlayed, t.lastPlayed);
    }
    g.favorite = saved.favorites.includes(g.id);
    if (g.launchers) g.launcher = saved.launcherChoice[g.id] || g.launchers[0].name;
  }
  await Promise.all(list.map(async (g) => (g.accent = await accentFor(g))));
  games = new Map(list.map((g) => [g.id, g]));
  return list;
}

const notifyChanged = () => win?.webContents.send('library:changed');

function startProcess(file, args, cwd) {
  return new Promise((resolve, reject) => {
    const child = spawn(file, args, { cwd, detached: true, stdio: 'ignore' });
    child.once('error', reject);
    child.once('spawn', () => resolve(child));
  });
}

async function launch(g) {
  switch (g.source) {
    case 'steam':
      return shell.openExternal(`steam://rungameid/${g.appid}`);
    case 'epic':
      return shell.openExternal(g.launchUri);
    case 'minecraft': {
      const l = g.launchers.find((x) => x.name === g.launcher) || g.launchers[0];
      if (l.exe) await startProcess(l.exe, [], path.dirname(l.exe));
      else await startProcess('explorer.exe', [l.target]);
      userStore.touch(g.id);
      return;
    }
    case 'custom': {
      userStore.touch(g.id);
      if (!/\.exe$/i.test(g.exe)) {
        const err = await shell.openPath(g.exe); // shortcuts (.lnk / .url)
        if (err) throw new Error(err);
        return;
      }
      const started = Date.now();
      const child = await startProcess(g.exe, [], path.dirname(g.exe));
      child.once('exit', () => {
        userStore.addMinutes(g.id, Math.round((Date.now() - started) / 60000));
        notifyChanged();
      });
      child.unref();
      return;
    }
  }
}

function storeUrl(g) {
  if (g.source === 'steam') return `steam://store/${g.appid}`;
  return g.storeUrl || null;
}

async function addCustomGame() {
  const res = await dialog.showOpenDialog(win, {
    title: 'Add a game',
    properties: ['openFile'],
    filters: [{ name: 'Games and shortcuts', extensions: ['exe', 'lnk', 'url'] }],
  });
  if (res.canceled || !res.filePaths[0]) return null;
  const exe = res.filePaths[0];
  const icon = await app
    .getFileIcon(exe, { size: 'large' })
    .then((i) => i.toDataURL())
    .catch(() => null);
  const id = `custom:${Date.now().toString(36)}`;
  const name = path.basename(exe).replace(/\.(exe|lnk|url)$/i, '');
  userStore.get().custom.push({ id, name, exe, icon });
  userStore.save();
  return id;
}

function gameAction(g, action, arg) {
  switch (action) {
    case 'favorite':
      return userStore.toggleFavorite(g.id);
    case 'store': {
      const url = storeUrl(g);
      return url && shell.openExternal(url);
    }
    case 'steamLibrary':
      return g.source === 'steam' && shell.openExternal(`steam://nav/games/details/${g.appid}`);
    case 'folder':
      return g.installDir && shell.openPath(g.installDir);
    case 'launcher':
      if (!g.launchers?.some((l) => l.name === arg)) throw new Error('Unknown launcher');
      userStore.get().launcherChoice[g.id] = arg;
      return userStore.save();
    case 'rename': {
      const c = userStore.get().custom.find((x) => x.id === g.id);
      const name = String(arg || '').trim().slice(0, 80);
      if (!c || !name) throw new Error('Cannot rename this game');
      c.name = name;
      return userStore.save();
    }
    case 'remove': {
      const d = userStore.get();
      d.custom = d.custom.filter((x) => x.id !== g.id);
      d.favorites = d.favorites.filter((x) => x !== g.id);
      return userStore.save();
    }
    default:
      throw new Error(`Unknown action ${action}`);
  }
}

function lookup(id) {
  const g = games.get(id);
  if (!g) throw new Error('That game is no longer in the library');
  return g;
}

const handle = (channel, fn) =>
  ipcMain.handle(channel, async (_e, ...args) => {
    try {
      return { ok: true, value: await fn(...args) };
    } catch (err) {
      console.error(channel, err);
      return { ok: false, error: err.message || String(err) };
    }
  });

handle('library:scan', scanAll);
handle('game:launch', (id) => launch(lookup(id)));
handle('game:details', (id) => {
  const g = lookup(id);
  return g.source === 'steam' ? getSteamDetails(g.appid) : null;
});
handle('game:action', (id, action, arg) => gameAction(lookup(id), action, arg));
handle('game:add', addCustomGame);

function createWindow() {
  win = new BrowserWindow({
    width: 1440,
    height: 880,
    minWidth: 980,
    minHeight: 640,
    backgroundColor: '#05060a',
    title: 'Hangar',
    icon: path.join(__dirname, 'renderer', 'icon.png'),
    titleBarStyle: 'hidden',
    titleBarOverlay: { color: '#00000000', symbolColor: '#d6d6db', height: 40 },
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  // Links never open inside the launcher window.
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (e) => e.preventDefault());
}

Menu.setApplicationMenu(null);
app.whenReady().then(createWindow);
app.on('window-all-closed', () => app.quit());
