/**
 * Dots & Boxes bot. Pure: works only from the player's view.
 *
 *   easy   – always completes a box if one is available, otherwise a random edge
 *   medium – completes boxes; otherwise plays a safe edge (never a box's 3rd side);
 *            if forced, gives away the fewest boxes (full greedy capture look-ahead)
 *   hard   – medium, plus chain play in 2-player games:
 *              • when forced to open, chooses the component to sacrifice with a
 *                chain/loop endgame evaluator (normally the smallest chain), and
 *                opens 2-chains in the middle so they cannot be double-crossed;
 *              • when capturing a chain, leaves the last two boxes (double-cross)
 *                only when the evaluator says that wins the game.
 *            3–4 players: medium greedy logic with chain-length look-ahead.
 *
 * Any search is time-boxed (TIME_BUDGET_MS) and falls back to medium logic.
 */

const TIME_BUDGET_MS = 150;

// ─── Board helpers (mutable working copy) ───────────────────────────

function makeBoard(view) {
  return {
    n: view.gridSize,
    h: view.horizontal.map((r) => [...r]),
    v: view.vertical.map((r) => [...r]),
    owned: view.boxes.map((r) => r.map((o) => o !== null)),
  };
}

function cloneBoard(b) {
  return { n: b.n, h: b.h.map((r) => [...r]), v: b.v.map((r) => [...r]), owned: b.owned.map((r) => [...r]) };
}

const isDrawn = (b, e) => (e.o === 'h' ? b.h[e.r][e.c] : b.v[e.r][e.c]) !== null;

function drawEdge(b, e) {
  if (e.o === 'h') b.h[e.r][e.c] = true;
  else b.v[e.r][e.c] = true;
  let completed = 0;
  for (const [r, c] of adjBoxes(b.n, e)) {
    if (!b.owned[r][c] && sides(b, r, c) === 4) {
      b.owned[r][c] = true;
      completed++;
    }
  }
  return completed;
}

function sides(b, r, c) {
  return (
    (b.h[r][c] !== null) + (b.h[r + 1][c] !== null) + (b.v[r][c] !== null) + (b.v[r][c + 1] !== null)
  );
}

function boxEdges(r, c) {
  return [
    { o: 'h', r, c },
    { o: 'h', r: r + 1, c },
    { o: 'v', r, c },
    { o: 'v', r, c: c + 1 },
  ];
}

function adjBoxes(n, e) {
  const out = [];
  if (e.o === 'h') {
    if (e.r > 0) out.push([e.r - 1, e.c]);
    if (e.r < n) out.push([e.r, e.c]);
  } else {
    if (e.c > 0) out.push([e.r, e.c - 1]);
    if (e.c < n) out.push([e.r, e.c]);
  }
  return out;
}

export function legalEdges(b) {
  const out = [];
  for (let r = 0; r <= b.n; r++) for (let c = 0; c < b.n; c++) if (b.h[r][c] === null) out.push({ o: 'h', r, c });
  for (let r = 0; r < b.n; r++) for (let c = 0; c <= b.n; c++) if (b.v[r][c] === null) out.push({ o: 'v', r, c });
  return out;
}

const completes = (b, e) => adjBoxes(b.n, e).some(([r, c]) => sides(b, r, c) === 3);
const isSafe = (b, e) => adjBoxes(b.n, e).every(([r, c]) => sides(b, r, c) <= 1);

/** Boxes an opponent can then capture by greedily taking every available box. */
function giveaway(b, e) {
  const w = cloneBoard(b);
  drawEdge(w, e);
  let taken = 0;
  for (;;) {
    const next = legalEdges(w).find((x) => completes(w, x));
    if (!next) return taken;
    taken += drawEdge(w, next);
  }
}

const pick = (list, rng) => list[Math.floor(rng() * list.length)];
const toAction = (e) => ({ type: 'edge', payload: { orientation: e.o, row: e.r, col: e.c } });

// ─── Strategies ───────────────────────────────────────────────────

function easyMove(b, edges, rng) {
  const capturing = edges.filter((e) => completes(b, e));
  return pick(capturing.length ? capturing : edges, rng);
}

