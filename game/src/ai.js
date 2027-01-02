// ai.js — the opposing skip. It reads the house the way a curler does:
// take out the shot stone when behind in the end, draw to the button
// when the house is open, guard its own shot stone late, and peel guards
// when it holds the hammer. Every plan is a real angle/weight/handle
// triple fed through the same physics the player uses, with human error.

import {
  HACK, HOUSE, FRICTION, powerToSpeed, distToButton,
  createStone, launchStone, stepStones, anyMoving, removalReason,
} from './physics.js';
import { houseStones, otherTeam, scoreEnd } from './scoring.js';

/** Three skips to play against. Rookie wobbles and rarely sweeps;
 *  Champion reads the house by simulating candidate shots through
 *  the real physics and picking the line that scores best. */
export const DIFFICULTIES = {
  rookie: { id: 'rookie', label: 'ROOKIE', error: 2.4, sweepChance: 0.22, candidates: 0 },
  pro: { id: 'pro', label: 'PRO', error: 1.0, sweepChance: 0.55, candidates: 6 },
  champion: { id: 'champion', label: 'CHAMPION', error: 0.42, sweepChance: 0.9, candidates: 20 },
};
export const DIFFICULTY_ORDER = ['rookie', 'pro', 'champion'];

/** Simulate one candidate delivery on cloned stones; value the house
 *  it leaves: counting stones dominate, then who sits shot, then how
 *  close each side's best stone lies. Higher is better for Yellow. */
function simulateCandidate(state, plan) {
  const stones = state.stones.filter((s) => !s.removed).map((s) => ({ ...s, moving: false, vx: 0, vy: 0 }));
  const thrown = createStone('yellow', HACK.x, HACK.y);
  launchStone(thrown, plan.angle, plan.power, plan.spin);
  stones.push(thrown);
  for (let t = 0; t < 12 && anyMoving(stones); t += 1 / 60) {
    stepStones(stones, 1 / 60, plan.sweepPlan ? 0.85 : 0, thrown.id);
  }
  for (const s of stones) if (!s.removed && removalReason(s)) s.removed = true;
  const result = scoreEnd(stones);
  const ranked = houseStones(stones);
  const bestYellow = ranked.find((r) => r.stone.team === 'yellow')?.dist ?? 220;
  const bestRed = ranked.find((r) => r.stone.team === 'red')?.dist ?? 220;
  let value = -bestYellow * 0.35 + bestRed * 0.22;
  if (result.team === 'yellow') value += 120 + result.points * 55;
  if (result.team === 'red') value -= 120 + result.points * 55;
  if (ranked[0]?.stone.team === 'yellow') value += 45;
  return value;
}

/** Try small line/weight variations of the called shot and keep the
 *  one the simulation likes best (the skip reading the ice). */
function refineBySimulation(state, plan, count) {
  let best = plan;
  let bestValue = simulateCandidate(state, plan);
  const offsets = [
    [-0.006, 0], [0.006, 0], [0, -3], [0, 3], [-0.012, 2], [0.012, 2],
    [-0.004, -5], [0.004, 5], [0, -7], [0, 7], [-0.018, 4], [0.018, 4],
    [-0.009, -3], [0.009, -3], [-0.003, 9], [0.003, -9], [0, 12],
    [-0.024, 6], [0.024, 6], [0, -11],
  ];
  for (const [da, dp] of offsets.slice(0, count)) {
    const candidate = {
      ...plan,
      angle: plan.angle + da,
      power: Math.max(10, Math.min(100, plan.power + dp)),
    };
    const value = simulateCandidate(state, candidate);
    if (value > bestValue) { best = candidate; bestValue = value; }
  }
  return best;
}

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
export function planAiShot(state, rand, difficulty = 'pro') {
  const level = DIFFICULTIES[difficulty] ?? DIFFICULTIES.pro;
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

  plan.sweepPlan = rand() < level.sweepChance;
  // Pro and Champion read the ice: simulate candidate lines first.
  if (level.candidates > 0) plan = refineBySimulation(state, plan, level.candidates);
  // Execution error, scaled by level: Rookie wobbles, Champion is metronomic.
  plan.angle += err() * 0.0062 * level.error;
  plan.power = Math.max(10, Math.min(100, plan.power + err() * 3.4 * level.error));
  plan.difficulty = level.id;
  return plan;
}

/** How close the AI's best stone sits, for banner colour after a shot. */
export function aiBestDistance(state) {
  const mine = state.stones.filter((s) => !s.removed && s.team === 'yellow');
  if (!mine.length) return Infinity;
  return Math.min(...mine.map(distToButton));
}

export { powerToSpeed };
