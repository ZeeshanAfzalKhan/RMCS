import { SIZE, CELLS, DIRECTIONS, legalMoves, flipsFor } from './engine.js';

/**
 * Reversi bot. Pure: works only from the player's view.
 *   easy   – random legal move
 *   medium – positional weight table (corners high, X/C-squares low) plus flips
 *   hard   – iterative-deepening alpha-beta (at least depth 4, time-boxed)
 *            on mobility, corners, position and, late on, disc parity;
 *            solves the last moves exactly when there is time
 */

export const WEIGHTS = [
  120, -20, 20, 5, 5, 20, -20, 120,
  -20, -40, -5, -5, -5, -5, -40, -20,
  20, -5, 15, 3, 3, 15, -5, 20,
  5, -5, 3, 3, 3, 3, -5, 5,
  5, -5, 3, 3, 3, 3, -5, 5,
  20, -5, 15, 3, 3, 15, -5, 20,
  -20, -40, -5, -5, -5, -5, -40, -20,
  120, -20, 20, 5, 5, 20, -20, 120,
];

const CORNERS = [0, 7, 56, 63];
/** Each corner with the X- and C-squares next to it. */
const CORNER_NEIGHBOURS = [
  [0, [9, 1, 8]],
  [7, [14, 6, 15]],
  [56, [49, 57, 48]],
  [63, [54, 62, 55]],
];

const MIN_DEPTH = 4;
const TIME_BUDGET_MS = 100;
const WIN_SCORE = 100000;

/** RAYS[i] = list of index rays outward from i (each ray at least 2 long). */
const RAYS = (() => {
  const rays = [];
  for (let i = 0; i < CELLS; i++) {
    const r0 = Math.floor(i / SIZE);
    const c0 = i % SIZE;
    const list = [];
    for (const [dr, dc] of DIRECTIONS) {
      const ray = [];
      let r = r0 + dr;
      let c = c0 + dc;
      while (r >= 0 && r < SIZE && c >= 0 && c < SIZE) {
        ray.push(r * SIZE + c);
        r += dr;
        c += dc;
      }
      if (ray.length >= 2) list.push(ray);
    }
    rays.push(list);
  }
  return rays;
})();

function pick(list, rng) {
  return list[Math.floor(rng() * list.length)];
}

// ─── Fast numeric board for search: 1 = side to evaluate for, -1 = other, 0 = empty ───

function toNumeric(board, myColor) {
  const b = new Int8Array(CELLS);
  for (let i = 0; i < CELLS; i++) {
    if (board[i] === myColor) b[i] = 1;
    else if (board[i] !== null) b[i] = -1;
  }
  return b;
}

/** Flip lines for player `p` at `i` into `out`; returns number of flips. */
function collectFlips(b, i, p, out) {
  if (b[i] !== 0) return 0;
  let n = 0;
  for (const ray of RAYS[i]) {
    let k = 0;
    while (k < ray.length && b[ray[k]] === -p) k++;
    if (k > 0 && k < ray.length && b[ray[k]] === p) {
      for (let j = 0; j < k; j++) out[n++] = ray[j];
    }
  }
  return n;
}

function canPlay(b, i, p) {
  if (b[i] !== 0) return false;
  for (const ray of RAYS[i]) {
    let k = 0;
    while (k < ray.length && b[ray[k]] === -p) k++;
    if (k > 0 && k < ray.length && b[ray[k]] === p) return true;
  }
  return false;
}

function movesFor(b, p) {
  const out = [];
  for (let i = 0; i < CELLS; i++) if (canPlay(b, i, p)) out.push(i);
  return out;
}

function mobility(b, p) {
  let n = 0;
  for (let i = 0; i < CELLS; i++) if (canPlay(b, i, p)) n++;
  return n;
}

/** Static evaluation from player `p`'s point of view. */
function evaluate(b, p) {
  let mine = 0;
  let theirs = 0;
  let empties = 0;
  let pos = 0;
  for (let i = 0; i < CELLS; i++) {
    const v = b[i];
    if (v === 0) empties++;
    else if (v === p) {
      mine++;
      pos += WEIGHTS[i];
    } else {
      theirs++;
      pos -= WEIGHTS[i];
    }
  }
  // X/C squares stop being a liability once their corner is taken.
  for (const [corner, near] of CORNER_NEIGHBOURS) {
    if (b[corner] === 0) continue;
    for (const n of near) {
      if (b[n] === p) pos -= WEIGHTS[n];
      else if (b[n] === -p) pos += WEIGHTS[n];
    }
  }
  let corners = 0;
  for (const c of CORNERS) corners += b[c] === p ? 1 : b[c] === -p ? -1 : 0;

  const myMob = mobility(b, p);
  const oppMob = mobility(b, -p);
  const mob = myMob + oppMob === 0 ? 0 : (100 * (myMob - oppMob)) / (myMob + oppMob);

  const parity = empties <= 14 ? (mine - theirs) * (16 - empties) : 0;
  return pos * 2 + corners * 150 + mob * 4 + parity * 3;
}

