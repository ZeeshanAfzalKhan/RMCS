import { FACES, minFace, legalBids, countFace } from './engine.js';

/**
 * Liar's Dice bot. Pure: decides only from its own view (its dice, die counts
 * and the public bidding); it never sees other players' dice.
 *
 *   easy    – calls once the bid claims more than half of all dice, otherwise
 *             raises by one with a random face
 *   medium  – expected-count reasoning: own matches plus the average share of
 *             the unseen dice; calls a bid that is well above that, otherwise
 *             makes the raise with the most slack
 *   hard    – exact binomial chance that a bid holds; calls below ~45%,
 *             otherwise bids the likeliest raise and bluffs now and then
 */

const pick = (items, rng) => items[Math.floor(rng() * items.length)];

/** P(X >= k) for X ~ Binomial(n, p). */
export function binomialAtLeast(n, p, k) {
  if (k <= 0) return 1;
  if (k > n) return 0;
  let term = (1 - p) ** n; // P(X = 0)
  let below = 0;
  for (let i = 0; i < k; i++) {
    below += term;
    term = (term * (n - i) * p) / ((i + 1) * (1 - p));
  }
  return Math.max(0, Math.min(1, 1 - below));
}

function context(view) {
  const mine = view.myDice ?? [];
  const wild = !!view.onesWild;
  const unseen = Math.max(0, (view.totalDice ?? 0) - mine.length);
  const pFace = (face) => (wild && face !== 1 ? 2 / FACES : 1 / FACES);
  const myCount = (face) => countFace(mine, face, wild);
  const expected = (face) => myCount(face) + unseen * pFace(face);
  const chance = (bid) => binomialAtLeast(unseen, pFace(bid.face), bid.quantity - myCount(bid.face));
  return { mine, wild, unseen, myCount, expected, chance };
}

const call = { type: 'call' };
const bidAction = (b) => ({ type: 'bid', payload: { quantity: b.quantity, face: b.face } });

function easy(view, rng) {
  const { totalDice: total, currentBid: cur, onesWild } = view;
  const faces = [];
  for (let f = minFace(onesWild); f <= FACES; f++) faces.push(f);
  if (cur) {
    if (cur.quantity > total / 2 || cur.quantity + 1 > total) return call;
    return bidAction({ quantity: cur.quantity + 1, face: pick(faces, rng) });
  }
  const quantity = 1 + Math.floor(rng() * Math.max(1, Math.floor(total / 4)));
  return bidAction({ quantity, face: pick(faces, rng) });
}

/** Among `bids`, the ones scoring highest by `score`, lowest quantity first; random tie-break. */
function bestBy(bids, score, rng) {
  let best = -Infinity;
  let top = [];
  for (const b of bids) {
    const s = score(b);
    if (s > best + 1e-9) {
      best = s;
      top = [b];
    } else if (Math.abs(s - best) <= 1e-9) top.push(b);
  }
  const minQ = Math.min(...top.map((b) => b.quantity));
  return { bid: pick(top.filter((b) => b.quantity === minQ), rng), score: best };
}

function medium(view, rng) {
  const { currentBid: cur } = view;
  const ctx = context(view);
  const options = legalBids(cur, view.totalDice, ctx.wild);
  if (cur && cur.quantity > ctx.expected(cur.face) + 1) return call;
  if (!options.length) return cur ? call : null;
  // Slack = expected count minus claimed quantity; prefer small, safe steps.
  const { bid, score } = bestBy(options, (b) => Math.min(ctx.expected(b.face) - b.quantity, 0.5) - b.quantity * 0.01, rng);
  if (cur && score < -1) return call;
  return bidAction(bid);
}

function hard(view, rng) {
  const { currentBid: cur } = view;
  const ctx = context(view);
  const options = legalBids(cur, view.totalDice, ctx.wild);
  const pCur = cur ? ctx.chance(cur) : 1;
  if (cur && (pCur < 0.45 || !options.length)) return call;
  if (!options.length) return null;

  // Most likely raise, preferring the smallest step among near-equal chances.
  const scored = options.map((b) => ({ b, p: ctx.chance(b) }));
  const bestP = Math.max(...scored.map((s) => s.p));
  if (cur && bestP < 0.35 && 1 - pCur > bestP) return call;

  // Occasional bluff: a plausible raise on a face it is not strong in.
  if (rng() < 0.12) {
    const bluffs = scored.filter((s) => s.p >= 0.3 && s.p < bestP - 0.05);
    if (bluffs.length) {
      const minQ = Math.min(...bluffs.map((s) => s.b.quantity));
      return bidAction(pick(bluffs.filter((s) => s.b.quantity === minQ), rng).b);
    }
  }

  if (!cur) {
    // Open as high as stays comfortably likely (≥ 65%).
    const safe = scored.filter((s) => s.p >= 0.65);
    const pool = safe.length ? safe : scored.filter((s) => s.p === bestP);
    const maxQ = Math.max(...pool.map((s) => s.b.quantity));
    return bidAction(pick(pool.filter((s) => s.b.quantity === maxQ), rng).b);
  }
  const near = scored.filter((s) => s.p >= bestP - 0.04);
  const minQ = Math.min(...near.map((s) => s.b.quantity));
  return bidAction(pick(near.filter((s) => s.b.quantity === minQ), rng).b);
}

/** Plugin hook: bids or calls on the bot's turn, otherwise null. */
export function botAction(view, botId, difficulty = 'medium', rng = Math.random) {
  if (!view || view.phase !== 'PLAYING' || view.turnPlayerId !== botId) return null;
  if (!view.myDice?.length) return null;
  if (difficulty === 'easy') return easy(view, rng);
  if (difficulty === 'hard') return hard(view, rng);
  return medium(view, rng);
}
