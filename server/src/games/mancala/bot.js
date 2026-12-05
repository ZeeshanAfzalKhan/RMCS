import { legalPits, sow, storeOf, pitIndex, PITS_PER_SIDE } from './engine.js';

/**
 * Mancala (Kalah) bot. Pure: works only from the player's view (the board is
 * public, so that is the whole position).
 *
 *   easy    random non-empty pit
 *   medium  one-ply greedy: takes an extra turn when it can, then the biggest
 *           capture, then the move that leaves the opponent the least to gain
 *   hard    iterative-deepening alpha-beta (at least depth 7, deeper while time
 *           allows) on store difference, time-boxed well under 200 ms
 */

const HARD_BUDGET_MS = 120;
const HARD_LIMIT_MS = 180;
const MIN_HARD_DEPTH = 7;
const MAX_HARD_DEPTH = 30;
const WIN_SCORE = 10_000;

function pick(list, rng) {
  return list[Math.floor(rng() * list.length)];
}

function pickBest(items, scoreOf, rng) {
  let best = -Infinity;
  let bestItems = [];
  for (const item of items) {
    const s = scoreOf(item);
    if (s > best) {
      best = s;
      bestItems = [item];
    } else if (s === best) bestItems.push(item);
  }
  return pick(bestItems, rng);
}

/** Most the opponent can add to their store with one move (captures included). */
function bestImmediateGain(pits, side) {
  let best = 0;
  for (const rel of legalPits(pits, side)) {
    const r = sow(pits, side, rel);
    const gain = r.pits[storeOf(side)] - pits[storeOf(side)];
    // An extra turn is worth roughly another move's gain on top.
    best = Math.max(best, gain + (r.extraTurn ? 2 : 0));
  }
  return best;
}

function mediumMove(pits, side, rng) {
  const moves = legalPits(pits, side);
  return pickBest(
    moves,
    (rel) => {
      const r = sow(pits, side, rel);
      const myGain = r.pits[storeOf(side)] - pits[storeOf(side)];
      if (r.gameOver) {
        const diff = r.pits[storeOf(side)] - r.pits[storeOf(1 - side)];
        return diff > 0 ? 10_000 + diff : diff * 100;
      }
      let score = 0;
      if (r.extraTurn) score += 1000;
      if (r.capture) score += 500 + r.capture.seeds * 10;
      if (!r.extraTurn) score -= bestImmediateGain(r.pits, 1 - side) * 10;
      return score + myGain;
    },
    rng
  );
}

// ── Hard: alpha-beta ────────────────────────────────────────────────

class Timeout extends Error {}

function evaluate(pits, me) {
  const store = pits[storeOf(me)] - pits[storeOf(1 - me)];
  let mine = 0;
  let theirs = 0;
  for (let r = 0; r < PITS_PER_SIDE; r++) {
    mine += pits[pitIndex(me, r)];
    theirs += pits[pitIndex(1 - me, r)];
  }
  // Seeds still on your side tend to end up yours; weight them lightly.
  return store * 4 + (mine - theirs);
}

/** Extra-turn moves first, then captures, then the rest (helps pruning). */
function orderedMoves(pits, side, first = null) {
  const moves = legalPits(pits, side);
  const key = (rel) => {
    if (rel === first) return -100;
    const n = pits[pitIndex(side, rel)];
    if (n === PITS_PER_SIDE - rel) return -50; // lands in the store
    const landing = rel + n;
    if (n < 13 && landing < PITS_PER_SIDE && pits[pitIndex(side, landing)] === 0) return -20; // likely capture
    return -rel * 0.1; // pits nearer the store first
  };
  return moves.sort((a, b) => key(a) - key(b));
}

function search(pits, toMove, me, depth, alpha, beta, ctx) {
  if ((++ctx.nodes & 1023) === 0 && Date.now() > ctx.deadline) throw new Timeout();
  if (depth === 0) return evaluate(pits, me);

  const maximizing = toMove === me;
  let best = maximizing ? -Infinity : Infinity;
  for (const rel of orderedMoves(pits, toMove)) {
    const r = sow(pits, toMove, rel);
    let score;
    if (r.gameOver) {
      const diff = r.pits[storeOf(me)] - r.pits[storeOf(1 - me)];
      // Prefer quicker wins and slower losses.
      score = diff > 0 ? WIN_SCORE + diff + depth : diff < 0 ? -WIN_SCORE + diff - depth : 0;
    } else {
      const next = r.extraTurn ? toMove : 1 - toMove;
      score = search(r.pits, next, me, depth - 1, alpha, beta, ctx);
    }
    if (maximizing) {
      if (score > best) best = score;
      if (best > alpha) alpha = best;
    } else {
      if (score < best) best = score;
      if (best < beta) beta = best;
    }
    if (beta <= alpha) break;
  }
  return best;
}

function rootSearch(pits, me, depth, ctx, firstMove, rng) {
  let bestScore = -Infinity;
  let best = [];
  for (const rel of orderedMoves(pits, me, firstMove)) {
    const r = sow(pits, me, rel);
    let score;
    if (r.gameOver) {
      const diff = r.pits[storeOf(me)] - r.pits[storeOf(1 - me)];
      score = diff > 0 ? WIN_SCORE + diff + depth : diff < 0 ? -WIN_SCORE + diff - depth : 0;
    } else {
      // Full window below the root keeps equal-best moves exact, so ties are fair.
      const next = r.extraTurn ? me : 1 - me;
      score = search(r.pits, next, me, depth - 1, bestScore === -Infinity ? -Infinity : bestScore - 1, Infinity, ctx);
    }
    if (score > bestScore) {
      bestScore = score;
      best = [rel];
    } else if (score === bestScore) best.push(rel);
  }
  return { move: pick(best, rng), score: bestScore };
}

export function hardMove(pits, side, rng, { budgetMs = HARD_BUDGET_MS, maxDepth = MAX_HARD_DEPTH } = {}) {
  const moves = legalPits(pits, side);
  if (moves.length === 1) return moves[0];
  const start = Date.now();
  const ctx = { nodes: 0, deadline: start + budgetMs };
  let move = null;
  for (let depth = 1; depth <= maxDepth; depth++) {
    try {
      // The minimum depth gets a safety margin; deeper passes stop at the budget.
      ctx.deadline = start + (depth <= MIN_HARD_DEPTH ? HARD_LIMIT_MS : budgetMs);
      const res = rootSearch(pits, side, depth, ctx, move, rng);
      move = res.move;
      if (Math.abs(res.score) >= WIN_SCORE) break; // forced result found
    } catch (err) {
      if (err instanceof Timeout) break;
      throw err;
    }
  }
  return move ?? pick(moves, rng);
}

/**
 * Plugin hook. Returns a `sow` action on the bot's turn, otherwise null.
 */
export function botAction(view, botId, difficulty = 'medium', rng = Math.random) {
  if (!view || view.phase !== 'PLAYING' || view.turnPlayerId !== botId) return null;
  const side = view.mySide;
  if (side !== 0 && side !== 1) return null;
  const pits = view.pits;
  const moves = legalPits(pits, side);
  if (moves.length === 0) return null;

  let pit;
  if (difficulty === 'easy') pit = pick(moves, rng);
  else if (difficulty === 'hard') pit = hardMove(pits, side, rng);
  else pit = mediumMove(pits, side, rng);
  return { type: 'sow', payload: { pit } };
}