function fewestGiveaway(b, edges, rng, deadline) {
  let best = Infinity;
  let bestEdges = [];
  for (const e of edges) {
    if (Date.now() > deadline && bestEdges.length) break;
    const g = giveaway(b, e);
    if (g < best) {
      best = g;
      bestEdges = [e];
    } else if (g === best) bestEdges.push(e);
  }
  return pick(bestEdges, rng);
}

function mediumMove(b, edges, rng, deadline) {
  const capturing = edges.filter((e) => completes(b, e));
  if (capturing.length) return pick(capturing, rng);
  const safe = edges.filter((e) => isSafe(b, e));
  if (safe.length) return pick(safe, rng);
  return fewestGiveaway(b, edges, rng, deadline);
}

// ─── Endgame chain analysis (2-player hard) ────────────────────────

/**
 * Components of unowned 2-sided boxes connected through undrawn shared edges.
 * Valid when no box has 3 sides. Returns [{ loop, cells: [[r,c]...], edges }].
 */
function components(b) {
  const n = b.n;
  const seen = b.owned.map((r) => r.map(() => false));
  const comps = [];
  const neighbours = (r, c) => {
    const out = [];
    for (const e of boxEdges(r, c)) {
      if (isDrawn(b, e)) continue;
      for (const [nr, nc] of adjBoxes(n, e)) {
        if ((nr !== r || nc !== c) && !b.owned[nr][nc] && sides(b, nr, nc) === 2) out.push([nr, nc]);
      }
    }
    return out;
  };
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (seen[r][c] || b.owned[r][c] || sides(b, r, c) !== 2) continue;
      const cells = [];
      const stack = [[r, c]];
      seen[r][c] = true;
      while (stack.length) {
        const [cr, cc] = stack.pop();
        cells.push([cr, cc]);
        for (const [nr, nc] of neighbours(cr, cc)) {
          if (!seen[nr][nc]) {
            seen[nr][nc] = true;
            stack.push([nr, nc]);
          }
        }
      }
      const loop = cells.length >= 4 && cells.every(([cr, cc]) => neighbours(cr, cc).length === 2);
      comps.push({ loop, cells });
    }
  }
  return comps;
}

class OutOfTime extends Error {}

/**
 * Net score for the player who must open a component next (both sides play
 * the chain/loop endgame optimally). Chains ≤2 cannot be double-crossed
 * (they are opened with the hard-hearted handout).
 */
function openerValue(comps, memo, deadline) {
  if (comps.length === 0) return 0;
  if (Date.now() > deadline) throw new OutOfTime();
  const key = comps.map((x) => (x.loop ? `L${x.len}` : `C${x.len}`)).sort().join(',');
  if (memo.has(key)) return memo.get(key);
  let best = -Infinity;
  const tried = new Set();
  for (let i = 0; i < comps.length; i++) {
    const k = `${comps[i].loop}:${comps[i].len}`;
    if (tried.has(k)) continue;
    tried.add(k);
    best = Math.max(best, -capturerValue(comps[i], [...comps.slice(0, i), ...comps.slice(i + 1)], memo, deadline));
  }
  memo.set(key, best);
  return best;
}

/** Net score for the player capturing an opened component `x`, rest `rest`. */
function capturerValue(x, rest, memo, deadline) {
  const fr = openerValue(rest, memo, deadline);
  let v = x.len + fr; // take everything, then open next
  if (rest.length) {
    if (x.loop) v = Math.max(v, x.len - 8 - fr); // leave 4, keep control
    else if (x.len >= 3) v = Math.max(v, x.len - 4 - fr); // leave 2, keep control
  }
  return v;
}

const summarize = (comps) => comps.map((x) => ({ loop: x.loop, len: x.cells.length }));

/** Edge to open component `x` with: 2-chains in the middle, others at an end. */
function openingEdge(b, x, rng) {
  const inComp = new Set(x.cells.map(([r, c]) => `${r},${c}`));
  const undrawn = [];
  for (const [r, c] of x.cells) for (const e of boxEdges(r, c)) if (!isDrawn(b, e)) undrawn.push(e);
  const internal = (e) => adjBoxes(b.n, e).every(([r, c]) => inComp.has(`${r},${c}`)) && adjBoxes(b.n, e).length === 2;
  if (!x.loop && x.cells.length === 2) {
    const mid = undrawn.find(internal);
    if (mid) return mid;
  }
  if (!x.loop) {
    const ends = undrawn.filter((e) => !internal(e));
    if (ends.length) return pick(ends, rng);
  }
  return pick(undrawn, rng);
}

