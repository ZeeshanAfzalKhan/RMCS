export const ALLOWED_GRID_SIZES = [5, 6, 7, 8];
export const DEFAULT_GRID_SIZE = 5;

/**
 * Returns true if value is an allowed grid size (integer 5, 6, 7, or 8).
 */
export function isValidGridSize(value) {
  return Number.isInteger(value) && ALLOWED_GRID_SIZES.includes(value);
}

/**
 * Normalizes a grid size to one of 5, 6, 7, 8; falls back to 5 for any invalid input.
 */
export function normalizeGridSize(value) {
  return isValidGridSize(value) ? value : DEFAULT_GRID_SIZE;
}

/**
 * Creates a fresh Dots & Boxes board for an n×n box grid (n+1 × n+1 dots).
 */
export function createBoard(gridSize = DEFAULT_GRID_SIZE) {
  const n = normalizeGridSize(gridSize);
  const horizontal = Array.from({ length: n + 1 }, () => Array(n).fill(null));
  const vertical = Array.from({ length: n }, () => Array(n + 1).fill(null));
  const boxes = Array.from({ length: n }, () => Array(n).fill(null));

  return {
    gridSize: n,
    horizontal,
    vertical,
    boxes,
  };
}

/**
 * Detects boxes completed by drawing the edge at (orientation, row, col).
 * Assumes the edge has already been placed in horizontal/vertical.
 */
export function detectCompletedBoxes(horizontal, vertical, gridSize, orientation, row, col) {
  const candidates = [];

  if (orientation === 'h') {
    if (row > 0) candidates.push({ row: row - 1, col });
    if (row < gridSize) candidates.push({ row, col });
  } else {
    if (col > 0) candidates.push({ row, col: col - 1 });
    if (col < gridSize) candidates.push({ row, col });
  }

  const completed = [];
  for (const { row: br, col: bc } of candidates) {
    const top = horizontal[br][bc] !== null;
    const bottom = horizontal[br + 1][bc] !== null;
    const left = vertical[br][bc] !== null;
    const right = vertical[br][bc + 1] !== null;
    if (top && bottom && left && right) {
      completed.push({ row: br, col: bc });
    }
  }
  return completed;
}

/**
 * Validates and applies an edge move immutably.
 * Returns { board, completedBoxes } or { error }.
 */
export function applyEdge(board, playerId, orientation, row, col) {
  if (orientation !== 'h' && orientation !== 'v') {
    return { error: 'Invalid edge orientation. Must be "h" or "v".' };
  }

  if (!Number.isInteger(row) || !Number.isInteger(col)) {
    return { error: 'Edge coordinates must be integers.' };
  }

  const n = board.gridSize;
  if (orientation === 'h') {
    if (row < 0 || row > n || col < 0 || col >= n) {
      return { error: 'Horizontal edge out of bounds.' };
    }
    if (board.horizontal[row][col] !== null) {
      return { error: 'Edge is already drawn.' };
    }
  } else {
    if (row < 0 || row >= n || col < 0 || col > n) {
      return { error: 'Vertical edge out of bounds.' };
    }
    if (board.vertical[row][col] !== null) {
      return { error: 'Edge is already drawn.' };
    }
  }

  const horizontal = board.horizontal.map((r, idx) =>
    orientation === 'h' && idx === row ? r.map((c, cIdx) => (cIdx === col ? playerId : c)) : r
  );
  const vertical = board.vertical.map((r, idx) =>
    orientation === 'v' && idx === row ? r.map((c, cIdx) => (cIdx === col ? playerId : c)) : r
  );

  const completedBoxes = detectCompletedBoxes(horizontal, vertical, n, orientation, row, col);

  let boxes = board.boxes;
  if (completedBoxes.length > 0) {
    boxes = board.boxes.map((r) => [...r]);
    for (const { row: br, col: bc } of completedBoxes) {
      boxes[br][bc] = playerId;
    }
  }

  return {
    board: {
      gridSize: n,
      horizontal,
      vertical,
      boxes,
    },
    completedBoxes,
  };
}

/**
 * Returns true when every box on the board has been claimed.
 */
export function isBoardComplete(boxes) {
  for (const row of boxes) {
    for (const owner of row) {
      if (owner === null) return false;
    }
  }
  return true;
}

/**
 * Advances turn index; keeps the same player if they completed at least 1 box.
 */
export function advanceTurn(playerOrder, turnIndex, completedCount) {
  if (!playerOrder || playerOrder.length === 0) return 0;
  if (completedCount > 0) return turnIndex % playerOrder.length;
  return (turnIndex + 1) % playerOrder.length;
}

/**
 * Computes the starting player index for a given 1-based roundNumber.
 */
export function getStartingPlayerIndex(roundNumber, playerCount) {
  if (playerCount <= 0) return 0;
  return (Math.max(1, roundNumber) - 1) % playerCount;
}

/**
 * Computes winner(s) from boxCounts across active playerOrder.
 * Ties are shared wins (multiple IDs in winners).
 */
export function computeWinners(boxCounts, playerOrder) {
  let maxBoxes = -1;
  let winners = [];

  for (const pid of playerOrder) {
    const count = boxCounts[pid] ?? 0;
    if (count > maxBoxes) {
      maxBoxes = count;
      winners = [pid];
    } else if (count === maxBoxes) {
      winners.push(pid);
    }
  }

  return {
    winners,
    maxBoxes: Math.max(0, maxBoxes),
    isTie: winners.length > 1,
  };
}
