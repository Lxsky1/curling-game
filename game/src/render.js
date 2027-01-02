// render.js — everything the player sees, drawn in code on one canvas:
// the pebbled ice sheet with its painted lines and house, granite stones
// with coloured handles, sweepers and their brush trail, the dotted aim
// prediction, and a scoreboard in the sport's own spirit (end, hammer,
// score, stones left). No images, no fonts fetched, nothing external.

import {
  VIEW, SHEET, CENTER_Y, HACK, HOUSE, RINGS, HOG_NEAR_X, HOG_FAR_X,
  TEE_X, BACK_X, STONE_R, STONES_PER_END, ENDS_IN_MATCH, seededRandom,
} from './physics.js';
import { TEAMS, houseStones } from './scoring.js';
import { DIFFICULTIES } from './ai.js';
import { CHALLENGES, totalStars } from './challenges.js';

/** Clickable menu geometry, shared with main.js hit-testing. */
export const MENU_LAYOUT = {
  difficulty: [
    { id: 'rookie', x: 300, y: 408, w: 210, h: 74 },
    { id: 'pro', x: 535, y: 408, w: 210, h: 74 },
    { id: 'champion', x: 770, y: 408, w: 210, h: 74 },
  ],
  match: { x: 300, y: 500, w: 330, h: 62 },
  challenge: { x: 650, y: 500, w: 330, h: 62 },
};

const FONT = '"Segoe UI", "PingFang SC", "Microsoft YaHei", system-ui, sans-serif';

// Fixed ice detail (pebble speckle + skate scratches), generated once
// from a seed so the sheet looks identical on every load and screenshot.
const pebbles = [];
const scratches = [];
{
  const rand = seededRandom(20261229);
  for (let i = 0; i < 2600; i++) {
    pebbles.push({ x: SHEET.x + rand() * SHEET.w, y: SHEET.y + rand() * SHEET.h, r: 0.6 + rand() * 1.5, a: 0.05 + rand() * 0.13 });
  }
  for (let i = 0; i < 90; i++) {
    const x = SHEET.x + rand() * SHEET.w, y = SHEET.y + rand() * SHEET.h;
    const len = 24 + rand() * 90, ang = (rand() - 0.5) * 0.5;
    scratches.push({ x, y, x2: x + Math.cos(ang) * len, y2: y + Math.sin(ang) * len, a: 0.04 + rand() * 0.08 });
  }
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, str, x, y, size, color, align = 'left', weight = 700) {
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}

/** Arena surround: dark boards, crowd glow dots, sponsor-style banners. */
function drawArena(ctx, t) {
  const g = ctx.createLinearGradient(0, 0, 0, VIEW.h);
  g.addColorStop(0, '#0a1526'); g.addColorStop(0.5, '#10233d'); g.addColorStop(1, '#081120');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  const rand = seededRandom(77);
  for (let i = 0; i < 260; i++) {
    const x = rand() * VIEW.w;
    const y = rand() < 0.5 ? rand() * 86 : VIEW.h - rand() * 86;
    ctx.fillStyle = `hsla(${200 + rand() * 140}, 55%, ${38 + rand() * 34}%, ${0.25 + rand() * 0.4})`;
    ctx.beginPath(); ctx.arc(x, y, 2.4 + rand() * 2.6, 0, Math.PI * 2); ctx.fill();
  }
  // Tiered crowd stands behind the boards, heads and phone lights,
  // so the sheet sits in a packed arena rather than a void.
  for (const top of [true, false]) {
    for (let row = 0; row < 4; row++) {
      const y = top ? 100 - row * 9 : VIEW.h - 100 + row * 9;
      ctx.fillStyle = `rgba(16,34,58,${0.55 - row * 0.09})`;
      ctx.fillRect(0, top ? y - 6 : y - 3, VIEW.w, 8);
      const crand = seededRandom(900 + row * 17 + (top ? 0 : 500));
      for (let x = 14; x < VIEW.w; x += 15 + crand() * 9) {
        ctx.fillStyle = `hsla(${crand() * 360}, 42%, ${34 + crand() * 30}%, 0.85)`;
        ctx.beginPath(); ctx.arc(x, y, 3.6, 0, Math.PI * 2); ctx.fill();
        if (crand() < 0.06) { // a phone torch in the crowd
          ctx.fillStyle = 'rgba(255,250,220,0.95)';
          ctx.beginPath(); ctx.arc(x + 4, y - 4, 1.8, 0, Math.PI * 2); ctx.fill();
        }
      }
    }
  }
  // Floodlight rigs: bright heads with soft beams raking the ice.
  for (const fx of [210, 640, 1070]) {
    const beam = ctx.createLinearGradient(fx, 0, fx, SHEET.y + SHEET.h);
    beam.addColorStop(0, 'rgba(210,235,255,0.16)');
    beam.addColorStop(1, 'rgba(210,235,255,0)');
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.moveTo(fx - 26, 0); ctx.lineTo(fx + 26, 0);
    ctx.lineTo(fx + 190, SHEET.y + SHEET.h); ctx.lineTo(fx - 190, SHEET.y + SHEET.h);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#eaf6ff';
    for (let i = -1; i <= 1; i++) { ctx.beginPath(); ctx.arc(fx + i * 17, 7, 5.5, 0, Math.PI * 2); ctx.fill(); }
  }
  // Gentle floodlight pools drifting over the sheet.
  for (const cx of [330, 700, 1040]) {
    const rg = ctx.createRadialGradient(cx, CENTER_Y, 40, cx, CENTER_Y, 430);
    rg.addColorStop(0, 'rgba(190,225,255,0.10)');
    rg.addColorStop(1, 'rgba(190,225,255,0)');
    ctx.fillStyle = rg;
    ctx.fillRect(cx - 430, 0, 860, VIEW.h);
  }
  void t;
}

