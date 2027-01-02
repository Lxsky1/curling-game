// input.js — keyboard and mouse, translated into game intentions:
// aim at the pointer, charge/release the weight, choose the handle with
// Q/E, sweep by holding Space or scrubbing the mouse, restart with R.
// Coordinates are mapped into the fixed 1280x720 logical view so the
// game plays identically at any window size.

import { VIEW } from './physics.js';

export function attachInput(canvas, handlers) {
  const toView = (event) => {
    const rect = canvas.getBoundingClientRect();
    // The canvas letterboxes the 16:9 view; undo that transform.
    const scale = Math.min(rect.width / VIEW.w, rect.height / VIEW.h);
    const ox = (rect.width - VIEW.w * scale) / 2;
    const oy = (rect.height - VIEW.h * scale) / 2;
    return {
      x: (event.clientX - rect.left - ox) / scale,
      y: (event.clientY - rect.top - oy) / scale,
    };
  };

  let lastPointer = null;
  let lastTime = 0;

  canvas.addEventListener('pointermove', (event) => {
    const p = toView(event);
    const now = performance.now();
    // Scrub speed feeds the brooms while a stone is sliding.
    let scrub = 0;
    if (lastPointer && now > lastTime) {
      scrub = Math.hypot(p.x - lastPointer.x, p.y - lastPointer.y) / Math.max(1, now - lastTime);
    }
    lastPointer = p; lastTime = now;
    handlers.onAim(p.x, p.y, scrub);
  });

  canvas.addEventListener('pointerdown', (event) => {
    canvas.setPointerCapture?.(event.pointerId);
    const p = toView(event);
    handlers.onPress(p.x, p.y);
  });
  canvas.addEventListener('pointerup', () => handlers.onRelease());
  canvas.addEventListener('pointercancel', () => handlers.onRelease());

  const held = new Set();
  window.addEventListener('keydown', (event) => {
    const key = event.key.toLowerCase();
    if ([' ', 'arrowleft', 'arrowright', 'arrowup', 'arrowdown'].includes(key)) event.preventDefault();
    if (event.repeat) { held.add(key); return; }
    held.add(key);
    if (key === ' ') handlers.onPress();
    else if (key === 'q') handlers.onHandle(-1);
    else if (key === 'e') handlers.onHandle(1);
    else if (key === 'r') handlers.onRestart();
    else if (key === 'enter') handlers.onConfirm();
    else if (key === 'm') handlers.onMuteToggle();
    else if (key === '1') handlers.onDifficulty('rookie');
    else if (key === '2') handlers.onDifficulty('pro');
    else if (key === '3') handlers.onDifficulty('champion');
    else if (key === 'd') handlers.onCycleDifficulty();
    else if (key === 'c') handlers.onChallenge();
    else if (key === 'escape') handlers.onMenu();
  });
  window.addEventListener('keyup', (event) => {
    const key = event.key.toLowerCase();
    held.delete(key);
    if (key === ' ') handlers.onRelease();
  });

  return {
    /** Polled each frame for smooth aim/weight nudges. */
    poll(dt) {
      let aimDelta = 0, powerDelta = 0;
      if (held.has('arrowleft') || held.has('a')) aimDelta -= 1;
      if (held.has('arrowright') || held.has('d')) aimDelta += 1;
      if (held.has('arrowup') || held.has('w')) powerDelta += 1;
      if (held.has('arrowdown') || held.has('s')) powerDelta -= 1;
      if (aimDelta || powerDelta) handlers.onNudge(aimDelta * dt, powerDelta * dt);
    },
    spaceHeld: () => held.has(' '),
  };
}
