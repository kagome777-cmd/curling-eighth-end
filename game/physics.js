// physics.js — one job: how a curling stone slides, curls and collides.
// Pure functions over plain stone objects, no DOM, so the same code runs in
// the browser and in the Node verification checks.
//
// A stone: { x, y, vx, vy, team, curl, moving, inPlay, id }
// curl is +1 (clockwise handle, curls right) or -1 (curls left).

import {
  SHEET, TEE, HACK, HOG_FAR_Y, BACK_Y, STONE_R, FRICTION, CURL_BASE,
  STOP_SPEED, RESTITUTION, SWEEP_FRICTION_FACTOR, SWEEP_CURL_FACTOR,
  WEIGHTS, distToButton,
} from './constants.js';

const DT = 1 / 120; // fixed physics step

// One physics step for a single stone. `sweeping` is true while the brush is
// on the ice ahead of this stone.
export function stepStone(stone, sweeping) {
  if (!stone.moving) return;
  const speed = Math.hypot(stone.vx, stone.vy);
  if (speed < STOP_SPEED) {
    stone.vx = 0;
    stone.vy = 0;
    stone.moving = false;
    return;
  }
  // Friction opposes motion; sweeping lowers it.
  const friction = FRICTION * (sweeping ? SWEEP_FRICTION_FACTOR : 1);
  const decel = friction * DT;
  const nx = stone.vx / speed;
  const ny = stone.vy / speed;
  const newSpeed = Math.max(0, speed - decel);
  stone.vx = nx * newSpeed;
  stone.vy = ny * newSpeed;
  // Curl: a steady lateral acceleration while the stone moves, perpendicular
  // to travel. A slow draw spends longer on the ice, so it curls far more
  // than a fast takeout — exactly like real curling. Sweeping straightens it.
  const curlScale = sweeping ? SWEEP_CURL_FACTOR : 1;
  const lat = CURL_BASE * curlScale * stone.curl;
  // Perpendicular to velocity: (-ny, nx) points left of travel.
  stone.vx += -ny * lat * DT;
  stone.vy += nx * lat * DT;
  // Integrate.
  stone.x += stone.vx * DT;
  stone.y += stone.vy * DT;
}

// Resolve elastic collisions between all moving/at-rest stones (equal mass).
// Mutates velocities in place. Returns the pairs that collided (for sound).
export function resolveCollisions(stones) {
  const hits = [];
  for (let i = 0; i < stones.length; i++) {
    const a = stones[i];
    if (!a.inPlay) continue;
    for (let j = i + 1; j < stones.length; j++) {
      const b = stones[j];
      if (!b.inPlay) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      const minDist = STONE_R * 2;
      if (dist >= minDist || dist === 0) continue;
      // Separate overlapping stones.
      const nx = dx / dist;
      const ny = dy / dist;
      const overlap = (minDist - dist) / 2;
      a.x -= nx * overlap;
      a.y -= ny * overlap;
      b.x += nx * overlap;
      b.y += ny * overlap;
      // Exchange the velocity components along the normal (equal mass).
      const avn = a.vx * nx + a.vy * ny;
      const bvn = b.vx * nx + b.vy * ny;
      const rel = avn - bvn;
      if (rel <= 0) continue; // moving apart already
      const impulse = rel * ((1 + RESTITUTION) / 2);
      a.vx -= impulse * nx;
      a.vy -= impulse * ny;
      b.vx += impulse * nx;
      b.vy += impulse * ny;
      if (Math.abs(a.vx) > STOP_SPEED || Math.abs(a.vy) > STOP_SPEED) a.moving = true;
      if (Math.abs(b.vx) > STOP_SPEED || Math.abs(b.vy) > STOP_SPEED) b.moving = true;
      hits.push([a.id, b.id]);
    }
  }
  return hits;
}

// A stone is out of play when it leaves the sheet sideways, crosses the back
// line, or stops short of the far hog line. Returns true when it is out.
export function isOutOfPlay(stone) {
  if (!stone.inPlay) return true;
  if (stone.x - STONE_R < SHEET.left || stone.x + STONE_R > SHEET.right) return true;
  if (stone.y < BACK_Y) return true;
  return false;
}

