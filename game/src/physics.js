// physics.js — the ice itself: sheet geometry, stone slide with curl,
// sweeping's effect on friction, elastic stone-on-stone collisions and
// the aim-line prediction. Pure maths, no drawing, no DOM.

export const VIEW = { w: 1280, h: 720 };

// The sheet, seen from above. Stones are delivered from the hack on the
// left and come to rest in the house on the right.
export const SHEET = { x: 64, y: 118, w: 1152, h: 472 };
export const CENTER_Y = SHEET.y + SHEET.h / 2; // 354
export const HACK = { x: 150, y: CENTER_Y };
export const HOUSE = { x: 1032, y: CENTER_Y, r: 118 }; // the 12-foot ring
export const RINGS = [
  { r: 118, fill: '#1d5fae', name: '12-foot' },
  { r: 79, fill: '#f4f8fb', name: '8-foot' },
  { r: 40, fill: '#c62f3b', name: '4-foot' },
  { r: 13, fill: '#f4f8fb', name: 'button' },
];
export const HOG_NEAR_X = 302; // release line end of the sheet
export const HOG_FAR_X = 900; // a stone must fully cross this to count
export const TEE_X = HOUSE.x;
export const BACK_X = 1168; // past here a stone is out of play
export const STONE_R = 17;
export const STONES_PER_END = 8;
export const ENDS_IN_MATCH = 8;

// Friction is a steady deceleration (px/s^2) on pebbled ice. Sweeping
// melts the pebble tops, so a hard-swept stone keeps its speed and runs
// straighter: both numbers below are what the brooms buy you.
export const FRICTION = 92;
export const FRICTION_SWEPT = 75;
const CURL_ACCEL = 10.5; // lateral bend from the handle rotation
const RESTITUTION = 0.93; // granite on granite is lively
const STOP_SPEED = 7;

let nextStoneId = 1;

/** A fresh stone at rest. spin: +1 clockwise handle, -1 counter, 0 none. */
export function createStone(team, x, y) {
  return {
    id: nextStoneId++, team, x, y, vx: 0, vy: 0,
    spin: 0, angle: Math.random() * Math.PI * 2,
    moving: false, removed: false, touched: false,
  };
}

/** Weight (0..100 on the meter) to release speed. ~54 is draw weight
 *  to the button, ~86 a firm take-out, 100 peels through the house. */
export function powerToSpeed(power) {
  return 140 + (power / 100) * 485;
}

/** Release a stone from the hack along `angle` with weight and handle. */
export function launchStone(stone, angle, power, spin) {
  const speed = powerToSpeed(power);
  stone.x = HACK.x; stone.y = HACK.y;
  stone.vx = Math.cos(angle) * speed;
  stone.vy = Math.sin(angle) * speed;
  stone.spin = spin;
  stone.moving = true;
  stone.touched = false;
  return stone;
}

export function stoneSpeed(s) { return Math.hypot(s.vx, s.vy); }
export function anyMoving(stones) { return stones.some((s) => s.moving && !s.removed); }

/**
 * Advance every stone by dt seconds. `sweep` is 0..1 broom intensity on
 * the delivered stone. Returns collision events [{a, b, force}] so the
 * caller can play the clack and shake the camera a touch.
 */
export function stepStones(stones, dt, sweep, deliveredId) {
  const events = [];
  const sub = 3; // substeps keep fast take-outs from tunnelling
  const h = dt / sub;
  for (let k = 0; k < sub; k++) {
    for (const s of stones) {
      if (!s.moving || s.removed) continue;
      const speed = stoneSpeed(s);
      if (speed < STOP_SPEED) { s.vx = 0; s.vy = 0; s.moving = false; continue; }
      const swept = s.id === deliveredId ? sweep : 0;
      const friction = FRICTION + (FRICTION_SWEPT - FRICTION) * swept;
      // Curl: the rotating stone bends toward its handle side, more as
      // it slows; sweeping straightens the line as well as lengthening it.
      if (s.spin !== 0) {
        const bend = CURL_ACCEL * s.spin * (1 - 0.62 * swept) *
          Math.min(1.35, Math.max(0.45, 270 / (speed + 90)));
        s.vx += (-s.vy / speed) * bend * h;
        s.vy += (s.vx / speed) * bend * h;
      }
      const slowed = Math.max(0, speed - friction * h);
      s.vx *= slowed / speed; s.vy *= slowed / speed;
      s.x += s.vx * h; s.y += s.vy * h;
      s.angle += s.spin * h * 1.6;
      if (slowed < STOP_SPEED) { s.vx = 0; s.vy = 0; s.moving = false; }
    }
    collide(stones, events);
  }
  return events;
}

