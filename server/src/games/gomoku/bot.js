/**
 * Gomoku bot. Pure: works only from the player's view.
 *   easy   – random point next to existing stones; completes five when it
 *            sees one half the time
 *   medium – pattern scoring (fives, open fours, fours, open threes…) for
 *            its own attack plus defence against the opponent's
 *   hard   – always completes five and blocks a four; looks for a forced
 *            win by continuous fours; otherwise shortlists the 10 best points
 *            by medium's scoring and runs a time-boxed alpha-beta look-ahead
 *            (2, 4, then 6 plies, 6 replies wide) that plays forced lines
 *            exactly, so it always answers open threes and fours
 *
 * Candidates are empty points within two of an existing stone, which keeps
 * 19×19 as fast as 13×13.
 */

const ME = 1;
const OPP = 2;
const BLOCKED = 2; // line-buffer code for an opponent stone or the board edge

const S = {
  FIVE: 10_000_000,
  OPEN_FOUR: 1_000_000,
  FOUR_THREE: 500_000,
  DOUBLE_THREE: 100_000,
  FOUR: 10_000,
  OPEN_THREE: 5_000,
  THREE: 500,
  OPEN_TWO: 200,
  TWO: 30,
};
const DEFENCE_WEIGHT = 0.9;
const HARD_SHORTLIST = 10;
const HARD_WIDTH = 6;
const VCF_DEPTH = 8;
const HARD_BUDGET_MS = 100;

const DIRS = [
  [0, 1],
  [1, 0],
  [1, 1],
  [1, -1],
];

function pick(list, rng) {
  return list[Math.floor(rng() * list.length)];
}

/** Compact position from the view: 0 empty, 1 the bot, 2 the opponent. */
export function toPosition(view, botId) {
  const size = view.size;
  const cells = new Int8Array(size * size);
  let stones = 0;
  for (let i = 0; i < cells.length; i++) {
    const v = view.board[i];
    if (v === null) continue;
    cells[i] = v === botId ? ME : OPP;
    stones++;
  }
  return { size, cells, stones };
}

/** Empty points within `radius` (king steps) of any stone; the centre on an empty board. */
export function candidatePoints(pos, radius = 2) {
  const { size, cells } = pos;
  if (pos.stones === 0) {
    const mid = (size - 1) / 2;
    return [mid * size + mid];
  }
  const mark = new Uint8Array(size * size);
  const out = [];
  for (let i = 0; i < cells.length; i++) {
    if (!cells[i]) continue;
    const r0 = (i / size) | 0;
    const c0 = i % size;
    for (let r = Math.max(0, r0 - radius); r <= Math.min(size - 1, r0 + radius); r++) {
      for (let c = Math.max(0, c0 - radius); c <= Math.min(size - 1, c0 + radius); c++) {
        const j = r * size + c;
        if (!cells[j] && !mark[j]) {
          mark[j] = 1;
          out.push(j);
        }
      }
    }
  }
  return out;
}

/** Would `who` make five (or more) by playing the empty point `idx`? */
export function makesFive(pos, idx, who) {
  const { size, cells } = pos;
  const r0 = (idx / size) | 0;
  const c0 = idx % size;
  for (const [dr, dc] of DIRS) {
    let n = 1;
    for (const s of [-1, 1]) {
      let r = r0 + dr * s;
      let c = c0 + dc * s;
      while (r >= 0 && r < size && c >= 0 && c < size && cells[r * size + c] === who) {
        n++;
        r += dr * s;
        c += dc * s;
      }
    }
    if (n >= 5) return true;
  }
  return false;
}

/** Every point where `who` would complete five right now. */
export function winningPoints(pos, who) {
  return candidatePoints(pos, 1).filter((i) => makesFive(pos, i, who));
}

const line = new Int8Array(9);

/**
 * Threat value of `who` playing the empty point `idx`. Looks at the nine
 * points through it in each direction and every five-point window that
 * contains it: a window with four of ours and one gap is a winning point, so
 * two distinct winning points in one line is an open four; three-stone
 * windows count as threes (two windows = open three), and so on. When
 * `gapsOut` is given, the winning points the move would create are pushed
 * onto it.
 */
