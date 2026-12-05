/*
 * Background music: small generative loops, one per mood, synthesised live.
 * Each mood is a chord progression with a soft pad, a bass line, a plucked
 * melody and (for some) light percussion, scheduled ~0.25 s ahead on an
 * eighth-note grid. Changing mood crossfades over ~1.5 s.
 *
 *   setMusicMood('calm')   // or 'lobby', 'playful', 'tense', null for silence
 */
import { audio, buses, isMusicAudible, onUnlock } from './engine.js';

const hz = (n) => 440 * Math.pow(2, (n - 69) / 12);

/*
 * Chords are MIDI notes (60 = middle C). Patterns are 8 eighth notes (one bar):
 *   bass  – semitone offset from the chord root (an octave down), or null
 *   arp   – index into the chord (wraps up an octave), or null
 *   perc  – 'k' kick, 's' shaker, null
 */
const MOODS = {
  // Hub, lobby: warm and unhurried.
  lobby: {
    bpm: 76,
    chords: [
      [65, 69, 72, 76], // Fmaj7
      [62, 65, 69, 72], // Dm7
      [58, 62, 65, 69], // B♭maj7
      [60, 64, 67, 69], // C6
    ],
    bass: [0, null, null, null, 7, null, null, null],
    arp: [0, 2, 1, 3, null, 2, null, 1],
    arpChance: 0.75,
    arpOctave: 12,
    pluck: 'keys',
    perc: null,
    padLevel: 0.11,
  },
  // Board strategy games: spacious, thoughtful.
  calm: {
    bpm: 66,
    chords: [
      [62, 66, 69, 73], // Dmaj7
      [59, 62, 66, 69], // Bm7
      [55, 59, 62, 66], // Gmaj7
      [57, 61, 64, 67], // A7
    ],
    bass: [0, null, null, null, null, null, null, null],
    arp: [null, 2, null, 3, null, 1, null, null],
    arpChance: 0.55,
    arpOctave: 12,
    melodyScale: [62, 64, 66, 69, 71, 74, 76, 78, 81], // D major pentatonic
    melodyChance: 0.18,
    pluck: 'koto',
    perc: null,
    padLevel: 0.12,
  },
  // Dice and race games: bouncy.
  playful: {
    bpm: 108,
    chords: [
      [60, 64, 67], // C
      [57, 60, 64], // Am
      [53, 57, 60], // F
      [55, 59, 62], // G
    ],
    bass: [0, null, 7, null, 0, null, 7, 5],
    arp: [0, 1, 2, 1, 3, 1, 2, 1],
    arpChance: 0.85,
    arpOctave: 12,
    pluck: 'marimba',
    perc: ['k', 's', 's', 's', 'k', 's', 's', 's'],
    padLevel: 0.07,
  },
  // Bluffing, hidden information: low and suspenseful.
  tense: {
    bpm: 88,
    chords: [
      [57, 60, 64], // Am
      [53, 57, 60], // F
      [50, 53, 57], // Dm
      [52, 56, 59], // E
    ],
    bass: [0, 0, null, 0, 0, null, 0, null],
    arp: [null, null, 2, null, null, 1, null, 3],
    arpChance: 0.6,
    arpOctave: 12,
    pluck: 'bell',
    perc: ['k', null, null, null, 'k', null, 'k', null],
    padLevel: 0.1,
  },
};
export const MUSIC_MOODS = Object.keys(MOODS);

// ── Instruments (absolute start time `t`) ──────────────────────────
function env(ac, out, t, { attack, hold = 0, release, level }) {
  const g = ac.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(level, t + attack);
  if (hold) g.gain.setValueAtTime(level, t + attack + hold);
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + hold + release);
  g.connect(out);
  return { g, end: t + attack + hold + release };
}

function osc(ac, dest, t, end, freq, type = 'sine', detune = 0) {
  const o = ac.createOscillator();
  o.type = type;
  o.frequency.value = freq;
  o.detune.value = detune;
  o.connect(dest);
  o.start(t);
  o.stop(end + 0.05);
}

function pad(ac, out, t, notes, dur, level) {
  const f = ac.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.value = 1100;
  f.Q.value = 0.4;
  const { g, end } = env(ac, out, t, { attack: Math.min(1.2, dur * 0.3), hold: dur * 0.45, release: dur * 0.5, level });
  f.connect(g);
  for (const n of notes) {
    osc(ac, f, t, end, hz(n), 'triangle', -6);
    osc(ac, f, t, end, hz(n), 'sine', 7);
  }
}

function bass(ac, out, t, n, dur) {
  const { g, end } = env(ac, out, t, { attack: 0.01, release: dur, level: 0.22 });
  osc(ac, g, t, end, hz(n));
  osc(ac, g, t, end, hz(n) * 2, 'triangle', 0);
}