/** Equal-mass elastic collisions with a little energy loss and spin pass. */
function collide(stones, events) {
  for (let i = 0; i < stones.length; i++) {
    const a = stones[i];
    if (a.removed) continue;
    for (let j = i + 1; j < stones.length; j++) {
      const b = stones[j];
      if (b.removed) continue;
      const dx = b.x - a.x, dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      const min = STONE_R * 2;
      if (dist === 0 || dist >= min) continue;
      const nx = dx / dist, ny = dy / dist;
      // Separate the overlap so stones never sit inside each other.
      const push = (min - dist) / 2 + 0.01;
      a.x -= nx * push; a.y -= ny * push;
      b.x += nx * push; b.y += ny * push;
      const rel = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
      if (rel <= 0) continue;
      const impulse = ((1 + RESTITUTION) / 2) * rel;
      a.vx -= impulse * nx; a.vy -= impulse * ny;
      b.vx += impulse * nx; b.vy += impulse * ny;
      // A glancing hit hands some handle rotation to the struck stone.
      const tangent = (a.vx - b.vx) * -ny + (a.vy - b.vy) * nx;
      b.spin = Math.max(-1, Math.min(1, b.spin + tangent * 0.004 + a.spin * 0.25));
      a.touched = true; b.touched = true;
      a.moving = stoneSpeed(a) >= STOP_SPEED;
      b.moving = stoneSpeed(b) >= STOP_SPEED;
      events.push({ a, b, force: rel });
    }
  }
}

/**
 * Why a stopped stone leaves play, or null if it stays: out the back,
 * off the side, or short of the far hog line without touching anything.
 */
export function removalReason(s) {
  if (s.x - STONE_R > BACK_X) return 'through the house and out the back';
  if (s.y - STONE_R < SHEET.y || s.y + STONE_R > SHEET.y + SHEET.h) return 'off the side of the sheet';
  if (s.x + STONE_R < HOG_FAR_X && !s.touched) return 'short of the hog line';
  return null;
}

/**
 * Simulate the delivered stone alone (no sweeping) for the dotted aim
 * line. Stops at the first stone it would meet and reports that stone,
 * so the player can read a take-out before throwing it.
 */
export function predictPath(angle, power, spin, stones) {
  const ghost = createStone('ghost', HACK.x, HACK.y);
  launchStone(ghost, angle, power, spin);
  const points = [{ x: ghost.x, y: ghost.y }];
  let hit = null;
  for (let t = 0; t < 9 && ghost.moving; t += 1 / 60) {
    stepStones([ghost], 1 / 60, 0, ghost.id);
    if (points.length === 0 || Math.hypot(ghost.x - points[points.length - 1].x, ghost.y - points[points.length - 1].y) > 13) {
      points.push({ x: ghost.x, y: ghost.y });
    }
    for (const s of stones) {
      if (s.removed) continue;
      if (Math.hypot(s.x - ghost.x, s.y - ghost.y) < STONE_R * 2 + 1) { hit = s; break; }
    }
    if (hit) break;
  }
  points.push({ x: ghost.x, y: ghost.y });
  return { points, rest: { x: ghost.x, y: ghost.y }, hit };
}

/** Distance from a stone's centre to the button. */
export function distToButton(s) {
  return Math.hypot(s.x - HOUSE.x, s.y - HOUSE.y);
}

/** Deterministic RNG so screenshot staging is identical every run. */
export function seededRandom(seed) {
  let state = (seed >>> 0) || 1;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}
