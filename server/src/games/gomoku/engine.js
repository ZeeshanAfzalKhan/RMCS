/**
 * Gomoku (free-style) rules helpers. The board is a flat array
 * of `size * size` intersections, row-major; each holds a player id or null.
 */

export const ALLOWED_GRID_SIZES = [13, 15, 19];
export const DEFAULT_GRID_SIZE = 15;
export const CONNECT = 5;

// Right, down, down-right, down-left.
export const DIRECTIONS = [
  [0, 1],
  [1, 0],
  [1, 1],
  [1, -1],
];

export function normalizeGridSize(value) {
  const n = Number(value);
  return ALLOWED_GRID_SIZES.includes(n) ? n : DEFAULT_GRID_SIZE;
}

export function createBoard(size) {
  return Array(size * size).fill(null);
}

export function isBoardFull(board) {
  return board.every((cell) => cell !== null);
}

/**
 * The longest run of 5+ matching stones through `index`, in board order, or
 * null. Free-style: six or more in a row also wins.
 */
export function findLineThrough(board, size, index) {
  const owner = board[index];
  if (owner === null || owner === undefined) return null;
  const row0 = Math.floor(index / size);
  const col0 = index % size;

  let best = null;
  for (const [dr, dc] of DIRECTIONS) {
    const cells = [index];
    for (const sign of [-1, 1]) {
      let r = row0 + dr * sign;
      let c = col0 + dc * sign;
      while (r >= 0 && r < size && c >= 0 && c < size && board[r * size + c] === owner) {
        if (sign < 0) cells.unshift(r * size + c);
        else cells.push(r * size + c);
        r += dr * sign;
        c += dc * sign;
      }
    }
    if (cells.length >= CONNECT && (!best || cells.length > best.length)) best = cells;
  }
  return best;
}
