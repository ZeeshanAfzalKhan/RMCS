import { SIZE, CELLS, legalSteps } from './engine.js';

/**
 * Checkers bot. Pure: works only from the player's view.
 *   easy   – random legal step
 *   medium – greedy 2-ply over whole turns (material, kings, advancement)
 *   hard   – iterative-deepening alpha-beta over whole turns (multi-jumps
 *            expanded), aiming for depth 6+ and time-boxed
 * A turn may be several jumps; the bot plans the whole turn but returns only
 * its first step. While `mustContinueFrom` is set it is called again and
 * re-plans from the forced piece.
 */

const TIME_BUDGET_MS = 100;
const MIN_DEPTH = 2;
const WIN_SCORE = 100000;
const MAN = 100;
const KING = 165;

function pick(list, rng) {
  return list[Math.floor(rng() * list.length)];
}

// ─── Compact board: +1/+2 dark man/king, -1/-2 light man/king, 0 empty. Dark = side +1 ───

function toNumeric(board) {
  const b = new Int8Array(CELLS);
  for (let i = 0; i < CELLS; i++) {
    const p = board[i];
    if (p) b[i] = (p.color === 'dark' ? 1 : -1) * (p.king ? 2 : 1);
  }
  return b;
}

/** Diagonal neighbour tables: NEXT[i][d] / JUMP[i][d], -1 when off board. d: 0 NW, 1 NE, 2 SW, 3 SE. */
const DIRS = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
const NEXT = [];
const JUMP = [];
for (let i = 0; i < CELLS; i++) {
  const r = Math.floor(i / SIZE);
  const c = i % SIZE;
  NEXT.push(DIRS.map(([dr, dc]) => (inside(r + dr, c + dc) ? (r + dr) * SIZE + c + dc : -1)));
  JUMP.push(DIRS.map(([dr, dc]) => (inside(r + 2 * dr, c + 2 * dc) ? (r + 2 * dr) * SIZE + c + 2 * dc : -1)));
}
function inside(r, c) {
  return r >= 0 && r < SIZE && c >= 0 && c < SIZE;
}

/** Directions for a piece value: dark men go up (0,1), light men down (2,3), kings all. */
function dirsOf(v) {
  if (v === 2 || v === -2) return [0, 1, 2, 3];
  return v > 0 ? [0, 1] : [2, 3];
}

function crowns(v, to) {
  const row = Math.floor(to / SIZE);
  return (v === 1 && row === 0) || (v === -1 && row === SIZE - 1);
}

function jumpsFrom(b, i) {
  const v = b[i];
  const out = [];
  for (const d of dirsOf(v)) {
    const over = NEXT[i][d];
    const to = JUMP[i][d];
    if (to < 0 || b[to] !== 0) continue;
    if (b[over] !== 0 && Math.sign(b[over]) !== Math.sign(v)) out.push([i, to, over]);
  }
  return out;
}

/** Expand a jump sequence into complete turns. */
function expandJumps(b, jump, first, out) {
  const [from, to, over] = jump;
  const nb = b.slice();
  const v = nb[from];
  nb[from] = 0;
  nb[over] = 0;
  const crowned = crowns(v, to);
  nb[to] = crowned ? v * 2 : v;
  const firstStep = first ?? { from, to };
  const more = crowned ? [] : jumpsFrom(nb, to);
  if (more.length === 0) {
    out.push({ first: firstStep, board: nb, capture: true });
    return;
  }
  for (const j of more) expandJumps(nb, j, firstStep, out);
}

/**
 * All complete turns for `side` (+1 dark, -1 light): [{ first: {from,to}, board, capture }].
 * With `forcedFrom`, only continuations of that piece's multi-jump.
 */
export function generateTurns(b, side, forcedFrom = null) {
  const out = [];
  if (forcedFrom !== null) {
    for (const j of jumpsFrom(b, forcedFrom)) expandJumps(b, j, null, out);
    return out;
  }
  for (let i = 0; i < CELLS; i++) {
    if (b[i] !== 0 && Math.sign(b[i]) === side) {
      for (const j of jumpsFrom(b, i)) expandJumps(b, j, null, out);
    }
  }
  if (out.length) return out;
  for (let i = 0; i < CELLS; i++) {
    const v = b[i];
    if (v === 0 || Math.sign(v) !== side) continue;
    for (const d of dirsOf(v)) {
      const to = NEXT[i][d];
      if (to < 0 || b[to] !== 0) continue;
      const nb = b.slice();
      nb[i] = 0;
      nb[to] = crowns(v, to) ? v * 2 : v;
      out.push({ first: { from: i, to }, board: nb, capture: false });
    }
  }
  return out;
}

