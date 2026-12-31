// shots.js — staged screenshot scenes (?shot=slide|aim|house|score).
// Each scene is a real mid-match position built with the game's own
// stones, scores, hammer and brush trail, so a screenshot shows exactly
// what playing looks like: sheet, house, both teams, end/hammer/score.
// The seed only wiggles stone placement a few pixels; layout is fixed.

import { createStone, seededRandom, HACK, CENTER_Y } from './physics.js';
import { scoreEnd, nextHammer } from './scoring.js';

function place(state, team, x, y, rand) {
  const s = createStone(team, x + (rand() - 0.5) * 6, y + (rand() - 0.5) * 6);
  s.angle = rand() * Math.PI * 2;
  state.stones.push(s);
  return s;
}

/** A glossy swept path curving from the hack to (x, y), as brooms leave. */
function sweptPath(x, y, bend) {
  const pts = [];
  for (let i = 0; i <= 26; i++) {
    const u = i / 26;
    pts.push({
      x: HACK.x + (x - HACK.x) * u,
      y: HACK.y + (y - HACK.y) * u + Math.sin(u * Math.PI) * bend,
    });
  }
  return pts;
}

function baseMatch(state) {
  state.end = 3;
  state.scores = { red: 4, yellow: 3 };
  state.hammer = 'red';
  state.nextHammer = 'yellow';
  state.endScores = [{ red: 2, yellow: 0 }, { red: 2, yellow: 3 }];
  state.lastResult = null;
  state.verdict = null;
}

/** Cover shot: a red draw running with both sweepers hard at work. */
function stageSlide(state, rand) {
  baseMatch(state);
  state.thrown = { red: 4, yellow: 3 };
  state.turnTeam = 'red';
  state.phase = 'slide';
  place(state, 'yellow', 1016, 338, rand); // shot stone, top of the 4-foot
  place(state, 'red', 1064, 386, rand);
  place(state, 'yellow', 982, 402, rand);
  place(state, 'red', 1088, 318, rand);
  place(state, 'yellow', 884, 296, rand); // guard
  place(state, 'red', 918, 430, rand);
  place(state, 'yellow', 1052, 300, rand);
  place(state, 'red', 986, 348, rand);
  const running = place(state, 'red', 806, 318, rand);
  running.moving = true; running.vx = 300; running.vy = 14; running.spin = 1;
  state.activeId = running.id;
  state.brushTrail = sweptPath(running.x, running.y, -34);
  state.sweep = 0.92;
  state.power = 54; state.spin = 1;
  state.message = 'SWEEP! Red draw curling toward the button…';
  state.subMessage = 'Sweeping melts the pebble: less friction, straighter line, extra feet.';
}

/** Aiming: dotted prediction bending around the guard to the button. */
function stageAim(state, rand) {
  baseMatch(state);
  state.thrown = { red: 3, yellow: 4 };
  state.turnTeam = 'red';
  state.phase = 'aim';
  place(state, 'yellow', 1022, 344, rand);
  place(state, 'red', 1058, 392, rand);
  place(state, 'yellow', 976, 318, rand);
  place(state, 'red', 1096, 352, rand);
  place(state, 'yellow', 896, 330, rand); // centre guard to curl around
  place(state, 'red', 940, 452, rand);
  state.brushTrail = sweptPath(896, 330, 26);
  state.aimAngle = Math.atan2(352 - HACK.y, 1032 - HACK.x) - 0.030;
  state.power = 53; state.spin = 1; state.sweep = 0;
  state.message = 'Your stone — aim, hold SPACE for weight.';
  state.subMessage = 'Q/E picks the handle: this one curls right, around the guard. Release to deliver.';
}

/** Late end, house crowded, hammer stone to come. */
function stageHouse(state, rand) {
  baseMatch(state);
  state.end = 6;
  state.scores = { red: 6, yellow: 5 };
  state.endScores = [
    { red: 2, yellow: 0 }, { red: 0, yellow: 2 }, { red: 3, yellow: 0 },
    { red: 0, yellow: 2 }, { red: 1, yellow: 1 },
  ];
  state.thrown = { red: 7, yellow: 8 };
  state.turnTeam = 'red';
  state.phase = 'aim';
  place(state, 'yellow', 1026, 350, rand); // shot
  place(state, 'red', 1048, 378, rand);
  place(state, 'yellow', 1002, 388, rand);
  place(state, 'red', 1078, 330, rand);
  place(state, 'yellow', 958, 330, rand);
  place(state, 'red', 990, 292, rand);
  place(state, 'yellow', 1108, 398, rand);
  place(state, 'red', 884, 356, rand); // guard
  place(state, 'yellow', 920, 452, rand);
  state.brushTrail = sweptPath(990, 292, -40);
  state.aimAngle = Math.atan2(350 - HACK.y, 1026 - HACK.x) + 0.012;
  state.power = 86; state.spin = -1; state.sweep = 0;
  state.message = 'Hammer stone! Take out the yellow shot to win.';
  state.subMessage = 'Firm weight, nose-on hit — the prediction line shows the take-out.';
}

/** End just scored: counting stones ringed, hammer about to change. */
function stageScore(state, rand) {
  baseMatch(state);
  state.end = 4;
  state.thrown = { red: 8, yellow: 8 };
  state.turnTeam = 'red';
  state.phase = 'endScore';
  place(state, 'red', 1024, 348, rand);
  place(state, 'red', 1052, 382, rand);
  place(state, 'yellow', 986, 398, rand);
  place(state, 'yellow', 1090, 322, rand);
  place(state, 'red', 962, 306, rand);
  place(state, 'yellow', 896, 420, rand);
  const result = scoreEnd(state.stones);
  state.lastResult = result;
  state.scores = { red: 4 + (result.team === 'red' ? result.points : 0), yellow: 3 + (result.team === 'yellow' ? result.points : 0) };
  state.nextHammer = nextHammer(state.hammer, result);
  state.endScores = [...state.endScores, { red: result.team === 'red' ? result.points : 0, yellow: result.team === 'yellow' ? result.points : 0 }];
  state.brushTrail = sweptPath(1024, 348, -30);
  state.power = 52; state.spin = 1; state.sweep = 0;
  state.message = result.text;
  state.subMessage = 'Counting stones are ringed in gold. Click or press Enter for the next end.';
}

const STAGERS = { slide: stageSlide, aim: stageAim, house: stageHouse, score: stageScore };

/** Stage a named scene into `state`; returns true if the name matched. */
export function stageShot(state, name, seed) {
  const stage = STAGERS[name];
  if (!stage) return false;
  state.stones = [];
  state.activeId = null;
  state.prediction = null;
  stage(state, seededRandom(seed || 1));
  return true;
}

export const SHOT_NAMES = Object.keys(STAGERS);
export { CENTER_Y };
