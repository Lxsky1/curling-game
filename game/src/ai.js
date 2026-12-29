// ai.js — the opposing skip. It reads the house the way a curler does:
// take out the shot stone when behind in the end, draw to the button
// when the house is open, guard its own shot stone late, and peel guards
// when it holds the hammer. Every plan is a real angle/weight/handle
// triple fed through the same physics the player uses, with human error.

import { HACK, HOUSE, FRICTION, powerToSpeed, distToButton } from './physics.js';
import { houseStones, otherTeam } from './scoring.js';

/** Weight whose unswept stone stops after travelling `distance` px. */
function weightForDistance(distance) {
  const speed = Math.sqrt(2 * FRICTION * Math.max(60, distance));
  // Invert powerToSpeed: speed = 140 + power/100 * 485.
  return Math.max(8, Math.min(100, ((speed - 140) / 485) * 100));
}

function aimAt(x, y, spin) {
  // Aim a little wide of the target: the handle will curl the stone back.
  const base = Math.atan2(y - HACK.y, x - HACK.x);
  return base - spin * 0.028;
}

/**
 * Plan one AI delivery. `state` carries stones, hammer, thrown counts
 * and scores; `rand` is a () => [0,1) source. Returns the shot plus a
 * call the banner can announce ("Yellow calls the take-out…").
 */
export function planAiShot(state, rand) {
  const team = 'yellow';
  const foe = otherTeam(team);
  const ranked = houseStones(state.stones);
  const shot = ranked[0]?.stone ?? null;
  const thrownByAi = state.thrown[team];
  const lastStone = thrownByAi === 7;
  const hasHammer = state.hammer === team;
  const err = () => (rand() - 0.5) * 2; // -1..1 human wobble

  let plan;
  if (shot && shot.team === foe && (ranked.filter((r) => r.stone.team === foe).length >= 2 || lastStone || rand() < 0.72)) {
    // Take-out: hit the shot stone nose-on with firm weight.
    const spin = shot.y <= HOUSE.y ? 1 : -1;
    plan = {
      kind: 'takeout', spin,
      angle: aimAt(shot.x, shot.y, spin),
      power: weightForDistance(Math.hypot(shot.x - HACK.x, shot.y - HACK.y)) + 30,
      call: 'Yellow calls the take-out — clear the shot stone!',
    };
  } else if (shot && shot.team === team && thrownByAi >= 4 && rand() < 0.65) {
    // Guard: park one in front of its own shot stone.
    const gx = shot.x - 150, gy = shot.y + (shot.y <= HOUSE.y ? -14 : 14);
    const spin = gy <= HOUSE.y ? -1 : 1;
    plan = {
      kind: 'guard', spin,
      angle: aimAt(gx, gy, spin),
      power: weightForDistance(Math.hypot(gx - HACK.x, gy - HACK.y)),
      call: 'Yellow throws a guard in front of the house.',
    };
  } else if (!shot && !hasHammer && thrownByAi === 0) {
    // Without hammer, open with a centre guard to build behind.
    const spin = rand() < 0.5 ? 1 : -1;
    plan = {
      kind: 'guard', spin,
      angle: aimAt(HOUSE.x - 190, HOUSE.y + spin * 26, spin),
      power: weightForDistance(HOUSE.x - 190 - HACK.x),
      call: 'Yellow opens with a centre guard.',
    };
  } else {
    // Draw: come to rest on or just behind the button, top of the house
    // when it needs to out-count, buried when it already sits shot.
    const bury = shot && shot.team === team;
    const tx = HOUSE.x + (bury ? 34 : 6) + err() * 16;
    const ty = HOUSE.y + err() * 30;
    const spin = ty <= HOUSE.y ? 1 : -1;
    plan = {
      kind: 'draw', spin,
      angle: aimAt(tx, ty, spin),
      power: weightForDistance(Math.hypot(tx - HACK.x, ty - HACK.y)),
      call: lastStone && hasHammer
        ? 'Hammer stone — Yellow draws for the end…'
        : 'Yellow draws toward the button.',
    };
  }

  // Execution error: small on line, small on weight, never superhuman.
  plan.angle += err() * 0.0062;
  plan.power = Math.max(10, Math.min(100, plan.power + err() * 3.4));
  plan.sweepPlan = rand() < 0.55; // sometimes the sweepers save the shot
  return plan;
}

/** How close the AI's best stone sits, for banner colour after a shot. */
export function aiBestDistance(state) {
  const mine = state.stones.filter((s) => !s.removed && s.team === 'yellow');
  if (!mine.length) return Infinity;
  return Math.min(...mine.map(distToButton));
}

export { powerToSpeed };
