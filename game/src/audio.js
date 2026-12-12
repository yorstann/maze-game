// audio.js — every sound is synthesized with WebAudio: soft chimes
// for pickups, a low thud for walls, a shiver when a wraith is close.
// No audio files, nothing loaded. Starts on the first user gesture.

let ctx = null;
let muted = false;
let master = null;

export function initAudio() {
  if (ctx) {
    if (ctx.state === 'suspended') ctx.resume();
    return;
  }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = 0.5;
  master.connect(ctx.destination);
}

export function toggleMute() {
  muted = !muted;
  if (master) master.gain.value = muted ? 0 : 0.5;
  return muted;
}

export const isMuted = () => muted;

function tone(freq, dur, type = 'sine', vol = 0.2, delay = 0, slideTo = null) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  gain.gain.setValueAtTime(0, t0);
  gain.gain.linearRampToValueAtTime(vol, t0 + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(gain).connect(master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

export const sfx = {
  step() { tone(190 + Math.random() * 30, 0.05, 'triangle', 0.03); },
  bump() { tone(82, 0.12, 'sine', 0.16, 0, 55); },
  shard() { tone(880, 0.16, 'sine', 0.16); tone(1318, 0.22, 'sine', 0.13, 0.07); },
  firefly() { tone(1568, 0.14, 'sine', 0.1); tone(2093, 0.18, 'sine', 0.08, 0.06); },
  key() { tone(659, 0.14, 'triangle', 0.16); tone(988, 0.24, 'triangle', 0.16, 0.09); },
  gate() { tone(147, 0.5, 'sawtooth', 0.07, 0, 98); tone(294, 0.4, 'triangle', 0.12, 0.12); },
  oil() { tone(523, 0.2, 'sine', 0.13, 0, 784); },
  scroll() { tone(392, 0.18, 'triangle', 0.13); tone(587, 0.26, 'triangle', 0.13, 0.08); },
  hit() { tone(311, 0.35, 'sawtooth', 0.16, 0, 104); },
  warn() { tone(1175, 0.09, 'sine', 0.05); },
  floorClear() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.3, 'triangle', 0.15, i * 0.1)); },
  victory() { [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => tone(f, 0.42, 'triangle', 0.16, i * 0.13)); },
  gameOver() { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.45, 'sine', 0.15, i * 0.16)); },
};
