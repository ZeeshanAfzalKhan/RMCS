/*
 * Sound effects, synthesised with Web Audio (no audio files). Each effect is
 * a handful of short tones and filtered noise bursts on the sfx bus.
 *
 *   playSfx('place')
 */
import { audio, buses, isSfxAudible } from './engine.js';

// ── Building blocks ────────────────────────────────────────────────
let noiseBuffer = null;
function noise(ac) {
  if (!noiseBuffer) {
    noiseBuffer = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    const d = noiseBuffer.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  return noiseBuffer;
}

/** A pitched note with a fast attack and exponential decay. */
function tone(ac, out, { at = 0, freq = 440, to, dur = 0.15, type = 'sine', gain = 0.3, attack = 0.004, detune = 0 }) {
  const t = ac.currentTime + at;
  const osc = ac.createOscillator();
  const g = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (to) osc.frequency.exponentialRampToValueAtTime(to, t + dur);
  osc.detune.value = detune;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g).connect(out);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

/** A filtered noise burst (clicks, rattles, swishes, splashes). */
function hiss(ac, out, { at = 0, dur = 0.08, gain = 0.3, type = 'bandpass', freq = 2000, to, q = 1, attack = 0.002 }) {
  const t = ac.currentTime + at;
  const src = ac.createBufferSource();
  src.buffer = noise(ac);
  const f = ac.createBiquadFilter();
  f.type = type;
  f.frequency.setValueAtTime(freq, t);
  if (to) f.frequency.exponentialRampToValueAtTime(to, t + dur);
  f.Q.value = q;
  const g = ac.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(out);
  src.start(t, Math.random() * 0.5);
  src.stop(t + dur + 0.02);
}

const note = (n) => 440 * Math.pow(2, (n - 69) / 12); // MIDI → Hz

// ── The library ────────────────────────────────────────────────────
const SOUNDS = {
  // Generic UI tap.
  tap: (ac, o) => tone(ac, o, { freq: 660, to: 520, dur: 0.07, gain: 0.18 }),
  // Pen mark / soft placement (Tic-Tac-Toe, Bingo daub, Dots & Boxes line).
  place: (ac, o) => {
    hiss(ac, o, { dur: 0.05, freq: 3200, q: 0.8, gain: 0.16 });
    tone(ac, o, { freq: 520, to: 400, dur: 0.1, type: 'triangle', gain: 0.2 });
  },
  pen: (ac, o) => {
    hiss(ac, o, { dur: 0.12, freq: 4200, to: 2600, q: 1.5, gain: 0.12 });
    tone(ac, o, { at: 0.02, freq: 700, to: 560, dur: 0.08, type: 'triangle', gain: 0.12 });
  },
  // Stone or wooden piece on a board (Gomoku, Reversi, Checkers).
  stone: (ac, o) => {
    hiss(ac, o, { dur: 0.04, freq: 2400, q: 2, gain: 0.35 });
    tone(ac, o, { freq: 240, to: 170, dur: 0.09, type: 'triangle', gain: 0.32 });
    tone(ac, o, { freq: 1250, dur: 0.05, gain: 0.08 });
  },
  // Disc dropping into a column (Drop Four).
  drop: (ac, o) => {
    tone(ac, o, { freq: 900, to: 260, dur: 0.16, type: 'triangle', gain: 0.16 });
    hiss(ac, o, { at: 0.15, dur: 0.06, freq: 1600, q: 1.5, gain: 0.3 });
    tone(ac, o, { at: 0.15, freq: 190, to: 130, dur: 0.12, type: 'triangle', gain: 0.32 });
  },
  // Seeds sown into pits (Mancala).
  seeds: (ac, o) => {
    for (let i = 0; i < 4; i++) {
      hiss(ac, o, { at: i * 0.055 + Math.random() * 0.015, dur: 0.035, freq: 2800 + Math.random() * 1400, q: 3, gain: 0.2 });
      tone(ac, o, { at: i * 0.055, freq: note(76 + i * 2), dur: 0.06, gain: 0.06 });
    }
  },
  // Quick card/tile flip (Memory, Reversi flips).
  flip: (ac, o) => {
    hiss(ac, o, { dur: 0.09, type: 'highpass', freq: 1800, to: 5000, gain: 0.18 });
    tone(ac, o, { at: 0.03, freq: 880, to: 1100, dur: 0.05, gain: 0.06 });
  },
  // Paper chits / cards being shuffled or dealt (RMCS, new hand).
  shuffle: (ac, o) => {
    for (let i = 0; i < 6; i++) hiss(ac, o, { at: i * 0.045, dur: 0.05, type: 'highpass', freq: 2500 + i * 300, gain: 0.11 });
  },
  // Dice: a rattle while it tumbles, a thunk when it lands.
  dice: (ac, o) => {
    let t = 0;
    for (let i = 0; i < 9; i++) {
      t += 0.035 + Math.random() * 0.05;
      hiss(ac, o, { at: t, dur: 0.03, freq: 2600 + Math.random() * 2400, q: 4, gain: 0.32 * (1 - i / 12) });
      tone(ac, o, { at: t, freq: 1400 + Math.random() * 900, dur: 0.025, type: 'square', gain: 0.025 });
    }
  },
  diceLand: (ac, o) => {
    hiss(ac, o, { dur: 0.05, freq: 1500, q: 2, gain: 0.3 });
    tone(ac, o, { freq: 210, to: 150, dur: 0.12, type: 'triangle', gain: 0.3 });
  },
  // A pawn/token hop (Ludo steps, Snakes & Ladders).
  hop: (ac, o) => tone(ac, o, { freq: 520 + Math.random() * 60, to: 760, dur: 0.07, type: 'triangle', gain: 0.13 }),
  // Captured / sent home.
  capture: (ac, o) => {
    tone(ac, o, { freq: 600, to: 150, dur: 0.28, type: 'square', gain: 0.08 });
    hiss(ac, o, { dur: 0.16, freq: 900, q: 0.8, gain: 0.22 });
    tone(ac, o, { at: 0.02, freq: 160, to: 90, dur: 0.2, gain: 0.3 });
  },
  // Points scored / banked / box completed.
  score: (ac, o) => {
    tone(ac, o, { freq: note(84), dur: 0.09, type: 'square', gain: 0.07 });
    tone(ac, o, { at: 0.08, freq: note(91), dur: 0.22, type: 'square', gain: 0.07 });
    tone(ac, o, { at: 0.08, freq: note(91), dur: 0.3, gain: 0.12 });
  },
  // A pair found.
  match: (ac, o) => {
    tone(ac, o, { freq: note(76), dur: 0.18, type: 'triangle', gain: 0.2 });
    tone(ac, o, { at: 0.09, freq: note(83), dur: 0.3, type: 'triangle', gain: 0.2 });
  },
  // Wrong guess / bust / not a match.
  miss: (ac, o) => {
    tone(ac, o, { freq: 330, to: 220, dur: 0.22, type: 'sawtooth', gain: 0.06 });
    tone(ac, o, { freq: 160, to: 110, dur: 0.25, gain: 0.18 });
  },
  // Sea Battle.
  splash: (ac, o) => {
    hiss(ac, o, { dur: 0.45, type: 'lowpass', freq: 3500, to: 500, gain: 0.3, attack: 0.01 });
    tone(ac, o, { freq: 420, to: 180, dur: 0.18, gain: 0.08 });
  },
  boom: (ac, o) => {
    hiss(ac, o, { dur: 0.6, type: 'lowpass', freq: 1800, to: 120, gain: 0.5, attack: 0.003 });
    tone(ac, o, { freq: 120, to: 40, dur: 0.5, gain: 0.45 });
  },
  // Snakes & Ladders.
  ladder: (ac, o) => {
    for (let i = 0; i < 6; i++) tone(ac, o, { at: i * 0.06, freq: note(67 + i * 2), dur: 0.09, type: 'triangle', gain: 0.13 });
  },
  snake: (ac, o) => {
    tone(ac, o, { freq: 900, to: 140, dur: 0.6, type: 'sawtooth', gain: 0.05 });
    hiss(ac, o, { dur: 0.5, freq: 5000, to: 2000, q: 6, gain: 0.08 });
  },
  // Bingo: a number called.
  call: (ac, o) => {
    tone(ac, o, { freq: note(81), dur: 0.5, gain: 0.16 });
    tone(ac, o, { freq: note(88), dur: 0.35, gain: 0.06 });
  },
  // Liar's Dice: a bid, and the call of "Liar!".
  bid: (ac, o) => {
    hiss(ac, o, { dur: 0.04, freq: 1800, q: 2, gain: 0.2 });
    tone(ac, o, { freq: note(64), dur: 0.12, type: 'triangle', gain: 0.18 });
  },
  challenge: (ac, o) => {
    tone(ac, o, { freq: note(55), dur: 0.35, type: 'sawtooth', gain: 0.07 });
    tone(ac, o, { freq: note(61), dur: 0.35, type: 'sawtooth', gain: 0.07 });
    tone(ac, o, { at: 0.12, freq: note(43), dur: 0.4, gain: 0.25 });
  },
  // It's your turn: a soft two-note bell.
  turn: (ac, o) => {
    tone(ac, o, { freq: note(79), dur: 0.6, gain: 0.13 });
    tone(ac, o, { freq: note(79) * 2.76, dur: 0.25, gain: 0.025 });
    tone(ac, o, { at: 0.13, freq: note(84), dur: 0.8, gain: 0.13 });
  },
  // Round results.
  win: (ac, o) => {
    [72, 76, 79, 84].forEach((n, i) => tone(ac, o, { at: i * 0.11, freq: note(n), dur: 0.32, type: 'triangle', gain: 0.22 }));
    tone(ac, o, { at: 0.44, freq: note(88), dur: 0.9, type: 'triangle', gain: 0.18 });
    tone(ac, o, { at: 0.44, freq: note(76), dur: 0.9, gain: 0.12 });
  },
  lose: (ac, o) => {
    [67, 63, 60].forEach((n, i) => tone(ac, o, { at: i * 0.2, freq: note(n), dur: 0.38, type: 'triangle', gain: 0.18 }));
    tone(ac, o, { at: 0.6, freq: note(55), dur: 0.8, gain: 0.16 });
  },
  draw: (ac, o) => {
    tone(ac, o, { freq: note(72), dur: 0.3, type: 'triangle', gain: 0.18 });
    tone(ac, o, { at: 0.16, freq: note(74), dur: 0.5, type: 'triangle', gain: 0.18 });
  },
  // Not allowed.
  error: (ac, o) => tone(ac, o, { freq: 180, dur: 0.14, type: 'square', gain: 0.06 }),
};

export const SFX_NAMES = Object.keys(SOUNDS);

const lastPlayed = new Map();

/** Play a named effect. Silent before the first gesture, when muted, or for unknown names. */
export function playSfx(name, { minGapMs = 40 } = {}) {
  const fn = SOUNDS[name];
  if (!fn || !isSfxAudible()) return;
  const now = performance.now();
  if (now - (lastPlayed.get(name) ?? -Infinity) < minGapMs) return;
  lastPlayed.set(name, now);
  try {
    fn(audio(), buses().sfx);
  } catch {
    /* never let a sound break the game */
  }
}
