export const ALLOWED_SIZES = [3, 4];
export const DEFAULT_SIZE = 3;

export function normalizeSize(value) {
  const n = Number(value);
  return ALLOWED_SIZES.includes(n) ? n : DEFAULT_SIZE;
}

/**
 * Winning lines for an N×N board where you need N in a row:
 * every row, every column and both long diagonals (2N + 2 lines).
 */
export function winLines(size) {
  const lines = [];
  for (let r = 0; r < size; r++) lines.push(Array.from({ length: size }, (_, c) => r * size + c));
  for (let c = 0; c < size; c++) lines.push(Array.from({ length: size }, (_, r) => r * size + c));
  lines.push(Array.from({ length: size }, (_, i) => i * size + i));
  lines.push(Array.from({ length: size }, (_, i) => i * size + (size - 1 - i)));
  return lines;
}

const LINES_BY_SIZE = new Map(ALLOWED_SIZES.map((s) => [s, winLines(s)]));

/** Lines for a board, inferred from its length (9 → 3×3, 16 → 4×4). */
export function linesFor(board) {
  const size = Math.round(Math.sqrt(board.length));
  return LINES_BY_SIZE.get(size) ?? winLines(size);
}

/** The classic 3×3 lines, kept for existing callers. */
export const WIN_LINES = LINES_BY_SIZE.get(3);

/**
 * Check if there is a winner (a full line of one symbol).
 * @param {Array<'X'|'O'|null>} board 9 or 16 cells
 * @returns {{ winnerSymbol: 'X'|'O', line: number[] } | null}
 */
export function checkWinner(board) {
  for (const line of linesFor(board)) {
    const first = board[line[0]];
    if (first && line.every((i) => board[i] === first)) {
      return { winnerSymbol: first, line };
    }
  }
  return null;
}

/** Check if every cell is filled. */
export function isBoardFull(board) {
  return board.every((cell) => cell !== null);
}
