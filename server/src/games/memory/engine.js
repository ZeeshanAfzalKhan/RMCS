import { shuffle } from '../shared/random.js';

/** Number of distinct motifs the client can draw (face ids 0..MOTIF_COUNT-1). */
export const MOTIF_COUNT = 18;

export const ALLOWED_PAIRS = [8, 12, 18];
export const DEFAULT_PAIRS = 12;

/** Grid shape per pair count (rows × cols, landscape; the client may turn it). */
export const GRID_SHAPES = {
  8: { rows: 4, cols: 4 },
  12: { rows: 4, cols: 6 },
  18: { rows: 6, cols: 6 },
};

export function normalizePairs(value) {
  const n = Number(value);
  return ALLOWED_PAIRS.includes(n) ? n : DEFAULT_PAIRS;
}

/**
 * Deal a shuffled deck of `pairCount` pairs. Which motifs appear is random
 * too. Returns `{ cards: faceId[], seed }` with the seed to store next.
 */
export function dealDeck(pairCount, seed) {
  const motifs = Array.from({ length: MOTIF_COUNT }, (_, i) => i);
  const chosen = shuffle(motifs, seed);
  const faces = chosen.values.slice(0, pairCount);
  const deck = shuffle([...faces, ...faces], chosen.seed);
  return { cards: deck.values, seed: deck.seed };
}

/** Everyone tied on the most pairs. */
export function leaders(pairs, playerOrder) {
  if (playerOrder.length === 0) return [];
  const best = Math.max(...playerOrder.map((pid) => pairs[pid] ?? 0));
  return playerOrder.filter((pid) => (pairs[pid] ?? 0) === best);
}

/** Starting player index for a 1-based round number: rotates each round. */
export function getStartingPlayerIndex(roundNumber, playerCount) {
  if (playerCount <= 0) return 0;
  return (Math.max(1, roundNumber) - 1) % playerCount;
}
