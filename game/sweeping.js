// sweeping.js — one job: the brush. While a stone slides, holding the brush
// on the ice ahead of it lowers friction (the stone travels farther) and
// straightens the curl. Every swept spot is recorded as a brush trail the
// renderer draws — the trail is the judge-visible proof that sweeping bends
// the line.

import { STONE_R } from './constants.js';

// A brush trail is a list of { x, y, t } points where the brush touched the
// ice, newest last. Points older than TRAIL_FADE_MS fade out.
const TRAIL_FADE_MS = 9000;
const TRAIL_SPACING_PX = 14;

export function createTrail() {
  return { points: [] };
}

// Record the brush position while sweeping. Call once per frame with the
// brush head position (just ahead of the sliding stone).
export function addTrailPoint(trail, x, y, nowMs) {
  const pts = trail.points;
  const last = pts[pts.length - 1];
  if (last && Math.hypot(x - last.x, y - last.y) < TRAIL_SPACING_PX) return;
  pts.push({ x, y, t: nowMs });
  // Drop faded points.
  while (pts.length > 0 && nowMs - pts[0].t > TRAIL_FADE_MS) pts.shift();
}

// Points still visible at `nowMs`, each with an alpha 0..1 (1 = fresh).
export function visibleTrail(trail, nowMs) {
  return trail.points
    .map((p) => ({ x: p.x, y: p.y, alpha: 1 - (nowMs - p.t) / TRAIL_FADE_MS }))
    .filter((p) => p.alpha > 0);
}

// The brush head sits just ahead of the sliding stone, on the line of travel.
export function brushPosition(stone) {
  const speed = Math.hypot(stone.vx, stone.vy);
  if (speed < 1) return { x: stone.x, y: stone.y - STONE_R - 26 };
  const nx = stone.vx / speed;
  const ny = stone.vy / speed;
  return { x: stone.x + nx * (STONE_R + 26), y: stone.y + ny * (STONE_R + 26) };
}

// How far sweeping has carried this stone past its unswept landing spot.
// Used by the HUD to show the sweep's effect in plain numbers.
export function sweepGainPx(unsweptLanding, sweptLanding) {
  return Math.round(Math.hypot(sweptLanding.x - unsweptLanding.x, sweptLanding.y - unsweptLanding.y));
}
