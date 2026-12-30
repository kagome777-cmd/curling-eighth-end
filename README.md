# Eighth End — Championship Curling

[![make.fun](https://make.fun/badge.svg)](https://make.fun/c/best-curling-game-20261228-2125)

A complete, faithful 8-end curling match in a desktop browser. You are RED,
playing at the Maplewood Curling Club against an AI skip (YELLOW) with three
difficulties — Club, Regional, Championship.

## How to play

- **Aim** with the mouse. **1 / 2 / 3 / 4** pick the weight
  (DRAW / GUARD / NORMAL / TAKEOUT), **↑ / ↓** adjust it too.
- **Click** or **SPACE** to throw. **H** switches the turn (in-turn curls left,
  out-turn curls right).
- While your stone slides, **hold S** (or hold the mouse button) to sweep —
  sweeping carries the stone farther and straightens its curl. The brush
  trail shows where you swept.
- **D** cycles the AI difficulty. **N** starts the next end. **R** restarts
  the match.

## Rules, as played

- 8 ends, 8 stones per team per end. The team with the hammer throws last.
- Free-guard zone: guards between the hog line and the tee line cannot be
  removed until the first four stones of an end are thrown — a guard knocked
  out early is restored and the shooter is removed.
- A stone must cross the far hog line or it is removed. A stone past the back
  line or off the sheet is out.
- Scoring: after 16 stones, one point per stone closer to the button than the
  opponent's closest stone. The team that did not score takes the hammer next
  end; a blank end keeps the hammer where it was.

## Files

- `game/main.js` — game loop, input, match state machine
- `game/physics.js` — stone motion, curl, collisions, throw solver
- `game/sweeping.js` — brush, brush trail
- `game/ai-skip.js` — AI skip: shot selection and difficulty
- `game/scoring.js` — end scoring, hammer, match flow
- `game/render.js` — the rink, stones, HUD (END / HAMMER / SCORE)
- `game/audio.js` — tiny WebAudio bleeps, no audio files
- `game/constants.js` — sheet geometry and physics numbers
- `main.ts` — hands the game in (copies `game/` + `screenshots/`, writes the
  dossier with the vendored make.fun library)

Built for the make.fun bounty
[Make the best curling game](https://make.fun/c/best-curling-game-20261228-2125)
($100, free entry, 50 paid places). No network requests; plays offline.
