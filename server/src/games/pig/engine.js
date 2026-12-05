import { rollDie } from '../shared/random.js';

export const ALLOWED_TARGETS = [50, 100];
export const DEFAULT_TARGET = 100;
export const LOG_LIMIT = 8;

export function normalizeTarget(value) {
  const n = Number(value);
  return ALLOWED_TARGETS.includes(n) ? n : DEFAULT_TARGET;
}

/** Starting seat for a 1-based round number: rotates each round. */
export function getStarterIndex(roundNumber, playerCount) {
  if (playerCount <= 0) return 0;
  return (Math.max(1, roundNumber) - 1) % playerCount;
}

/** One die from the server-side seed: `{ value, seed }`. */
export function rollFrom(seed) {
  return rollDie(seed, 6);
}

/** Append to the public log, keeping only the most recent entries. */
export function appendLog(log, entry) {
  const next = [...(log ?? []), entry];
  return next.length > LOG_LIMIT ? next.slice(next.length - LOG_LIMIT) : next;
}
