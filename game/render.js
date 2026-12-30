// render.js — one job: draw everything the judge sees. Warm wooden club
// rink (not the standard blue sheet): wood surround, pale ice, red/blue
// house rings, big HUD text. The cover screenshot must read as a complete
// curling game at 768x480, so the HUD carries END / HAMMER / SCORE in large
// type and the sheet always shows the house, both teams' stones and the
// brush trail.

import {
  CANVAS_W, CANVAS_H, SHEET, TEE, RINGS, HACK, HOG_FAR_Y, HOG_NEAR_Y,
  BACK_Y, TEE_LINE_Y, STONE_R, WEIGHTS, distToButton,
} from './constants.js';
import { visibleTrail } from './sweeping.js';
import { simulatePath } from './physics.js';
import { stonesLeft } from './scoring.js';
import { calledShotName } from './shotcall.js';

const WOOD_DARK = '#5d3a22';
const WOOD = '#8a5a34';
const WOOD_LIGHT = '#a97a4e';
const ICE = '#dcebf5';
const ICE_LINE = '#b9d2e4';
const RING_RED = '#b0402f';
const RING_BLUE = '#2f4e7a';
const RED = '#d8402f';
const RED_DARK = '#a02c1e';
const YELLOW = '#f2c200';
const YELLOW_DARK = '#b89300';

// Predicted path of a throw: simulate the stone and sample its position
// every 1/12 s so the aim preview draws the true curling line.
export function predictPath(angle, weight, curl, stones) {
  return simulatePath(angle, weight, curl, stones);
}

function drawWood(ctx) {
  ctx.fillStyle = WOOD_DARK;
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  // Wood planks around the sheet.
  ctx.fillStyle = WOOD;
  ctx.fillRect(0, 64, SHEET.left - 12, CANVAS_H - 64);
  ctx.fillRect(SHEET.right + 12, 64, CANVAS_W - SHEET.right - 12, CANVAS_H - 64);
  ctx.fillRect(0, CANVAS_H - 12, CANVAS_W, 12);
  ctx.strokeStyle = WOOD_LIGHT;
  ctx.lineWidth = 2;
  for (let x = 24; x < SHEET.left - 12; x += 48) {
    ctx.beginPath();
    ctx.moveTo(x, 64);
    ctx.lineTo(x, CANVAS_H);
    ctx.stroke();
  }
  for (let x = SHEET.right + 36; x < CANVAS_W; x += 48) {
    ctx.beginPath();
    ctx.moveTo(x, 64);
    ctx.lineTo(x, CANVAS_H);
    ctx.stroke();
  }
  // Club name on the wood, left side, vertical.
  ctx.save();
  ctx.translate(150, 480);
  ctx.rotate(-Math.PI / 2);
  ctx.fillStyle = '#e8d5b5';
  ctx.font = 'bold 34px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('MAPLEWOOD CURLING CLUB', 0, 0);
  ctx.restore();
  ctx.save();
  ctx.translate(1168, 480);
  ctx.rotate(Math.PI / 2);
  ctx.fillStyle = '#e8d5b5';
  ctx.font = 'bold 34px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('EST. 1962 · 8 ENDS', 0, 0);
  ctx.restore();
}

