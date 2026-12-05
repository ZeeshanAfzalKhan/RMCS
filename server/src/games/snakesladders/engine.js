export const BOARD_SIZE = 10;
export const FINISH = BOARD_SIZE * BOARD_SIZE; // square 100
export const START = 0; // off the board, before square 1
export const MAX_SIXES = 3; // the third 6 in a row forfeits the turn
export const LOG_LIMIT = 8;
export const DEFAULT_EXACT_FINISH = true;

/**
 * Fixed board. No chains: a snake or ladder never ends on another's start,
 * no ladder leaves square 1 and no snake head sits on 100.
 */
export const LADDERS = Object.freeze({
  4: 14,
  9: 31,
  21: 42,
  28: 84,
  36: 44,
  51: 67,
  71: 91,
  80: 99,
});

export const SNAKES = Object.freeze({
  17: 7,
  54: 34,
  62: 19,
  64: 60,
  87: 24,
  93: 73,
  95: 75,
  98: 79,
});

export function normalizeExactFinish(value) {
  return typeof value === 'boolean' ? value : DEFAULT_EXACT_FINISH;
}

/**
 * Where a pawn on `from` ends up after rolling `value`.
 * Returns { to, via: 'ladder'|'snake'|null, landed, bounced }:
 * `landed` is the square reached before any snake or ladder; `bounced` is true
 * when an exact finish was needed and the roll overshot 100 (the pawn stays).
 */
export function resolveMove(from, value, exactFinish = DEFAULT_EXACT_FINISH) {
  let landed = from + value;
  let bounced = false;
  if (landed > FINISH) {
    if (exactFinish) {
      landed = from;
      bounced = true;
    } else {
      landed = FINISH;
    }
  }
  if (!bounced && LADDERS[landed]) return { to: LADDERS[landed], via: 'ladder', landed, bounced };
  if (!bounced && SNAKES[landed]) return { to: SNAKES[landed], via: 'snake', landed, bounced };
  return { to: landed, via: null, landed, bounced };
}

/** Starting roller for a 1-based round number: rotates each round. */
export function getStartingPlayerIndex(roundNumber, playerCount) {
  if (playerCount <= 0) return 0;
  return (Math.max(1, roundNumber) - 1) % playerCount;
}

/** Board square (1–100) to { row, col } with row 0 at the bottom, boustrophedon. */
export function squareToCell(square) {
  const i = square - 1;
  const row = Math.floor(i / BOARD_SIZE);
  const offset = i % BOARD_SIZE;
  const col = row % 2 === 0 ? offset : BOARD_SIZE - 1 - offset;
  return { row, col };
}
