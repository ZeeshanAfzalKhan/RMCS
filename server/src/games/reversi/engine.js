/**
 * Reversi rules helpers. The board is 64 cells, index = row * 8 + col, each
 * 'B' (dark, moves first), 'W' (light) or null. All functions are pure.
 */

export const SIZE = 8;
export const CELLS = SIZE * SIZE;

/** [dRow, dCol] for the 8 compass directions. */
export const DIRECTIONS = [
  [-1, -1], [-1, 0], [-1, 1],
  [0, -1], [0, 1],
  [1, -1], [1, 0], [1, 1],
];

export function opponentOf(color) {
  return color === 'B' ? 'W' : 'B';
}

/** Standard opening: two of each colour crossed in the centre. */
export function initialBoard() {
  const board = Array(CELLS).fill(null);
  board[27] = 'W'; // d4
  board[28] = 'B'; // e4
  board[35] = 'B'; // d5
  board[36] = 'W'; // e5
  return board;
}

/** Indices that would flip if `color` played at `index` (empty if illegal). */
export function flipsFor(board, index, color) {
  if (!Number.isInteger(index) || index < 0 || index >= CELLS || board[index] !== null) return [];
  const opp = opponentOf(color);
  const row = Math.floor(index / SIZE);
  const col = index % SIZE;
  const flips = [];
  for (const [dr, dc] of DIRECTIONS) {
    const line = [];
    let r = row + dr;
    let c = col + dc;
    while (r >= 0 && r < SIZE && c >= 0 && c < SIZE && board[r * SIZE + c] === opp) {
      line.push(r * SIZE + c);
      r += dr;
      c += dc;
    }
    if (line.length && r >= 0 && r < SIZE && c >= 0 && c < SIZE && board[r * SIZE + c] === color) {
      flips.push(...line);
    }
  }
  return flips;
}

/** Every index where `color` may play. */
export function legalMoves(board, color) {
  const out = [];
  for (let i = 0; i < CELLS; i++) {
    if (board[i] === null && flipsFor(board, i, color).length > 0) out.push(i);
  }
  return out;
}

export function hasLegalMove(board, color) {
  for (let i = 0; i < CELLS; i++) {
    if (board[i] === null && flipsFor(board, i, color).length > 0) return true;
  }
  return false;
}

/** Play a move: returns `{ board, flipped }`, or null if the move flips nothing. */
export function applyMove(board, index, color) {
  const flipped = flipsFor(board, index, color);
  if (flipped.length === 0) return null;
  const next = [...board];
  next[index] = color;
  for (const i of flipped) next[i] = color;
  return { board: next, flipped };
}

export function countDiscs(board) {
  let B = 0;
  let W = 0;
  for (const cell of board) {
    if (cell === 'B') B++;
    else if (cell === 'W') W++;
  }
  return { B, W };
}
