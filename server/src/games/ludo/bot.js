import {
  BASE,
  HOME,
  HOME_COLUMN_START,
  absoluteSquare,
  isSafeSquare,
  targetProgress,
  applyMove,
  threatCount,
} from './engine.js';

/**
 * Ludo bot. Pure: decides only from the public view (every token is public;
 * the dice seed never is). In the ROLL phase every difficulty rolls; in the
 * MOVE phase it picks one of `view.movable`.
 *
 *   easy    – a random movable token
 *   medium  – fixed priorities: capture → reach home → leave base → move to
 *             safety → advance the furthest token
 *   hard    – scores every move by progress, captures (weighted by how far the
 *             victim had come), safety, and the risk at the landing square:
 *             how many opponent tokens sit 1–6 squares behind it. Tokens that
 *             are under threat now get a bonus for running to safety.
 */

function pickBest(options, scoreOf, rng) {
  let best = -Infinity;
  let bestOptions = [];
  for (const o of options) {
    const s = scoreOf(o);
    if (s > best + 1e-9) {
      best = s;
      bestOptions = [o];
    } else if (Math.abs(s - best) <= 1e-9) bestOptions.push(o);
  }
  return bestOptions[Math.floor(rng() * bestOptions.length)];
}

/** Everything a strategy needs to know about one candidate move. */
function describeMove(view, botId, token) {
  const seat = view.colors[botId];
  const from = view.tokens[botId][token];
  const to = targetProgress(from, view.dice);
  const result = applyMove(view.tokens, view.colors, botId, token, view.dice);
  const fromAbs = absoluteSquare(seat, from);
  const toAbs = absoluteSquare(seat, to);
  return {
    token,
    from,
    to,
    captured: result ? result.captured : [],
    after: result ? result.tokens : view.tokens,
    fromAbs,
    toAbs,
    safeAfter: to >= HOME_COLUMN_START || (toAbs !== null && isSafeSquare(toAbs)),
  };
}

function mediumScore(m) {
  if (m.captured.length > 0) return 5000 + m.to;
  if (m.to === HOME) return 4000;
  if (m.from === BASE) return 3000;
  if (m.safeAfter) return 2000 + m.to;
  return 1000 + m.from; // advance the furthest token
}

/** Chance that at least one of `n` threatening tokens hits next turn (rough). */
const hitChance = (n) => 1 - Math.pow(5 / 6, n);

function hardScore(view, botId, m) {
  let score = 0;
  // Progress: each square forward is worth a little; leaving base is a big step.
  score += m.from === BASE ? 14 : m.to - m.from;
  if (m.to === HOME) score += 30;
  else if (m.to >= HOME_COLUMN_START && m.from < HOME_COLUMN_START) score += 18;

  // Captures: worth more the further the victim had travelled.
  for (const c of m.captured) score += 35 + c.from * 0.8;

  // Risk at the landing square, after the move (captured tokens are gone).
  const value = 12 + Math.max(0, m.to) * 0.9; // what this token stands to lose
  const riskAfter = m.to >= HOME_COLUMN_START ? 0 : hitChance(threatCount(m.toAbs, m.after, view.colors, botId));
  score -= riskAfter * value * 1.4;

  // Escaping a threat: a token under fire now gains by moving away.
  if (m.from !== BASE && m.from < HOME_COLUMN_START) {
    const riskNow = hitChance(threatCount(m.fromAbs, view.tokens, view.colors, botId));
    score += riskNow * (12 + m.from * 0.9) * 1.2;
  }

  if (m.safeAfter && m.to < HOME) score += 4;

  // Leaving a safe square we already sat on costs a little.
  if (m.fromAbs !== null && isSafeSquare(m.fromAbs) && !m.safeAfter) score -= 2;
  return score;
}

export function botAction(view, botId, difficulty = 'medium', rng = Math.random) {
  if (!view || view.turnPlayerId !== botId) return null;
  if (view.phase === 'ROLL') return { type: 'roll' };
  if (view.phase !== 'MOVE') return null;

  const movable = (view.movable ?? []).filter((t) => targetProgress(view.tokens?.[botId]?.[t], view.dice) !== null);
  if (movable.length === 0) return null;

  let token;
  if (difficulty === 'easy') {
    token = movable[Math.floor(rng() * movable.length)];
  } else {
    const moves = movable.map((t) => describeMove(view, botId, t));
    const best =
      difficulty === 'hard'
        ? pickBest(moves, (m) => hardScore(view, botId, m), rng)
        : pickBest(moves, mediumScore, rng);
    token = best.token;
  }
  return { type: 'move', payload: { token } };
}
