# Poster overhaul

Date: 2026-12-06. Status: approved in conversation (the owner picked direction B, "Poster", confirmed the whole-app playback and typed names, and approved the approach and the font download).

## Intent

Make Hangar look crisper and move more, with a better font. The owner compared three live mockups (Flight deck, Poster, Console) and chose **Poster**: the game's name is the hero, set huge in a variable-width font that springs from narrow to wide, and art arrives as a two-tone print in the game's colour before flooding into full colour.

## Decided with the owner

- **Font:** Archivo, the variable width and weight version, bundled in the app (`renderer/fonts`, OFL licence shipped alongside). Narrow, heavy styles for display text; normal width for body text.
- **Typed names replace logo images** everywhere a logo was shown: the showroom, the game page hero, wide cards and the launch screen.
- **Library:** keep the 1.2 structure (showroom, shelves, search, keyboard). Restyle it:
  - The name springs narrow to wide letter by letter.
  - The art reveals from two-tone to full colour.
  - Cards are slim posters with the hours big on them. The card for the current game opens into a wide banner with its art, name and a stretching hour count.
- **Game page:** the same reveal under a giant typed name, with pill buttons. A band of big stats snaps from wide to narrow as it lands: hours, last played, rating, playing now. Screenshots run along a strip, then an About section.
- **Rail:** a stretched "H" mark. Game icons are greyscale until you're on that game.
- **Launch screen:** the warp streaks stay. The typed name stretches to full width and rushes toward you.
- **Menus, toasts, search, dialogs, splash:** pills and Archivo, so nothing of the old style remains.
- **Release:** version 1.3.0 in the same repo, with fresh screenshots.

## Approaches

1. **Restyle the existing renderer (chosen).** Replace `styles.css` and make targeted JS changes for typed names, the colour reveal, poster cards and the game page layout. Scanning, launching, favourites, search, shelves and keyboard all stay as they are.
2. Rewrite the renderer from scratch. Rejected: slower and riskier, and Poster needs no new structure.
3. Load the font from Google Fonts at run time. Rejected: breaks offline use and contacts Google on every start.

## Goals, non-goals, anti-goals

- Goals:
  - Every screen reads as one crisp Poster system.
  - Swaps between games feel springy and quick.
  - It works at the minimum window size of 980×640.
- Non-goals:
  - Changes to what the app does: scanning, launching, rows, search.
  - Trailers or video.
- Anti-goals (these would be failures even if it works):
  - Cards jittering when they open under a resting mouse.
  - Long names like "Grand Theft Auto V Enhanced" overflowing or being cut off.
  - Text that can't be read on bright art.
  - Motion that ignores Windows' "reduce motion" setting.

## Calls left to the builder (my calls)

- **Fitting long names:** words never break mid-word. A name may wrap to two lines, and the font size steps down until it fits.
- **Opening cards without jitter:**
  - The old card shrinks while the new one grows, so the far edge of the hovered card stays put.
  - A hover only counts when the mouse really moved. Layout shifts and arrow-key scrolling under a resting pointer are ignored.
- **The card for the current game** is open in every row that contains it.
- **Cards for games with no playtime** show the store name instead of an hour count.
