/**
 * Drop Four bot. Pure: works only from the player's view.
 *   easy   – random column, but takes an immediate win half the time
 *   medium – wins if it can, else blocks, else avoids columns that hand the
 *            opponent a win, preferring the centre
 *   hard   – negamax with alpha-beta (iterative deepening to depth 6,
 *            time-boxed) and a four-cell window heuristic
 */

const ME = 1;
const OPP = 2;
const WIN_SCORE = 1_000_000;
const HARD_DEPTH = 6;
const HARD_BUDGET_MS = 100;

function pick(list, rng) {
  return list[Math.floor(rng() * list.length)];
}

/** Compact search position built from the view: 0 empty, 1 the bot, 2 the opponent. */
export function toPosition(view, botId) {
  const { cols, rows } = view;
  const cells = new Int8Array(cols * rows);
  const heights = new Int8Array(cols); // discs already in each column
  for (let i = 0; i < cells.length; i++) {
    const v = view.board[i];
    if (v === null) continue;
    cells[i] = v === botId ? ME : OPP;
    heights[i % cols]++;
  }
  return { cols, rows, cells, heights };
}

function canPlay(pos, col) {
  return pos.heights[col] < pos.rows;
}

function play(pos, col, who) {
  const row = pos.rows - 1 - pos.heights[col];
  pos.cells[row * pos.cols + col] = who;
  pos.heights[col]++;
  return row;
}

function undo(pos, col) {
  pos.heights[col]--;
  const row = pos.rows - 1 - pos.heights[col];
  pos.cells[row * pos.cols + col] = 0;
}

const DIRS = [
  [0, 1],
  [1, 0],
  [1, 1],
  [1, -1],
];

/** Does the disc at (row, col) complete four? */
function winsAt(pos, row, col) {
  const { cols, rows, cells } = pos;
  const who = cells[row * cols + col];
  for (const [dr, dc] of DIRS) {
    let n = 1;
    for (const s of [-1, 1]) {
      let r = row + dr * s;
      let c = col + dc * s;
      while (r >= 0 && r < rows && c >= 0 && c < cols && cells[r * cols + c] === who) {
        n++;
        r += dr * s;
        c += dc * s;
      }
    }
    if (n >= 4) return true;
  }
  return false;
}

/** Columns where `who` would connect four right now. */
export function winningColumns(pos, who) {
  const out = [];
  for (let col = 0; col < pos.cols; col++) {
    if (!canPlay(pos, col)) continue;
    const row = play(pos, col, who);
    if (winsAt(pos, row, col)) out.push(col);
    undo(pos, col);
  }
  return out;
}

function legalCols(pos) {
  const out = [];
  for (let col = 0; col < pos.cols; col++) if (canPlay(pos, col)) out.push(col);
  return out;
}

/** Columns ordered centre-out: good moves first makes alpha-beta prune more. */
function centreOrder(cols) {
  const mid = (cols - 1) / 2;
  return Array.from({ length: cols }, (_, i) => i).sort((a, b) => Math.abs(a - mid) - Math.abs(b - mid));
}

/** Every four-cell window on the board, as index quadruples. */
const windowCache = new Map();
function windowsFor(cols, rows) {
  const key = `${cols}x${rows}`;
  if (windowCache.has(key)) return windowCache.get(key);
  const out = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      for (const [dr, dc] of DIRS) {
        const er = r + dr * 3;
        const ec = c + dc * 3;
        if (er < 0 || er >= rows || ec < 0 || ec >= cols) continue;
        out.push([0, 1, 2, 3].map((k) => (r + dr * k) * cols + (c + dc * k)));
      }
    }
  }
  windowCache.set(key, out);
  return out;
}

/** Static score from `who`'s point of view: open windows and centre control. */
function evaluate(pos, who) {
  const { cols, rows, cells } = pos;
  const other = who === ME ? OPP : ME;
  let score = 0;
  for (const w of windowsFor(cols, rows)) {
    let mine = 0;
    let theirs = 0;
    for (const i of w) {
      if (cells[i] === who) mine++;
      else if (cells[i] === other) theirs++;
    }
    if (mine && theirs) continue;
    if (mine === 3) score += 6;
    else if (mine === 2) score += 2;
    else if (theirs === 3) score -= 6;
    else if (theirs === 2) score -= 2;
  }
  const centres = cols % 2 ? [(cols - 1) / 2] : [cols / 2 - 1, cols / 2];
  for (const c of centres) {
    for (let r = 0; r < rows; r++) {
      const v = cells[r * cols + c];
      if (v === who) score += 3;
      else if (v === other) score -= 3;
    }
  }
  return score;
}

