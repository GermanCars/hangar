# Library redesign: showroom on top, shelves underneath

Date: 2026-12-02. Status: awaiting approval.

## Intent

The library is the screen that still feels plain. The owner picked a mix of two mockups: a console-style "showroom" where one game fills the top of the window, and streaming-app style rows of games underneath. The game you're on always owns the scene, so the library feels alive instead of being a box plus a grid.

## What it looks like

```
┌rail┬──────────────────────────────────────────────────────┐
│ ●  │  [logo of the current game]           [Search  Ctrl F]│
│ ▢  │  359 hours played · last played today · Steam         │
│ ▢  │  short description                                    │
│ ▢  │  [▶ Play] [Game page] [♡]      full-bleed hero art ── │
│    │ Jump back in                                          │
│    │ [wide card▔▔] [wide card] [wide card] [wide card] ›   │
│    │ Racing                                                │
│    │ [cov][cov][cov][cov][cov][cov][cov][cov] ›            │
│    │ Simulation / Other games / Favourites / All games A–Z │
└────┴───────────────────────────────────────────────────────┘
```

## Decided with the owner

- The top of the library is one game edge to edge: its hero art, logo, hours played, last played, store, a short description, and Play, Game page and favourite buttons, all tinted with that game's accent colour. It replaces the boxed featured carousel.
- Underneath are rows that scroll sideways:
  - "Jump back in": recently played games as wide cards with a playtime bar.
  - One row per Steam genre.
  - "Other games" for games with no Steam genre (Epic, Minecraft, games added by hand).
  - Favourites.
  - All games A–Z.
- Hovering a card, or landing on it with the arrow keys, cross-fades the scene above to that game (art, logo, accent glow). Click or Enter opens the game page. Play launches straight away.
- Scrolling down shrinks the scene into a slim banner that still follows the current card.
- The rail, game pages, launch screen and splash don't change.

## Approaches

1. **Rebuild the library view in the existing renderer (plain JS and CSS). Chosen.** It matches the rest of the app, and CSS handles cross-fades, sticky shrinking and horizontal scroll natively.
2. Move the app to a UI framework (React or Svelte). Rejected: it rewrites everything for one screen and makes the exe bigger, with no visible gain.
3. Render the showroom in WebGL. Rejected: it uses the GPU while you're gaming, gives softer text, and duplicates the warp effect the launch screen already has.

## Genres

- Fetch Steam store details for every Steam game in the background after the library loads, using the existing `getSteamDetails` and its 6-hour cache. Genre rows appear when the data arrives; until then only Jump back in, Other games, Favourites and A–Z show.
- Reading Steam's binary `appinfo.vdf` was rejected because its format changes with Steam updates.
- A game sits in each of its genres' rows, so it can appear in more than one. Genre rows are ordered by total playtime in that genre. Genres with only one game fold into "Other games" so there are no one-card rows (my call).

## Goals

- The library looks as good as the game pages, with the art always on screen.
- Moving between games feels instant and smooth with mouse and keyboard.

## Non-goals

- Controller support.
- Trailers or video in the library.
- Changes to scanning, launching or the game page.

## Anti-goals

These would count as failures even if the screen works:

- Stutter while hovering quickly across a row, or extra CPU/GPU load while a game is running.
- Losing the ability to find a game fast: search must still work.

## Constraints

- `prefers-reduced-motion`: the scene swaps without fading, and the banner doesn't animate.
- Minimum window size of 980×640 must still look right.
- Hover swaps are debounced (about 120 ms) so sweeping across a row doesn't flash every game.
- The page still never sees file paths; it only sends game ids.

## My calls (owner can override)

- **Store filters:** the All / Steam / Epic Games / Minecraft chips are removed. The rows and search replace them.
- **Search (Ctrl F):** typing hides the rows and shows a single row of matches, with the first match in the showroom. Esc clears it.
- **Starting game:** the showroom opens on the most recently played game.
- **Empty library:** keeps the current empty state.

## Left to the builder

- Exact spacing, card sizes and type scale, within the existing style tokens.
- How keyboard focus moves between rows (up and down keep roughly the same horizontal position).
- Whether the slim banner is a sticky element or a scroll-linked transform.
