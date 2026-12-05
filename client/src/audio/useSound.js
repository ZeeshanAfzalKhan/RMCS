import { useEffect, useRef, useSyncExternalStore } from 'react';
import { enableAudio, getAudioState, getSettings, subscribe, updateSettings } from './engine.js';
import { setMusicMood } from './music.js';
import { playSfx } from './sfx.js';

export { enableAudio, playSfx, updateSettings };

/*
 * Per-game sound choices: the music mood and the sound for an ordinary move
 * (played by GameFrame whenever its announceKey changes). Dice games use null:
 * the die itself rattles, and tokens hop.
 */
export const GAME_SOUND = {
  tictactoe: { mood: 'calm', move: 'pen' },
  dotsandboxes: { mood: 'calm', move: 'pen' },
  gomoku: { mood: 'calm', move: 'stone' },
  reversi: { mood: 'calm', move: 'stone' },
  checkers: { mood: 'calm', move: 'stone' },
  mancala: { mood: 'calm', move: 'seeds' },
  memory: { mood: 'calm', move: 'flip' },
  fourinarow: { mood: 'playful', move: 'drop' },
  bingo: { mood: 'playful', move: 'call' },
  ludo: { mood: 'playful', move: null },
  snakesladders: { mood: 'playful', move: null },
  pig: { mood: 'playful', move: null },
  liarsdice: { mood: 'tense', move: 'bid' },
  seabattle: { mood: 'tense', move: null },
  rmcs: { mood: 'tense', move: 'shuffle' },
};
const FALLBACK = { mood: 'calm', move: 'place' };
export const soundFor = (gameId) => GAME_SOUND[gameId] ?? FALLBACK;

// Off-game screens (hub, landing page, lobby) get the lobby mood.
setMusicMood('lobby');

/** Saved sound settings; re-renders when they change. */
export function useSoundSettings() {
  return useSyncExternalStore(subscribe, getSettings, getSettings);
}

/** 'running', 'locked' (browser waiting for a gesture) or 'unsupported'; re-renders on change. */
export function useAudioState() {
  return useSyncExternalStore(subscribe, getAudioState, getAudioState);
}

/** Play this mood while the calling screen is mounted; back to the lobby mood after. */
export function useMusicMood(mood) {
  useEffect(() => {
    setMusicMood(mood ?? 'lobby');
    return () => setMusicMood('lobby');
  }, [mood]);
}

/**
 * Play `name` each time `key` changes (not for the value already there when
 * the component mounted). `key` null/undefined never plays.
 */
export function useSfxOnChange(key, name) {
  const prev = useRef(key);
  useEffect(() => {
    if (key === prev.current) return;
    prev.current = key;
    if (key != null && name) playSfx(typeof name === 'function' ? name(key) : name);
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
}
