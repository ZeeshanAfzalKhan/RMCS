/**
 * Generic bot scheduler. Game-agnostic: it only knows how to find whose turn
 * it is, ask the plugin's `botAction(view, botId, difficulty, rng)` for a move,
 * and hand that move to the same action pipeline humans use.
 *
 * Runtime-only fields on the room (never persisted):
 *   room.botTimer     – pending setTimeout handle, or null
 *   room.botTimerFor  – { state, botId } the pending timer was scheduled for
 *   room.botFailures  – { state, count } consecutive failed bot moves on a state
 *   room.botThinking  – { state, botId } while a worker computes a move
 */

export const BOT_DELAY_MIN_MS = 600;
export const BOT_DELAY_MAX_MS = 1200;
export const MAX_BOT_FAILURES = 3;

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
    room.botThinking = null;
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
 * @param {{
 *   rng?: () => number,
 *   onStuck?: (room, botId) => void,
 *   compute?: (game, view, botId, difficulty) => Promise<object>,
 * }} [opts]
 *   onStuck is called if the bot fails MAX_BOT_FAILURES times in a row on the
 *   same state, so the caller can end the round instead of hanging forever.
 *   compute runs the bot elsewhere (a worker thread) instead of calling
 *   game.botAction on this thread; its result is re-checked against the
 *   room's state before it is applied.
 * @returns {boolean} true if a bot turn is pending after the call
 */
export function scheduleBotTurn(room, game, applyAction, opts = {}) {
  const { rng = Math.random, onStuck, compute } = opts;
  const bot = nextBotActor(room, game);
  if (!bot) {
    cancelBotTurn(room);
    return false;
  }
  const sameTurn = (t) => t?.state === room.gameState && t?.botId === bot.id;
  if ((room.botTimer && sameTurn(room.botTimerFor)) || sameTurn(room.botThinking)) {
    return true; // already waiting or already thinking about this exact turn
  }
  cancelBotTurn(room);

  const scheduledState = room.gameState;
  /** Still the same state, still this bot's turn (not paused, not over)? */
  const stillValid = () => {
    if (room.gameState !== scheduledState) return false;
    const current = nextBotActor(room, game);
    return !!current && current.id === bot.id;
  };

  const finish = (action, error) => {
    let result;
    if (error) {
      result = { ok: false, error: error?.stack || String(error) };
    } else {
      if (!stillValid()) return; // the game moved on while the bot was thinking
      try {
        result = action ? applyAction(room, bot.id, action) : { ok: false, error: 'Bot returned no move.' };
      } catch (err) {
        result = { ok: false, error: err?.stack || String(err) };
      }
    }
    if (result?.ok) {
      room.botFailures = null;
      return;
    }
    if (!stillValid()) return;

    // The state is unchanged, so nothing else will wake the bot: retry (bots
    // are randomised, so a retry may pick a legal move), then give up loudly.
    const count = (room.botFailures?.state === scheduledState ? room.botFailures.count : 0) + 1;
    room.botFailures = { state: scheduledState, count };
    console.error(`[bots] Move failed in room ${room.code} (attempt ${count}): ${result?.error}`);
    if (count < MAX_BOT_FAILURES) {
      scheduleBotTurn(room, game, applyAction, opts);
    } else {
      room.botFailures = null;
      onStuck?.(room, bot.id);
    }
  };

  room.botTimerFor = { state: scheduledState, botId: bot.id };
  room.botTimer = setTimeout(() => {
    room.botTimer = null;
    room.botTimerFor = null;
    if (!stillValid()) return;

    let view;
    try {
      view = typeof game.botViewFor === 'function'
        ? game.botViewFor(room.gameState, bot.id)
        : game.viewFor(room.gameState, bot.id);
    } catch (err) {
      return finish(null, err);
    }

    if (compute) {
      const thinking = { state: scheduledState, botId: bot.id };
      room.botThinking = thinking;
      Promise.resolve()
        .then(() => compute(game, view, bot.id, bot.difficulty))
        .then(
          (action) => {
            if (room.botThinking === thinking) room.botThinking = null;
            finish(action);
          },
          (err) => {
            if (room.botThinking === thinking) room.botThinking = null;
            finish(null, err);
          }
        );
      return;
    }

    let action;
    try {
      action = game.botAction(view, bot.id, bot.difficulty, rng);
    } catch (err) {
      return finish(null, err);
    }
    finish(action);
  }, Math.max(botDelay(rng), animationWait(room.gameState)));
  return true;
}

/**
 * How long the client is still animating the last action (a die tumbling, a
 * token walking), as recorded by the game in `state.botWaitMs`; see
 * games/shared/animation.js. Capped so a bad value can't stall a bot.
 */
export function animationWait(state) {
  const ms = Number(state?.botWaitMs);
  return Number.isFinite(ms) && ms > 0 ? Math.min(ms, 4000) : 0;
}
