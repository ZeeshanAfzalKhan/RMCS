import { LINES, randomGrid } from './engine.js';

/**
 * Bingo bot. Pure: works only from the player's own view (its grid, the
 * called numbers and public line counts). It never sees other grids.
 *
 *   set-up  – every difficulty arranges a random grid (no arrangement is
 *             better than another, since nobody controls the calls in advance)
 *   easy    – calls a random uncalled number
 *   medium  – finishes a line whenever it can, otherwise calls the number on
 *             the lines it has marked most
 *   hard    – weights lines steeply by how close they are to complete, so it
 *             finishes lines first and prefers numbers that finish two at once
 */

// Weight of a line by how many of its cells are already called (0–4).
const MEDIUM_WEIGHTS = [1, 2, 3, 4, 5];
const HARD_WEIGHTS = [1, 3, 9, 27, 200];

function pickBest(cells, scoreOf, rng) {
  let best = -Infinity;
  let bestCells = [];
  for (const cell of cells) {
    const s = scoreOf(cell);
    if (s > best) {
      best = s;
      bestCells = [cell];
    } else if (s === best) bestCells.push(cell);
  }
  return bestCells[Math.floor(rng() * bestCells.length)];
}

/** All k-element combinations of `items` (k ≤ 5, items ≤ 12: at most 792). */
function combinations(items, k) {
  const out = [];
  const pick = (start, acc) => {
    if (acc.length === k) return out.push(acc.slice());
    for (let i = start; i <= items.length - (k - acc.length); i++) {
      acc.push(items[i]);
      pick(i + 1, acc);
      acc.pop();
    }
  };
  pick(0, []);
  return out;
}

/**
 * Hard: plan the cheapest win. Among every set of lines that would reach the
 * target, find those needing the fewest uncalled cells, then call the cell
 * that appears in the most of those plans (shared cells first). Ties fall back
 * to the steep line weights.
 */
function hardCell(open, marked, linesToWin, rng) {
  const openSet = new Set(open);
  const done = marked.filter((m) => m === 5).length;
  const need = Math.max(1, linesToWin - done);
  const candidates = LINES.map((line, idx) => ({ idx, cells: line.filter((c) => openSet.has(c)) })).filter(
    (l) => l.cells.length > 0
  );

  let bestSize = Infinity;
  let plans = [];
  for (const combo of combinations(candidates, Math.min(need, candidates.length))) {
    const union = new Set(combo.flatMap((l) => l.cells));
    if (union.size < bestSize) {
      bestSize = union.size;
      plans = [union];
    } else if (union.size === bestSize) plans.push(union);
  }

  const inPlans = (c) => plans.reduce((n, plan) => n + (plan.has(c) ? 1 : 0), 0);
  const weight = (c) =>
    LINES.reduce((sum, line, idx) => (line.includes(c) && marked[idx] < 5 ? sum + HARD_WEIGHTS[marked[idx]] : sum), 0);
  return pickBest(open, (c) => inPlans(c) * 10_000 + weight(c), rng);
}

function chooseCall(view, difficulty, rng) {
  const grid = view.myGrid;
  const called = new Set(view.called);
  const open = [];
  for (let i = 0; i < grid.length; i++) if (!called.has(grid[i])) open.push(i);
  if (open.length === 0) return null;

  if (difficulty === 'easy') return grid[open[Math.floor(rng() * open.length)]];

  const weights = difficulty === 'hard' ? HARD_WEIGHTS : MEDIUM_WEIGHTS;
  const marked = LINES.map((line) => line.filter((cell) => called.has(grid[cell])).length);

  if (difficulty === 'hard') return grid[hardCell(open, marked, view.linesToWin ?? 5, rng)];

  // Medium never passes up a number that completes a line.
  const finishing = open.filter((c) => LINES.some((line, idx) => line.includes(c) && marked[idx] === 4));
  if (finishing.length) return grid[finishing[Math.floor(rng() * finishing.length)]];
  const cell = pickBest(
    open,
    (c) =>
      LINES.reduce((sum, line, idx) => (line.includes(c) && marked[idx] < 5 ? sum + weights[marked[idx]] : sum), 0),
    rng
  );
  return grid[cell];
}

/**
 * Plugin hook. Arranges during SETUP, calls during PLAYING on the bot's turn,
 * otherwise returns null.
 */
export function botAction(view, botId, difficulty = 'medium', rng = Math.random) {
  if (!view) return null;
  if (view.phase === 'SETUP') {
    if (view.myGrid) return null;
    return { type: 'arrange', payload: { grid: randomGrid(rng) } };
  }
  if (view.phase === 'PLAYING' && view.turnPlayerId === botId && view.myGrid) {
    const number = chooseCall(view, difficulty, rng);
    return number == null ? null : { type: 'call', payload: { number } };
  }
  return null;
}
