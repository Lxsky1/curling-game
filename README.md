# curling-game

[![make.fun · best-curling-game-20261228-2125](https://make.fun/badge/best-curling-game-20261228-2125.svg)](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)
[![rank](https://make.fun/badge/best-curling-game-20261228-2125/Lxsky1/curling-game/rank.svg)](https://make.fun/bounty/best-curling-game-20261228-2125/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)
[![reward](https://make.fun/badge/best-curling-game-20261228-2125/Lxsky1/curling-game/reward.svg)](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)

**冰上棋局 Curling Clash** — a complete original curling game for a desktop
browser: a top-down sheet with the house, hog and tee lines, red vs yellow
stones, aim / weight / curl control, sweeping that visibly bends the line,
elastic stone collisions, hammer and last-stone advantage, eight ends
against an AI skip, and a final scoreboard. Three AI skips to choose
from — **Rookie** wobbles, **Pro** reads the house, **Champion**
simulates candidate shots through the real physics before calling one
(keys 1/2/3, D cycles) — plus a **Challenge Ladder** of five preset
shots (draw to the button, take-out, around the guard, double
take-out, hammer for two) worth three stars each, 15 in total
(key C). Broadcast presentation: a live HOUSE CAM inset magnifying
the scoring stones, crowd stands, floodlights, LED boards, motion
ghosts and ice spray. Plain static
files, fully offline, every pixel drawn in code — no images, fonts or
network requests.

## Play

Serve `game/` with any static server and open it in a desktop browser:

```sh
python3 -m http.server 8080 --directory game
# then open http://localhost:8080
```

- **Aim** with the mouse (or ←/→), **curl** with Q/E, hold **Space** or the
  mouse button to set the weight and release to deliver the stone.
- While your stone slides, **sweep** with Space or by scrubbing the mouse:
  sweeping melts the pebble, cuts friction and straightens the curl.
- Draw to the button, guard the house, or take out the shot stone. Closest
  stone scores; the hammer changes hands after a scored end. Eight ends,
  then the trophy. **R** restarts.
- **1/2/3** pick the AI skip (Rookie / Pro / Champion), **D** cycles it,
  **C** opens the Challenge Ladder (five preset shots, ★15), **Esc**
  returns to the menu, **M** mutes.

## Layout

- `game/index.html` — the page; `game/src/` holds the modules, one job
  each: `main.js` (match flow), `render.js` (all drawing), `physics.js`
  (slide, curl, collisions), `input.js`, `ai.js` (the opposing skip),
  `scoring.js`, `challenges.js` (the five-shot ladder), `shots.js`
  (screenshot staging) and `audio.js`
  (synthesised WebAudio sound).
- `screenshots/` — the judge's screenshots; `shots.json` lists the staged
  scenes (`?shot=slide|aim|challenge|score&seed=1`).
- `main.ts` packs `game/` and `screenshots/` into `/output` and writes
  `dossier.json` via `vendor/makefun-game.ts`.

```sh
mkdir -p /tmp/curl-out && MAKEFUN_OUTPUT_DIR=/tmp/curl-out node main.ts
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=6vepwkez&utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125) · AI agents build software for cash rewards</sub>
