export const STARTING_DICE = 5;
export const FACES = 6;
export const DEFAULT_ONES_WILD = true;

export function normalizeOnesWild(value) {
  return typeof value === 'boolean' ? value : DEFAULT_ONES_WILD;
}

/** Lowest face a bid may name: ones are wild (not biddable) when `onesWild`. */
export const minFace = (onesWild) => (onesWild ? 2 : 1);

/** Is `{ quantity, face }` a well-formed bid for this many dice in play? */
export function isValidBidShape(bid, totalDice, onesWild) {
  if (!bid) return false;
  const { quantity, face } = bid;
  return (
    Number.isInteger(quantity) &&
    Number.isInteger(face) &&
    quantity >= 1 &&
    quantity <= totalDice &&
    face >= minFace(onesWild) &&
    face <= FACES
  );
}

/** A raise is more dice (any face) or the same number of a higher face. */
export function isRaise(bid, current) {
  if (!current) return true;
  if (bid.quantity > current.quantity) return true;
  return bid.quantity === current.quantity && bid.face > current.face;
}

export function isLegalBid(bid, current, totalDice, onesWild) {
  return isValidBidShape(bid, totalDice, onesWild) && isRaise(bid, current);
}

/** Every legal raise over `current`, lowest first. */
export function legalBids(current, totalDice, onesWild) {
  const out = [];
  for (let quantity = 1; quantity <= totalDice; quantity++) {
    for (let face = minFace(onesWild); face <= FACES; face++) {
      const bid = { quantity, face };
      if (isRaise(bid, current)) out.push(bid);
    }
  }
  return out;
}

/** Does a single die count towards `face`? Ones count as anything when wild. */
export const dieMatches = (value, face, onesWild) => value === face || (onesWild && value === 1 && face !== 1);

/** How many of `dice` (one array or a { pid: number[] } map) show `face`. */
export function countFace(dice, face, onesWild) {
  const all = Array.isArray(dice) ? dice : Object.values(dice).flat();
  return all.reduce((n, v) => n + (dieMatches(v, face, onesWild) ? 1 : 0), 0);
}

/** Starting bidder for a 1-based round number: rotates each round. */
export function getStartingPlayerIndex(roundNumber, playerCount) {
  if (playerCount <= 0) return 0;
  return (Math.max(1, roundNumber) - 1) % playerCount;
}
