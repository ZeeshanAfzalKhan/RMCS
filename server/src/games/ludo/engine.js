/**
 * Ludo board geometry and move rules. Everything here is pure.
 *
 * Seats sit clockwise around the cross-shaped board: 0 bottom-left, 1 top-left,
 * 2 top-right, 3 bottom-right. Tokens also travel clockwise.
 *
 * A token's position is its `progress` from its own seat:
 *   -1      in base
 *   0..50   loop squares counted from the seat's start square (50 is the
 *           square just before the home column turns off the loop)
 *   51..55  the seat's private home column
 *   56      home (finished)
 *
 * The loop has 52 squares; seat s starts on absolute square 13 * s.
 */

export const LOOP_SIZE = 52;
export const BASE = -1;
export const LAST_LOOP = 50;
export const HOME_COLUMN_START = 51;
export const HOME = 56;
export const MAX_SIXES = 3; // the third 6 in a row forfeits the turn
export const LOG_LIMIT = 8;
export const ALLOWED_TOKENS = [2, 4];
export const DEFAULT_TOKENS = 4;

export const START_SQUARES = Object.freeze([0, 13, 26, 39]);
export const STAR_SQUARES = Object.freeze([8, 21, 34, 47]);
const SAFE = new Set([...START_SQUARES, ...STAR_SQUARES]);

/** Seats used for each player count: 2 players sit opposite each other. */
export const SEATS_BY_COUNT = Object.freeze({ 2: [0, 2], 3: [0, 1, 2], 4: [0, 1, 2, 3] });

export function normalizeTokens(value) {
  const n = Number(value);
  return ALLOWED_TOKENS.includes(n) ? n : DEFAULT_TOKENS;
}

export function seatsFor(count) {
  return SEATS_BY_COUNT[count] ?? [0, 1, 2, 3].slice(0, Math.max(0, count));
}

/** Absolute loop square (0..51) of a token, or null when it is off the loop. */
export function absoluteSquare(seat, progress) {
  if (!Number.isInteger(progress) || progress < 0 || progress > LAST_LOOP) return null;
  return (seat * 13 + progress) % LOOP_SIZE;
}

export function isSafeSquare(abs) {
  return SAFE.has(abs);
}

/** Where a token would land with `roll`, or null if it cannot move. */
export function targetProgress(progress, roll) {
  if (progress === BASE) return roll === 6 ? 0 : null;
  if (progress >= HOME) return null;
  const to = progress + roll;
  return to <= HOME ? to : null; // exact roll needed to reach home
}

/** Indices of the tokens that can move with `roll`. */
export function legalMoves(progressList, roll) {
  const out = [];
  progressList.forEach((p, i) => {
    if (targetProgress(p, roll) !== null) out.push(i);
  });
  return out;
}

/**
 * Move one token. Every opponent token on the landing square (when it is a
 * non-safe loop square) is captured and sent back to base. Your own tokens can
 * share any square. Returns `{ tokens, from, to, captured }` or null if illegal.
 */
export function applyMove(tokens, colors, playerId, tokenIndex, roll) {
  const own = tokens[playerId];
  if (!own || !Number.isInteger(tokenIndex) || tokenIndex < 0 || tokenIndex >= own.length) return null;
  const from = own[tokenIndex];
  const to = targetProgress(from, roll);
  if (to === null) return null;

  const next = { ...tokens, [playerId]: own.map((p, i) => (i === tokenIndex ? to : p)) };
  const captured = [];
  const abs = absoluteSquare(colors[playerId], to);
  if (abs !== null && !isSafeSquare(abs)) {
    for (const pid of Object.keys(tokens)) {
      if (pid === playerId) continue;
      const seat = colors[pid];
      let hit = false;
      const moved = tokens[pid].map((p, i) => {
        if (absoluteSquare(seat, p) === abs) {
          captured.push({ playerId: pid, token: i, from: p });
          hit = true;
          return BASE;
        }
        return p;
      });
      if (hit) next[pid] = moved;
    }
  }
  return { tokens: next, from, to, captured };
}

export function allHome(progressList) {
  return progressList.length > 0 && progressList.every((p) => p === HOME);
}

/** Starting player for a 1-based round number: rotates each round. */
export function getStartingPlayerIndex(roundNumber, playerCount) {
  if (playerCount <= 0) return 0;
  return (Math.max(1, roundNumber) - 1) % playerCount;
}

/**
 * Opponent tokens that could land on absolute square `abs` with a single roll
 * next turn (1–6 squares behind it on the loop). Safe squares are never
 * threatened. Returns the number of such tokens.
 */
export function threatCount(abs, tokens, colors, playerId) {
  if (abs === null || isSafeSquare(abs)) return 0;
  let count = 0;
  for (const pid of Object.keys(tokens)) {
    if (pid === playerId) continue;
    const seat = colors[pid];
    for (const p of tokens[pid]) {
      const b = absoluteSquare(seat, p);
      if (b === null) continue;
      const d = (abs - b + LOOP_SIZE) % LOOP_SIZE;
      // The opponent must stay on the loop to reach it (not turn into its home column).
      if (d >= 1 && d <= 6 && p + d <= LAST_LOOP) count += 1;
    }
  }
  return count;
}
