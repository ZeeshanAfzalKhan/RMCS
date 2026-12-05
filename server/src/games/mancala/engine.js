/**
 * Kalah rules. The board is a flat array of 14 counts:
 *
 *   0–5   side 0's pits (left to right from side 0's seat)   6  side 0's store
 *   7–12  side 1's pits (left to right from side 1's seat)   13 side 1's store
 *
 * Sowing runs up the indices (anticlockwise round the board) and skips the
 * opponent's store. Pit 0–5 in actions is relative to the mover's own side.
 */

export const PITS_PER_SIDE = 6;
export const BOARD_SIZE = 14;
export const ALLOWED_SEEDS = [3, 4, 5, 6];
export const DEFAULT_SEEDS = 4;

export function normalizeSeeds(value) {
  const n = Number(value);
  return ALLOWED_SEEDS.includes(n) ? n : DEFAULT_SEEDS;
}

export const storeOf = (side) => (side === 0 ? 6 : 13);
export const pitIndex = (side, rel) => side * 7 + rel;
export const sideOfIndex = (idx) => (idx >= 0 && idx <= 6 ? 0 : 1);
export const isPit = (idx) => idx !== 6 && idx !== 13;
/** The pit facing `idx` across the board (0↔12, 1↔11, … 5↔7). */
export const oppositeOf = (idx) => 12 - idx;

export function createPits(seeds = DEFAULT_SEEDS) {
  const pits = Array(BOARD_SIZE).fill(seeds);
  pits[6] = 0;
  pits[13] = 0;
  return pits;
}

/** Counts of one side's six pits, in that side's own left-to-right order. */
export function sidePits(pits, side) {
  const start = pitIndex(side, 0);
  return pits.slice(start, start + PITS_PER_SIDE);
}

export function sideEmpty(pits, side) {
  return sidePits(pits, side).every((n) => n === 0);
}

/** Relative pits (0–5) the side may sow from. */
export function legalPits(pits, side) {
  const out = [];
  for (let rel = 0; rel < PITS_PER_SIDE; rel++) if (pits[pitIndex(side, rel)] > 0) out.push(rel);
  return out;
}

/**
 * Sow from `rel` on `side`. Returns the new board plus what happened:
 *   path       absolute indices each seed landed in, in order
 *   capture    { pit, opposite, seeds } when the last seed took the facing pit
 *   extraTurn  last seed landed in the mover's own store
 *   gameOver   one side is empty; the rest has been swept to its owner
 *   sweep      seeds swept into each store at the end: [side0, side1]
 * Returns null for an empty or out-of-range pit.
 */
export function sow(pits, side, rel) {
  if (!Number.isInteger(rel) || rel < 0 || rel >= PITS_PER_SIDE) return null;
  const from = pitIndex(side, rel);
  let hand = pits[from];
  if (!hand) return null;

  const next = [...pits];
  next[from] = 0;
  const skip = storeOf(1 - side);
  const myStore = storeOf(side);
  const path = [];
  let idx = from;
  while (hand > 0) {
    idx = (idx + 1) % BOARD_SIZE;
    if (idx === skip) continue;
    next[idx] += 1;
    path.push(idx);
    hand -= 1;
  }

  let capture = null;
  const extraTurn = idx === myStore;
  if (!extraTurn && isPit(idx) && sideOfIndex(idx) === side && next[idx] === 1) {
    const opposite = oppositeOf(idx);
    if (next[opposite] > 0) {
      const seeds = next[opposite] + 1;
      capture = { pit: idx, opposite, seeds };
      next[myStore] += seeds;
      next[idx] = 0;
      next[opposite] = 0;
    }
  }

  let gameOver = false;
  let sweep = null;
  if (sideEmpty(next, 0) || sideEmpty(next, 1)) {
    gameOver = true;
    sweep = [0, 0];
    for (const s of [0, 1]) {
      for (let r = 0; r < PITS_PER_SIDE; r++) {
        const i = pitIndex(s, r);
        sweep[s] += next[i];
        next[storeOf(s)] += next[i];
        next[i] = 0;
      }
    }
  }

  return { pits: next, from, path, last: idx, capture, extraTurn: extraTurn && !gameOver, gameOver, sweep };
}

/** Starting side for a 1-based round number: alternates each round. */
export function getStarterIndex(roundNumber, playerCount = 2) {
  if (playerCount <= 0) return 0;
  return (Math.max(1, roundNumber) - 1) % playerCount;
}
