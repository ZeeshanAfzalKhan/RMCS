/**
 * Drop Four rules helpers. The board is a flat array of `rows * cols`
 * cells, row 0 at the top: cell (row, col) lives at `row * cols + col`.
 * Cells hold a player id, or null when empty.
 */

export const BOARD_SIZES = {
  '7x6': { cols: 7, rows: 6 },
  '8x7': { cols: 8, rows: 7 },
  '9x7': { cols: 9, rows: 7 },
};
export const ALLOWED_BOARD_SIZES = Object.keys(BOARD_SIZES);
export const DEFAULT_BOARD_SIZE = '7x6';
export const CONNECT = 4;

// Right, down, down-right, down-left.
export const DIRECTIONS = [
  [0, 1],
  [1, 0],
  [1, 1],
  [1, -1],
];

export function normalizeBoardSize(value) {
  return ALLOWED_BOARD_SIZES.includes(value) ? value : DEFAULT_BOARD_SIZE;
}

export function createBoard(cols, rows) {
  return Array(cols * rows).fill(null);
}

/** Row a disc dropped into `col` would land on, or -1 when the column is full. */
export function landingRow(board, cols, rows, col) {
  for (let row = rows - 1; row >= 0; row--) {
    if (board[row * cols + col] === null) return row;
  }
  return -1;
}

/** Columns that still have room. */
export function legalColumns(board, cols) {
  const out = [];
  for (let col = 0; col < cols; col++) if (board[col] === null) out.push(col);
  return out;
}

export function isBoardFull(board, cols) {
  for (let col = 0; col < cols; col++) if (board[col] === null) return false;
  return true;
}

/**
 * The longest run of 4+ matching cells through `index`, in board order, or
 * null. Checks the four line directions, so it finds every new win a drop
 * can make.
 */
export function findLineThrough(board, cols, rows, index) {
  const owner = board[index];
  if (owner === null || owner === undefined) return null;
  const row0 = Math.floor(index / cols);
  const col0 = index % cols;

  let best = null;
  for (const [dr, dc] of DIRECTIONS) {
    const cells = [index];
    for (const sign of [-1, 1]) {
      let r = row0 + dr * sign;
      let c = col0 + dc * sign;
      while (r >= 0 && r < rows && c >= 0 && c < cols && board[r * cols + c] === owner) {
        if (sign < 0) cells.unshift(r * cols + c);
        else cells.push(r * cols + c);
        r += dr * sign;
        c += dc * sign;
      }
    }
    if (cells.length >= CONNECT && (!best || cells.length > best.length)) best = cells;
  }
  return best;
}