export function threatScore(pos, idx, who, gapsOut = null) {
  const { size, cells } = pos;
  const r0 = (idx / size) | 0;
  const c0 = idx % size;
  let fives = 0;
  let openFours = 0;
  let fours = 0;
  let openThrees = 0;
  let threes = 0;
  let openTwos = 0;
  let twos = 0;

  for (const [dr, dc] of DIRS) {
    for (let k = -4; k <= 4; k++) {
      if (k === 0) {
        line[4] = 1;
        continue;
      }
      const r = r0 + dr * k;
      const c = c0 + dc * k;
      if (r < 0 || r >= size || c < 0 || c >= size) line[k + 4] = BLOCKED;
      else {
        const v = cells[r * size + c];
        line[k + 4] = v === 0 ? 0 : v === who ? 1 : BLOCKED;
      }
    }

    let run = 1;
    for (let k = 5; k < 9 && line[k] === 1; k++) run++;
    for (let k = 3; k >= 0 && line[k] === 1; k--) run++;
    if (run >= 5) {
      fives++;
      continue;
    }

    let winMask = 0;
    let w3 = 0;
    let w2 = 0;
    for (let s = 0; s <= 4; s++) {
      let own = 0;
      let gap = -1;
      let blocked = false;
      for (let k = s; k < s + 5; k++) {
        const v = line[k];
        if (v === BLOCKED) {
          blocked = true;
          break;
        }
        if (v === 1) own++;
        else gap = k;
      }
      if (blocked) continue;
      if (own === 4) winMask |= 1 << gap;
      else if (own === 3) w3++;
      else if (own === 2) w2++;
    }
    if (gapsOut && winMask) {
      for (let k = 0; k < 9; k++) {
        if (winMask & (1 << k)) gapsOut.push((r0 + dr * (k - 4)) * size + (c0 + dc * (k - 4)));
      }
    }
    const wins = winMask ? (winMask & (winMask - 1) ? 2 : 1) : 0;
    if (wins === 2) openFours++;
    else if (wins === 1) fours++;
    else if (w3 >= 2) openThrees++;
    else if (w3 === 1) threes++;
    else if (w2 >= 3) openTwos++;
    else if (w2 > 0) twos++;
  }

  if (fives) return S.FIVE;
  if (openFours || fours >= 2) return S.OPEN_FOUR;
  if (fours && openThrees) return S.FOUR_THREE;
  if (openThrees >= 2) return S.DOUBLE_THREE;
  return (
    fours * S.FOUR +
    openThrees * S.OPEN_THREE +
    threes * S.THREE +
    openTwos * S.OPEN_TWO +
    twos * S.TWO +
    1
  );
}

/** Attack plus weighted defence: how good `idx` is for the bot to play now. */
function combinedScore(pos, idx) {
  return threatScore(pos, idx, ME) + DEFENCE_WEIGHT * threatScore(pos, idx, OPP);
}

function bestByScore(points, scoreOf, rng) {
  let best = -Infinity;
  let bestPoints = [];
  for (const p of points) {
    const s = scoreOf(p);
    if (s > best) {
      best = s;
      bestPoints = [p];
    } else if (s === best) bestPoints.push(p);
  }
  return pick(bestPoints, rng);
}

function easyMove(pos, rng) {
  const wins = winningPoints(pos, ME);
  if (wins.length && rng() < 0.5) return pick(wins, rng);
  return pick(candidatePoints(pos, 1), rng);
}

function mediumMove(pos, rng) {
  return bestByScore(candidatePoints(pos, 2), (i) => combinedScore(pos, i), rng);
}

class Timeout extends Error {}

function checkClock(ctx) {
  if (++ctx.nodes > ctx.maxNodes || Date.now() > ctx.deadline) throw new Timeout();
}

/** Does `who` have a point that makes five right now? */
function hasWinningPoint(pos, who) {
  for (const i of candidatePoints(pos, 1)) if (makesFive(pos, i, who)) return true;
  return false;
}

/**
 * Victory by continuous fours: a first move for `who` from which every move
 * makes a four (so the reply is forced) until five or two winning points
 * appear. Returns that first move, or -1. `who` is the side to move.
 */
