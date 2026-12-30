// main.js — one job: the game loop, input, and the match state machine.
// States: title → aim → slide → settle → (next stone) → endscore → next end
// → matchend. The AI skip throws on its own turn; the player aims with the
// mouse, picks a weight, and sweeps while the stone slides.
//
// Screenshot staging: ?demo=cover|aim|score|takeout pre-populates a real
// game state (the same objects play uses) so the screenshots are genuine
// renders of the game's own code at a telling moment.

import {
  CANVAS_W, CANVAS_H, HACK, TEE, STONE_R, WEIGHTS, ENDS_PER_MATCH,
  STONES_PER_TEAM_PER_END, inFreeGuardZone, distToButton,
} from './constants.js';
import { stepSheet, failedHogLine } from './physics.js';
import { createTrail, addTrailPoint, brushPosition } from './sweeping.js';
import { planThrow, DIFFICULTIES } from './ai-skip.js';
import { scoreEnd, applyEndScore, matchOver, newMatch, nextThrower } from './scoring.js';
import { shotOutcome } from './shotcall.js';
import { render } from './render.js';
import { click, clack, sweep, chime } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

const state = {
  phase: 'title', // title | aim | slide | endscore | matchend
  match: newMatch(),
  stones: [],
  stonesThrown: 0,
  turn: 'yellow', // team to throw next
  aimAngle: 0,
  weightName: 'draw',
  curl: 1,
  // The shot the skip has called for the throw being played (a weight name
  // for the player, a plan kind for the AI) — the banner names it. The
  // verdict on the stone that just settled, shown until the next throw.
  calledShot: 'draw',
  shotCallout: '',
  difficulty: 'Regional',
  difficultyIdx: 1,
  trail: createTrail(),
  message: '',
  endScore: null,
  throwSnapshot: null, // stone positions at throw time (FGZ restore)
  throwStonesThrown: 0,
  sweeping: false,
  mouse: { x: CANVAS_W / 2, y: 400 },
  aiTimer: 0,
  slidingStone: null,
  lastTs: 0,
};

let nextStoneId = 1;

function newStone(team, x, y) {
  return {
    id: nextStoneId++, x, y, vx: 0, vy: 0,
    team, curl: state.curl, moving: false, inPlay: true,
  };
}

// Snapshot stone positions before a throw (for the free-guard-zone rule).
function snapshotStones() {
  return state.stones.map((s) => ({ id: s.id, x: s.x, y: s.y, team: s.team, inPlay: s.inPlay }));
}

// Free-guard-zone rule: during the first four stones of an end, every guard
// in the zone that is knocked out of play is restored and the shooter is
// removed. Returns true when at least one guard was restored.
function enforceFreeGuardZone() {
  if (state.throwStonesThrown >= 4) return false;
  const shot = state.slidingStone;
  let restored = 0;
  for (const snap of state.throwSnapshot) {
    if (!snap.inPlay) continue;
    if (!inFreeGuardZone(snap.x, snap.y)) continue;
    const stone = state.stones.find((s) => s.id === snap.id);
    if (stone && !stone.inPlay) {
      stone.x = snap.x;
      stone.y = snap.y;
      stone.vx = 0;
      stone.vy = 0;
      stone.inPlay = true;
      stone.moving = false;
      restored += 1;
    }
  }
  if (restored > 0) {
    if (shot) {
      shot.inPlay = false;
      shot.moving = false;
    }
    const guardWord = restored === 1 ? 'guard' : 'guards';
    state.message = `FREE-GUARD ZONE — ${guardWord} restored, shooter removed`;
    return true;
  }
  return false;
}

// Throw a stone for `team` with a launch angle, weight and curl.
function throwStone(team, angle, weight, curl) {
  const stone = newStone(team, HACK.x, HACK.y);
  stone.vx = Math.sin(angle) * weight;
  stone.vy = -Math.cos(angle) * weight;
  stone.curl = curl;
  stone.moving = true;
  state.stones.push(stone);
  state.slidingStone = stone;
  state.throwSnapshot = snapshotStones();
  state.throwStonesThrown = state.stonesThrown;
  state.stonesThrown += 1;
  state.phase = 'slide';
  state.shotCallout = ''; // the last verdict is replaced by the new shot
  state.message = team === 'red' ? 'RED stone sliding — hold S to sweep' : 'YELLOW stone sliding';
  click();
}

