import { checkWinner, linesFor } from './engine.js';

/**
 * Tic-Tac-Toe bot (3×3 and 4×4). Pure: works only from the player's view.
 *   easy   – random legal move 70% of the time, otherwise win/block when possible
 *   medium – always wins if it can, always blocks, else centre > corners > edges
 *   hard   – 3×3: full minimax, never loses.
 *            4×4: iterative-deepening negamax with alpha-beta, a transposition
 *            table and a line-count evaluation, time-boxed to ~150 ms. It sees
 *            every forced win and block well inside that budget.
 */

const HARD_BUDGET_MS = 150;

export function legalMoves(board) {
  const out = [];
  for (let i = 0; i < board.length; i++) if (board[i] === null) out.push(i);
  return out;
}

function pick(list, rng) {
  return list[Math.floor(rng() * list.length)];
}

const sizeOf = (board) => Math.round(Math.sqrt(board.length));

/** Cells that complete a line of `symbol` right now. */
export function winningMoves(board, symbol) {
  const out = new Set();
  for (const line of linesFor(board)) {
    let mine = 0;
    let empty = null;
    let emptyCount = 0;
    for (const i of line) {
      if (board[i] === symbol) mine++;
      else if (board[i] === null) {
        empty = i;
        emptyCount++;
      }
    }
    if (mine === line.length - 1 && emptyCount === 1) out.add(empty);
  }
  return [...out];
}

/** Centre cells first, then corners, then the rest (edges). */
export function preferenceTiers(size) {
  const all = Array.from({ length: size * size }, (_, i) => i);
  const lo = Math.floor((size - 1) / 2);
  const hi = Math.ceil((size - 1) / 2);
  const isCentre = (i) => {
    const r = Math.floor(i / size);
    const c = i % size;
    return r >= lo && r <= hi && c >= lo && c <= hi;
  };
  const corners = [0, size - 1, size * (size - 1), size * size - 1];
  const centre = all.filter(isCentre);
  const edges = all.filter((i) => !isCentre(i) && !corners.includes(i));
  return [centre, corners, edges];
}

function tactical(board, me, opp, rng) {
  const wins = winningMoves(board, me);
  if (wins.length) return pick(wins, rng);
  const blocks = winningMoves(board, opp);
  if (blocks.length) return pick(blocks, rng);
  return null;
}

function easyMove(board, me, opp, rng) {
  const moves = legalMoves(board);
  if (rng() < 0.7) return pick(moves, rng);
  return tactical(board, me, opp, rng) ?? pick(moves, rng);
}

function mediumMove(board, me, opp, rng) {
  const t = tactical(board, me, opp, rng);
  if (t !== null) return t;
  for (const tier of preferenceTiers(sizeOf(board))) {
    const free = tier.filter((i) => board[i] === null);
    if (free.length) return pick(free, rng);
  }
  return null;
}

// ─── 3×3: exact minimax ─────────────────────────────────────────────

/** Score from `me`'s perspective; faster wins / slower losses preferred. */
function minimax(board, toMove, me, opp, depth, alpha, beta) {
  const win = checkWinner(board);
  if (win) return win.winnerSymbol === me ? 10 - depth : depth - 10;
  const moves = legalMoves(board);
  if (moves.length === 0) return 0;

  const maximizing = toMove === me;
  let best = maximizing ? -Infinity : Infinity;
  for (const i of moves) {
    board[i] = toMove;
    const score = minimax(board, maximizing ? opp : me, me, opp, depth + 1, alpha, beta);
    board[i] = null;
    if (maximizing) {
      best = Math.max(best, score);
      alpha = Math.max(alpha, score);
    } else {
      best = Math.min(best, score);
      beta = Math.min(beta, score);
    }
    if (beta <= alpha) break;
  }
  return best;
}

function hardMove3(board, me, opp, rng) {
  const work = [...board];
  let bestScore = -Infinity;
  let best = [];
  for (const i of legalMoves(work)) {
    work[i] = me;
    // Full window per root move so equal-best moves get exact scores.
    const score = minimax(work, opp, me, opp, 1, -Infinity, Infinity);
    work[i] = null;
    if (score > bestScore) {
      bestScore = score;
      best = [i];
    } else if (score === bestScore) {
      best.push(i);
    }
  }
  return pick(best, rng);
}

// ─── 4×4 (and larger): time-boxed negamax ───────────────────────────

const WIN_SCORE = 100_000;
// Value of an open line holding k of one player's marks (k = 0..3 on 4×4).
const LINE_WEIGHTS = [0, 1, 12, 150];

class Timeout extends Error {}

/** Static evaluation from `side`'s perspective: open lines weighted by marks. */
function evaluate(board, lines, side, other) {
  let score = 0;
  for (const line of lines) {
    let s = 0;
    let o = 0;
    for (const i of line) {
      if (board[i] === side) s++;
      else if (board[i] === other) o++;
    }
    if (s && !o) score += LINE_WEIGHTS[Math.min(s, LINE_WEIGHTS.length - 1)];
    else if (o && !s) score -= LINE_WEIGHTS[Math.min(o, LINE_WEIGHTS.length - 1)];
  }
  return score;
}