function findVcf(pos, who, depth, ctx) {
  checkClock(ctx);
  const other = who === ME ? OPP : ME;
  if (hasWinningPoint(pos, other)) return -1; // must defend first: no forcing line
  const fours = [];
  for (const i of candidatePoints(pos, 2)) {
    const gaps = [];
    const t = threatScore(pos, i, who, gaps);
    if (t >= S.FIVE) return i;
    if (gaps.length) fours.push({ i, gaps: [...new Set(gaps)] });
  }
  for (const { i, gaps } of fours) {
    if (gaps.length >= 2) return i; // two winning points: unstoppable
    if (depth <= 0) continue;
    const reply = gaps[0];
    pos.cells[i] = who;
    pos.cells[reply] = other;
    pos.stones += 2;
    let found;
    try {
      found = findVcf(pos, who, depth - 1, ctx);
    } finally {
      pos.cells[i] = 0;
      pos.cells[reply] = 0;
      pos.stones -= 2;
    }
    if (found >= 0) return i;
  }
  return -1;
}

/**
 * Search board with cached threat values. score[who][i] is threatScore of
 * `who` playing empty point i; a stone only changes the values of points on
 * its four lines, so place/undo touch just those 32 points. near[i] counts
 * stones within two points, which defines the candidate moves.
 */
class SearchBoard {
  constructor(pos) {
    this.pos = pos;
    const n = pos.size * pos.size;
    this.score = [null, new Float64Array(n), new Float64Array(n)];
    this.near = new Int16Array(n);
    this.history = [];
    for (let i = 0; i < n; i++) {
      if (pos.cells[i]) this.bumpNear(i, 1);
      else this.refresh(i);
    }
  }

  bumpNear(idx, delta) {
    const { size } = this.pos;
    const r0 = (idx / size) | 0;
    const c0 = idx % size;
    for (let r = Math.max(0, r0 - 2); r <= Math.min(size - 1, r0 + 2); r++) {
      for (let c = Math.max(0, c0 - 2); c <= Math.min(size - 1, c0 + 2); c++) this.near[r * size + c] += delta;
    }
  }

  refresh(i) {
    this.score[ME][i] = threatScore(this.pos, i, ME);
    this.score[OPP][i] = threatScore(this.pos, i, OPP);
  }

  /** Empty points on the four lines through idx, within four. */
  linePoints(idx) {
    const { size, cells } = this.pos;
    const r0 = (idx / size) | 0;
    const c0 = idx % size;
    const out = [];
    for (const [dr, dc] of DIRS) {
      for (let k = -4; k <= 4; k++) {
        if (k === 0) continue;
        const r = r0 + dr * k;
        const c = c0 + dc * k;
        if (r >= 0 && r < size && c >= 0 && c < size && !cells[r * size + c]) out.push(r * size + c);
      }
    }
    return out;
  }

  place(idx, who) {
    const saved = [];
    this.pos.cells[idx] = who;
    this.pos.stones++;
    this.bumpNear(idx, 1);
    for (const j of this.linePoints(idx)) {
      saved.push(j, this.score[ME][j], this.score[OPP][j]);
      this.refresh(j);
    }
    this.history.push(saved);
  }

  undo(idx) {
    const saved = this.history.pop();
    this.pos.cells[idx] = 0;
    this.pos.stones--;
    this.bumpNear(idx, -1);
    for (let k = 0; k < saved.length; k += 3) {
      this.score[ME][saved[k]] = saved[k + 1];
      this.score[OPP][saved[k]] = saved[k + 2];
    }
  }

  /** Candidate moves for `who`, best first by attack plus defence. */
  moves(who) {
    const other = who === ME ? OPP : ME;
    const { cells } = this.pos;
    const mine = this.score[who];
    const theirs = this.score[other];
    const out = [];
    for (let i = 0; i < cells.length; i++) {
      if (cells[i] || this.near[i] === 0) continue;
      out.push({ i, a: mine[i], d: theirs[i], s: mine[i] + DEFENCE_WEIGHT * theirs[i] });
    }
    out.sort((x, y) => y.s - x.s);
    return out;
  }
}

const WIN = 1e9;

