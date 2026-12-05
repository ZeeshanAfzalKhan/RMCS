/**
 * Memory Match bot. Pure: works only from the public view: the face-up cards
 * and `seen`, the log of unmatched faces shown so far (oldest first). Bots
 * differ only in how much of that log they remember:
 *
 *   easy    – the last 2 reveals
 *   medium  – the last 10 reveals
 *   hard    – every reveal
 *
 * All of them take a pair they remember; on the second card they turn the
 * first card's twin if they remember it, otherwise an unknown card (never one
 * they know does not match), preferring cards nobody has turned yet.
 */
export const MEMORY = { easy: 2, medium: 10, hard: Infinity };

const pick = (items, rng) => items[Math.floor(rng() * items.length)];

function chooseCard(view, difficulty, rng) {
  const limit = MEMORY[difficulty] ?? MEMORY.medium;
  const log = view.seen ?? [];
  const memory = new Map(); // index → face, for still-unmatched cards it remembers
  for (const { index, face } of limit === Infinity ? log : log.slice(-limit)) {
    if (view.matched?.[index] === undefined) memory.set(index, face);
  }

  const flipped = view.flipped ?? [];
  const open = [];
  for (let i = 0; i < view.faces.length; i++) {
    if (view.matched?.[i] === undefined && !flipped.includes(i)) open.push(i);
  }
  if (open.length === 0) return null;
  const unknown = open.filter((i) => !memory.has(i));
  // Among unknown cards, ones never turned at all come first.
  const shown = new Set(log.map((e) => e.index));
  const neverSeen = unknown.filter((i) => !shown.has(i));
  const explore = () => pick(neverSeen.length ? neverSeen : unknown.length ? unknown : open, rng);

  if (flipped.length === 0) {
    // A remembered pair: take it.
    const byFace = new Map();
    for (const i of open) {
      if (!memory.has(i)) continue;
      const f = memory.get(i);
      if (byFace.has(f)) return byFace.get(f);
      byFace.set(f, i);
    }
    return explore();
  }

  // Second card: the first card's face is showing.
  const first = flipped[0];
  const face = view.faces[first];
  const twin = open.find((i) => memory.get(i) === face);
  if (twin !== undefined) return twin;
  return explore();
}

/** Plugin hook: turns a card on the bot's turn, otherwise null. */
export function botAction(view, botId, difficulty = 'medium', rng = Math.random) {
  if (!view || view.phase !== 'PLAYING' || view.turnPlayerId !== botId || !Array.isArray(view.faces)) return null;
  const index = chooseCard(view, difficulty, rng);
  return index == null ? null : { type: 'flip', payload: { index } };
}
