/**
 * Template for a Game Parlour server plugin.
 *
 * To add a new game:
 * 1. Copy this folder to `server/src/games/<your-game-id>/`
 * 2. Implement `meta`, `init`, `handleAction`, and `viewFor`
 * 3. Register it in `server/src/games/index.js` (1 import + 1 entry in GAMES)
 */

export const meta = {
  id: 'my-game', // Unique URL-safe slug (e.g. 'dots-and-boxes')
  name: 'My Game',
  tagline: 'Short one-line description shown on the Hub card',
  icon: '🎮',
  minPlayers: 2,
  maxPlayers: 4,
  // Optional computer opponents. Set together with `botAction` below (the
  // registry rejects one without the other). Omit both to hide bots in the lobby.
  // bots: { supported: true, difficulties: ['easy', 'medium', 'hard'], default: 'medium' },
};

/**
 * Create a new round/match state.
 * @param {Array<{ id: string, name: string }>} players
 * @param {object|null} previousState - Provided on `round:next` so scores/round counters can carry over
 * @returns {object} Server-only state (may contain hidden information)
 */
export function init(players, previousState = null) {
  const scores = new Map();
  for (const p of players) {
    scores.set(p.id, previousState?.scores?.get(p.id) ?? 0);
  }

  return {
    phase: 'PLAYING', // 'PLAYING' | 'RESULT'
    roundNumber: (previousState?.roundNumber ?? 0) + 1,
    scores,
    // Add your game-specific state here
  };
}

/**
 * Pure state transition for `game:action` events.
 * Must NOT mutate `state` in place and must perform NO I/O.
 *
 * @param {object} state
 * @param {string} playerId
 * @param {{ type: string, payload?: any }} action
 * @returns {{ state: object } | { error: string }}
 */
export function handleAction(state, playerId, action) {
  if (!action || typeof action.type !== 'string') {
    return { error: 'Invalid action.' };
  }

  if (action.type === 'example:move') {
    // Validate turn, bounds, and phase, then return { state: nextState }
    return { state: { ...state } };
  }

  return { error: `Unknown action: ${action.type}` };
}

/**
 * Security boundary: return ONLY what `playerId` is allowed to see.
 * Never return raw secrets (e.g. hidden cards/roles) from `state`.
 *
 * @param {object} state
 * @param {string} playerId
 * @returns {object}
 */
export function viewFor(state, _playerId) {
  return {
    phase: state.phase,
    roundNumber: state.roundNumber,
    scores: Object.fromEntries(state.scores),
  };
}

/**
 * Optional: return true when `round:next` is allowed.
 */
export function isOver(state) {
  return state?.phase === 'RESULT';
}

/**
 * Optional: decide what happens when a player leaves or times out mid-game.
 * Return `{ action: 'RETURN_TO_LOBBY', ... }` or `{ action: 'END_MATCH', state, ... }`.
 */
export function onPlayerLeft(_state, _playerId) {
  return {
    action: 'RETURN_TO_LOBBY',
    code: 'PLAYER_LEFT',
    messageSuffix: 'left the game. Round cancelled. Returning to lobby.',
  };
}

/**
 * Optional: choose a move for a bot seat. Runs only on the server, after a
 * 600–1200ms delay, whenever the current actor is a bot. The returned action
 * goes through `handleAction` exactly like a human's, so it must be legal.
 * Bots see only `viewFor(state, botId)`; use `rng()` (not Math.random) so
 * tests can pass a seeded generator.
 *
 * @param {object} view - viewFor(state, botId)
 * @param {string} botId
 * @param {string} difficulty - one of meta.bots.difficulties
 * @param {() => number} rng - returns [0, 1)
 * @returns {{ type: string, payload?: object } | null}
 */
// export function botAction(view, botId, difficulty, rng) {
//   return { type: 'move', payload: {} };
// }