/**
 * Negamax with alpha-beta over the best few points. Forced play is exact:
 * a point that makes five wins, two enemy fours lose, one enemy four must
 * be blocked, and an open four (or double four) wins. Leaves weigh the
 * side to move's best threat against the opponent's.
 */
function negamax(board, who, depth, alpha, beta, ctx, ply) {
  checkClock(ctx);
  const moves = board.moves(who);
  if (moves.length === 0) return 0;
  let maxA = 0;
  let maxD = 0;
  const forced = [];
  for (const m of moves) {
    if (m.a >= S.FIVE) return WIN - ply;
    if (m.d >= S.FIVE) forced.push(m);
    if (m.a > maxA) maxA = m.a;
    if (m.d > maxD) maxD = m.d;
  }
  if (forced.length >= 2) return -(WIN - ply - 1);
  if (!forced.length && maxA >= S.OPEN_FOUR) return WIN - ply - 2;
  if (depth === 0) return maxA - 0.8 * maxD;

  const list = forced.length ? forced : moves.slice(0, ctx.width);
  const other = who === ME ? OPP : ME;
  let best = -Infinity;
  for (const m of list) {
    board.place(m.i, who);
    let v;
    try {
      v = -negamax(board, other, depth - 1, -beta, -alpha, ctx, ply + 1);
    } finally {
      board.undo(m.i);
    }
    if (v > best) best = v;
    if (best > alpha) alpha = best;
    if (alpha >= beta) break;
  }
  return best;
}

function hardMove(pos, rng) {
  const myWins = winningPoints(pos, ME);
  if (myWins.length) return pick(myWins, rng);
  const theirWins = winningPoints(pos, OPP);
  if (theirWins.length) return bestByScore(theirWins, (i) => combinedScore(pos, i), rng);

  const start = Date.now();
  if (pos.stones < 2) return mediumMove(pos, rng);

  // 1. A forced win of our own by continuous fours.
  try {
    const vcf = findVcf(pos, ME, VCF_DEPTH, { nodes: 0, maxNodes: 2000, deadline: start + 30 });
    if (vcf >= 0) return vcf;
  } catch (err) {
    if (!(err instanceof Timeout)) throw err;
  }

  // 2. Iterative-deepening negamax over the shortlist (2, 4, 6 plies).
  const board = new SearchBoard(pos);
  const ctx = { nodes: 0, maxNodes: Infinity, width: HARD_WIDTH, deadline: start + HARD_BUDGET_MS };
  // A little noise in the order varies equal-looking positions.
  let root = board
    .moves(ME)
    .slice(0, HARD_SHORTLIST)
    .map((m) => ({ ...m, s: m.s + rng() }))
    .sort((x, y) => y.s - x.s);
  if (root[0].a >= S.OPEN_FOUR) return root[0].i;
  let best = root[0].i;
  for (let depth = 1; depth <= 5; depth += 2) {
    let bestValue = -Infinity;
    let bestHere = best;
    const values = new Map();
    try {
      for (const m of root) {
        board.place(m.i, ME);
        let v;
        try {
          v = -negamax(board, OPP, depth, -Infinity, -(bestValue - 1), ctx, 1);
        } finally {
          board.undo(m.i);
        }
        values.set(m.i, v);
        if (v > bestValue) {
          bestValue = v;
          bestHere = m.i;
        }
      }
    } catch (err) {
      if (err instanceof Timeout) break;
      throw err;
    }
    best = bestHere;
    if (Math.abs(bestValue) >= WIN - 20) break; // the outcome is decided
    root = [...root].sort((x, y) => values.get(y.i) - values.get(x.i));
  }
  return best;
}

/**
 * Plugin hook. Returns a `place` action, or null when it is not the bot's turn.
 */
export function botAction(view, botId, difficulty = 'medium', rng = Math.random) {
  if (!view || view.phase !== 'PLAYING' || view.turnPlayerId !== botId) return null;
  const pos = toPosition(view, botId);
  if (pos.stones >= pos.cells.length) return null;

  let index;
  if (difficulty === 'easy') index = easyMove(pos, rng);
  else if (difficulty === 'hard') index = hardMove(pos, rng);
  else index = mediumMove(pos, rng);
  if (index === undefined) index = pos.cells.indexOf(0); // never stall

  return { type: 'place', payload: { index } };
}