class Timeout extends Error {}

function negamax(pos, ctx, depth, alpha, beta, who, ply) {
  if ((++ctx.nodes & 15) === 0 && Date.now() > ctx.deadline) throw new Timeout();
  const other = who === ME ? OPP : ME;
  let best = -Infinity;
  let any = false;
  for (const col of ctx.order) {
    if (!canPlay(pos, col)) continue;
    any = true;
    const row = play(pos, col, who);
    let score;
    if (winsAt(pos, row, col)) score = WIN_SCORE - ply;
    else if (depth <= 1) score = evaluate(pos, who);
    else score = -negamax(pos, ctx, depth - 1, -beta, -alpha, other, ply + 1);
    undo(pos, col);
    if (score > best) best = score;
    if (best > alpha) alpha = best;
    if (alpha >= beta) break;
  }
  return any ? best : 0; // no moves left: draw
}

/** Exact scores for every root move at `depth` (ties kept for random choice). */
function searchRoot(pos, ctx, depth, rootOrder) {
  let bestScore = -Infinity;
  let best = [];
  for (const col of rootOrder) {
    const row = play(pos, col, ME);
    let score;
    try {
      if (winsAt(pos, row, col)) score = WIN_SCORE;
      else if (depth <= 1) score = evaluate(pos, ME);
      else score = -negamax(pos, ctx, depth - 1, -Infinity, -(bestScore - 1), OPP, 2);
    } finally {
      undo(pos, col);
    }
    if (score > bestScore) {
      bestScore = score;
      best = [col];
    } else if (score === bestScore) best.push(col);
  }
  return best;
}

function easyMove(pos, rng) {
  const wins = winningColumns(pos, ME);
  if (wins.length && rng() < 0.5) return pick(wins, rng);
  return pick(legalCols(pos), rng);
}

/** Columns after which the opponent cannot win immediately. */
function safeColumns(pos) {
  return legalCols(pos).filter((col) => {
    play(pos, col, ME);
    const handsWin = winningColumns(pos, OPP).length > 0;
    undo(pos, col);
    return !handsWin;
  });
}

function mediumMove(pos, rng) {
  const wins = winningColumns(pos, ME);
  if (wins.length) return pick(wins, rng);
  const blocks = winningColumns(pos, OPP);
  if (blocks.length) return pick(blocks, rng);
  const safe = safeColumns(pos);
  const options = safe.length ? safe : legalCols(pos);
  const mid = (pos.cols - 1) / 2;
  let best = -Infinity;
  let choice = options[0];
  for (const col of options) {
    const s = -Math.abs(col - mid) + rng() * 1.5; // centre-leaning with some variety
    if (s > best) {
      best = s;
      choice = col;
    }
  }
  return choice;
}

function hardMove(pos, rng) {
  const wins = winningColumns(pos, ME);
  if (wins.length) return pick(wins, rng);
  const blocks = winningColumns(pos, OPP);
  if (blocks.length === 1) return blocks[0];

  const order = centreOrder(pos.cols);
  const ctx = { order, nodes: 0, deadline: Date.now() + HARD_BUDGET_MS };
  let rootOrder = order.filter((c) => canPlay(pos, c));
  let best = rootOrder;
  for (let depth = 1; depth <= HARD_DEPTH; depth++) {
    try {
      best = searchRoot(pos, ctx, depth, rootOrder);
    } catch (err) {
      if (err instanceof Timeout) break;
      throw err;
    }
    // Search the best moves first next time.
    rootOrder = [...best, ...rootOrder.filter((c) => !best.includes(c))];
  }
  return pick(best, rng);
}

/**
 * Plugin hook. Returns a `drop` action, or null when it is not the bot's turn.
 */
export function botAction(view, botId, difficulty = 'medium', rng = Math.random) {
  if (!view || view.phase !== 'PLAYING' || view.turnPlayerId !== botId) return null;
  const pos = toPosition(view, botId);
  if (legalCols(pos).length === 0) return null;

  let col;
  if (difficulty === 'easy') col = easyMove(pos, rng);
  else if (difficulty === 'hard') col = hardMove(pos, rng);
  else col = mediumMove(pos, rng);

  return { type: 'drop', payload: { col } };
}
