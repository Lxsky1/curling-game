// audio.js — every sound synthesised with WebAudio: the granite clack of
// a take-out, broom hiss while sweeping, a soft release rumble and a
// little score chime. No audio files, nothing fetched. Browsers require
// a user gesture first, so the context wakes on the first input.

let ctx = null;
let sweepNodes = null;

export function wakeAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
}

function tone(freq, dur, type, gain, slideTo) {
  if (!ctx) return;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, ctx.currentTime);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + dur);
  amp.gain.setValueAtTime(gain, ctx.currentTime);
  amp.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
  osc.connect(amp).connect(ctx.destination);
  osc.start(); osc.stop(ctx.currentTime + dur);
}

/** Granite on granite: a bright click whose pitch follows the impact. */
export function clack(force) {
  if (!ctx) return;
  const strength = Math.min(1, force / 320);
  tone(1450 + strength * 900, 0.09, 'triangle', 0.12 + strength * 0.22, 700);
  tone(2900, 0.045, 'sine', 0.05 + strength * 0.08);
}

/** Release: a low rumble as the stone leaves the hand. */
export function releaseSound(power) {
  tone(90 + power * 0.7, 0.35, 'sine', 0.10, 55);
}

/** Broom hiss, started/stopped with the sweeping and following intensity. */
export function setSweepSound(intensity) {
  if (!ctx) return;
  if (intensity > 0.05 && !sweepNodes) {
    const len = ctx.sampleRate;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buffer; src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass'; filter.frequency.value = 2600; filter.Q.value = 0.7;
    const amp = ctx.createGain(); amp.gain.value = 0;
    src.connect(filter).connect(amp).connect(ctx.destination);
    src.start();
    sweepNodes = { src, amp };
  }
  if (sweepNodes) {
    sweepNodes.amp.gain.setTargetAtTime(intensity * 0.055, ctx.currentTime, 0.05);
    if (intensity <= 0.05) {
      const { src, amp } = sweepNodes;
      sweepNodes = null;
      setTimeout(() => { try { src.stop(); } catch { /* already stopped */ } amp.disconnect(); }, 180);
    }
  }
}

/** End scored: two warm notes; a multi-point end adds a third. */
export function scoreChime(points, good) {
  const base = good ? 523 : 392;
  tone(base, 0.28, 'sine', 0.14);
  setTimeout(() => tone(base * 1.25, 0.32, 'sine', 0.14), 140);
  if (points >= 3) setTimeout(() => tone(base * 1.5, 0.45, 'sine', 0.16), 290);
}

/** Match won: a small fanfare arpeggio. */
export function fanfare() {
  [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, 0.5, 'triangle', 0.16), i * 170));
}
