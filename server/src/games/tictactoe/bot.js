import { checkWinner, WIN_LINES } from './engine.js';

/**
 * Tic-Tac-Toe bot. Pure: works only from the player's view.
 *   easy   – random legal move 70% of the time, otherwise win/block when possible
 *   medium – always wins if it can, always blocks, else center > corners > edges
 *   hard   – full minimax with alpha-beta; never loses
 */

const CENTER = [4];
const CORNERS = [0, 2, 6, 8];
const EDGES = [1, 3, 5, 7];

export function legalMoves(board) {
  const out = [];
  for (let i = 0; i < 9; i++) if (board[i] === null) out.push(i);
  return out;
}

function pick(list, rng) {
  return list[Math.floor(rng() * list.length)];
}

/** Cells that complete a line of `symbol` right now. */
export function winningMoves(board, symbol) {
  const out = new Set();
  for (const [a, b, c] of WIN_LINES) {
    const cells = [board[a], board[b], board[c]];
    const mine = cells.filter((x) => x === symbol).length;
    const empty = [a, b, c].filter((i) => board[i] === null);
    if (mine === 2 && empty.length === 1) out.add(empty[0]);
  }
  return [...out];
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
  for (const tier of [CENTER, CORNERS, EDGES]) {
    const free = tier.filter((i) => board[i] === null);
    if (free.length) return pick(free, rng);
  }
  return null;
}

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

function hardMove(board, me, opp, rng) {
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