// The player throws from the current aim.
function playerThrow() {
  if (state.phase !== 'aim' || state.turn !== 'red') return;
  state.calledShot = state.weightName;
  throwStone('red', state.aimAngle, WEIGHTS[state.weightName], state.curl);
}

// The AI skip throws on its turn.
function aiThrow() {
  const plan = planThrow({
    stones: state.stones,
    stonesThrown: state.stonesThrown,
    hammer: state.match.hammer,
    aiTeam: 'yellow',
    difficulty: state.difficulty,
  });
  state.calledShot = plan.kind;
  state.message = `YELLOW skip calls a ${plan.kind}`;
  throwStone('yellow', plan.angle, plan.weight, plan.curl);
}

// After all stones stop moving: hog-line removals, FGZ enforcement, then the
// next throw — or the end score when 16 stones are down. A rule message
// (hog line / free-guard zone) is preserved, not overwritten by the
// "to throw" message.
function settleEnd() {
  let ruleMessage = false;
  for (const s of state.stones) {
    if (s.inPlay && failedHogLine(s)) {
      s.inPlay = false;
      state.message = 'HOG LINE — stone did not cross, removed';
      ruleMessage = true;
    }
  }
  if (enforceFreeGuardZone()) ruleMessage = true;
  state.slidingStone = null;
  sweep(false);
  // The verdict on the stone that just settled — the broadcast callout,
  // shown in the banner until the next throw. A removed stone gets none.
  const settled = state.stones[state.stones.length - 1];
  state.shotCallout = shotOutcome(state.stones, settled) || '';
  if (state.stonesThrown >= STONES_PER_TEAM_PER_END * 2) {
    const endScore = scoreEnd(state.stones);
    state.endScore = endScore;
    applyEndScore(state.match, endScore);
    state.phase = 'endscore';
    chime();
    return;
  }
  state.turn = nextThrower(state.match, state.stonesThrown);
  state.phase = 'aim';
  if (!ruleMessage) {
    state.message = state.turn === 'red' ? 'RED to throw' : 'YELLOW to throw';
  }
}

function nextEnd() {
  if (matchOver(state.match)) {
    state.phase = 'matchend';
    return;
  }
  state.stones = [];
  state.stonesThrown = 0;
  state.trail = createTrail();
  state.turn = nextThrower(state.match, 0);
  state.phase = 'aim';
  state.calledShot = 'draw';
  state.shotCallout = '';
  state.message = state.turn === 'red' ? 'RED to throw' : 'YELLOW to throw';
}

function restartMatch() {
  state.match = newMatch();
  state.stones = [];
  state.stonesThrown = 0;
  state.trail = createTrail();
  state.turn = nextThrower(state.match, 0);
  state.phase = 'aim';
  state.calledShot = 'draw';
  state.shotCallout = '';
  state.message = state.turn === 'red' ? 'RED to throw' : 'YELLOW to throw';
}

// Pick a weight: the weight IS the called shot (draw/guard/normal/takeout),
// so the banner names it at once.
function setWeight(name) {
  state.weightName = name;
  state.calledShot = name;
}

// --- Input ---

function aimFromMouse() {
  const dx = state.mouse.x - HACK.x;
  const dy = HACK.y - state.mouse.y;
  // Clamp the aim to a sensible cone around straight up the sheet.
  let angle = Math.atan2(dx, dy);
  angle = Math.max(-0.45, Math.min(0.45, angle));
  state.aimAngle = angle;
}

canvas.addEventListener('mousemove', (e) => {
  const r = canvas.getBoundingClientRect();
  state.mouse.x = ((e.clientX - r.left) / r.width) * CANVAS_W;
  state.mouse.y = ((e.clientY - r.top) / r.height) * CANVAS_H;
  if (state.phase === 'aim') aimFromMouse();
});

canvas.addEventListener('mousedown', (e) => {
  if (state.phase === 'title') {
    restartMatch();
    return;
  }
  if (state.phase === 'aim' && state.turn === 'red') {
    // Clicking throws the stone (aim follows the mouse).
    aimFromMouse();
    playerThrow();
    return;
  }
  if (state.phase === 'slide') {
    state.sweeping = true;
    sweep(true);
  }
});

