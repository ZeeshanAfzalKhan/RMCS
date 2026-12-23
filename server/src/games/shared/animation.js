/*
 * How long the client animates an action, so bots don't act over it.
 * A game's handleAction can record `botWaitMs` on the new state (server-only:
 * views never include it); botRunner waits at least that long before the
 * next bot move.
 */

/** client/src/components/Die.jsx DIE_ROLL_MS: how long a die tumbles. */
export const DICE_ROLL_MS = 900;
/** A beat to take in the result before the next move. */
export const READ_MS = 400;

/** `res` with `state.botWaitMs` set to `ms` (errors pass through unchanged). */
export function withBotWait(res, ms) {
  if (!res?.state) return res;
  return { ...res, state: { ...res.state, botWaitMs: Math.max(0, Math.round(ms) || 0) } };
}
