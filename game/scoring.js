// scoring.js — one job: who scores, how much, and who holds the hammer.
// Pure functions over stone lists and match state, no DOM.

import { ENDS_PER_MATCH, STONES_PER_TEAM_PER_END, distToButton, inHouse } from './constants.js';

// Score one end. Returns { red, yellow, scoringTeam } where scoringTeam is
// 'red' | 'yellow' | null (blank end). Only stones inside the house count;
// a team scores one point per stone closer to the button than the foe's
// closest stone.
export function scoreEnd(stones) {
  const inPlay = stones.filter((s) => s.inPlay && inHouse(s.x, s.y));
  let redBest = Infinity;
  let yellowBest = Infinity;
  for (const s of inPlay) {
    const d = distToButton(s.x, s.y);
    if (s.team === 'red') redBest = Math.min(redBest, d);
    else yellowBest = Math.min(yellowBest, d);
  }
  if (redBest === Infinity && yellowBest === Infinity) {
    return { red: 0, yellow: 0, scoringTeam: null };
  }
  // An exact tie (both finite, equal distance) scores for nobody: a blank
  // end, hammer unchanged. Float physics makes it near-impossible, but the
  // fall-through used to hand the hammer to the wrong team.
  if (redBest === yellowBest) {
    return { red: 0, yellow: 0, scoringTeam: null };
  }
  if (redBest < yellowBest) {
    const red = inPlay.filter((s) => s.team === 'red' && distToButton(s.x, s.y) < yellowBest).length;
    return { red, yellow: 0, scoringTeam: 'red' };
  }
  const yellow = inPlay.filter((s) => s.team === 'yellow' && distToButton(s.x, s.y) < redBest).length;
  return { red: 0, yellow, scoringTeam: 'yellow' };
}

// Apply an end's score to the match state and work out the next hammer.
// Standard rule: the team that did NOT score takes the hammer; on a blank
// end the hammer stays where it was.
export function applyEndScore(match, endScore) {
  match.score.red += endScore.red;
  match.score.yellow += endScore.yellow;
  if (endScore.scoringTeam === 'red') match.hammer = 'yellow';
  else if (endScore.scoringTeam === 'yellow') match.hammer = 'red';
  // Blank end: hammer unchanged.
  match.end += 1;
  return match;
}

// True when the match is over after `match.end` ends have been played.
// A tie after 8 ends goes to an extra end.
export function matchOver(match) {
  if (match.end < ENDS_PER_MATCH) return false;
  return match.score.red !== match.score.yellow;
}

// The winner once the match is over ('red' | 'yellow' | null).
export function matchWinner(match) {
  if (!matchOver(match)) return null;
  return match.score.red > match.score.yellow ? 'red' : 'yellow';
}

// Fresh match state. RED (the player) holds the hammer in end 1.
export function newMatch() {
  return { end: 1, hammer: 'red', score: { red: 0, yellow: 0 } };
}

// Stones left per team after `stonesThrown` throws in this end. The first
// thrower is the non-hammer team, so the split depends on the hammer:
// assuming RED throws first is wrong whenever RED holds the hammer.
export function stonesLeft(match, stonesThrown) {
  const first = match.hammer === 'red' ? 'yellow' : 'red';
  const firstThrown = Math.ceil(stonesThrown / 2);
  const secondThrown = Math.floor(stonesThrown / 2);
  return {
    red: STONES_PER_TEAM_PER_END - (first === 'red' ? firstThrown : secondThrown),
    yellow: STONES_PER_TEAM_PER_END - (first === 'yellow' ? firstThrown : secondThrown),
  };
}

// Which team throws next in this end? The hammer team throws last, so the
// non-hammer team throws first; the teams then alternate one stone each.
export function nextThrower(match, stonesThrown) {
  const first = match.hammer === 'red' ? 'yellow' : 'red';
  const second = match.hammer;
  return stonesThrown % 2 === 0 ? first : second;
}