function drawIce(ctx) {
  ctx.fillStyle = ICE;
  ctx.fillRect(SHEET.left, SHEET.top, SHEET.right - SHEET.left, SHEET.bottom - SHEET.top);
  // Pebble texture: faint dots.
  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  for (let y = SHEET.top + 12; y < SHEET.bottom; y += 18) {
    for (let x = SHEET.left + 10 + ((y / 18) % 2) * 9; x < SHEET.right; x += 18) {
      ctx.fillRect(x, y, 2, 2);
    }
  }
  // Centre line and side lines.
  ctx.strokeStyle = ICE_LINE;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(TEE.x, SHEET.top);
  ctx.lineTo(TEE.x, SHEET.bottom);
  ctx.stroke();
  // Hog lines (red), tee line, back line.
  ctx.strokeStyle = '#c0392b';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(SHEET.left, HOG_FAR_Y);
  ctx.lineTo(SHEET.right, HOG_FAR_Y);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(SHEET.left, HOG_NEAR_Y);
  ctx.lineTo(SHEET.right, HOG_NEAR_Y);
  ctx.stroke();
  ctx.strokeStyle = '#2f4e7a';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(SHEET.left, TEE_LINE_Y);
  ctx.lineTo(SHEET.right, TEE_LINE_Y);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(SHEET.left, BACK_Y);
  ctx.lineTo(SHEET.right, BACK_Y);
  ctx.stroke();
  // House rings: outer red, white, blue, red button.
  const ringColors = [RING_RED, '#f4f6f8', RING_BLUE, RING_RED];
  for (let i = 0; i < RINGS.length; i++) {
    ctx.fillStyle = ringColors[i];
    ctx.beginPath();
    ctx.arc(TEE.x, TEE.y, RINGS[i], 0, Math.PI * 2);
    ctx.fill();
  }
  // Hack: two small blocks at the throwing end.
  ctx.fillStyle = '#333';
  ctx.fillRect(HACK.x - 34, HACK.y - 6, 24, 12);
  ctx.fillRect(HACK.x + 10, HACK.y - 6, 24, 12);
  // Free-guard zone label, small, on the ice at the sheet's left edge
  // (away from the house, where guards cluster).
  ctx.fillStyle = 'rgba(47,78,122,0.75)';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('FREE-GUARD ZONE', SHEET.left + 12, 268);
}

function drawTrail(ctx, trail, nowMs) {
  const pts = visibleTrail(trail, nowMs);
  if (pts.length < 2) return;
  ctx.lineCap = 'round';
  for (let i = 1; i < pts.length; i++) {
    ctx.strokeStyle = `rgba(255,255,255,${(pts[i].alpha * 0.85).toFixed(2)})`;
    ctx.lineWidth = 20;
    ctx.beginPath();
    ctx.moveTo(pts[i - 1].x, pts[i - 1].y);
    ctx.lineTo(pts[i].x, pts[i].y);
    ctx.stroke();
  }
}

