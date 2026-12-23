import {
  BASE,
  HOME,
  MAX_SIXES,
  LOG_LIMIT,
  ALLOWED_TOKENS,
  DEFAULT_TOKENS,
  normalizeTokens,
  seatsFor,
  legalMoves,
  applyMove,
  allHome,
  getStartingPlayerIndex,
} from './engine.js';
import { newSeed, rollDie } from '../shared/random.js';
export { botAction } from './bot.js';
import { DICE_ROLL_MS, READ_MS, withBotWait } from '../shared/animation.js';

export const meta = {
  id: 'ludo',
  name: 'Ludo',
  tagline: 'Roll a six to leave base, race round the cross, send rivals home',
  icon: '🟡',
  minPlayers: 2,
  maxPlayers: 4,
  bots: { supported: true, difficulties: ['easy', 'medium', 'hard'], default: 'medium' },
  options: [
    {
      id: 'tokens',
      label: 'Tokens each',
      type: 'select',
      default: DEFAULT_TOKENS,
      choices: ALLOWED_TOKENS,
      choiceLabels: { 2: '2 (quick)', 4: '4 (classic)' },
    },
  ],
};

/**
 * Phases: ROLL (the current player rolls) → MOVE (they pick a token) → back to
 * ROLL for the same player (bonus roll) or the next one … → RESULT.
 * The dice seed stays in server state and never reaches a view.
 */
export function init(players, previousState = null, options = {}) {
  const playerOrder = players.map((p) => p.id);
  const roundNumber = (previousState?.roundNumber ?? 0) + 1;
  const tokensEach = normalizeTokens(options?.tokens ?? previousState?.tokensEach);
  const starterIndex = getStartingPlayerIndex(roundNumber, playerOrder.length);
  const seats = seatsFor(playerOrder.length);

  const scores = new Map();
  const colors = {};
  const tokens = {};
  playerOrder.forEach((pid, i) => {
    scores.set(pid, previousState?.scores?.get(pid) ?? 0);
    colors[pid] = seats[i];
    tokens[pid] = Array(tokensEach).fill(BASE);
  });

  return {
    phase: 'ROLL',
    roundNumber,
    tokensEach,
    playerOrder,
    colors,
    starterIndex,
    turnIndex: starterIndex,
    turnPlayerId: playerOrder[starterIndex] ?? null,
    seed: newSeed(),
    tokens,
    dice: null,
    rollCount: 0,
    movable: [],
    sixes: 0, // consecutive 6s rolled this turn
    lastEvent: null,
    log: [],
    winners: [],
    abortedReason: null,
    scores,
  };
}

const pushLog = (log, entry) => [...log, entry].slice(-LOG_LIMIT);

/** Hand the dice to the next player in order. */
function passTurn(state) {
  const turnIndex = (state.turnIndex + 1) % state.playerOrder.length;
  return {
    ...state,
    phase: 'ROLL',
    turnIndex,
    turnPlayerId: state.playerOrder[turnIndex],
    movable: [],
    sixes: 0,
  };
}

/**
 * - { type: 'roll' }                     (ROLL; your turn)
 * - { type: 'move', payload: { token } } (MOVE; your turn; token in `movable`)
 */
/** Apply an action, recording how long the client animates it (see shared/animation.js). */
export function handleAction(state, playerId, action) {
  const res = applyAction(state, playerId, action);
  if (!res?.state) return res;
  if (action.type === 'roll') return withBotWait(res, DICE_ROLL_MS + READ_MS);
  // A move: the token walks 150 ms a square; a captured token then slides home.
  const ev = res.state.lastEvent;
  if (ev?.type !== 'move') return withBotWait(res, 0);
  const steps = ev.from < 0 ? 1 : Math.max(1, ev.to - ev.from);
  return withBotWait(res, steps * 150 + (ev.captured?.length ? 570 : 0) + 250);
}