const PLUCKS = {
  keys: { partials: [[1, 'sine', 1], [2, 'sine', 0.25], [3, 'triangle', 0.06]], release: 0.9, level: 0.07 },
  koto: { partials: [[1, 'triangle', 1], [2, 'sine', 0.3], [4.1, 'sine', 0.05]], release: 1.2, level: 0.07 },
  marimba: { partials: [[1, 'sine', 1], [4, 'sine', 0.18]], release: 0.32, level: 0.09 },
  bell: { partials: [[1, 'sine', 1], [2.76, 'sine', 0.22], [5.4, 'sine', 0.06]], release: 1.6, level: 0.05 },
};

function pluck(ac, out, t, n, kind) {
  const p = PLUCKS[kind] ?? PLUCKS.keys;
  const { g, end } = env(ac, out, t, { attack: 0.005, release: p.release, level: p.level });
  for (const [mult, type, amt] of p.partials) {
    const pg = ac.createGain();
    pg.gain.value = amt;
    pg.connect(g);
    osc(ac, pg, t, end, hz(n) * mult, type);
  }
}

let noiseBuf = null;
function perc(ac, out, t, kind) {
  if (kind === 'k') {
    const { g, end } = env(ac, out, t, { attack: 0.003, release: 0.22, level: 0.2 });
    const o = ac.createOscillator();
    o.frequency.setValueAtTime(110, t);
    o.frequency.exponentialRampToValueAtTime(45, t + 0.18);
    o.connect(g);
    o.start(t);
    o.stop(end + 0.05);
  } else if (kind === 's') {
    if (!noiseBuf) {
      noiseBuf = ac.createBuffer(1, ac.sampleRate / 2, ac.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    const src = ac.createBufferSource();
    src.buffer = noiseBuf;
    const f = ac.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = 7000;
    const { g, end } = env(ac, out, t, { attack: 0.002, release: 0.05, level: 0.035 });
    src.connect(f).connect(g);
    src.start(t, Math.random() * 0.3);
    src.stop(end + 0.02);
  }
}

// ── Scheduler ──────────────────────────────────────────────────────
const LOOKAHEAD = 0.25;
const STEPS_PER_CHORD = 16; // two bars of eighths

let wanted = null;
let current = null; // { name, m, gain, step, next, timer }

function playStep(ac, s, t) {
  const { m } = s;
  const stepDur = 60 / m.bpm / 2;
  const chord = m.chords[Math.floor(s.step / STEPS_PER_CHORD) % m.chords.length];
  const pos = s.step % STEPS_PER_CHORD;
  const beat = s.step % 8;
  const out = s.gain;

  if (pos === 0) pad(ac, out, t, chord, STEPS_PER_CHORD * stepDur, m.padLevel);
  const b = m.bass[beat];
  if (b != null) bass(ac, out, t, chord[0] - 12 + b, stepDur * 1.8);
  const a = m.arp[beat];
  if (a != null && Math.random() < m.arpChance) {
    const n = chord[a % chord.length] + m.arpOctave + (a >= chord.length ? 12 : 0);
    pluck(ac, out, t, n, m.pluck);
  }
  if (m.melodyScale && beat % 2 === 0 && Math.random() < m.melodyChance) {
    pluck(ac, out, t, m.melodyScale[Math.floor(Math.random() * m.melodyScale.length)] + 12, m.pluck);
  }
  const p = m.perc?.[beat];
  if (p) perc(ac, out, t, p);
}

function tick(s) {
  const ac = audio();
  if (!ac || s !== current) return;
  const stepDur = 60 / s.m.bpm / 2;
  // After the tab was throttled, skip ahead instead of firing a burst of late notes.
  if (s.next < ac.currentTime - 0.1) s.next = ac.currentTime + 0.05;
  while (s.next < ac.currentTime + LOOKAHEAD) {
    if (isMusicAudible()) playStep(ac, s, s.next);
    s.step++;
    s.next += stepDur;
  }
}

function stop(s, fade = 1.5) {
  clearInterval(s.timer);
  const ac = audio();
  if (!ac) return;
  s.gain.gain.cancelScheduledValues(ac.currentTime);
  s.gain.gain.setTargetAtTime(0.0001, ac.currentTime, fade / 4);
  setTimeout(() => s.gain.disconnect(), fade * 1000 + 3000);
}

function sync() {
  const ac = audio();
  if (!ac) return;
  if (current?.name === wanted) return;
  if (current) stop(current);
  current = null;
  if (!wanted || !MOODS[wanted]) return;
  const gain = ac.createGain();
  gain.gain.setValueAtTime(0.0001, ac.currentTime);
  gain.gain.exponentialRampToValueAtTime(1, ac.currentTime + 1.5);
  gain.connect(buses().music);
  const s = { name: wanted, m: MOODS[wanted], gain, step: 0, next: ac.currentTime + 0.1, timer: null };
  s.timer = setInterval(() => tick(s), 60);
  current = s;
  tick(s);
}

/** Ask for a mood; it starts once audio is unlocked by a gesture. */
export function setMusicMood(name) {
  wanted = name;
  if (audio()) sync();
  else onUnlock(sync);
}
