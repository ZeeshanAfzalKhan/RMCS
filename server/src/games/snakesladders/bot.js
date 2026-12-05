/**
 * Snakes & Ladders bot. There are no decisions in the game, so the single
 * `normal` difficulty simply rolls on its turn. Pure: reads only its view.
 */
export function botAction(view, botId, _difficulty = 'normal', _rng = Math.random) {
  if (!view || view.phase !== 'PLAYING' || view.turnPlayerId !== botId) return null;
  return { type: 'roll' };
}