function applyAction(state, playerId, action) {
  if (!state || !action || typeof action.type !== 'string') {
    return { error: 'Invalid action.' };
  }
  if (!state.playerOrder.includes(playerId)) {
    return { error: 'You are not seated in this round.' };
  }

  if (action.type === 'roll') {
    if (state.phase === 'RESULT') return { error: 'The round is over.' };
    if (playerId !== state.turnPlayerId) return { error: 'Not your turn.' };
    if (state.phase !== 'ROLL') return { error: 'Move a token before rolling again.' };

    const { value, seed } = rollDie(state.seed);
    const sixes = value === 6 ? state.sixes + 1 : 0;
    const base = { ...state, seed, dice: value, rollCount: state.rollCount + 1 };

    // Third 6 in a row: no move, the turn passes.
    if (sixes >= MAX_SIXES) {
      const lastEvent = { type: 'forfeit', playerId, roll: value, token: null, from: null, to: null, captured: [], bonus: false };
      return { state: passTurn({ ...base, lastEvent, log: pushLog(state.log, lastEvent) }) };
    }

    const movable = legalMoves(state.tokens[playerId], value);
    if (movable.length === 0) {
      const lastEvent = { type: 'pass', playerId, roll: value, token: null, from: null, to: null, captured: [], bonus: false };
      return { state: passTurn({ ...base, lastEvent, log: pushLog(state.log, lastEvent) }) };
    }

    return { state: { ...base, phase: 'MOVE', movable, sixes } };
  }

  if (action.type === 'move') {
    if (state.phase === 'RESULT') return { error: 'The round is over.' };
    if (playerId !== state.turnPlayerId) return { error: 'Not your turn.' };
    if (state.phase !== 'MOVE') return { error: 'Roll the die first.' };
    const token = action.payload?.token;
    if (!Number.isInteger(token)) return { error: 'Choose a token to move.' };
    if (!state.movable.includes(token)) return { error: 'That token cannot move with this roll.' };

    const result = applyMove(state.tokens, state.colors, playerId, token, state.dice);
    if (!result) return { error: 'That token cannot move with this roll.' };

    const reachedHome = result.to === HOME;
    const won = allHome(result.tokens[playerId]);
    const bonus = !won && (state.dice === 6 || result.captured.length > 0 || reachedHome);
    const lastEvent = {
      type: 'move',
      playerId,
      roll: state.dice,
      token,
      from: result.from,
      to: result.to,
      captured: result.captured,
      bonus,
    };
    const base = { ...state, tokens: result.tokens, movable: [], lastEvent, log: pushLog(state.log, lastEvent) };

    if (won) {
      const scores = new Map(state.scores);
      scores.set(playerId, (scores.get(playerId) ?? 0) + 1);
      return { state: { ...base, phase: 'RESULT', winners: [playerId], scores } };
    }
    if (bonus) return { state: { ...base, phase: 'ROLL' } };
    return { state: passTurn(base) };
  }

  return { error: `Unknown action: ${action.type}` };
}

/** The player whose turn it is (rolling or moving). */
export function currentActors(state) {
  if (!state || (state.phase !== 'ROLL' && state.phase !== 'MOVE')) return [];
  return [state.turnPlayerId].filter(Boolean);
}

/** Everything is public except the dice seed. */
export function viewFor(state, playerId) {
  if (!state) return null;
  const playing = state.phase === 'ROLL' || state.phase === 'MOVE';
  return {
    phase: state.phase,
    roundNumber: state.roundNumber,
    tokensEach: state.tokensEach,
    playerOrder: state.playerOrder,
    colors: state.colors,
    turnPlayerId: playing ? state.turnPlayerId : null,
    tokens: state.tokens,
    dice: state.dice,
    rollCount: state.rollCount,
    movable: state.phase === 'MOVE' ? state.movable : [],
    sixes: state.sixes,
    lastEvent: state.lastEvent,
    log: state.log,
    winners: state.winners,
    abortedReason: state.abortedReason,
    scores: Object.fromEntries(state.scores),
  };
}

export function isOver(state) {
  return state?.phase === 'RESULT';
}

/**
 * A leaver's tokens come off the board. The round carries on with two or more
 * players (a leaver mid-turn hands the dice to the next player); otherwise the
 * match ends and the remaining player wins.
 */
export function onPlayerLeft(state, playerId) {
  const removedIdx = state.playerOrder.indexOf(playerId);
  const playerOrder = state.playerOrder.filter((id) => id !== playerId);
  const tokens = { ...state.tokens };
  const colors = { ...state.colors };
  delete tokens[playerId];
  delete colors[playerId];

  if (state.phase === 'RESULT') {
    return {
      action: 'CONTINUE',
      code: 'PLAYER_LEFT',
      messageSuffix: 'left the room.',
      state: { ...state, playerOrder, tokens, colors },
    };
  }

  if (playerOrder.length < 2) {
    const scores = new Map(state.scores);
    for (const pid of playerOrder) scores.set(pid, (scores.get(pid) ?? 0) + 1);
    return {
      action: 'END_MATCH',
      code: 'NOT_ENOUGH_PLAYERS',
      messageSuffix: 'left the game. Not enough players remaining — match ended.',
      state: {
        ...state,
        phase: 'RESULT',
        playerOrder,
        tokens,
        colors,
        turnIndex: 0,
        turnPlayerId: null,
        movable: [],
        winners: playerOrder,
        abortedReason: 'Fewer than 2 players remaining.',
        scores,
      },
    };
  }

  let { turnIndex, starterIndex, phase, movable, sixes } = state;
  if (removedIdx !== -1) {
    const wasTurn = removedIdx === turnIndex;
    if (removedIdx < turnIndex) turnIndex -= 1;
    turnIndex %= playerOrder.length;
    if (removedIdx < starterIndex) starterIndex -= 1;
    starterIndex %= playerOrder.length;
    if (wasTurn) {
      phase = 'ROLL';
      movable = [];
      sixes = 0;
    }
  }

  return {
    action: 'CONTINUE',
    code: 'PLAYER_LEFT',
    messageSuffix: 'left the game. Turn order updated.',
    state: {
      ...state,
      playerOrder,
      tokens,
      colors,
      turnIndex,
      turnPlayerId: playerOrder[turnIndex],
      starterIndex,
      phase,
      movable,
      sixes,
    },
  };
}
