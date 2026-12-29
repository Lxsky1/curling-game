// main.js — match flow for 冰上棋局 Curling Clash: eight ends of red
// (you) against the yellow AI skip, alternating deliveries, hammer and
// last-stone advantage, sweeping while stones run, end scoring, extra
// end on a tie, and the final scoreboard. Rendering lives in render.js,
// ice physics in physics.js, the opposing skip in ai.js.

import {
  VIEW, HACK, createStone, launchStone, stepStones, anyMoving,
  removalReason, predictPath, ENDS_IN_MATCH,
} from './physics.js';
import { TEAMS, scoreEnd, nextHammer, teamToThrow, matchVerdict, shotStone } from './scoring.js';
import { planAiShot } from './ai.js';
import { draw } from './render.js';
import { attachInput } from './input.js';
import { stageShot } from './shots.js';
import { wakeAudio, clack, releaseSound, setSweepSound, scoreChime, fanfare } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const params = new URLSearchParams(location.search);
const shotName = params.get('shot');
const shotSeed = Number(params.get('seed') || 1);

const state = {
  phase: 'aim', // aim | charge | slide | aiAim | endScore | matchOver
  end: 1, scores: { red: 0, yellow: 0 }, hammer: 'red', nextHammer: 'yellow',
  turnTeam: 'yellow', stones: [], thrown: { red: 0, yellow: 0 },
  aimAngle: 0, power: 52, spin: 1, sweep: 0, activeId: null,
  brushTrail: [], prediction: null, message: '', subMessage: '',
  lastResult: null, verdict: null, endScores: [],
};

let muted = false;
let phaseTimer = 0;
let chargeDir = 1;
let aiPlan = null;
let scrubEnergy = 0;
let pointerHeld = false;
let shake = 0;

function say(message, sub = '') {
  state.message = message;
  state.subMessage = sub;
  statusEl.textContent = message;
}

function refreshPrediction() {
  if (state.phase === 'aim' || state.phase === 'charge' || state.phase === 'aiAim') {
    state.prediction = predictPath(state.aimAngle, state.power, state.spin, state.stones);
  } else {
    state.prediction = null;
  }
}

function beginTurn() {
  const total = state.thrown.red + state.thrown.yellow;
  state.turnTeam = teamToThrow(state.hammer, total);
  state.sweep = 0;
  state.activeId = null;
  const lastStone = total === 15;
  if (state.turnTeam === 'red') {
    state.phase = 'aim';
    state.power = 52;
    state.aimAngle = Math.atan2(354 - HACK.y, 1032 - HACK.x) - state.spin * 0.03;
    say(
      lastStone ? 'Hammer stone — last delivery of the end is yours!' : `Your stone · End ${state.end}, stone ${state.thrown.red + 1} of 8.`,
      'Mouse aims · Q/E handle · hold SPACE / mouse for weight, release to deliver · sweep while it runs.',
    );
  } else {
    state.phase = 'aiAim';
    phaseTimer = 1.25;
    aiPlan = planAiShot(state, Math.random);
    state.aimAngle = aiPlan.angle;
    state.power = aiPlan.power;
    state.spin = aiPlan.spin;
    say(aiPlan.call, 'Watch the line Yellow picks — then answer it with your next stone.');
  }
  refreshPrediction();
}

function deliver(team, angle, power, spin) {
  const stone = createStone(team, HACK.x, HACK.y);
  launchStone(stone, angle, power, spin);
  state.stones.push(stone);
  state.thrown[team]++;
  state.activeId = stone.id;
  state.brushTrail = [{ x: stone.x, y: stone.y }];
  state.sweep = 0;
  state.phase = 'slide';
  state.prediction = null;
  if (!muted) releaseSound(power);
  const kind = power < 47 ? 'guard weight' : power < 61 ? 'draw weight' : power < 87 ? 'hit weight' : 'peel weight';
  say(
    team === 'red' ? `Away it goes — ${kind}, curling ${spin > 0 ? 'right ↷' : 'left ↶'}!` : `Yellow delivers — ${kind}.`,
    team === 'red' ? 'SWEEP with SPACE or by scrubbing the mouse to carry it further and straighter.' : 'The yellow sweepers judge the line…',
  );
}

