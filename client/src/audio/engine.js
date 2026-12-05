/*
 * Audio engine: one AudioContext, with separate gain buses for music and
 * sound effects, plus the saved volume settings.
 *
 *   music bus ─┐
 *              ├─ compressor ─ destination
 *   sfx bus  ──┘
 *
 * Browsers only allow audio after a user gesture, so the context is created
 * (or resumed) on the first tap, click or key press. Nothing plays before
 * that, so music never autoplays on page load. iOS only unlocks audio inside
 * touchend/click, and Android can need a second tap, so every gesture type is
 * watched, and any later gesture resumes audio the browser has suspended
 * (headphones unplugged, a phone call…).
 */

const STORE_KEY = 'parlour.sound.v1';
export const DEFAULT_SETTINGS = { music: 35, sfx: 70, musicMuted: false, sfxMuted: false };

function loadSettings() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORE_KEY) || 'null');
    if (!raw || typeof raw !== 'object') return { ...DEFAULT_SETTINGS };
    const pct = (v, d) => (Number.isFinite(v) ? Math.min(100, Math.max(0, Math.round(v))) : d);
    return {
      music: pct(raw.music, DEFAULT_SETTINGS.music),
      sfx: pct(raw.sfx, DEFAULT_SETTINGS.sfx),
      musicMuted: !!raw.musicMuted,
      sfxMuted: !!raw.sfxMuted,
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

let settings = typeof window === 'undefined' ? { ...DEFAULT_SETTINGS } : loadSettings();
const listeners = new Set();

export function getSettings() {
  return settings;
}

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function updateSettings(patch) {
  settings = { ...settings, ...patch };
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(settings));
  } catch {
    /* private mode: settings last for this visit only */
  }
  applyVolumes();
  listeners.forEach((fn) => fn(settings));
}

// ── Context and buses ───────────────────────────────────────────────
let ctx = null;
let musicBus = null;
let sfxBus = null;
let hidden = typeof document !== 'undefined' && document.visibilityState === 'hidden';
const unlockListeners = new Set();

/** Perceptual curve: slider % → gain. Music runs quieter than effects at the same %. */
const curve = (pct, max) => max * Math.pow(pct / 100, 1.6);

function musicLevel() {
  return settings.musicMuted || hidden ? 0 : curve(settings.music, 0.45);
}
function sfxLevel() {
  return settings.sfxMuted ? 0 : curve(settings.sfx, 0.9);
}

function applyVolumes() {
  if (!ctx) return;
  const t = ctx.currentTime;
  musicBus.gain.setTargetAtTime(musicLevel(), t, 0.12);
  sfxBus.gain.setTargetAtTime(sfxLevel(), t, 0.03);
}

function createContext() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  // iOS 16.4+: play through the ring/silent switch, like a game or video would.
  try {
    if (navigator.audioSession) navigator.audioSession.type = 'playback';
  } catch {
    /* not supported */
  }
  ctx = new AC();
  ctx.onstatechange = onStateChange;
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -14;
  comp.knee.value = 12;
  comp.ratio.value = 4;
  comp.attack.value = 0.004;
  comp.release.value = 0.2;
  comp.connect(ctx.destination);
  musicBus = ctx.createGain();
  sfxBus = ctx.createGain();
  musicBus.gain.value = 0;
  sfxBus.gain.value = sfxLevel();
  musicBus.connect(comp);
  sfxBus.connect(comp);
  applyVolumes();
  return ctx;
}

/** 'unsupported' (no Web Audio), 'locked' (waiting for a gesture) or 'running'. */
export function getAudioState() {
  if (typeof window === 'undefined' || !(window.AudioContext || window.webkitAudioContext)) return 'unsupported';
  return ctx?.state === 'running' ? 'running' : 'locked';
}

/** The running context, or null before the first gesture / without Web Audio. */
export function audio() {
  return ctx && ctx.state === 'running' ? ctx : null;
}
export const buses = () => ({ music: musicBus, sfx: sfxBus });
export const isSfxAudible = () => !!audio() && sfxLevel() > 0;
export const isMusicAudible = () => !!audio() && musicLevel() > 0;

/** Called once audio is allowed (after the first gesture). */
export function onUnlock(fn) {
  if (audio()) fn();
  else unlockListeners.add(fn);
  return () => unlockListeners.delete(fn);
}

function onStateChange() {
  if (ctx?.state === 'running') {
    const fns = [...unlockListeners];
    unlockListeners.clear();
    fns.forEach((fn) => fn());
  }
  listeners.forEach((fn) => fn(settings)); // the panel shows whether audio is on
}

/**
 * Start (or resume) audio. Must run inside a user gesture; safe to call often.
 * Exported so a "Turn on sound" button can call it from its click handler.
 */
export function enableAudio() {
  if (!ctx && !createContext()) return;
  if (ctx.state !== 'running') {
    // A one-sample silent buffer started inside the gesture unlocks iOS Safari.
    try {
      const src = ctx.createBufferSource();
      src.buffer = ctx.createBuffer(1, 1, ctx.sampleRate);
      src.connect(ctx.destination);
      src.start(0);
    } catch {
      /* ignore */
    }
    ctx.resume().then(onStateChange, () => {});
  }
}

function unlock() {
  if (!ctx || ctx.state !== 'running') enableAudio();
}

const GESTURES = ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown'];

if (typeof window !== 'undefined') {
  GESTURES.forEach((type) => window.addEventListener(type, unlock, { capture: true, passive: true }));
  // Fade music out while the tab is in the background.
  document.addEventListener('visibilitychange', () => {
    hidden = document.visibilityState === 'hidden';
    applyVolumes();
  });
}