window.addEventListener('mouseup', () => {
  if (state.sweeping) {
    state.sweeping = false;
    sweep(false);
  }
});

window.addEventListener('keydown', (e) => {
  if (e.key === ' ') {
    e.preventDefault();
    if (state.phase === 'title') restartMatch();
    else if (state.phase === 'aim') playerThrow();
  }
  if (e.key === 's' || e.key === 'S') {
    if (state.phase === 'slide' && !state.sweeping) {
      state.sweeping = true;
      sweep(true);
    }
  }
  if (e.key === 'h' || e.key === 'H') {
    state.curl = -state.curl;
  }
  if (e.key === 'd' || e.key === 'D') {
    state.difficultyIdx = (state.difficultyIdx + 1) % DIFFICULTIES.length;
    state.difficulty = DIFFICULTIES[state.difficultyIdx];
    state.message = `AI skip: ${state.difficulty}`;
  }
  if (e.key === '1') setWeight('draw');
  if (e.key === '2') setWeight('guard');
  if (e.key === '3') setWeight('normal');
  if (e.key === '4') setWeight('takeout');
  if (e.key === 'ArrowLeft') state.aimAngle = Math.max(-0.45, state.aimAngle - 0.02);
  if (e.key === 'ArrowRight') state.aimAngle = Math.min(0.45, state.aimAngle + 0.02);
  if (e.key === 'ArrowUp') {
    const order = ['draw', 'guard', 'normal', 'takeout'];
    const i = order.indexOf(state.weightName);
    setWeight(order[Math.min(order.length - 1, i + 1)]);
  }
  if (e.key === 'ArrowDown') {
    const order = ['draw', 'guard', 'normal', 'takeout'];
    const i = order.indexOf(state.weightName);
    setWeight(order[Math.max(0, i - 1)]);
  }
  if (e.key === 'n' || e.key === 'N') {
    if (state.phase === 'endscore') nextEnd();
  }
  if (e.key === 'r' || e.key === 'R') {
    if (state.phase === 'matchend' || state.phase === 'endscore') restartMatch();
  }
});

window.addEventListener('keyup', (e) => {
  if ((e.key === 's' || e.key === 'S') && state.sweeping) {
    state.sweeping = false;
    sweep(false);
  }
});

// --- Demo states for screenshots (?demo=cover|aim|score|takeout) ---
// Each one builds a real game state with the same objects play uses, at a
// telling moment. No fake pixels: the renderer draws the live state.

function demoStones(list) {
  return list.map(([team, x, y, curl]) => {
    const s = newStone(team, x, y);
    s.curl = curl || 1;
    return s;
  });
}

