// scoring.js — the rules of the house: who is shot stone, how many count,
// who takes the hammer into the next end, and who wins the match.

import { HOUSE, STONE_R, distToButton } from './physics.js';

export const TEAMS = {
  red: { id: 'red', name: 'RED', label: 'You · Red', main: '#d7263d', dark: '#8f1626', light: '#ff8b96' },
  yellow: { id: 'yellow', name: 'YELLOW', label: 'AI Skip · Yellow', main: '#f2b705', dark: '#9c7400', light: '#ffe08a' },
};
export const otherTeam = (team) => (team === 'red' ? 'yellow' : 'red');

/** Stones counting in the house, closest to the button first. */
export function houseStones(stones) {
  return stones
    .filter((s) => !s.removed && distToButton(s) <= HOUSE.r + STONE_R)
    .map((s) => ({ stone: s, dist: distToButton(s) }))
    .sort((a, b) => a.dist - b.dist);
}

/** The stone currently sitting shot (closest), or null on a blank house. */
export function shotStone(stones) {
  const ranked = houseStones(stones);
  return ranked.length ? ranked[0].stone : null;
}

/**
 * Score a finished end: the team with the closest stone counts one for
 * every one of its stones closer than the opponent's best. A blank end
 * (nobody in the house) scores nothing and the hammer stays put.
 */
export function scoreEnd(stones) {
  const ranked = houseStones(stones);
  if (ranked.length === 0) {
    return { team: null, points: 0, counting: [], blank: true,
             text: 'Blank end — nobody in the house. Hammer stays.' };
  }
  const winner = ranked[0].stone.team;
  const bestOther = ranked.find((r) => r.stone.team !== winner);
  const limit = bestOther ? bestOther.dist : Infinity;
  const counting = ranked.filter((r) => r.stone.team === winner && r.dist < limit);
  const points = counting.length;
  return {
    team: winner, points, counting: counting.map((r) => r.stone), blank: false,
    text: `${TEAMS[winner].name} scores ${points} — closest to the button wins the end.`,
  };
}

/**
 * Hammer for the next end: the team that did not score gets last stone.
 * On a blank end the hammer is retained, which is why skips blank ends.
 */
export function nextHammer(currentHammer, result) {
  if (result.blank || !result.team) return currentHammer;
  return otherTeam(result.team);
}

/** Throwing order within an end: non-hammer leads, hammer throws last. */
export function teamToThrow(hammer, thrownCount) {
  return thrownCount % 2 === 0 ? otherTeam(hammer) : hammer;
}

/** Match verdict after the final end (extra end breaks a tie). */
export function matchVerdict(scores) {
  if (scores.red === scores.yellow) return { winner: null, text: 'Level after eight ends — one extra end for the trophy!' };
  const winner = scores.red > scores.yellow ? 'red' : 'yellow';
  return {
    winner,
    text: winner === 'red'
      ? `You win ${scores.red}–${scores.yellow}. The trophy is yours, skip!`
      : `The AI skip wins ${scores.yellow}–${scores.red}. Shake hands and go again.`,
  };
}
