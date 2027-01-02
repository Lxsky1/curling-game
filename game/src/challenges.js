// challenges.js — the Challenge Ladder: five preset house positions,
// one stone each, judged by the real scoring rules. Draw to the
// button, take out the shot, curl around a guard, a double take-out,
// and hammer for two. Each earns up to three stars (15 in total), so
// a player can practise the exact shots a match demands.

import { createStone, distToButton, HOUSE } from './physics.js';
import { houseStones, scoreEnd } from './scoring.js';

export const CHALLENGES = [
  {
    id: 'draw', name: '1 · Draw to the Button', allowed: 1,
    goal: 'Empty house. Finish inside the red 4-foot ring.',
    target: { x: HOUSE.x, y: HOUSE.y }, power: 54, spin: 1, stones: [],
  },
  {
    id: 'takeout', name: '2 · Take Out the Shot', allowed: 1,
    goal: 'Yellow sits shot. Remove it and sit shot yourself.',
    target: { x: 1026, y: 350 }, power: 84, spin: 1,
    stones: [['yellow', 1026, 350], ['yellow', 1082, 402], ['red', 988, 298]],
  },
  {
    id: 'guard', name: '3 · Around the Guard', allowed: 1,
    goal: 'A centre guard blocks the line. Curl around it and sit shot.',
    target: { x: 1046, y: 313 }, power: 54, spin: 1,
    stones: [['yellow', 1046, 388], ['yellow', 940, 352], ['red', 1092, 334]],
  },
  {
    id: 'double', name: '4 · Double Take-Out', allowed: 1,
    goal: 'Two yellows count. Clear both from the house with one stone.',
    target: { x: 1024, y: 344 }, power: 92, spin: 1,
    stones: [['yellow', 1018, 338], ['yellow', 1054, 374], ['red', 978, 414]],
  },
  {
    id: 'hammer2', name: '5 · Hammer for Two', allowed: 1,
    goal: 'Last stone: draw-weight tap on the yellow shot, sweep it home. Score 2+.',
    target: { x: 1030, y: 370 }, power: 54, spin: 1,
    stones: [
      ['red', 1008, 328], ['red', 1066, 394], ['yellow', 1030, 356],
      ['yellow', 984, 400], ['red', 884, 356],
    ],
  },
];

const stars = (n) => Math.max(0, Math.min(3, n));

/** Place challenge `index` on the sheet and reset the turn counters. */
export function setupChallenge(state, index) {
  const c = CHALLENGES[index];
  state.challengeIndex = index;
  state.challengeResult = null;
  state.stones = c.stones.map(([team, x, y]) => createStone(team, x, y));
  state.thrown = { red: 0, yellow: 0 };
  state.turnTeam = 'red';
  state.hammer = 'red';
  state.end = index + 1;
  state.brushTrail = [];
  state.sweep = 0;
  state.activeId = null;
  state.lastResult = null;
  state.power = c.power;
  state.spin = c.spin;
  return c;
}

/**
 * Judge a finished challenge from the stones as they lie.
 * Returns { success, stars, text } — stars reward how cleanly the
 * shot was made, not just whether it scraped home.
 */
export function judgeChallenge(state) {
  const c = CHALLENGES[state.challengeIndex];
  const ranked = houseStones(state.stones);
  const shot = ranked[0]?.stone ?? null;
  const yellowIn = ranked.filter((r) => r.stone.team === 'yellow').length;
  const redIn = ranked.filter((r) => r.stone.team === 'red').length;
  const bestRed = ranked.find((r) => r.stone.team === 'red');
  let earned = 0;
  let text = '';

  if (c.id === 'draw') {
    const d = bestRed ? bestRed.dist : Infinity;
    earned = stars(d <= 20 ? 3 : d <= 40 ? 2 : d <= 79 ? 1 : 0);
    text = bestRed
      ? `Your stone rests ${Math.round(d)} px from the button${d <= 40 ? ' — inside the 4-foot!' : '.'}`
      : 'No red stone in the house. Draw weight is green on the meter.';
  } else if (c.id === 'takeout') {
    earned = stars(shot?.team === 'red' ? (yellowIn === 0 ? 3 : 2) : yellowIn === 0 ? 1 : 0);
    text = shot?.team === 'red'
      ? 'Shot stone is yours — the take-out worked.'
      : 'Yellow still sits shot. Hit it nose-on with firm weight.';
  } else if (c.id === 'guard') {
    earned = stars(shot?.team === 'red' ? (bestRed.dist <= 34 ? 3 : 2) : redIn > 0 ? 1 : 0);
    text = shot?.team === 'red'
      ? 'Around the guard and sitting shot — beautiful curl.'
      : 'The guard still protects Yellow. Aim wide, let the handle bend it in.';
  } else if (c.id === 'double') {
    const cleared = 2 - Math.min(2, yellowIn);
    earned = stars(cleared === 2 ? (redIn > 0 ? 3 : 2) : cleared);
    text = cleared === 2
      ? 'Both yellows cleared — a true double take-out!'
      : `${cleared} of 2 yellows cleared. Peel weight, through the first stone.`;
  } else if (c.id === 'hammer2') {
    const result = scoreEnd(state.stones);
    const points = result.team === 'red' ? result.points : 0;
    earned = stars(points >= 3 ? 3 : points === 2 ? 2 : points === 1 ? 1 : 0);
    text = points >= 2
      ? `RED scores ${points} with the hammer — ladder cleared in style!`
      : `RED scores ${points}. Remove the yellow shot and keep both reds counting.`;
  }

  return { success: earned >= 2, stars: earned, text, name: c.name };
}

/** Total stars banked across the ladder so far. */
export function totalStars(state) {
  return (state.challengeStars ?? []).reduce((a, b) => a + (b || 0), 0);
}
