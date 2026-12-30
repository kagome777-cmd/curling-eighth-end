// constants.js — one job: every number the curling game shares.
// Sheet geometry is in canvas pixels (logical 1280x900). The sheet is drawn
// top-down, vertical: the thrower starts at the hack (bottom), the house
// (tee) sits at the top.

export const CANVAS_W = 1280;
export const CANVAS_H = 900;

// Sheet bounds (ice surface inside the wooden surround). The top 64 px of
// the canvas is the HUD bar; the sheet runs below it.
export const SHEET = { left: 300, right: 980, top: 70, bottom: 895 };

// House (tee) centre and ring radii, outer to button.
export const TEE = { x: 640, y: 190 };
export const RINGS = [72, 48, 24, 12]; // 12ft, 8ft, 4ft, button

// Hack (throwing start) and key lines.
export const HACK = { x: 640, y: 840 };
export const HOG_FAR_Y = 300; // far hog line: a stone must cross it to stay in play
export const HOG_NEAR_Y = 690; // near hog line (visual only)
export const BACK_Y = 130; // back line: a stone past it is out
export const TEE_LINE_Y = 190;

// Stone geometry and physics.
export const STONE_R = 16;
export const FRICTION = 55; // px/s^2, base sliding friction on the ice
export const CURL_BASE = 3.5; // px/s^2 steady lateral accel while sliding
export const STOP_SPEED = 2; // px/s: below this a stone is at rest
export const RESTITUTION = 0.92; // stone-stone collision bounciness

// Sweeping: while sweeping, friction and curl are scaled by these factors.
export const SWEEP_FRICTION_FACTOR = 0.65;
export const SWEEP_CURL_FACTOR = 0.4;

// Throw weights: launch speed in px/s for each named weight.
export const WEIGHTS = {
  draw: 267, // reaches the button from the hack
  guard: 246, // stops in the free-guard zone
  normal: 320, // firm draw / light takeout
  takeout: 410, // hard takeout: arrives with speed to clear a stone
};

// Match structure.
export const ENDS_PER_MATCH = 8;
export const STONES_PER_TEAM_PER_END = 8;

// Free-guard zone: between the far hog line and the tee line, outside the house.
export function inFreeGuardZone(x, y) {
  const dx = x - TEE.x;
  const dy = y - TEE.y;
  const distToButton = Math.hypot(dx, dy);
  return y >= TEE_LINE_Y && y <= HOG_FAR_Y && distToButton > RINGS[0];
}

// Distance from a point to the button.
export function distToButton(x, y) {
  return Math.hypot(x - TEE.x, y - TEE.y);
}

// Is a point inside the house (counting area)?
export function inHouse(x, y) {
  return distToButton(x, y) <= RINGS[0];
}
