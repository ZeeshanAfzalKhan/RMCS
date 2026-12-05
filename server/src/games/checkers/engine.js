/**
 * English draughts rules helpers. The board is 64 cells, index = row * 8 + col,
 * row 0 at the top. Only dark squares ((row + col) odd) are used. A cell is
 * null or { color: 'dark' | 'light', king: boolean }. Dark starts on rows 5–7
 * and moves up the board (towards row 0); light starts on rows 0–2 and moves down.
 * All functions are pure.
 */

export const SIZE = 8;
export const CELLS = SIZE * SIZE;
export const PIECES_PER_SIDE = 12;
/** 40 moves each without a capture or crowning is a draw. */
export const QUIET_PLY_LIMIT = 80;

export function opponentOf(color) {
  return color === 'dark' ? 'light' : 'dark';
}

export function isPlayable(index) {
  return Math.floor(index / SIZE) % 2 !== (index % SIZE) % 2;
}

/** Row direction a man of `color` moves in. */
export function forwardOf(color) {
  return color === 'dark' ? -1 : 1;
}

export function crownRowOf(color) {
  return color === 'dark' ? 0 : SIZE - 1;
}

export function initialBoard() {
  const board = Array(CELLS).fill(null);
  for (let i = 0; i < CELLS; i++) {
    if (!isPlayable(i)) continue;
    const row = Math.floor(i / SIZE);
    if (row <= 2) board[i] = { color: 'light', king: false };
    else if (row >= 5) board[i] = { color: 'dark', king: false };
  }
  return board;
}

function directionsFor(piece) {
  const f = forwardOf(piece.color);
  return piece.king ? [[f, -1], [f, 1], [-f, -1], [-f, 1]] : [[f, -1], [f, 1]];
}

function onBoard(r, c) {
  return r >= 0 && r < SIZE && c >= 0 && c < SIZE;
}

/** Jumps available to the piece on `from`: [{ from, to, over }]. */
export function pieceCaptures(board, from) {
  const piece = board[from];
  if (!piece) return [];
  const r = Math.floor(from / SIZE);
  const c = from % SIZE;
  const out = [];
  for (const [dr, dc] of directionsFor(piece)) {
    if (!onBoard(r + 2 * dr, c + 2 * dc)) continue;
    const over = (r + dr) * SIZE + (c + dc);
    const to = (r + 2 * dr) * SIZE + (c + 2 * dc);
    if (board[over] && board[over].color !== piece.color && board[to] === null) {
      out.push({ from, to, over });
    }
  }
  return out;
}

/** Plain (non-capturing) moves for the piece on `from`: [{ from, to }]. */
export function pieceSteps(board, from) {
  const piece = board[from];
  if (!piece) return [];
  const r = Math.floor(from / SIZE);
  const c = from % SIZE;
  const out = [];
  for (const [dr, dc] of directionsFor(piece)) {
    if (!onBoard(r + dr, c + dc)) continue;
    const to = (r + dr) * SIZE + (c + dc);
    if (board[to] === null) out.push({ from, to });
  }
  return out;
}

/**
 * Every legal single step for `color`. Captures are mandatory, and during a
 * multi-jump only the jumping piece (`mustContinueFrom`) may move.
 */
export function legalSteps(board, color, mustContinueFrom = null) {
  if (mustContinueFrom !== null && mustContinueFrom !== undefined) {
    return board[mustContinueFrom]?.color === color ? pieceCaptures(board, mustContinueFrom) : [];
  }
  const captures = [];
  const steps = [];
  for (let i = 0; i < CELLS; i++) {
    if (board[i]?.color !== color) continue;
    captures.push(...pieceCaptures(board, i));
    if (captures.length === 0) steps.push(...pieceSteps(board, i));
  }
  return captures.length ? captures : steps;
}

/**
 * Apply one step (assumed legal). Returns { board, captured, crowned } where
 * `captured` is the jumped square or null.
 */
export function applyStep(board, step) {
  const next = [...board];
  const piece = next[step.from];
  const captured = step.over ?? null;
  next[step.from] = null;
  if (captured !== null) next[captured] = null;
  const crowned = !piece.king && Math.floor(step.to / SIZE) === crownRowOf(piece.color);
  next[step.to] = crowned ? { ...piece, king: true } : piece;
  return { board: next, captured, crowned };
}

export function countPieces(board) {
  const counts = { dark: 0, light: 0 };
  for (const cell of board) if (cell) counts[cell.color]++;
  return counts;
}
