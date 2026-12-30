// ai-skip.js — one job: the AI skip's brain. It picks a shot (draw, guard or
// takeout), a target and a weight, then converts them into a launch angle
// with the same physics the player uses, plus a difficulty-sized error.
//
// Difficulties: Club (loose), Regional (solid), Championship (sharp).

import { TEE, HACK, WEIGHTS, FRICTION, inFreeGuardZone, distToButton } from './constants.js';
import { solveThrow } from './physics.js';

export const DIFFICULTIES = ['Club', 'Regional', 'Championship'];

// Aim error (px at the target) and weight error (fraction) per difficulty.
const ERROR = {
  Club: { aim: 20, weight: 0.12 },
  Regional: { aim: 10, weight: 0.06 },
  Championship: { aim: 5, weight: 0.03 },
};

function rand(range) {
  return (Math.random() * 2 - 1) * range;
}

// Launch speed for a stone that must travel `distance` px and stop there.
// A takeout overshoots on purpose: it must arrive with pace.
export function weightForDistance(distance, overshoot = 1) {
  return Math.sqrt(2 * FRICTION * distance) * overshoot;
}

// The closest stone of each team to the button (null when none in the house).
export function shotRocks(stones) {
  let red = null;
  let yellow = null;
  for (const s of stones) {
    if (!s.inPlay) continue;
    const d = distToButton(s.x, s.y);
    if (d > 72) continue;
    if (s.team === 'red' && (!red || d < red.d)) red = { stone: s, d };
    if (s.team === 'yellow' && (!yellow || d < yellow.d)) yellow = { stone: s, d };
  }
  return { red, yellow };
}

// Pick a shot. Returns { kind: 'draw'|'guard'|'takeout', target, weight,
// curl }. `ctx` is { stones, stonesThrown, hammer, aiTeam, difficulty }.
export function pickShot(ctx) {
  const { stones, stonesThrown, hammer, aiTeam } = ctx;
  const foe = aiTeam === 'red' ? 'yellow' : 'red';
  const { red, yellow } = shotRocks(stones);
  const aiShot = aiTeam === 'red' ? red : yellow;
  const foeShot = aiTeam === 'red' ? yellow : red;
  const stonesLeft = 16 - stonesThrown;
  const lateEnd = stonesLeft <= 4;

  // 1. Takeout: the foe holds shot rock and it can legally be removed
  // (after the first four stones, or the rock is not a free-guard-zone guard).
  if (foeShot) {
    const guardProtected = stonesThrown < 4 && inFreeGuardZone(foeShot.stone.x, foeShot.stone.y);
    if (!guardProtected && (lateEnd || !aiShot || foeShot.d < 30)) {
      return {
        kind: 'takeout',
        target: { x: foeShot.stone.x, y: foeShot.stone.y },
        weight: WEIGHTS.takeout,
        curl: Math.random() < 0.5 ? 1 : -1,
      };
    }
  }

  // 2. Guard: ahead with the hammer late in the end — protect the lead.
  if (lateEnd && hammer === aiTeam && aiShot) {
    const gx = TEE.x + (Math.random() < 0.5 ? -1 : 1) * 55;
    return {
      kind: 'guard',
      target: { x: gx, y: 240 },
      weight: WEIGHTS.guard,
      curl: Math.random() < 0.5 ? 1 : -1,
    };
  }

  // 3. Draw to the button (or just off it when the button is taken).
  let tx = TEE.x;
  let ty = TEE.y;
  if (aiShot && aiShot.d < 14) {
    // Button taken by our own stone: draw beside it.
    tx = TEE.x + (Math.random() < 0.5 ? -1 : 1) * 26;
    ty = TEE.y + 8;
  } else if (foeShot && foeShot.d < 14) {
    // Foe sits on the button: draw in front of it.
    tx = TEE.x;
    ty = TEE.y + 30;
  }
  const dist = Math.hypot(tx - HACK.x, ty - HACK.y);
  return {
    kind: 'draw',
    target: { x: tx, y: ty },
    weight: weightForDistance(dist),
    curl: Math.random() < 0.5 ? 1 : -1,
  };
}

// Turn a picked shot into a launch: { angle, weight, curl, kind }.
// Applies the difficulty error to the aim point and the weight.
export function planThrow(ctx) {
  const shot = pickShot(ctx);
  const err = ERROR[ctx.difficulty] || ERROR.Regional;
  const jittered = {
    x: shot.target.x + rand(err.aim),
    y: shot.target.y + rand(err.aim),
  };
  const weight = shot.weight * (1 + rand(err.weight));
  const solved = solveThrow(jittered, weight, shot.curl, ctx.stones);
  return { angle: solved.angle, weight, curl: shot.curl, kind: shot.kind, target: jittered };
}
