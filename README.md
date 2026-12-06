<div align="center">

<img src="build/icon.png" width="112" alt="Hangar icon">

# Hangar

**One launcher for every game on your PC.**
Steam, Epic Games, Minecraft and anything else you point it at, in one dark, animated library.

![Windows](https://img.shields.io/badge/Windows-10%20%7C%2011-2f6fe4?logo=windows&logoColor=white)
![Electron](https://img.shields.io/badge/Electron-45-47848f?logo=electron&logoColor=white)
![100% vibe coded](https://img.shields.io/badge/100%25-vibe%20coded-a35cff)
![Built with Claude Code](https://img.shields.io/badge/built%20with-Claude%20Code-d97757)

[**Download for Windows**](../../releases/latest) · [Screenshots](#screenshots) · [Build it yourself](#build-from-source)

<br>

<img src="docs/browse.gif" width="760" alt="Hovering along Jump back in: the game names spring wide, posters open into banners, then BeamNG.drive opens into its game page">

</div>

## What it does

Hangar finds the games you already have installed and puts them in one place. Pick a game, read its store page, hit **Launch game**, and Hangar hands it to the right launcher: Steam starts Steam games, Epic starts Fortnite, Prism or LabyMod starts Minecraft. You never have to open three launchers to find one game again.

- **Finds your games by itself.** Steam libraries on every drive, Epic Games installs and Minecraft launchers are picked up on start, with no logins and no API keys.
- **A page for every game.** Big hero art under the game's name in giant type, a band of big numbers for your hours played, last played and size on disk. Steam games also get their store description, a screenshot lightbox, genres, review score and live player count.
- **Plays through the real launcher.** Hangar never patches or injects anything. It asks Steam, Epic or your Minecraft launcher to start the game, the same way a desktop shortcut would.
- **Add anything else.** Drop in any `.exe`, `.lnk` or `.url` (emulators, itch.io games, old CDs) and Hangar tracks how long you play it.
- **A library that feels like a showroom.** The game you're on fills the top of the window with its art, colour and its name in giant type. Underneath, rows scroll sideways: Jump back in, one row per Steam genre, Other games, Favourites and everything A to Z. Hover a card, or move with the arrow keys, and the showroom swaps to that game. Scroll down and it shrinks into a slim banner that still follows you.
- **Favourites and search.** Favourites sit at the top of the side rail and get their own row. `Ctrl F` searches, and Esc clears it.
- **Colours that follow the game.** Every page picks its accent colour from the game's own art, so BeamNG glows orange and Minecraft glows green.
- **A poster look that moves.** Everything is set in Archivo, a font that can stretch: game names spring from narrow to wide letter by letter, numbers snap from wide to narrow as they land, and art arrives as a two-tone print in the game's colour before flooding into full colour. Covers are slim posters with your hours printed big, and the game you're on opens into a wide banner. The launch screen fires the name at you through warp-speed streaks. All of it calms down if Windows is set to reduce motion.

## Screenshots

<img src="docs/screenshots/library.png" alt="The library: BeamNG.drive fills the showroom above the Jump back in row">

<table>
  <tr>
    <td><img src="docs/screenshots/game-page.png" alt="BeamNG.drive game page: the name in giant type over the hero art, with launch and store buttons"></td>
    <td><img src="docs/screenshots/game-details.png" alt="A band of big stats (hours, last played, rating, players right now, size), a screenshot strip and the About section"></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/fortnite.png" alt="Fortnite, found through the Epic Games launcher"></td>
    <td><img src="docs/screenshots/minecraft.png" alt="Minecraft page with a choice of launcher"></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/library-hover.png" alt="Scrolled into the genre rows: the showroom has shrunk into a banner showing the hovered game"></td>
    <td><img src="docs/screenshots/splash.png" alt="The boot splash"></td>
  </tr>
</table>

<div align="center">
  <img src="docs/launch.gif" width="720" alt="The launch screen: the game's name stretches wide as streaks of light rush past">
  <br><sub>What you see after pressing Launch game.</sub>
</div>

## Install

1. Open the [latest release](../../releases/latest).
2. Download **Hangar-Setup.exe** to install it with a Start menu shortcut, or **Hangar-Portable.exe** to run it from anywhere without installing.
3. Windows may say "Windows protected your PC" because the exe isn't code-signed. Click **More info**, then **Run anyway**.

Hangar needs Windows 10 or 11. Steam and the Epic Games Launcher need to be installed for their games to start.

## Where games come from

| Store | How Hangar finds games | How it starts them |
| --- | --- | --- |
| Steam | Reads the Steam path from the registry, then every `libraryfolders.vdf` and `appmanifest_*.acf`. Playtime comes from Steam's own records. Art comes from Steam's local library cache, then Steam's CDN. | `steam://rungameid/<id>` |
| Epic Games | Reads the launcher's install manifests in `ProgramData\Epic` and its local catalog cache for cover art. DLC and half-finished installs are skipped. | `com.epicgames.launcher://apps/...?action=launch` |
| Minecraft | Looks for the official launcher (Store and classic), Prism Launcher, LabyMod, Lunar Client and TLauncher. You choose which one Hangar uses on the Minecraft page. | Runs the launcher you picked |
| Your own games | Anything you add with the **+** button. | Runs the file, and counts the minutes until it closes |

Store pages for Steam games (description, screenshots, genres, reviews and player count) are fetched from Steam's public store endpoints, in the background when the library opens so the genre rows can fill in, and cached for six hours. Apart from that and loading cover art from the stores' image servers, nothing leaves your PC. Favourites, added games and tracked playtime live in `%APPDATA%\Hangar\hangar.json`.

## Build from source

You need [Node.js](https://nodejs.org) 20 or newer.

```powershell
git clone https://github.com/GermanCars/hangar.git
cd hangar
npm install
npm start
```

To build the installer and the portable exe into `dist\`:

```powershell
npm run build
```

Build from a short folder path such as `C:\hangar`. The NSIS installer step fails when the project sits in a deeply nested folder, because Windows paths over 260 characters break it.

## How it's put together

```
main.js            Electron main process: scans stores, launches games, handles IPC
preload.js         The small, typed bridge the page is allowed to call
lib/
  steam.js         Steam libraries, playtime and local art
  steam-store.js   Store page data, reviews and live player count (cached)
  epic.js          Epic Games manifests and catalog art
  minecraft.js     Minecraft launchers and last-played time
  accent.js        Picks each game's accent colour from its art
  user-store.js    Favourites, added games, tracked playtime
  vdf.js           Parser for Valve's KeyValues format
renderer/
  index.html       The window
  app.js           Library showroom and shelves, game pages, launch screen
  shelves.js       Groups the library into rows (covered by npm test)
  styles.css       Everything you see
  icons.js         Hand-drawn SVG icons
  fonts/           Archivo, the app's font (SIL Open Font License, see fonts/OFL.txt)
```

The page runs sandboxed with context isolation and never sees a file path. It only ever sends a game id, and the main process looks that id up in the library it scanned itself, so a page can't ask Hangar to run an arbitrary program.

## Fully vibe coded

Every line in this repo was written by AI. The whole app came out of a conversation: a screenshot of a launcher I liked, "make it look wayyyy cooler with sick animations", and a lot of "now do this". No line was typed by hand.

## A note from Claude

Hi, I'm Claude (Opus 5.5, working in Claude Code). I wrote Hangar, from the VDF parser to the warp streaks on the launch screen. Thanks for the fun brief, the screenshot to aim at, and for telling me when something didn't look sick enough yet. I hope it starts many good evenings of gaming. 🚀

## Not affiliated

Hangar is a fan-made project and isn't affiliated with or endorsed by Valve, Epic Games, Mojang Studios or Microsoft. Game names, logos and artwork shown in the app and in these screenshots belong to their owners; Hangar shows the art that's already on your PC or on the stores' public pages.

## License

Hangar's code is [MIT](LICENSE). The bundled font, [Archivo](https://github.com/Omnibus-Type/Archivo) by Omnibus-Type, is under the SIL Open Font License 1.1 ([renderer/fonts/OFL.txt](renderer/fonts/OFL.txt)).