/** All stones stopped: clear dead stones, then score or pass the turn. */
function settle() {
  setSweepSound(0);
  const removedNotes = [];
  for (const s of state.stones) {
    if (s.removed) continue;
    const reason = removalReason(s);
    if (reason) { s.removed = true; removedNotes.push(`${TEAMS[s.team].name} stone ${reason} — removed.`); }
  }
  state.activeId = null;
  state.sweep = 0;
  const total = state.thrown.red + state.thrown.yellow;
  if (total >= 16) {
    const result = scoreEnd(state.stones);
    state.lastResult = result;
    if (result.team) state.scores[result.team] += result.points;
    state.endScores.push({
      red: result.team === 'red' ? result.points : 0,
      yellow: result.team === 'yellow' ? result.points : 0,
    });
    state.nextHammer = nextHammer(state.hammer, result);
    state.phase = 'endScore';
    phaseTimer = 4.2;
    say(result.text, 'Counting stones ringed in gold · click / Enter for the next end.');
    if (!muted) scoreChime(result.points, result.team === 'red');
    return;
  }
  const shot = shotStone(state.stones);
  beginTurn();
  if (removedNotes.length) state.subMessage = removedNotes[0];
  else if (shot) state.subMessage = `${TEAMS[shot.team].name} sits shot. ${state.subMessage}`;
}

function advanceAfterEnd() {
  const tied = state.scores.red === state.scores.yellow;
  if (state.end >= ENDS_IN_MATCH && !tied) {
    state.phase = 'matchOver';
    state.verdict = matchVerdict(state.scores);
    say(state.verdict.text, 'Press R or click to play another match.');
    if (!muted && state.verdict.winner === 'red') fanfare();
    return;
  }
  state.end++;
  state.hammer = state.nextHammer;
  state.stones = [];
  state.thrown = { red: 0, yellow: 0 };
  state.brushTrail = [];
  state.lastResult = null;
  beginTurn();
  if (state.end > ENDS_IN_MATCH) {
    state.message = 'Extra end — winner takes the trophy!';
  }
}

function newMatch() {
  state.end = 1;
  state.scores = { red: 0, yellow: 0 };
  state.hammer = 'red'; // you hold last stone in the first end
  state.stones = [];
  state.thrown = { red: 0, yellow: 0 };
  state.brushTrail = [];
  state.endScores = [];
  state.lastResult = null;
  state.verdict = null;
  state.spin = 1;
  beginTurn();
  say('Welcome to 冰上棋局 Curling Clash — you are RED, and you hold the hammer.',
    'Yellow throws first. Draw to the button, guard it, take out theirs. Eight ends wins the trophy.');
}

const input = attachInput(canvas, {
  onAim(x, y, scrub) {
    scrubEnergy = Math.min(1.4, scrubEnergy + scrub * 0.55);
    if (state.phase === 'aim') {
      const dx = x - HACK.x, dy = y - HACK.y;
      if (dx > 30) state.aimAngle = Math.max(-0.30, Math.min(0.30, Math.atan2(dy, dx)));
    }
  },
  onPress() {
    wakeAudio();
    pointerHeld = true;
    if (state.phase === 'aim') {
      state.phase = 'charge';
      state.power = 14;
      chargeDir = 1;
      say('Setting the weight… release to deliver!', 'Green is draw weight · amber hits · red peels it through.');
    } else if (state.phase === 'endScore') advanceAfterEnd();
    else if (state.phase === 'matchOver') newMatch();
  },
  onRelease() {
    pointerHeld = false;
    if (state.phase === 'charge') deliver('red', state.aimAngle, state.power, state.spin);
  },
  onHandle(dir) {
    if (state.phase === 'aim' || state.phase === 'charge') {
      state.spin = dir;
      say(`Handle set — the stone will curl ${dir > 0 ? 'right ↷' : 'left ↶'}.`,
        'Aim wide of the target and let the curl bring it back.');
    }
  },
  onRestart() { if (!shotName) newMatch(); },
  onConfirm() {
    wakeAudio();
    if (state.phase === 'aim') deliver('red', state.aimAngle, state.power, state.spin);
    else if (state.phase === 'endScore') advanceAfterEnd();
    else if (state.phase === 'matchOver') newMatch();
  },
  onMuteToggle() { muted = !muted; if (muted) setSweepSound(0); },
  onNudge(aimDt, powerDt) {
    if (state.phase === 'aim') {
      state.aimAngle = Math.max(-0.30, Math.min(0.30, state.aimAngle + aimDt * 0.22));
      state.power = Math.max(8, Math.min(100, state.power + powerDt * 42));
    }
  },
});