/** Order moves: wins, blocks, then cells on the most open lines. */
function orderMoves(board, lines, lineIdxByCell, side, other, ttBest) {
  const moves = legalMoves(board);
  const score = (i) => {
    if (i === ttBest) return 1e9;
    let v = 0;
    for (const li of lineIdxByCell[i]) {
      let s = 0;
      let o = 0;
      for (const c of lines[li]) {
        if (board[c] === side) s++;
        else if (board[c] === other) o++;
      }
      if (s === lines[li].length - 1 && !o) v += 1e6;
      else if (o === lines[li].length - 1 && !s) v += 1e5;
      else if (!o || !s) v += 1 + s * 3 + o * 2;
    }
    return v;
  };
  return moves.map((i) => [i, score(i)]).sort((a, b) => b[1] - a[1]).map(([i]) => i);
}

function hardMoveLarge(board, me, opp, rng) {
  const work = [...board];
  const lines = linesFor(work);
  const lineIdxByCell = work.map((_, cell) => lines.flatMap((line, li) => (line.includes(cell) ? [li] : [])));
  const deadline = Date.now() + HARD_BUDGET_MS;
  const tt = new Map(); // key → { depth, value, flag, best }
  let nodes = 0;

  function negamax(side, other, depth, alpha, beta, ply) {
    if ((++nodes & 1023) === 0 && Date.now() > deadline) throw new Timeout();
    const win = checkWinner(work);
    if (win) return win.winnerSymbol === side ? WIN_SCORE - ply : -(WIN_SCORE - ply);
    const empties = legalMoves(work).length;
    if (empties === 0) return 0;
    if (depth === 0) return evaluate(work, lines, side, other);

    const key = work.map((c) => c ?? '.').join('');
    const alpha0 = alpha;
    const hit = tt.get(key);
    if (hit && hit.depth >= depth) {
      if (hit.flag === 0) return hit.value;
      if (hit.flag === -1 && hit.value <= alpha) return hit.value;
      if (hit.flag === 1 && hit.value >= beta) return hit.value;
    }

    let best = -Infinity;
    let bestMove = null;
    for (const i of orderMoves(work, lines, lineIdxByCell, side, other, hit?.best)) {
      work[i] = side;
      const v = -negamax(other, side, depth - 1, -beta, -alpha, ply + 1);
      work[i] = null;
      if (v > best) {
        best = v;
        bestMove = i;
      }
      if (v > alpha) alpha = v;
      if (alpha >= beta) break;
    }
    tt.set(key, { depth, value: best, flag: best <= alpha0 ? -1 : best >= beta ? 1 : 0, best: bestMove });
    return best;
  }

  const rootMoves = legalMoves(work);
  // Opening move on an empty board: any centre cell (search adds nothing).
  if (rootMoves.length === work.length) {
    return pick(preferenceTiers(sizeOf(work))[0], rng);
  }

  let bestMoves = [orderMoves(work, lines, lineIdxByCell, me, opp, null)[0]];
  for (let depth = 1; depth <= rootMoves.length; depth++) {
    try {
      let bestScore = -Infinity;
      let current = [];
      for (const i of orderMoves(work, lines, lineIdxByCell, me, opp, bestMoves[0])) {
        work[i] = me;
        // Window just below the best so ties are scored exactly (random tie-break).
        const v = -negamax(opp, me, depth - 1, -Infinity, bestScore === -Infinity ? Infinity : -bestScore + 1, 1);
        work[i] = null;
        if (v > bestScore) {
          bestScore = v;
          current = [i];
        } else if (v === bestScore) current.push(i);
      }
      bestMoves = current;
      if (Math.abs(bestScore) >= WIN_SCORE - work.length) break; // forced result found
    } catch (err) {
      if (!(err instanceof Timeout)) throw err;
      // Restore the board: the aborted search left marks on `work`.
      for (let i = 0; i < work.length; i++) work[i] = board[i];
      break;
    }
  }
  return pick(bestMoves, rng);
}

function hardMove(board, me, opp, rng) {
  return board.length === 9 ? hardMove3(board, me, opp, rng) : hardMoveLarge(board, me, opp, rng);
}

/**
 * Plugin hook. Returns a `move` action, or null if there is nothing to do.
 */
export function botAction(view, _botId, difficulty = 'medium', rng = Math.random) {
  if (!view || view.phase !== 'PLAYING' || !view.mySymbol) return null;
  const board = view.board;
  if (legalMoves(board).length === 0) return null;
  const me = view.mySymbol;
  const opp = me === 'X' ? 'O' : 'X';

  let index;
  if (difficulty === 'easy') index = easyMove(board, me, opp, rng);
  else if (difficulty === 'hard') index = hardMove(board, me, opp, rng);
  else index = mediumMove(board, me, opp, rng);

  return { type: 'move', payload: { index } };
}