function applyDemo(kind) {
  state.phase = 'aim';
  state.turn = 'red';
  if (kind === 'cover') {
    // END 8 — the final end, the title's own climax: tied 4–4, the hammer
    // stone sliding, both teams' stones crowded in and around the house.
    // Hammer is YELLOW, so RED threw first: 15 stones down means 8 red and
    // 7 yellow thrown, and the 16th (sliding) stone is YELLOW's hammer stone.
    // 11 stones stand (6 red, 5 yellow); 4 were removed. Stones left: RED 0,
    // YELLOW 1 — the hammer stone in flight. Turn-order-consistent by the
    // same count the stonesLeft check proves.
    state.match = { end: 8, hammer: 'yellow', score: { red: 4, yellow: 4 } };
    state.stonesThrown = 15;
    state.stones = demoStones([
      ['red', 640, 184, 1],
      ['yellow', 668, 206, -1],
      ['red', 610, 218, 1],
      ['yellow', 694, 176, 1],
      ['red', 596, 254, -1],
      ['yellow', 720, 244, 1],
      ['red', 664, 244, 1],
      ['yellow', 566, 238, -1],
      ['red', 702, 274, 1],
      ['yellow', 640, 270, 1],
      ['red', 614, 164, -1],
    ]);
    const sliding = newStone('yellow', 622, 520);
    sliding.vx = 6;
    sliding.vy = -95;
    sliding.curl = 1;
    sliding.moving = true;
    state.stones.push(sliding);
    state.slidingStone = sliding;
    state.phase = 'slide';
    state.sweeping = true;
    state.calledShot = 'draw';
    const now = performance.now();
    for (let i = 0; i < 26; i++) {
      addTrailPoint(state.trail, 606 + i * 0.7, 830 - i * 12, now - (26 - i) * 240);
    }
    state.message = 'HAMMER STONE — FINAL END, TIED 4–4';
  } else if (kind === 'aim') {
    // End 1, player aiming: curl arrow, weight meter, predicted path.
    // Hammer is YELLOW, so RED (non-hammer) throws first: 0 stones down,
    // RED to throw, stones left R8/Y8 — turn-order-consistent.
    state.match = { end: 1, hammer: 'yellow', score: { red: 0, yellow: 0 } };
    state.stonesThrown = 0;
    state.stones = [];
    state.aimAngle = -0.06;
    state.weightName = 'draw';
    state.calledShot = 'draw';
    state.curl = 1;
    state.message = 'RED to throw — aim with the mouse';
  } else if (kind === 'score') {
    // End 2 scored: red takes 2, HUD and end-score panel visible.
    state.match = { end: 3, hammer: 'yellow', score: { red: 2, yellow: 0 } };
    state.stonesThrown = 16;
    state.stones = demoStones([
      ['red', 634, 210, 1],
      ['red', 668, 214, -1],
      ['yellow', 612, 238, 1],
      ['red', 700, 250, 1],
    ]);
    state.endScore = { red: 2, yellow: 0, scoringTeam: 'red' };
    state.shotCallout = 'SHOT ROCK';
    state.phase = 'endscore';
  } else if (kind === 'takeout') {
    // End 5, crowded house: yellow about to take out the red shot rock.
    state.match = { end: 5, hammer: 'yellow', score: { red: 3, yellow: 4 } };
    state.stonesThrown = 11;
    state.stones = demoStones([
      ['red', 640, 186, 1],
      ['yellow', 676, 208, -1],
      ['red', 604, 226, 1],
      ['yellow', 716, 240, 1],
      ['red', 584, 254, -1],
      ['yellow', 660, 262, 1],
      ['red', 730, 180, 1],
      ['yellow', 596, 168, -1],
    ]);
    state.turn = 'yellow';
    state.calledShot = 'takeout';
    state.message = 'YELLOW skip calls a takeout';
  }
}

// --- Game loop ---

// In demo mode (screenshots) the staged moment is frozen: no physics, no
// AI throws. The renderer still draws the live state — the staged stones,
// trail and HUD are the game's own objects, drawn by its own code.
const DEMO = !!new URLSearchParams(window.location.search).get('demo');

function frame(ts) {
  const dt = Math.min(0.05, (ts - state.lastTs) / 1000 || 0.016);
  state.lastTs = ts;

  if (!DEMO && state.phase === 'slide') {
    const sliding = state.slidingStone;
    if (sliding) {
      if (state.sweeping) {
        const bp = brushPosition(sliding);
        addTrailPoint(state.trail, bp.x, bp.y, ts);
      }
      const hits = stepSheet(state.stones, sliding.id, state.sweeping);
      if (hits.length > 0) clack(60);
      // Settle only once every stone on the sheet has come to rest.
      const anyMoving = state.stones.some((s) => s.moving);
      if (!anyMoving) settleEnd();
    } else {
      settleEnd();
    }
  }

  if (!DEMO && state.phase === 'aim' && state.turn === 'yellow') {
    state.aiTimer += dt;
    if (state.aiTimer > 0.9) {
      state.aiTimer = 0;
      aiThrow();
    }
  } else {
    state.aiTimer = 0;
  }

  render(ctx, state, ts);
  requestAnimationFrame(frame);
}

// Debug/test handle: the live state, for the verification play-through.
// Harmless in play; the game never reads it.
window.__eighthEnd = state;

// Boot.
const params = new URLSearchParams(window.location.search);
const demo = params.get('demo');
if (demo) {
  applyDemo(demo);
  state.message = state.message || '';
} else {
  state.turn = 'yellow'; // title screen; first throw decided on start
}
requestAnimationFrame(frame);