/**
 * If the only capturable box A leads into exactly one more box B at the end of
 * a chain, return the double-dealing edge (B's far edge) and the board after
 * both boxes are taken. Otherwise null.
 */
function doubleCrossSetup(b) {
  const threes = [];
  for (let r = 0; r < b.n; r++) for (let c = 0; c < b.n; c++) if (!b.owned[r][c] && sides(b, r, c) === 3) threes.push([r, c]);
  if (threes.length !== 1) return null;
  const [ar, ac] = threes[0];
  const e = boxEdges(ar, ac).find((x) => !isDrawn(b, x));
  const nextBox = adjBoxes(b.n, e).find(([r, c]) => r !== ar || c !== ac);
  if (!nextBox) return null;
  const [br, bc] = nextBox;
  if (b.owned[br][bc] || sides(b, br, bc) !== 2) return null;
  const f = boxEdges(br, bc).find((x) => !isDrawn(b, x) && !(x.o === e.o && x.r === e.r && x.c === e.c));
  const beyond = adjBoxes(b.n, f).find(([r, c]) => r !== br || c !== bc);
  if (beyond && sides(b, beyond[0], beyond[1]) >= 2) return null; // chain continues
  const after = cloneBoard(b);
  drawEdge(after, e);
  drawEdge(after, f);
  return { dealEdge: f, after };
}

function hardTwoPlayerMove(b, edges, rng, deadline, margin) {
  const capturing = edges.filter((e) => completes(b, e));
  if (capturing.length) {
    const setup = doubleCrossSetup(b);
    if (setup) {
      const rest = legalEdges(setup.after);
      const endgame = rest.length > 0 && !rest.some((e) => isSafe(setup.after, e) || completes(setup.after, e));
      if (endgame) {
        const fr = openerValue(summarize(components(setup.after)), new Map(), deadline);
        const take = 2 + fr;
        const decline = -2 - fr;
        if (decline > take && margin + decline > 0) return setup.dealEdge;
      }
    }
    return pick(capturing, rng);
  }

  const safe = edges.filter((e) => isSafe(b, e));
  if (safe.length) return pick(safe, rng);

  // Forced to open: choose the component whose sacrifice is best for us.
  const comps = components(b);
  if (!comps.length) return fewestGiveaway(b, edges, rng, deadline);
  const summary = summarize(comps);
  const memo = new Map();
  let bestVal = -Infinity;
  let best = [];
  for (let i = 0; i < comps.length; i++) {
    const rest = [...summary.slice(0, i), ...summary.slice(i + 1)];
    const val = -capturerValue(summary[i], rest, memo, deadline);
    // Prefer smaller sacrifices on ties.
    if (val > bestVal || (val === bestVal && summary[i].len < summary[best[0]].len)) {
      bestVal = val;
      best = [i];
    } else if (val === bestVal && summary[i].len === summary[best[0]].len) best.push(i);
  }
  return openingEdge(b, comps[pick(best, rng)], rng);
}

/**
 * Plugin hook. Returns an `edge` action, or null if there is nothing to do.
 */
export function botAction(view, botId, difficulty = 'medium', rng = Math.random) {
  if (!view || view.phase !== 'PLAYING' || view.turnPlayerId !== botId) return null;
  const b = makeBoard(view);
  const edges = legalEdges(b);
  if (!edges.length) return null;
  const deadline = Date.now() + TIME_BUDGET_MS;

  if (difficulty === 'easy') return toAction(easyMove(b, edges, rng));
  if (difficulty === 'hard' && (view.playerOrder?.length ?? 2) === 2) {
    const opp = view.playerOrder.find((id) => id !== botId);
    const margin = (view.boxCounts?.[botId] ?? 0) - (view.boxCounts?.[opp] ?? 0);
    try {
      return toAction(hardTwoPlayerMove(b, edges, rng, deadline, margin));
    } catch (err) {
      if (!(err instanceof OutOfTime)) throw err;
      // fall through to medium logic
    }
  }
  // Same deadline as the hard search, so a timed-out hard move still answers
  // within one budget (a fresh budget here let a move take ~2× as long).
  return toAction(mediumMove(b, edges, rng, deadline));
}