/** The sheet: ice gradient, pebble, painted lines, house rings, labels. */
function drawSheet(ctx) {
  // Boards around the ice.
  ctx.fillStyle = '#274b73';
  roundRect(ctx, SHEET.x - 14, SHEET.y - 14, SHEET.w + 28, SHEET.h + 28, 18); ctx.fill();
  ctx.fillStyle = '#dcebf7';
  roundRect(ctx, SHEET.x - 7, SHEET.y - 7, SHEET.w + 14, SHEET.h + 14, 13); ctx.fill();

  const ice = ctx.createLinearGradient(SHEET.x, SHEET.y, SHEET.x + SHEET.w, SHEET.y + SHEET.h);
  ice.addColorStop(0, '#eef6fc'); ice.addColorStop(0.45, '#dceef9');
  ice.addColorStop(0.75, '#e8f3fb'); ice.addColorStop(1, '#d2e7f5');
  ctx.fillStyle = ice;
  roundRect(ctx, SHEET.x, SHEET.y, SHEET.w, SHEET.h, 9); ctx.fill();

  // LED advertising boards hugging the sheet, arena-style.
  const ads = ['冰上棋局', 'CURLING CLASH', 'SWEEP!', 'HAMMER TIME', '冰上棋局', 'CURLING CLASH'];
  ctx.font = `900 11px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ads.forEach((ad, i) => {
    const ax = SHEET.x + 96 + i * 192;
    ctx.fillStyle = i % 2 ? '#123a63' : '#8c1d2f';
    roundRect(ctx, ax - 88, SHEET.y - 13, 176, 12, 3); ctx.fill();
    ctx.fillStyle = '#ffffff'; ctx.fillText(ad, ax, SHEET.y - 6.5);
    ctx.fillStyle = i % 2 ? '#8c1d2f' : '#123a63';
    roundRect(ctx, ax - 88, SHEET.y + SHEET.h + 1, 176, 12, 3); ctx.fill();
    ctx.fillStyle = '#ffffff'; ctx.fillText(ad, ax, SHEET.y + SHEET.h + 7.5);
  });

  ctx.save();
  roundRect(ctx, SHEET.x, SHEET.y, SHEET.w, SHEET.h, 9); ctx.clip();
  // Free-guard-zone tint between the hog line and the house.
  ctx.fillStyle = 'rgba(70,150,225,0.10)';
  ctx.fillRect(HOG_FAR_X, SHEET.y, HOUSE.x - HOUSE.r - HOG_FAR_X, SHEET.h);
  // Giant rink logo painted under the ice at centre sheet.
  ctx.save();
  ctx.translate(560, CENTER_Y);
  ctx.strokeStyle = 'rgba(29,95,174,0.16)'; ctx.lineWidth = 7;
  ctx.beginPath(); ctx.arc(0, 0, 128, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = 'rgba(198,47,59,0.14)';
  ctx.beginPath(); ctx.arc(0, 0, 86, 0, Math.PI * 2); ctx.stroke();
  text(ctx, '冰上棋局', 0, -26, 66, 'rgba(18,58,99,0.26)', 'center', 900);
  text(ctx, 'CURLING CLASH', 0, 30, 30, 'rgba(18,58,99,0.28)', 'center', 900);
  ctx.restore();
  // Pebble speckle and old broom/slide scratches frozen into the surface.
  for (const p of pebbles) {
    ctx.fillStyle = `rgba(120,165,205,${p.a})`;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.lineWidth = 1;
  for (const s of scratches) {
    ctx.strokeStyle = `rgba(255,255,255,${s.a + 0.05})`;
    ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(s.x2, s.y2); ctx.stroke();
  }
  // Long diagonal sheen, like arena light raking across the ice.
  const sheen = ctx.createLinearGradient(0, SHEET.y, VIEW.w, SHEET.y + SHEET.h);
  sheen.addColorStop(0.18, 'rgba(255,255,255,0)');
  sheen.addColorStop(0.38, 'rgba(255,255,255,0.20)');
  sheen.addColorStop(0.55, 'rgba(255,255,255,0)');
  sheen.addColorStop(0.78, 'rgba(255,255,255,0.13)');
  sheen.addColorStop(0.92, 'rgba(255,255,255,0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(SHEET.x, SHEET.y, SHEET.w, SHEET.h);

  // House rings, painted under the ice: blue, white, red, button.
  for (const ring of RINGS) {
    ctx.fillStyle = ring.fill;
    ctx.beginPath(); ctx.arc(HOUSE.x, HOUSE.y, ring.r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(20,50,85,0.35)'; ctx.lineWidth = 1.6; ctx.stroke();
  }
  // Ring shading so the house reads as painted, not pasted.
  const houseShade = ctx.createRadialGradient(HOUSE.x - 40, HOUSE.y - 46, 20, HOUSE.x, HOUSE.y, HOUSE.r + 8);
  houseShade.addColorStop(0, 'rgba(255,255,255,0.20)');
  houseShade.addColorStop(1, 'rgba(10,40,80,0.14)');
  ctx.fillStyle = houseShade;
  ctx.beginPath(); ctx.arc(HOUSE.x, HOUSE.y, HOUSE.r, 0, Math.PI * 2); ctx.fill();

  // Painted lines: centre, tee, hog lines (thick), back line.
  const line = (x, w, color) => { ctx.fillStyle = color; ctx.fillRect(x - w / 2, SHEET.y, w, SHEET.h); };
  ctx.fillStyle = 'rgba(31,95,174,0.55)';
  ctx.fillRect(SHEET.x, CENTER_Y - 1.5, SHEET.w, 3); // centre line
  line(TEE_X, 3, 'rgba(31,95,174,0.75)');
  line(HOG_NEAR_X, 9, 'rgba(198,47,59,0.85)');
  line(HOG_FAR_X, 9, 'rgba(198,47,59,0.85)');
  line(BACK_X, 3, 'rgba(31,95,174,0.75)');
  // Hack: the foothold stones are delivered from.
  ctx.fillStyle = '#33506e';
  roundRect(ctx, HACK.x - 26, HACK.y - 30, 12, 60, 4); ctx.fill();
  ctx.fillStyle = '#16283d';
  roundRect(ctx, HACK.x - 23, HACK.y - 24, 6, 20, 3); ctx.fill();
  roundRect(ctx, HACK.x - 23, HACK.y + 4, 6, 20, 3); ctx.fill();
  ctx.restore();

  // Line labels, small and rink-like.
  text(ctx, 'HOG LINE', HOG_FAR_X, SHEET.y + 18, 13, 'rgba(150,35,48,0.85)', 'center', 800);
  text(ctx, 'HOG LINE', HOG_NEAR_X, SHEET.y + SHEET.h - 18, 13, 'rgba(150,35,48,0.7)', 'center', 800);
  text(ctx, 'TEE LINE', TEE_X + 8, SHEET.y + 18, 13, 'rgba(25,70,125,0.8)', 'left', 800);
  text(ctx, 'BACK LINE', BACK_X, SHEET.y + SHEET.h - 18, 12, 'rgba(25,70,125,0.75)', 'center', 800);
  text(ctx, 'HOUSE · 12 FT', HOUSE.x, HOUSE.y + HOUSE.r + 24, 13, 'rgba(25,70,125,0.8)', 'center', 800);
  text(ctx, 'HACK', HACK.x - 8, HACK.y + 52, 12, 'rgba(25,70,125,0.75)', 'center', 800);
}

/** Melted brush trail: the glossy swept path left behind a stone. */
function drawBrushTrail(ctx, trail) {
  if (!trail || trail.length < 2) return;
  ctx.save();
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const [w, style] of [[56, 'rgba(110,185,240,0.26)'], [38, 'rgba(165,220,252,0.40)'], [19, 'rgba(235,250,255,0.55)'], [6, 'rgba(255,255,255,0.75)']]) {
    ctx.strokeStyle = style; ctx.lineWidth = w;
    ctx.beginPath();
    ctx.moveTo(trail[0].x, trail[0].y);
    for (const p of trail) ctx.lineTo(p.x, p.y);
    ctx.stroke();
  }
  // Cross-hatch broom strokes along the swept path.
  ctx.strokeStyle = 'rgba(90,150,205,0.35)'; ctx.lineWidth = 2;
  for (let i = 2; i < trail.length; i += 2) {
    const p = trail[i], q = trail[i - 1];
    const ang = Math.atan2(p.y - q.y, p.x - q.x) + Math.PI / 2;
    ctx.beginPath();
    ctx.moveTo(p.x - Math.cos(ang) * 15, p.y - Math.sin(ang) * 15);
    ctx.lineTo(p.x + Math.cos(ang) * 15, p.y + Math.sin(ang) * 15);
    ctx.stroke();
  }
  ctx.restore();
}

/** One granite stone: shadow, speckled body, striking band, handle. */
function drawStone(ctx, s, opts = {}) {
  const team = TEAMS[s.team] ?? TEAMS.red;
  ctx.save();
  ctx.translate(s.x, s.y);
  const sc = 1.32 * (opts.scale ?? 1);
  ctx.scale(sc, sc); // broadcast size: readable even as a thumbnail
  // Soft contact shadow, offset away from the floodlights.
  ctx.fillStyle = 'rgba(15,45,80,0.30)';
  ctx.beginPath(); ctx.ellipse(4, 6, STONE_R + 2, STONE_R - 3, 0, 0, Math.PI * 2); ctx.fill();
  // Granite body.
  const body = ctx.createRadialGradient(-6, -7, 3, 0, 0, STONE_R + 2);
  body.addColorStop(0, '#fdfefe'); body.addColorStop(0.55, '#cfd9e2'); body.addColorStop(1, '#8fa3b5');
  ctx.fillStyle = body;
  ctx.beginPath(); ctx.arc(0, 0, STONE_R, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(40,65,90,0.55)'; ctx.lineWidth = 1.4; ctx.stroke();
  // Granite speckle, fixed per stone so it rotates with the handle.
  const rand = seededRandom(s.id * 7919);
  ctx.fillStyle = 'rgba(70,95,120,0.5)';
  for (let i = 0; i < 16; i++) {
    const a = rand() * Math.PI * 2, d = 4 + rand() * (STONE_R - 6);
    ctx.beginPath(); ctx.arc(Math.cos(a) * d, Math.sin(a) * d, 0.9, 0, Math.PI * 2); ctx.fill();
  }
  // Coloured striking band — the team's identity from across the rink.
  ctx.strokeStyle = team.main; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.arc(0, 0, STONE_R - 4.5, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.arc(0, 0, STONE_R - 7.6, 0, Math.PI * 2); ctx.stroke();
  // Handle: gooseneck grip rotated by the stone's handle angle.
  ctx.rotate(s.angle);
  ctx.strokeStyle = team.dark; ctx.lineWidth = 5; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-8, 3); ctx.quadraticCurveTo(0, -7, 9, -3); ctx.stroke();
  ctx.strokeStyle = team.main; ctx.lineWidth = 4.4;
  ctx.beginPath(); ctx.moveTo(-8, 2); ctx.quadraticCurveTo(0, -8, 9, -4); ctx.stroke();
  ctx.fillStyle = team.dark;
  ctx.beginPath(); ctx.arc(0, 0, 3.4, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  if (opts.ring) {
    ctx.strokeStyle = opts.ring; ctx.lineWidth = 3.2;
    ctx.setLineDash([7, 5]);
    ctx.beginPath(); ctx.arc(s.x, s.y, STONE_R * 1.32 + 8, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
  }
}

/** A sweeper beside the moving stone, broom scrubbing the ice ahead. */
function drawSweeper(ctx, x, y, side, team, t, intensity) {
  const scrub = Math.sin(t * (10 + intensity * 16) + side * 2.1) * (5 + intensity * 8);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1.72, 1.72); // sweepers big enough to read at a glance
  ctx.fillStyle = 'rgba(15,45,80,0.28)';
  ctx.beginPath(); ctx.ellipse(3, 16, 15, 6, 0, 0, Math.PI * 2); ctx.fill();
  // Legs in stride, torso leaning into the broom.
  ctx.strokeStyle = '#22344c'; ctx.lineWidth = 6; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(0, 2); ctx.lineTo(-9, 17); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(0, 2); ctx.lineTo(10, 15); ctx.stroke();
  ctx.strokeStyle = TEAMS[team].main; ctx.lineWidth = 11;
  ctx.beginPath(); ctx.moveTo(0, 4); ctx.lineTo(9, -13); ctx.stroke();
  // Head with team cap.
  ctx.fillStyle = '#f0c39a';
  ctx.beginPath(); ctx.arc(12, -19, 7, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = TEAMS[team].dark;
  ctx.beginPath(); ctx.arc(12, -21, 7.2, Math.PI, Math.PI * 2); ctx.fill();
  ctx.fillRect(12, -22, 10, 3);
  // Arms down to the broom shaft; brush head scrubbing ahead of the stone.
  const bx = 34 + scrub, by = side * 10;
  ctx.strokeStyle = TEAMS[team].dark; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(8, -11); ctx.lineTo(bx - 8, by - 4); ctx.stroke();
  ctx.strokeStyle = '#7a5230'; ctx.lineWidth = 3.4;
  ctx.beginPath(); ctx.moveTo(bx - 16, by - 12); ctx.lineTo(bx, by); ctx.stroke();
  ctx.fillStyle = '#e8b13c';
  roundRect(ctx, bx - 3, by - 13, 9, 26, 3); ctx.fill();
  ctx.strokeStyle = 'rgba(120,80,20,0.7)'; ctx.lineWidth = 1.4;
  for (let i = -9; i <= 9; i += 4.5) {
    ctx.beginPath(); ctx.moveTo(bx + 5, by + i); ctx.lineTo(bx + 10, by + i + scrub * 0.3); ctx.stroke();
  }
  if (intensity > 0.25) { // ice spray off the brush
    ctx.fillStyle = 'rgba(230,248,255,0.85)';
    const rand = seededRandom(Math.floor(t * 24) * 31 + side * 7);
    for (let i = 0; i < 9; i++) {
      ctx.beginPath();
      ctx.arc(bx + 8 + rand() * 20, by + (rand() - 0.5) * 30, 1 + rand() * 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

/** Dotted predicted line with a ghost stone where it would come to rest. */
function drawPrediction(ctx, prediction, team) {
  if (!prediction) return;
  const pts = prediction.points;
  ctx.save();
  // Glowing predicted line under the dots, so the curl reads instantly.
  ctx.strokeStyle = TEAMS[team].main; ctx.lineWidth = 7; ctx.lineCap = 'round';
  ctx.globalAlpha = 0.20;
  ctx.beginPath();
  pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
  ctx.stroke();
  ctx.globalAlpha = 1;
  ctx.fillStyle = TEAMS[team].main;
  pts.forEach((p, i) => {
    if (i % 2) return;
    ctx.globalAlpha = 0.35 + 0.65 * (i / Math.max(1, pts.length));
    ctx.beginPath(); ctx.arc(p.x, p.y, 5, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha *= 0.9;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(p.x, p.y, 2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = TEAMS[team].main;
  });
  ctx.globalAlpha = 1;
  const rest = prediction.rest;
  ctx.strokeStyle = TEAMS[team].main; ctx.lineWidth = 2.4;
  ctx.setLineDash([5, 4]);
  ctx.beginPath(); ctx.arc(rest.x, rest.y, STONE_R, 0, Math.PI * 2); ctx.stroke();
  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.moveTo(rest.x - 6, rest.y); ctx.lineTo(rest.x + 6, rest.y);
  ctx.moveTo(rest.x, rest.y - 6); ctx.lineTo(rest.x, rest.y + 6);
  ctx.stroke();
  if (prediction.hit) {
    text(ctx, 'TAKE-OUT LINE', rest.x, rest.y - STONE_R - 20, 16, TEAMS[team].dark, 'center', 900);
  }
  ctx.restore();
}

/** Top scoreboard: title, end, both scores, hammer, stones remaining. */
function drawScoreboard(ctx, state) {
  ctx.fillStyle = 'rgba(7,18,34,0.88)';
  roundRect(ctx, 40, 14, VIEW.w - 80, 82, 14); ctx.fill();
  ctx.strokeStyle = 'rgba(140,190,235,0.45)'; ctx.lineWidth = 1.6; ctx.stroke();

  text(ctx, '冰上棋局', 64, 40, 38, '#ffffff', 'left', 900);
  text(ctx, 'CURLING CLASH', 66, 74, 16, '#9fd0f5', 'left', 800);
  if (state.mode === 'challenge') {
    text(ctx, `★ CHALLENGE ${state.challengeIndex + 1}/${CHALLENGES.length}`, 330, 42, 25, '#ffd76a', 'center', 900);
    text(ctx, 'one stone · up to ★★★', 330, 72, 14, '#b9d6ee', 'center', 700);
  } else {
    text(ctx, `END ${Math.min(state.end, ENDS_IN_MATCH)} / ${ENDS_IN_MATCH}`, 318, 42, 32, '#ffd76a', 'center', 900);
    text(ctx, state.end > ENDS_IN_MATCH ? 'EXTRA END' : '8 ends · closest stone scores', 318, 72, 13, '#b9d6ee', 'center', 600);
  }

  const teamPanel = (team, cx) => {
    const T = TEAMS[team];
    const hasHammer = state.hammer === team;
    ctx.fillStyle = 'rgba(255,255,255,0.07)';
    roundRect(ctx, cx - 150, 24, 300, 62, 10); ctx.fill();
    if (state.turnTeam === team && state.phase !== 'matchOver') {
      ctx.strokeStyle = T.main; ctx.lineWidth = 2.4; ctx.stroke();
    }
    ctx.fillStyle = T.main;
    ctx.beginPath(); ctx.arc(cx - 122, 46, 13, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke();
    text(ctx, T.label.toUpperCase(), cx - 100, 40, 18, '#ffffff', 'left', 900);
    if (hasHammer) text(ctx, '⚒ HAMMER · last stone', cx - 100, 64, 14.5, '#ffd76a', 'left', 800);
    else text(ctx, 'throws first', cx - 100, 64, 14.5, '#9fb9d4', 'left', 600);
    text(ctx, String(state.scores[team]), cx + 108, 55, 62, '#ffffff', 'center', 900);
    // Stones still to throw this end, as mini stones.
    const left = STONES_PER_END - state.thrown[team];
    for (let i = 0; i < STONES_PER_END; i++) {
      ctx.fillStyle = i < left ? T.main : 'rgba(255,255,255,0.16)';
      ctx.beginPath(); ctx.arc(cx - 100 + i * 17, 80, 5.4, 0, Math.PI * 2); ctx.fill();
    }
  };
  if (state.mode === 'challenge') {
    ctx.fillStyle = 'rgba(255,215,106,0.14)';
    roundRect(ctx, 500, 24, 520, 62, 10); ctx.fill();
    ctx.strokeStyle = '#ffd76a'; ctx.lineWidth = 2; ctx.stroke();
    text(ctx, `LADDER ★ ${totalStars(state)} / 15`, 760, 46, 34, '#ffd76a', 'center', 900);
    text(ctx, CHALLENGES[state.challengeIndex].name.replace(/^\d+ · /, '').toUpperCase(), 760, 74, 14, '#ffffff', 'center', 800);
  } else {
    teamPanel('red', 560);
    text(ctx, '—', 728, 55, 30, '#7fa6c9', 'center', 900);
    teamPanel('yellow', 896);
  }
  ctx.fillStyle = state.phase === 'matchOver' ? '#33506e' : '#d7263d';
  roundRect(ctx, 1106, 27, 84, 30, 15); ctx.fill();
  text(ctx, state.phase === 'matchOver' ? 'FULL TIME' : '● LIVE', 1148, 43, 16, '#ffffff', 'center', 900);
  text(ctx, `${DIFFICULTIES[state.difficulty].label} AI · D`, 1148, 70, 13.5, '#ffd76a', 'center', 800);
}

/** Bottom bar: the call, weight meter with draw/take-out zones, handle. */
function drawControlBar(ctx, state, t) {
  ctx.fillStyle = 'rgba(7,18,34,0.90)';
  roundRect(ctx, 40, VIEW.h - 104, VIEW.w - 80, 88, 14); ctx.fill();
  ctx.strokeStyle = 'rgba(140,190,235,0.45)'; ctx.lineWidth = 1.6; ctx.stroke();

  text(ctx, state.message, 66, VIEW.h - 76, 23, '#ffffff', 'left', 850);
  text(ctx, state.subMessage, 66, VIEW.h - 42, 15.5, '#a9c8e4', 'left', 600);

  // Weight meter: guard / draw / take-out zones painted like a gauge.
  const mx = 742, my = VIEW.h - 82, mw = 330, mh = 20;
  text(ctx, 'WEIGHT', mx, my - 14, 12.5, '#9fd0f5', 'left', 800);
  const zones = [[0, 46, '#5b7d9e', 'SHORT'], [46, 51, '#3d7ab8', 'GUARD'], [51, 61, '#37a86b', 'DRAW'], [61, 87, '#e8a13c', 'HIT'], [87, 100, '#d7263d', 'PEEL']];
  for (const [a, b, color, label] of zones) {
    ctx.fillStyle = color;
    ctx.globalAlpha = 0.85;
    ctx.fillRect(mx + (a / 100) * mw, my, ((b - a) / 100) * mw, mh);
    ctx.globalAlpha = 1;
    text(ctx, label, mx + ((a + b) / 200) * mw, my + mh / 2 + 0.5, 10.5, '#ffffff', 'center', 800);
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 1.4;
  ctx.strokeRect(mx, my, mw, mh);
  const px = mx + (state.power / 100) * mw;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(px, my - 5); ctx.lineTo(px - 7, my - 15); ctx.lineTo(px + 7, my - 15);
  ctx.closePath(); ctx.fill();
  ctx.fillRect(px - 1.6, my - 4, 3.2, mh + 8);
  text(ctx, `${Math.round(state.power)}`, px, my + mh + 15, 14, '#ffffff', 'center', 900);

  // Handle (curl direction) indicator.
  const hx = 1136, hy = VIEW.h - 60;
  text(ctx, 'HANDLE', hx, hy - 30, 12.5, '#9fd0f5', 'center', 800);
  ctx.strokeStyle = '#ffd76a'; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(hx, hy, 15, state.spin > 0 ? -0.4 : Math.PI + 0.4, state.spin > 0 ? Math.PI * 1.25 : Math.PI * 2.65, state.spin < 0);
  ctx.stroke();
  const tipA = state.spin > 0 ? Math.PI * 1.25 : Math.PI * 2.65;
  ctx.fillStyle = '#ffd76a';
  ctx.beginPath(); ctx.arc(hx + Math.cos(tipA) * 15, hy + Math.sin(tipA) * 15, 4.4, 0, Math.PI * 2); ctx.fill();
  text(ctx, state.spin > 0 ? 'Q/E · curls right ↷' : 'Q/E · curls left ↶', hx, hy + 30, 12, '#d7e9f8', 'center', 700);

  // Sweep meter while a stone runs.
  if (state.phase === 'slide') {
    const pulse = 0.75 + Math.sin(t * 9) * 0.25;
    ctx.fillStyle = 'rgba(8,22,40,0.88)';
    roundRect(ctx, 438, VIEW.h - 152, 404, 40, 20); ctx.fill();
    ctx.strokeStyle = '#ffd76a'; ctx.lineWidth = 2; ctx.stroke();
    text(ctx, state.turnTeam === 'red' ? 'SWEEP!  hold SPACE / scrub mouse' : 'Yellow sweepers at work…',
      640, VIEW.h - 139, 19, `rgba(255,215,106,${pulse})`, 'center', 900);
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    roundRect(ctx, 520, VIEW.h - 124, 240, 8, 4); ctx.fill();
    ctx.fillStyle = '#ffd76a';
    roundRect(ctx, 520, VIEW.h - 124, 240 * state.sweep, 8, 4); ctx.fill();
  }
}

/** Centre banner for end scoring and the final result. */
function drawBanner(ctx, state) {
  if (state.phase !== 'endScore' && state.phase !== 'matchOver' && state.phase !== 'challengeScore') return;
  ctx.fillStyle = 'rgba(6,16,30,0.55)';
  ctx.fillRect(0, 100, VIEW.w, VIEW.h - 210);
  // Confetti frozen mid-fall over the sheet.
  const crand = seededRandom(4242);
  for (let i = 0; i < 150; i++) {
    ctx.save();
    ctx.translate(crand() * VIEW.w, 108 + crand() * (VIEW.h - 220));
    ctx.rotate(crand() * Math.PI);
    ctx.fillStyle = `hsla(${crand() * 360}, 85%, 62%, 0.9)`;
    ctx.fillRect(-4, -2, 8, 4);
    ctx.restore();
  }
  const bw = 760, bh = state.phase === 'matchOver' ? 300 : 252;
  const bx = (VIEW.w - bw) / 2, by = (VIEW.h - bh) / 2 - 16;
  ctx.fillStyle = 'rgba(9,24,44,0.96)';
  roundRect(ctx, bx, by, bw, bh, 20); ctx.fill();
  ctx.strokeStyle = '#ffd76a'; ctx.lineWidth = 3; ctx.stroke();
  if (state.phase === 'endScore' && state.lastResult) {
    const r = state.lastResult;
    text(ctx, `END ${state.end} COMPLETE`, VIEW.w / 2, by + 46, 20, '#9fd0f5', 'center', 800);
    text(ctx, r.blank ? 'BLANK END' : `${TEAMS[r.team].name} +${r.points}`,
      VIEW.w / 2, by + 102, 56, r.blank ? '#d7e9f8' : TEAMS[r.team].main === '#f2b705' ? '#ffd76a' : '#ff8b96', 'center', 900);
    text(ctx, r.text, VIEW.w / 2, by + 152, 18, '#ffffff', 'center', 650);
    text(ctx, `RED ${state.scores.red} — ${state.scores.yellow} YELLOW · ⚒ hammer: ${TEAMS[state.nextHammer].name}`,
      VIEW.w / 2, by + 192, 18, '#ffd76a', 'center', 800);
  } else if (state.phase === 'challengeScore' && state.challengeResult) {
    const r = state.challengeResult;
    text(ctx, r.name.toUpperCase(), VIEW.w / 2, by + 42, 20, '#9fd0f5', 'center', 800);
    text(ctx, '★'.repeat(r.stars) + '☆'.repeat(3 - r.stars), VIEW.w / 2, by + 98, 62, '#ffd76a', 'center', 900);
    text(ctx, r.text, VIEW.w / 2, by + 152, 19, '#ffffff', 'center', 650);
    text(ctx, `Ladder total ★ ${totalStars(state)} / 15`, VIEW.w / 2, by + 190, 19, '#ffd76a', 'center', 800);
    text(ctx, state.challengeIndex >= CHALLENGES.length - 1
      ? 'Enter: menu · R: retry this shot' : 'Enter / click: next challenge · R: retry for more stars',
      VIEW.w / 2, by + 224, 16, '#a9c8e4', 'center', 650);
  } else if (state.phase === 'matchOver') {
    text(ctx, '🏆 FULL TIME', VIEW.w / 2, by + 52, 24, '#9fd0f5', 'center', 800);
    text(ctx, `RED ${state.scores.red} — ${state.scores.yellow} YELLOW`, VIEW.w / 2, by + 118, 58, '#ffffff', 'center', 900);
    text(ctx, state.verdict?.text ?? '', VIEW.w / 2, by + 176, 20, '#ffd76a', 'center', 750);
    // Per-end score line, like the board at a real rink.
    const line = state.endScores.map((e, i) => `E${i + 1} ${e.red}–${e.yellow}`).join('   ');
    text(ctx, line, VIEW.w / 2, by + 222, 16, '#a9c8e4', 'center', 650);
    text(ctx, 'Press R or click to play another match', VIEW.w / 2, by + 262, 17, '#ffffff', 'center', 700);
  }
}

/** Broadcast house-cam: a magnified live inset of the house, top-left,
 *  so the scoring stones are readable even in a shrunk screenshot. */
function drawHouseCam(ctx, state) {
  const px = 66, py = 128, pw = 292, ph = 222;
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.45)'; ctx.shadowBlur = 16; ctx.shadowOffsetY = 5;
  ctx.fillStyle = 'rgba(8,22,40,0.94)';
  roundRect(ctx, px, py, pw, ph, 14); ctx.fill();
  ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
  ctx.strokeStyle = '#ffd76a'; ctx.lineWidth = 2.4; ctx.stroke();
  // Header strip.
  ctx.fillStyle = '#d7263d';
  roundRect(ctx, px + 12, py + 10, 74, 22, 11); ctx.fill();
  text(ctx, '● LIVE', px + 49, py + 21.5, 13, '#ffffff', 'center', 900);
  text(ctx, 'HOUSE CAM', px + 96, py + 21.5, 16, '#ffffff', 'left', 900);
  text(ctx, `END ${Math.min(state.end, ENDS_IN_MATCH)}`, px + pw - 14, py + 21.5, 14, '#ffd76a', 'right', 900);
  // Magnified house: rings and every stone near it, scaled to fit.
  const cx = px + pw / 2, cy = py + 132, k = 0.72;
  ctx.save();
  roundRect(ctx, px + 8, py + 40, pw - 16, ph - 48, 10); ctx.clip();
  const ice = ctx.createRadialGradient(cx - 30, cy - 34, 10, cx, cy, 150);
  ice.addColorStop(0, '#f2f8fd'); ice.addColorStop(1, '#cfe4f4');
  ctx.fillStyle = ice; ctx.fillRect(px + 8, py + 40, pw - 16, ph - 48);
  for (const ring of RINGS) {
    ctx.fillStyle = ring.fill;
    ctx.beginPath(); ctx.arc(cx, cy, ring.r * k, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(20,50,85,0.35)'; ctx.lineWidth = 1.2; ctx.stroke();
  }
  ctx.fillStyle = 'rgba(31,95,174,0.55)';
  ctx.fillRect(px + 8, cy - 1, pw - 16, 2);
  ctx.fillRect(cx - 1, py + 40, 2, ph - 48);
  for (const s of state.stones) {
    if (s.removed) continue;
    const dx = (s.x - HOUSE.x) * k, dy = (s.y - HOUSE.y) * k;
    if (Math.abs(dx) > pw / 2 - 4 || Math.abs(dy) > 84) continue;
    drawStone(ctx, { ...s, x: cx + dx, y: cy + dy }, { scale: k });
  }
  ctx.restore();
  ctx.restore();
}

/** Speed ghosts trailing the running stone, plus ice spray. */
function drawMotionGhosts(ctx, state, t) {
  const active = state.stones.find((s) => s.id === state.activeId && !s.removed);
  if (state.phase !== 'slide' || !active || !active.moving) return;
  const speed = Math.hypot(active.vx, active.vy);
  if (speed < 60) return;
  const ux = active.vx / speed, uy = active.vy / speed;
  for (let i = 4; i >= 1; i--) {
    ctx.save();
    ctx.globalAlpha = 0.16 - i * 0.03;
    drawStone(ctx, { ...active, x: active.x - ux * i * 26, y: active.y - uy * i * 26 }, {});
    ctx.restore();
  }
  // Spray kicked up behind the stone.
  const rand = seededRandom(Math.floor(t * 30) * 13 + active.id);
  ctx.fillStyle = 'rgba(240,250,255,0.9)';
  for (let i = 0; i < 16; i++) {
    const back = 14 + rand() * 46, side = (rand() - 0.5) * 30;
    ctx.beginPath();
    ctx.arc(active.x - ux * back - uy * side, active.y - uy * back + ux * side,
      1 + rand() * 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** Challenge goal card: the shot asked for, stars banked, stone count. */
function drawChallengeHud(ctx, state) {
  if (state.mode !== 'challenge' || state.phase === 'menu') return;
  const c = CHALLENGES[state.challengeIndex];
  ctx.fillStyle = 'rgba(7,18,34,0.92)';
  roundRect(ctx, 40, 452, 452, 108, 14); ctx.fill();
  ctx.strokeStyle = '#ffd76a'; ctx.lineWidth = 2; ctx.stroke();
  text(ctx, `★ CHALLENGE LADDER · ${state.challengeIndex + 1}/${CHALLENGES.length}`, 62, 478, 15, '#ffd76a', 'left', 900);
  text(ctx, c.name.replace(/^\d+ · /, ''), 62, 506, 25, '#ffffff', 'left', 900);
  text(ctx, c.goal, 62, 536, 14.5, '#b9d6ee', 'left', 600);
  const banked = state.challengeStars[state.challengeIndex] || 0;
  text(ctx, '★'.repeat(banked) + '☆'.repeat(3 - banked), 470, 506, 26, '#ffd76a', 'right', 900);
  text(ctx, `total ★${totalStars(state)}/15`, 470, 536, 14, '#b9d6ee', 'right', 700);
}

/** Opening menu over the live sheet: big title, skip cards, two modes. */
function drawMenu(ctx, state) {
  if (state.phase !== 'menu') return;
  ctx.fillStyle = 'rgba(5,14,28,0.72)';
  ctx.fillRect(0, 100, VIEW.w, VIEW.h - 100);
  text(ctx, '冰上棋局', VIEW.w / 2, 196, 88, '#ffffff', 'center', 900);
  text(ctx, 'CURLING CLASH', VIEW.w / 2, 258, 40, '#ffd76a', 'center', 900);
  text(ctx, '8 ends vs the AI skip · hammer, sweeping, take-outs — or climb the Challenge Ladder',
    VIEW.w / 2, 300, 19, '#d7e9f8', 'center', 650);
  text(ctx, 'CHOOSE YOUR SKIP  (keys 1 · 2 · 3)', VIEW.w / 2, 382, 17, '#9fd0f5', 'center', 900);
  const blurbs = {
    rookie: ['1 · ROOKIE', 'wobbles, gentle first match'],
    pro: ['2 · PRO', 'reads the house, sweeps hard'],
    champion: ['3 · CHAMPION', 'simulates every candidate shot'],
  };
  for (const card of MENU_LAYOUT.difficulty) {
    const selected = state.difficulty === card.id;
    ctx.fillStyle = selected ? 'rgba(255,215,106,0.96)' : 'rgba(16,38,64,0.95)';
    roundRect(ctx, card.x, card.y, card.w, card.h, 14); ctx.fill();
    ctx.strokeStyle = selected ? '#ffffff' : 'rgba(140,190,235,0.6)';
    ctx.lineWidth = selected ? 3 : 1.6; ctx.stroke();
    text(ctx, blurbs[card.id][0], card.x + card.w / 2, card.y + 26, 21,
      selected ? '#14263e' : '#ffffff', 'center', 900);
    text(ctx, blurbs[card.id][1], card.x + card.w / 2, card.y + 54, 13,
      selected ? '#3d5875' : '#a9c8e4', 'center', 650);
  }
  const button = (r, label, sub, fill) => {
    ctx.fillStyle = fill;
    roundRect(ctx, r.x, r.y, r.w, r.h, 16); ctx.fill();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.2; ctx.stroke();
    text(ctx, label, r.x + r.w / 2, r.y + 24, 24, '#ffffff', 'center', 900);
    text(ctx, sub, r.x + r.w / 2, r.y + 47, 13.5, 'rgba(255,255,255,0.85)', 'center', 650);
  };
  button(MENU_LAYOUT.match, '▶  START MATCH', 'Enter · 8 ends, hammer & trophy', '#c62f3b');
  button(MENU_LAYOUT.challenge, '★  CHALLENGE LADDER', 'C · 5 preset shots, 15 stars', '#1d5fae');
  text(ctx, 'Mouse aims · Q/E handle · hold SPACE for weight · sweep while it runs · M mute',
    VIEW.w / 2, 598, 15, '#a9c8e4', 'center', 600);
}

/** Main entry: paint one frame of the whole game. */
export function draw(ctx, state, t) {
  drawArena(ctx, t);
  drawSheet(ctx);
  drawBrushTrail(ctx, state.brushTrail);
  drawMotionGhosts(ctx, state, t);

  const ranked = houseStones(state.stones);
  const counting = new Set((state.lastResult?.counting ?? []).map((s) => s.id));
  const shotId = ranked[0]?.stone.id;

  if ((state.phase === 'aim' || state.phase === 'charge' || state.phase === 'aiAim') && state.prediction) {
    drawPrediction(ctx, state.prediction, state.turnTeam);
  }

  // Stones waiting at the hack for the side about to throw.
  if (state.phase === 'aim' || state.phase === 'charge' || state.phase === 'aiAim') {
    const waiting = { id: 999001, team: state.turnTeam, x: HACK.x, y: HACK.y, angle: state.spin > 0 ? -0.5 : 0.5 };
    drawStone(ctx, waiting, { ring: 'rgba(255,255,255,0.85)' });
  }

  for (const s of state.stones) {
    if (s.removed) continue;
    const ring = state.phase === 'endScore' && counting.has(s.id)
      ? '#ffd76a'
      : s.id === shotId && state.phase !== 'slide' ? 'rgba(255,215,106,0.9)' : null;
    drawStone(ctx, s, ring ? { ring } : {});
  }
  if (shotId && state.phase !== 'slide' && state.phase !== 'matchOver') {
    const shot = state.stones.find((s) => s.id === shotId);
    if (shot) text(ctx, 'SHOT', shot.x, shot.y - STONE_R * 1.22 - 16, 14, '#8a6100', 'center', 900);
  }

  // Sweepers flank the running stone, brooms down when sweeping.
  const active = state.stones.find((s) => s.id === state.activeId && !s.removed);
  if (state.phase === 'slide' && active && active.moving) {
    const intensity = Math.max(state.sweep, 0.18);
    drawSweeper(ctx, active.x - 34, active.y - 62, -1, active.team, t, intensity);
    drawSweeper(ctx, active.x - 34, active.y + 62, 1, active.team, t, intensity);
  }

  if (state.phase !== 'endScore' && state.phase !== 'matchOver' && state.phase !== 'challengeScore') drawHouseCam(ctx, state);
  drawChallengeHud(ctx, state);
  drawScoreboard(ctx, state);
  drawControlBar(ctx, state, t);
  drawBanner(ctx, state);
  drawMenu(ctx, state);
}
