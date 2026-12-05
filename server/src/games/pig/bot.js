/**
 * Pig bot. Pure: works only from the public view. It only chooses between
 * rolling and holding; the die itself comes from the server's seed.
 *
 *   easy    holds once the turn total reaches a random 8–15
 *   medium  holds at 20, or as soon as the turn total reaches the target
 *   hard    holds at about 21 shifted by the score gap (rolls longer when
 *           behind, banks sooner when ahead), and when an opponent is close
 *           to winning keeps rolling until it can win this turn
 */

/** Hold-at threshold for hard, before the end-game rule. */
export function hardThreshold(mine, leader, target) {
  const base = target >= 100 ? 21 : 15;
  const scale = target >= 100 ? 8 : 6;
  const t = base + Math.round((leader - mine) / scale);
  return Math.max(10, Math.min(35, t));
}

function shouldHold(view, botId, difficulty, rng) {
  const target = view.target;
  const turnTotal = view.turnTotal ?? 0;
  const mine = view.totals?.[botId] ?? 0;
  const need = target - mine;

  if (turnTotal <= 0) return false; // holding with 0 is not allowed
  if (turnTotal >= need) return true; // banking wins the round

  if (difficulty === 'easy') {
    const holdAt = 8 + Math.floor(rng() * 8); // 8–15
    return turnTotal >= holdAt;
  }

  if (difficulty === 'hard') {
    const leader = Math.max(0, ...view.playerOrder.filter((id) => id !== botId).map((id) => view.totals?.[id] ?? 0));
    // An opponent could win on their next turn: bank only when it wins.
    if (leader >= target - Math.round(target * 0.29) && leader > mine) return false;
    return turnTotal >= hardThreshold(mine, leader, target);
  }

  return turnTotal >= 20;
}

/** Plugin hook: `roll` or `hold` on the bot's turn, otherwise null. */
export function botAction(view, botId, difficulty = 'medium', rng = Math.random) {
  if (!view || view.phase !== 'PLAYING' || view.turnPlayerId !== botId) return null;
  if (!view.playerOrder?.includes(botId)) return null;
  return { type: shouldHold(view, botId, difficulty, rng) ? 'hold' : 'roll' };
}
