# Poster Overhaul Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Restyle every Hangar screen in the Poster look: bundled Archivo, typed names that spring from narrow to wide, art that goes from two-tone to colour, and poster cards that open into banners.

**Architecture:** `styles.css` is rewritten. Small helpers in `renderer/app.js` handle:
- typed names: `bigName`, `fitName`
- the colour reveal: `reveal`
- real-mouse hover detection: `realHover`

The poster card replaces both card builders. The game page body becomes a stat band, a screenshot strip and an About section.

**Tech Stack:** Electron 45, plain JS and CSS, `@font-face` with a variable font (`font-stretch` 62%–125%), `node:test`.

**Spec:** `docs/superpowers/specs/2026-12-06-poster-overhaul-design.md`

## Global Constraints

- Font: `renderer/fonts/Archivo-Variable.ttf`, shipped with `renderer/fonts/OFL.txt`. No network fonts.
- Typed names replace logo images in the showroom, game hero, wide cards and launch screen.
- `prefers-reduced-motion` turns animations off. The global rule already does this; JS checks `reduceMotion`.
- Window sizes 980×640 and 1440×880 both look right.
- Version 1.3.0.

## Review Focus

| Case | Expected behaviour |
| --- | --- |
| Long names (GTA V Enhanced, CarX Drift Racing Online) | Wrap at words to at most two lines, fit their box, never cut off. |
| Cards growing under a resting mouse | The focus doesn't change unless the mouse really moved. |
| Bright art (Assetto Corsa) | The typed name stays readable thanks to the shade and a text shadow. |
| Steam details still loading on the game page | The stat band shows hours and last played now; rating and player count fill in later. |
| Minecraft and custom games | They have no hero art: the Minecraft scene and icon art still reveal, and no store stats show. |

---

### Task 1: Font, typed names, reveal, real hover (app.js)

- [ ] Add `@font-face` for Archivo with `font-weight: 100 900` and `font-stretch: 62% 125%`.
- [ ] Write `bigName(g, cls) -> HTMLElement`: words become inline-block spans of letter spans, each letter with `--k` set to its index.
- [ ] Write `fitName(el, max, min, lines = 2)`, which measures with animation disabled, so the size is judged at the final width.
- [ ] Write `reveal(box)`, which adds `color` two frames after the box is inserted.
- [ ] Replace `keyNavAt` with a real-movement timestamp (`pointermove` with a non-zero movement). Card hover counts only within 80 ms of a real move.
- [ ] Remove `logoOrTitle`; every caller switches to `bigName`.

### Task 2: Poster cards (app.js)

- [ ] Write `posterCard(g, i, row, big)` to replace `card` and `wideCard`.
  - It contains `.card-art`, with a cover layer and a banner layer, then the typed name, the hours (`h` or `min`, or the store name when there's no playtime), a play button and a favourite heart.
  - It sets `data-id`, `data-row`, `tabindex` and `role`, and uses the same `cardEvents`.
- [ ] `.card.current` widens the card through CSS (the `--open` width). Rows of kind `wide` use the big variant.

### Task 3: Game page (app.js)

- [ ] Hero: the art reveal, the typed name fitted at 132px down to 56px, the description and pill actions.
- [ ] Rewrite `fillGameBody` to build:
  - a stat band: hours, last played, rating, playing now, size;
  - a screenshot strip opened by the lightbox, with skeletons while loading;
  - an About section: description, tags, facts, launcher and platform.

### Task 4: Launch screen, rail, splash (app.js and index.html)

- [ ] Launch screen: the typed name with a letter stretch and a rush toward the viewer.
- [ ] Rail brand: a typed "H".
- [ ] Splash: the word uses Archivo with a stretch-in.

### Task 5: Rewrite styles.css in the Poster style

- [ ] Rewrite the whole sheet using every class the JS uses (see `grep` of class names).
- [ ] Use pills, 6 px poster radii, hairline seams, the accent duotone, and the `font-stretch` keyframes.

### Task 6: Verify and ship

- [ ] Run `npm test`.
- [ ] Capture off-screen at 1440×880 and 980×640: the library top, hover, collapsed state, the game page, launch, Minecraft and a long name.
- [ ] Re-capture the README screenshots and GIFs.
- [ ] Rebuild the exes, bump to 1.3.0, commit, push and publish the v1.3.0 release.
