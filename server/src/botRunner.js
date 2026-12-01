/**
 * Generic bot scheduler. Game-agnostic: it only knows how to find whose turn
 * it is, ask the plugin's `botAction(view, botId, difficulty, rng)` for a move,
 * and hand that move to the same action pipeline humans use.
 *
 * Runtime-only fields on the room (never persisted):
 *   room.botTimer     – pending setTimeout handle, or null
 *   room.botTimerFor  – { state, botId } the pending timer was scheduled for
 */

export const BOT_DELAY_MIN_MS = 600;
export const BOT_DELAY_MAX_MS = 1200;

/** Human-like delay in [600, 1200] ms. */
export function botDelay(rng = Math.random) {
  return BOT_DELAY_MIN_MS + Math.floor(rng() * (BOT_DELAY_MAX_MS - BOT_DELAY_MIN_MS + 1));
}

/**
 * Player ids that may act right now. Plugins may export `currentActors(state)`;
 * otherwise we fall back to the common `turnPlayerId` / `playerOrder[turnIndex]`.
 */
export function currentActorIds(game, state) {
  if (!state || !game) return [];
  if (typeof game.currentActors === 'function') return game.currentActors(state) ?? [];
  if (typeof game.isOver === 'function' && game.isOver(state)) return [];
  if (state.turnPlayerId) return [state.turnPlayerId];
  if (Array.isArray(state.playerOrder) && Number.isInteger(state.turnIndex)) {
    const id = state.playerOrder[state.turnIndex];
    return id ? [id] : [];
  }
  return [];
}

/** The bot that should act now, or null. */
export function nextBotActor(room, game) {
  if (!room || !game || typeof game.botAction !== 'function') return null;
  if (room.phase !== 'PLAYING' || room.paused || !room.gameState) return null;
  for (const id of currentActorIds(game, room.gameState)) {
    const p = room.players.get(id);
    if (p?.isBot) return p;
  }
  return null;
}

export function cancelBotTurn(room) {
  if (room?.botTimer) clearTimeout(room.botTimer);
  if (room) {
    room.botTimer = null;
    room.botTimerFor = null;
  }
}

/**
 * Call after every state change (or pause/unpause). Schedules at most one bot
 * move per room. If a timer is already pending for the same state and bot it is
 * kept (no reset, no duplicate); otherwise any stale timer is cancelled.
 *
 * @param {object} room
 * @param {object} game plugin
 * @param {(room, botId, action) => {ok:boolean, error?:string}} applyAction
 * @param {{ rng?: () => number }} [opts]
 * @returns {boolean} true if a bot turn is pending after the call
 */
export function scheduleBotTurn(room, game, applyAction, { rng = Math.random } = {}) {
  const bot = nextBotActor(room, game);
  if (!bot) {
    cancelBotTurn(room);
    return false;
  }
  if (room.botTimer && room.botTimerFor?.state === room.gameState && room.botTimerFor?.botId === bot.id) {
    return true;
  }
  cancelBotTurn(room);

  const scheduledState = room.gameState;
  room.botTimerFor = { state: scheduledState, botId: bot.id };
  room.botTimer = setTimeout(() => {
    room.botTimer = null;
    room.botTimerFor = null;
    // Re-validate: state must be unchanged and it must still be this bot's turn.
    if (room.gameState !== scheduledState) return;
    const current = nextBotActor(room, game);
    if (!current || current.id !== bot.id) return;

    let action;
    try {
      action = game.botAction(game.viewFor(room.gameState, bot.id), bot.id, bot.difficulty, rng);
    } catch (err) {
      console.error(`[bots] botAction threw in room ${room.code}:`, err);
      return;
    }
    const result = applyAction(room, bot.id, action);
    if (!result?.ok) {
      console.error(`[bots] Move rejected in room ${room.code}: ${result?.error}`);
    }
  }, botDelay(rng));
  return true;
}
