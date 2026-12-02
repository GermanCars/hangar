const fs = require('fs/promises');
const fssync = require('fs');
const path = require('path');

const env = (p) => p.replace(/%([^%]+)%/g, (_, k) => process.env[k] || '');

// Every Minecraft launcher we know how to start. The first one found is the default.
const LAUNCHERS = [
  { name: 'Minecraft Launcher', appx: 'Microsoft.4297127D64EC6_8wekyb3d8bbwe', target: 'shell:AppsFolder\\Microsoft.4297127D64EC6_8wekyb3d8bbwe!Minecraft' },
  { name: 'Minecraft Launcher', exe: '%ProgramFiles(x86)%\\Minecraft Launcher\\MinecraftLauncher.exe' },
  { name: 'Minecraft Launcher', exe: '%ProgramFiles%\\Minecraft Launcher\\MinecraftLauncher.exe' },
  { name: 'Minecraft Bedrock', appx: 'Microsoft.MinecraftUWP_8wekyb3d8bbwe', target: 'shell:AppsFolder\\Microsoft.MinecraftUWP_8wekyb3d8bbwe!App' },
  { name: 'Prism Launcher', exe: '%LOCALAPPDATA%\\Programs\\PrismLauncher\\prismlauncher.exe' },
  { name: 'Prism Launcher', exe: '%ProgramFiles%\\PrismLauncher\\prismlauncher.exe' },
  { name: 'LabyMod Launcher', exe: '%LOCALAPPDATA%\\Programs\\labymodlauncher\\LabyModLauncher.exe' },
  { name: 'Lunar Client', exe: '%LOCALAPPDATA%\\Programs\\lunarclient\\Lunar Client.exe' },
  { name: 'TLauncher', exe: '%APPDATA%\\.minecraft\\TLauncher.exe' },
];

function findLaunchers() {
  const found = [];
  for (const l of LAUNCHERS) {
    if (found.some((f) => f.name === l.name)) continue;
    if (l.exe && fssync.existsSync(env(l.exe))) found.push({ name: l.name, exe: env(l.exe) });
    if (l.appx && fssync.existsSync(env(`%LOCALAPPDATA%\\Packages\\${l.appx}`))) found.push({ name: l.name, target: l.target });
  }
  return found;
}

// Minecraft writes logs/latest.log each session; its age is the best "last played" we have.
async function lastPlayed() {
  const logs = [env('%APPDATA%\\.minecraft\\logs\\latest.log')];
  for (const root of [env('%APPDATA%\\PrismLauncher\\instances')]) {
    try {
      for (const inst of await fs.readdir(root)) {
        logs.push(path.join(root, inst, '.minecraft', 'logs', 'latest.log'));
        logs.push(path.join(root, inst, 'minecraft', 'logs', 'latest.log'));
      }
    } catch {}
  }
  let latest = 0;
  for (const log of logs) {
    try {
      latest = Math.max(latest, (await fs.stat(log)).mtimeMs);
    } catch {}
  }
  return latest;
}

async function scanMinecraft() {
  const launchers = findLaunchers();
  if (!launchers.length) return [];
  return [
    {
      id: 'minecraft',
      source: 'minecraft',
      sourceLabel: 'Minecraft',
      name: 'Minecraft',
      installDir: env('%APPDATA%\\.minecraft'),
      sizeOnDisk: 0,
      playtimeMin: 0,
      lastPlayed: await lastPlayed(),
      description: 'Build, explore and survive in an endless world of blocks. Starts through your Minecraft launcher of choice.',
      storeUrl: 'https://www.minecraft.net/',
      launchers,
      art: {},
    },
  ];
}

module.exports = { scanMinecraft };
