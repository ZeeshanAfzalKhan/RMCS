export const GRID_SIZE = 5;
export const CELL_COUNT = GRID_SIZE * GRID_SIZE; // numbers 1..25
export const ALLOWED_LINES_TO_WIN = [3, 4, 5];
export const DEFAULT_LINES_TO_WIN = 5;

/** The 12 lines of a 5×5 grid as cell indices: 5 rows, 5 columns, 2 diagonals. */
export const LINES = (() => {
  const lines = [];
  for (let r = 0; r < GRID_SIZE; r++) lines.push(Array.from({ length: GRID_SIZE }, (_, c) => r * GRID_SIZE + c));
  for (let c = 0; c < GRID_SIZE; c++) lines.push(Array.from({ length: GRID_SIZE }, (_, r) => r * GRID_SIZE + c));
  lines.push(Array.from({ length: GRID_SIZE }, (_, i) => i * GRID_SIZE + i));
  lines.push(Array.from({ length: GRID_SIZE }, (_, i) => i * GRID_SIZE + (GRID_SIZE - 1 - i)));
  return lines;
})();

export function normalizeLinesToWin(value) {
  return ALLOWED_LINES_TO_WIN.includes(value) ? value : DEFAULT_LINES_TO_WIN;
}

/** A grid is an array of 25 integers containing each of 1..25 exactly once. */
export function isValidGrid(grid) {
  if (!Array.isArray(grid) || grid.length !== CELL_COUNT) return false;
  const seen = new Set();
  for (const n of grid) {
    if (!Number.isInteger(n) || n < 1 || n > CELL_COUNT || seen.has(n)) return false;
    seen.add(n);
  }
  return true;
}

export function isValidNumber(n) {
  return Number.isInteger(n) && n >= 1 && n <= CELL_COUNT;
}

/** Indices (into LINES) of every line on `grid` whose numbers have all been called. */
export function completedLines(grid, called) {
  if (!grid) return [];
  const calledSet = called instanceof Set ? called : new Set(called);
  const out = [];
  LINES.forEach((line, idx) => {
    if (line.every((cell) => calledSet.has(grid[cell]))) out.push(idx);
  });
  return out;
}

/** Fisher–Yates shuffle of 1..25 using an injectable rng. */
export function randomGrid(rng = Math.random) {
  const grid = Array.from({ length: CELL_COUNT }, (_, i) => i + 1);
  for (let i = grid.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [grid[i], grid[j]] = [grid[j], grid[i]];
  }
  return grid;
}

/** Starting caller for a 1-based round number: rotates each round. */
export function getStartingPlayerIndex(roundNumber, playerCount) {
  if (playerCount <= 0) return 0;
  return (Math.max(1, roundNumber) - 1) % playerCount;
}