function finalScore(b, p) {
  let d = 0;
  for (let i = 0; i < CELLS; i++) d += b[i] === p ? 1 : b[i] === -p ? -1 : 0;
  return d > 0 ? WIN_SCORE + d : d < 0 ? -WIN_SCORE + d : 0;
}

class Timeout extends Error {}

function makeSearch(deadline) {
  let nodes = 0;
  let enforce = false;
  const flipBufs = Array.from({ length: 128 }, () => new Int8Array(CELLS));

  function negamax(b, p, depth, alpha, beta, ply, passed) {
    if (enforce && (++nodes & 63) === 0 && Date.now() > deadline) throw new Timeout();
    if (depth === 0) return evaluate(b, p);

    const moves = movesFor(b, p);
    if (moves.length === 0) {
      if (passed) return finalScore(b, p);
      return -negamax(b, -p, depth, -beta, -alpha, ply + 1, true);
    }
    moves.sort((x, y) => WEIGHTS[y] - WEIGHTS[x]);

    const buf = flipBufs[ply];
    let best = -Infinity;
    for (const m of moves) {
      const n = collectFlips(b, m, p, buf);
      b[m] = p;
      for (let j = 0; j < n; j++) b[buf[j]] = p;
      let score;
      try {
        score = -negamax(b, -p, depth - 1, -beta, -alpha, ply + 1, false);
      } finally {
        b[m] = 0;
        for (let j = 0; j < n; j++) b[buf[j]] = -p;
      }
      if (score > best) best = score;
      if (score > alpha) alpha = score;
      if (alpha >= beta) break;
    }
    return best;
  }

  /** Scores for each root move at a fixed depth. */
  function root(b, moves, depth) {
    enforce = depth > MIN_DEPTH;
    const buf = new Int8Array(CELLS);
    const scored = [];
    let alpha = -Infinity;
    for (const m of moves) {
      const n = collectFlips(b, m, 1, buf);
      b[m] = 1;
      for (let j = 0; j < n; j++) b[buf[j]] = 1;
      let score;
      try {
        // Window kept one point wide of alpha so equal-best moves stay ties.
        score = -negamax(b, -1, depth - 1, -Infinity, -(alpha - 1), 1, false);
      } finally {
        b[m] = 0;
        for (let j = 0; j < n; j++) b[buf[j]] = -1;
      }
      scored.push({ move: m, score });
      if (score > alpha) alpha = score;
    }
    return scored;
  }

  return { root };
}

function hardMove(board, me, rng) {
  const b = toNumeric(board, me);
  const empties = board.filter((c) => c === null).length;
  const deadline = Date.now() + TIME_BUDGET_MS;
  const search = makeSearch(deadline);

  let moves = movesFor(b, 1).sort((x, y) => WEIGHTS[y] - WEIGHTS[x]);
  let best = moves;
  for (let depth = 1; depth <= empties; depth++) {
    let scored;
    try {
      scored = search.root(b, moves, depth);
    } catch (e) {
      if (e instanceof Timeout) break;
      throw e;
    }
    const top = Math.max(...scored.map((s) => s.score));
    best = scored.filter((s) => s.score === top).map((s) => s.move);
    // Search the previous best first next time (better pruning).
    moves = [...scored].sort((x, y) => y.score - x.score).map((s) => s.move);
    if (Math.abs(top) >= WIN_SCORE) break; // result proven
    if (Date.now() > deadline) break;
  }
  return pick(best, rng);
}

function mediumMove(board, me, moves, rng) {
  let bestScore = -Infinity;
  let best = [];
  for (const i of moves) {
    const score = WEIGHTS[i] + flipsFor(board, i, me).length;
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
 * Plugin hook. Returns a `place` action, or null if it is not this bot's turn.
 */
export function botAction(view, botId, difficulty = 'medium', rng = Math.random) {
  if (!view || view.phase !== 'PLAYING' || view.turnPlayerId !== botId || !view.myColor) return null;
  const board = view.board;
  const me = view.myColor;
  const moves = legalMoves(board, me);
  if (moves.length === 0) return null;

  let index;
  if (difficulty === 'easy') index = pick(moves, rng);
  else if (difficulty === 'hard') index = moves.length === 1 ? moves[0] : hardMove(board, me, rng);
  else index = mediumMove(board, me, moves, rng);

  return { type: 'place', payload: { index } };
}