/** Static evaluation from `side`'s point of view. */
export function evaluate(b, side) {
  let score = 0;
  let darkCount = 0;
  let lightCount = 0;
  for (let i = 0; i < CELLS; i++) {
    const v = b[i];
    if (v === 0) continue;
    const row = Math.floor(i / SIZE);
    const col = i % SIZE;
    const centre = col >= 2 && col <= 5 && row >= 2 && row <= 5 ? 4 : 0;
    let s;
    if (v === 1) s = MAN + (7 - row) * 3 + (row === 7 ? 6 : 0) + centre;
    else if (v === -1) s = MAN + row * 3 + (row === 0 ? 6 : 0) + centre;
    else s = KING + centre;
    if (v > 0) {
      score += s;
      darkCount++;
    } else {
      score -= s;
      lightCount++;
    }
  }
  // When ahead, trading down is good: reward a larger material ratio.
  const total = darkCount + lightCount;
  if (total > 0) score += ((darkCount - lightCount) * 60) / total;
  return side === 1 ? score : -score;
}

class Timeout extends Error {}

function hardMove(b, side, forcedFrom, rng) {
  const deadline = Date.now() + TIME_BUDGET_MS;
  let nodes = 0;
  let enforce = false;

  function negamax(board, s, depth, alpha, beta, ply) {
    if (enforce && (++nodes & 15) === 0 && Date.now() > deadline) throw new Timeout();
    const turns = generateTurns(board, s);
    if (turns.length === 0) return -WIN_SCORE + ply;
    // At the horizon keep searching only forced captures (quiescence), bounded by ply.
    if (depth <= 0 && (!turns[0].capture || ply > 24)) return evaluate(board, s);
    let best = -Infinity;
    for (const t of turns) {
      const score = -negamax(t.board, -s, depth - 1, -beta, -alpha, ply + 1);
      if (score > best) best = score;
      if (score > alpha) alpha = score;
      if (alpha >= beta) break;
    }
    return best;
  }

  let turns = generateTurns(b, side, forcedFrom);
  if (turns.length === 1) return turns[0].first;
  let best = turns.map((t) => t.first);

  for (let depth = 1; depth <= 30; depth++) {
    enforce = depth > MIN_DEPTH;
    const scored = [];
    let alpha = -Infinity;
    try {
      for (const t of turns) {
        const score = -negamax(t.board, -side, depth - 1, -Infinity, -(alpha - 1), 1);
        scored.push({ t, score });
        if (score > alpha) alpha = score;
      }
    } catch (e) {
      if (e instanceof Timeout) break;
      throw e;
    }
    const top = Math.max(...scored.map((x) => x.score));
    best = scored.filter((x) => x.score === top).map((x) => x.t.first);
    turns = [...scored].sort((x, y) => y.score - x.score).map((x) => x.t);
    if (Math.abs(top) >= WIN_SCORE - 100) break; // forced result found
    if (Date.now() > deadline) break;
  }
  return pick(best, rng);
}

function mediumMove(b, side, forcedFrom, rng) {
  const turns = generateTurns(b, side, forcedFrom);
  let bestScore = -Infinity;
  let best = [];
  for (const t of turns) {
    const replies = generateTurns(t.board, -side);
    let score;
    if (replies.length === 0) score = WIN_SCORE;
    else score = Math.min(...replies.map((r) => evaluate(r.board, side)));
    if (score > bestScore) {
      bestScore = score;
      best = [t.first];
    } else if (score === bestScore) {
      best.push(t.first);
    }
  }
  return pick(best, rng);
}

/**
 * Plugin hook. Returns a single-step `move` action, or null when it is not
 * this bot's turn.
 */
export function botAction(view, botId, difficulty = 'medium', rng = Math.random) {
  if (!view || view.phase !== 'PLAYING' || view.turnPlayerId !== botId || !view.myColor) return null;
  const forcedFrom = view.mustContinueFrom ?? null;
  const steps = legalSteps(view.board, view.myColor, forcedFrom);
  if (steps.length === 0) return null;

  let step;
  if (difficulty === 'easy' || steps.length === 1) {
    step = pick(steps, rng);
  } else {
    const b = toNumeric(view.board);
    const side = view.myColor === 'dark' ? 1 : -1;
    step = difficulty === 'hard' ? hardMove(b, side, forcedFrom, rng) : mediumMove(b, side, forcedFrom, rng);
  }
  return { type: 'move', payload: { from: step.from, to: step.to } };
}