function update(dt) {
  input.poll(dt);
  scrubEnergy = Math.max(0, scrubEnergy - dt * 2.6);
  shake = Math.max(0, shake - dt * 14);

  if (state.phase === 'charge') {
    state.power += chargeDir * dt * 62;
    if (state.power >= 100) { state.power = 100; chargeDir = -1; }
    if (state.power <= 10) { state.power = 10; chargeDir = 1; }
    refreshPrediction();
  } else if (state.phase === 'aiAim') {
    phaseTimer -= dt;
    refreshPrediction();
    if (phaseTimer <= 0 && aiPlan) deliver('yellow', aiPlan.angle, aiPlan.power, aiPlan.spin);
  } else if (state.phase === 'slide') {
    const active = state.stones.find((s) => s.id === state.activeId);
    // Sweeping: the player holds Space / mouse or scrubs; the AI sweeps
    // when its plan called for it and the stone is past the hog line.
    let target = 0;
    if (state.turnTeam === 'red') {
      if (input.spaceHeld() || pointerHeld) target = 1;
      target = Math.max(target, Math.min(1, scrubEnergy));
    } else if (aiPlan?.sweepPlan && active && active.x > 430 && active.moving) {
      target = 0.85;
    }
    state.sweep += (target - state.sweep) * Math.min(1, dt * 7);
    if (!muted) setSweepSound(state.sweep);
    if (active && active.moving && state.sweep > 0.22) {
      const last = state.brushTrail[state.brushTrail.length - 1];
      if (!last || Math.hypot(active.x - last.x, active.y - last.y) > 9) {
        state.brushTrail.push({ x: active.x, y: active.y });
      }
    }
    const events = stepStones(state.stones, dt, state.sweep, state.activeId);
    for (const e of events) {
      if (!muted && e.force > 26) clack(e.force);
      if (e.force > 190) shake = Math.min(5, e.force / 90);
    }
    if (!anyMoving(state.stones)) settle();
  } else if (state.phase === 'endScore') {
    phaseTimer -= dt;
    if (phaseTimer <= 0) advanceAfterEnd();
  } else if (state.phase === 'aim') {
    refreshPrediction();
  }
}

function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(window.innerWidth * dpr);
  canvas.height = Math.round(window.innerHeight * dpr);
}
window.addEventListener('resize', resize);
resize();

const staged = shotName ? stageShot(state, shotName, shotSeed) : false;
if (!staged) newMatch();
else { refreshPrediction(); statusEl.textContent = state.message; }

let last = performance.now();
let firstFrame = true;
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!staged) update(dt); // screenshot scenes hold their pose
  const scale = Math.min(canvas.width / VIEW.w, canvas.height / VIEW.h);
  const ox = (canvas.width - VIEW.w * scale) / 2;
  const oy = (canvas.height - VIEW.h * scale) / 2;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#081120';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const sx = shake ? (Math.random() - 0.5) * shake : 0;
  const sy = shake ? (Math.random() - 0.5) * shake : 0;
  ctx.setTransform(scale, 0, 0, scale, ox + sx * scale, oy + sy * scale);
  draw(ctx, state, staged ? 2.35 : now / 1000);
  if (firstFrame) {
    firstFrame = false;
    if (staged) window.__shotReady = true;
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
