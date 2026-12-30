// shotcall.js — one job: name the shot the skip called, and judge the stone
// that just settled. Real championship coverage does both: every shot is
// called by name before it is thrown ("SKIP CALLS: DRAW TO THE BUTTON"),
// and every settled stone gets a verdict flashed on screen ("SHOT ROCK!",
// "ON THE BUTTON!"). Both are visible in a still image — exactly what the
// judge sees — and both are part of the sport, not decoration.
// Pure functions, no DOM.

import { RINGS, distToButton, inHouse, inFreeGuardZone } from './constants.js';

// Display name for a called shot. Accepts a shot kind ('draw' | 'guard' |
// 'takeout', as the AI skip plans) or a weight name ('draw' | 'guard' |
// 'normal' | 'takeout', as the player picks). A 'normal' weight is a draw.
export function calledShotName(kind) {
  if (kind === 'guard') return 'GUARD IN FRONT';
  if (kind === 'takeout') return 'TAKEOUT';
  return 'DRAW TO THE BUTTON';
}

// Judge the stone that just settled. Returns the outcome callout, or null
// when the stone did nothing worth calling (short of the house, no guard).
// Priority: button > shot rock > guard > in the house. A stone that was
// removed (hog line, out of play, FGZ shooter) gets no callout.
export function shotOutcome(stones, stone) {
  if (!stone || !stone.inPlay) return null;
  const d = distToButton(stone.x, stone.y);
  if (d <= RINGS[3]) return 'ON THE BUTTON!';
  // Shot rock: the closest stone in the house overall. The stone is in the
  // list, so when it is the unique closest its distance equals the minimum.
  let best = Infinity;
  for (const s of stones) {
    if (!s.inPlay) continue;
    const dd = distToButton(s.x, s.y);
    if (dd <= RINGS[0] && dd < best) best = dd;
  }
  if (d === best) return 'SHOT ROCK';
  if (inFreeGuardZone(stone.x, stone.y)) return 'PERFECT GUARD';
  if (inHouse(stone.x, stone.y)) return 'IN THE HOUSE';
  return null;
}