// True when a stone at rest failed to cross the far hog line (hog-line rule).
export function failedHogLine(stone) {
  return !stone.moving && stone.y > HOG_FAR_Y;
}

// Step the whole sheet one tick. `sweeping` applies to the currently sliding
// stone only (the caller passes the active stone's id).
// Returns the collision pairs from this tick (for the clack sound).
export function stepSheet(stones, sweepingStoneId, sweeping) {
  for (const s of stones) {
    if (!s.inPlay) continue;
    stepStone(s, sweeping && s.id === sweepingStoneId);
  }
  const hits = resolveCollisions(stones);
  // Mark out-of-play stones (sideways or past the back line).
  for (const s of stones) {
    if (s.inPlay && isOutOfPlay(s)) {
      s.inPlay = false;
      s.moving = false;
    }
  }
  return hits;
}

// Simulate a throw and sample its path every 1/12 s, for the aim preview.
// Returns the sampled points from the hack to where the stone stops.
export function simulatePath(angle, weight, curl, stones) {
  const clone = stones.map((s) => ({ ...s, moving: false }));
  const thrown = {
    x: HACK.x, y: HACK.y,
    vx: Math.sin(angle) * weight, vy: -Math.cos(angle) * weight,
    team: 'red', curl, moving: true, inPlay: true, id: -1,
  };
  clone.push(thrown);
  const pts = [{ x: thrown.x, y: thrown.y }];
  let steps = 0;
  while (thrown.moving && thrown.inPlay && steps < 60 * 120) {
    for (let i = 0; i < 10 && thrown.moving && thrown.inPlay; i++) {
      stepSheet(clone, -1, false);
    }
    pts.push({ x: thrown.x, y: thrown.y });
    steps += 10;
  }
  return pts;
}

// Simulate a throw from the hack with a launch angle and weight, against a
// frozen copy of the other stones, and return where the thrown stone stops
// (or leaves play). Pure: the input stones are never mutated.
// Used for the aim preview and by the AI skip to pick a line.
export function simulateThrow(angle, weight, curl, stones, sweeping = false) {
  const clone = stones.map((s) => ({ ...s, moving: false }));
  const thrown = {
    x: HACK.x, y: HACK.y,
    vx: Math.sin(angle) * weight, vy: -Math.cos(angle) * weight,
    team: 'red', curl, moving: true, inPlay: true, id: -1,
  };
  clone.push(thrown);
  let guard = 0;
  while (thrown.moving && thrown.inPlay && guard < 60 * 120) {
    stepSheet(clone, -1, false);
    guard++;
  }
  return { x: thrown.x, y: thrown.y, inPlay: thrown.inPlay, distToButton: distToButton(thrown.x, thrown.y) };
}

// Find the launch angle (radians from straight up the sheet) that lands a
// throw of the given weight and curl closest to `target` ({x, y}).
// Binary search on the angle: the curl drift is monotonic in angle, so a
// coarse-to-fine search converges fast. Returns { angle, landing }.
export function solveThrow(target, weight, curl, stones) {
  let lo = -0.5;
  let hi = 0.5;
  let best = null;
  // The stone starts at the hack; the straight line to the target is angle 0
  // only when the target is dead ahead. Search around the geometric angle.
  const geo = Math.atan2(target.x - HACK.x, HACK.y - target.y);
  lo = geo - 0.35;
  hi = geo + 0.35;
  for (let iter = 0; iter < 24; iter++) {
    const mid = (lo + hi) / 2;
    const landing = simulateThrow(mid, weight, curl, stones);
    const err = landing.x - target.x;
    if (!best || Math.abs(err) < Math.abs(best.err)) {
      best = { angle: mid, landing, err };
    }
    // If the landing is left of the target, aim further right (larger angle).
    if (err < 0) lo = mid;
    else hi = mid;
  }
  return best;
}
