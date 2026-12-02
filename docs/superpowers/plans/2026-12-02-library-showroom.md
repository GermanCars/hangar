# Showroom library Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the library's boxed carousel, store filters and grid with a full-bleed showroom of the current game above sideways-scrolling shelves.

**Architecture:** Row grouping is a pure function in its own browser script (`renderer/shelves.js`), so Node can test it. `renderer/app.js` renders the showroom and the shelves and keeps `state.focusId`. The showroom collapses with the sticky negative-top trick plus a scroll-driven `--p` variable. Genres come from the existing `game:details` IPC, which is already cached for 6 hours.

**Tech Stack:** Electron 45, plain JS and CSS, `node:test` for the pure grouping.

**Spec:** `docs/superpowers/specs/2026-12-02-library-showroom-design.md`

## Global Constraints

- Hover swaps are debounced by 120 ms. Keyboard focus swaps right away.
- `prefers-reduced-motion`: no cross-fade or animated collapse. The global reduce rule already covers CSS.
- Must look right at the minimum window size of 980×640.
- The page sends only game ids, never paths.
- Copy:
  - Row titles: "Jump back in", the genre names, "Other games", "Favourites", "All games".
  - Search results row: "Results".

## Review Focus

| Case | Expected behaviour |
| --- | --- |
| Steam details still loading | Steam games aren't in "Other games" yet, so nothing jumps rows when the details arrive. |
| No game has `lastPlayed` | There's no "Jump back in" row, and the showroom shows the first game A–Z. |
| Search matches nothing | Rows are replaced by "Nothing matches …" and the showroom keeps the last game. |
| Returning from a game page | The same row keeps its horizontal scroll, and the morph goes back into the card that was clicked. |
| Library with zero games | The empty message with "Add a game" shows, and there's no showroom. |

---

### Task 1: Pure row grouping

**Files:**
- Create: `renderer/shelves.js`, `test/shelves.test.js`
- Modify: `package.json` (add a `"test": "node --test"` script), `renderer/index.html` (load `shelves.js` before `app.js`)

**Interfaces:**
- Produces `buildShelves(games, genresById, { favoritesOnly, query }) -> Array<{ key, title, kind: 'wide'|'cover', games }>`.
  - `genresById` is a Map from game id to a string array. A missing entry means the details haven't arrived yet.
  - The function is defined on `globalThis` and also as `module.exports`.

- [ ] **Step 1: Write the tests.**
  - `jump back in lists played games newest first, max 8, wide`.
  - `genre rows need 2+ games and are ordered by total playtime`.
  - `steam games without details are left out of Other games`.
  - `single-game genres fold into Other games`.
  - `favourites row only when there are favourites`.
  - `all games is A–Z`.
  - `query gives one Results row`.
  - `favoritesOnly gives one Favourites row`.
- [ ] **Step 2:** `npm test` fails because `shelves.js` doesn't exist yet.
- [ ] **Step 3:** Implement `buildShelves`. Keep at most 6 genre rows; a game can appear in several genre rows.
- [ ] **Step 4:** `npm test` passes.

### Task 2: Showroom and shelves in the renderer

**Files:** Modify `renderer/app.js` (replace `SOURCES`, `visibleGames`, `fillGrid`, `featureCarousel` and `renderLibrary`; adjust `backToList`, `go` and the Ctrl F handler), and `renderer/styles.css` (remove the feature, chip, grid and lib-top styles; add showroom and shelf styles).

**Interfaces:**
- Consumes `buildShelves` from Task 1.
- Produces:
  - `setFocus(g, { immediate })`
  - `wideCard(g, row)`
  - `card(g, i, maxMin, row)`
  - `state.focusId`, `state.rowScroll`, `state.fromRow`

- [ ] **Step 1:** Build the showroom with two cross-fading scene layers, the info block, a mini strip for the collapsed state, and the search box. Add `setFocus` with a 120 ms debounce.
- [ ] **Step 2:** Build the shelves.
  - Rows use `scroll-snap` and have chevron buttons.
  - Arrow keys move focus between cards and rows, and Enter opens the game.
  - Save and restore each row's `scrollLeft` and the clicked row.
- [ ] **Step 3:** Collapse on scroll by setting `--p` from `view.scrollTop` in a requestAnimationFrame callback.
- [ ] **Step 4:** Load genres for Steam games in the background (3 at a time) into `state.details`. Rebuild only the shelves when they arrive, keeping each row's scroll position.

### Task 3: Verify

- [ ] Run `npm test`.
- [ ] Run the off-screen capture harness with new shots: library top, library collapsed, hover swap, and the round trip to a game page and back.
- [ ] Check the captures at 1440×880 and 980×640.
- [ ] Rebuild the exes from the short path, then commit.