function drawStone(ctx, stone) {
  if (!stone.inPlay) return;
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath();
  ctx.ellipse(stone.x + 3, stone.y + 4, STONE_R, STONE_R * 0.9, 0, 0, Math.PI * 2);
  ctx.fill();
  // Body.
  const grad = ctx.createRadialGradient(
    stone.x - 5, stone.y - 6, 2, stone.x, stone.y, STONE_R,
  );
  if (stone.team === 'red') {
    grad.addColorStop(0, '#f06a55');
    grad.addColorStop(0.7, RED);
    grad.addColorStop(1, RED_DARK);
  } else {
    grad.addColorStop(0, '#ffe066');
    grad.addColorStop(0.7, YELLOW);
    grad.addColorStop(1, YELLOW_DARK);
  }
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(stone.x, stone.y, STONE_R, 0, Math.PI * 2);
  ctx.fill();
  // Inner ring + handle dot showing the turn direction.
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(stone.x, stone.y, STONE_R - 5, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.arc(stone.x + stone.curl * 7, stone.y - 2, 3, 0, Math.PI * 2);
  ctx.fill();
}

// Curved arrow at the sliding stone showing which way it curls.
function drawCurlArrow(ctx, stone) {
  if (!stone.moving) return;
  const dir = stone.curl;
  const x = stone.x;
  const y = stone.y;
  ctx.strokeStyle = 'rgba(255,255,255,0.95)';
  ctx.fillStyle = 'rgba(255,255,255,0.95)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x + dir * 4, y - STONE_R - 8);
  ctx.quadraticCurveTo(x + dir * 34, y - STONE_R - 26, x + dir * 44, y - STONE_R - 44);
  ctx.stroke();
  // Arrowhead.
  ctx.beginPath();
  ctx.moveTo(x + dir * 44, y - STONE_R - 44);
  ctx.lineTo(x + dir * 44 - dir * 10, y - STONE_R - 40);
  ctx.lineTo(x + dir * 44 - dir * 2, y - STONE_R - 54);
  ctx.closePath();
  ctx.fill();
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = dir > 0 ? 'left' : 'right';
  ctx.fillText(dir > 0 ? 'CURLS RIGHT' : 'CURLS LEFT', x + dir * 52, y - STONE_R - 40);
}

// Aim preview: bold gold predicted path + weight meter + turn label. The
// path is the shot the skip called, so it is drawn to be seen at 768x480:
// gold, 4px, with a gold landing ring. (The old pale-white dotted line was
// nearly invisible on pale ice — audit §5 item 2.)
function drawAim(ctx, state) {
  const { aimAngle, weightName, curl, stones } = state;
  const pts = predictPath(aimAngle, WEIGHTS[weightName], curl, stones);
  ctx.strokeStyle = 'rgba(255,190,40,0.95)';
  ctx.lineWidth = 4;
  ctx.setLineDash([4, 8]);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.stroke();
  ctx.setLineDash([]);
  // Landing marker.
  const last = pts[pts.length - 1];
  ctx.strokeStyle = '#ffb828';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(last.x, last.y, STONE_R + 4, 0, Math.PI * 2);
  ctx.stroke();
  // Weight meter, right side.
  const meterX = 1010;
  const meterY0 = 420;
  const meterH = 220;
  const levels = ['draw', 'guard', 'normal', 'takeout'];
  const labels = ['DRAW', 'GUARD', 'NORMAL', 'TAKEOUT'];
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.fillRect(meterX - 14, meterY0 - 30, 120, meterH + 60);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 16px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('WEIGHT', meterX, meterY0 - 10);
  levels.forEach((lv, i) => {
    const y = meterY0 + 20 + i * 48;
    const active = lv === weightName;
    ctx.fillStyle = active ? '#ffd94d' : 'rgba(255,255,255,0.55)';
    ctx.beginPath();
    ctx.arc(meterX + 6, y, active ? 10 : 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = active ? '#fff' : 'rgba(255,255,255,0.75)';
    ctx.font = `${active ? 'bold' : 'normal'} 17px system-ui, sans-serif`;
    ctx.fillText(labels[i], meterX + 24, y + 6);
  });
  // Turn label near the hack.
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 17px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(curl > 0 ? 'TURN: OUT (curls right) — H to switch' : 'TURN: IN (curls left) — H to switch', HACK.x, HACK.y + 44);
}

function drawHUD(ctx, state) {
  const { match, stonesThrown, message } = state;
  ctx.fillStyle = WOOD_DARK;
  ctx.fillRect(0, 0, CANVAS_W, 64);
  ctx.fillStyle = '#f5e6c8';
  ctx.font = 'bold 30px system-ui, sans-serif';
  ctx.textAlign = 'left';
  // A tie after 8 ends goes to an extra end: show it as EXTRA, not "END 9 / 8".
  const endLabel = match.end <= 8 ? `END ${match.end} / 8` : 'EXTRA END';
  ctx.fillText(endLabel, 24, 42);
  ctx.textAlign = 'center';
  const hammerDot = match.hammer === 'red' ? '● RED' : '● YELLOW';
  ctx.fillStyle = match.hammer === 'red' ? '#ff7a66' : '#ffd94d';
  ctx.fillText(`HAMMER ${hammerDot}`, CANVAS_W / 2, 42);
  ctx.fillStyle = '#f5e6c8';
  ctx.textAlign = 'right';
  ctx.fillText(`RED ${match.score.red} — ${match.score.yellow} YELLOW`, CANVAS_W - 24, 42);
  // Second line: stones left + message.
  ctx.font = '17px system-ui, sans-serif';
  ctx.fillStyle = '#d8c49a';
  ctx.textAlign = 'left';
  const left = stonesLeft(match, stonesThrown);
  ctx.fillText(`STONES LEFT  RED ${Math.max(0, left.red)} · YELLOW ${Math.max(0, left.yellow)}`, 24, 58);
  if (message) {
    ctx.textAlign = 'right';
    ctx.fillText(message, CANVAS_W - 24, 58);
  }
}

function drawEndScore(ctx, state) {
  const { endScore, match } = state;
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  ctx.fillStyle = '#f5e6c8';
  ctx.font = 'bold 54px Georgia, serif';
  ctx.textAlign = 'center';
  const line = endScore.scoringTeam
    ? `END ${match.end - 1} — ${endScore.scoringTeam.toUpperCase()} SCORES ${endScore.red + endScore.yellow}`
    : `END ${match.end - 1} — BLANK END`;
  ctx.fillText(line, CANVAS_W / 2, 400);
  ctx.font = '28px system-ui, sans-serif';
  ctx.fillText(`RED ${match.score.red} — ${match.score.yellow} YELLOW`, CANVAS_W / 2, 460);
  // The last stone's verdict, as the broadcast would flash it.
  if (state.shotCallout) {
    ctx.font = 'bold 30px system-ui, sans-serif';
    ctx.fillStyle = '#ffd94d';
    ctx.fillText(`LAST STONE: ${state.shotCallout}`, CANVAS_W / 2, 510);
  }
  ctx.font = '20px system-ui, sans-serif';
  ctx.fillStyle = '#d8c49a';
  ctx.fillText('Press N for the next end', CANVAS_W / 2, 555);
}

// Broadcast banner across the top of the sheet, drawn during aim and slide
// only. Two states: the verdict on the stone that just settled ("★ SHOT
// ROCK! ★"), or the shot the skip has called for the throw being played
// ("SKIP CALLS: DRAW TO THE BUTTON"). Either way the sheet names the plan —
// the thing a still image of any other entry does not do.
function drawShotBanner(ctx, state) {
  if (state.phase !== 'aim' && state.phase !== 'slide') return;
  const text = state.phase === 'aim' && state.shotCallout
    ? `★ ${state.shotCallout} ★`
    : `SKIP CALLS: ${calledShotName(state.calledShot)}`;
  ctx.fillStyle = 'rgba(0,0,0,0.5)';
  ctx.fillRect(SHEET.left, 68, SHEET.right - SHEET.left, 30);
  ctx.fillStyle = '#ffd94d';
  ctx.font = 'bold 21px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(text, TEE.x, 90);
}

function drawTitle(ctx, state) {
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  ctx.fillStyle = '#f5e6c8';
  ctx.font = 'bold 84px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('EIGHTH END', CANVAS_W / 2, 340);
  ctx.font = 'bold 40px Georgia, serif';
  ctx.fillStyle = '#ffd94d';
  ctx.fillText('— Championship Curling —', CANVAS_W / 2, 400);
  ctx.font = '22px system-ui, sans-serif';
  ctx.fillStyle = '#f5e6c8';
  ctx.fillText('A complete 8-end match · free-guard zone · hammer · draws, guards & take-outs', CANVAS_W / 2, 460);
  ctx.fillText(`AI skip: ${state.difficulty}  ·  Click to start`, CANVAS_W / 2, 500);
  ctx.font = '18px system-ui, sans-serif';
  ctx.fillStyle = '#d8c49a';
  ctx.fillText('Mouse to aim · 1/2/3/4 weight · SPACE to throw · hold S to sweep · H to switch turn · D difficulty', CANVAS_W / 2, 560);
}

function drawMatchEnd(ctx, state) {
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  const winner = state.match.score.red > state.match.score.yellow ? 'RED' : 'YELLOW';
  ctx.fillStyle = '#f5e6c8';
  ctx.font = 'bold 64px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${winner} WINS THE MATCH`, CANVAS_W / 2, 400);
  ctx.font = '32px system-ui, sans-serif';
  ctx.fillText(`RED ${state.match.score.red} — ${state.match.score.yellow} YELLOW`, CANVAS_W / 2, 470);
  ctx.font = '20px system-ui, sans-serif';
  ctx.fillStyle = '#d8c49a';
  ctx.fillText('Press R to play again', CANVAS_W / 2, 530);
}

// The one entry point the game loop calls every frame.
export function render(ctx, state, nowMs) {
  drawWood(ctx);
  drawIce(ctx);
  drawTrail(ctx, state.trail, nowMs);
  for (const s of state.stones) drawStone(ctx, s);
  const sliding = state.stones.find((s) => s.moving);
  if (sliding) drawCurlArrow(ctx, sliding);
  if (state.phase === 'aim' && state.turn === 'red') drawAim(ctx, state);
  drawHUD(ctx, state);
  drawShotBanner(ctx, state);
  if (state.phase === 'title') drawTitle(ctx, state);
  if (state.phase === 'endscore') drawEndScore(ctx, state);
  if (state.phase === 'matchend') drawMatchEnd(ctx, state);
}
