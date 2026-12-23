import {
  FINISH,
  START,
  MAX_SIXES,
  LOG_LIMIT,
  LADDERS,
  SNAKES,
  DEFAULT_EXACT_FINISH,
  normalizeExactFinish,
  resolveMove,
  getStartingPlayerIndex,
} from './engine.js';
import { newSeed, rollDie } from '../shared/random.js';
export { botAction } from './bot.js';
import { DICE_ROLL_MS, READ_MS, withBotWait } from '../shared/animation.js';

export const meta = {
  id: 'snakesladders',
  name: 'Snakes & Ladders',
  tagline: 'Roll, climb the brass ladders, dodge the snakes, reach 100 first',
  icon: '🐍',
  minPlayers: 2,
  maxPlayers: 6,
  bots: { supported: true, difficulties: ['normal'], default: 'normal' },
  options: [
    {
      id: 'exactFinish',
      label: 'Finish',
      type: 'select',
      default: DEFAULT_EXACT_FINISH,
      choices: [true, false],
      choiceLabels: { true: 'Exact roll', false: 'Any roll' },
    },
  ],
};

/**
 * One phase of play (PLAYING → RESULT). Pawns start off the board (0) and race
 * to 100. The dice seed stays in server state and never reaches a view.
 */
export function init(players, previousState = null, options = {}) {
  const playerOrder = players.map((p) => p.id);
  const roundNumber = (previousState?.roundNumber ?? 0) + 1;
  const exactFinish = normalizeExactFinish(options?.exactFinish ?? previousState?.exactFinish);
  const starterIndex = getStartingPlayerIndex(roundNumber, playerOrder.length);

  const scores = new Map();
  const positions = {};
  for (const pid of playerOrder) {
    scores.set(pid, previousState?.scores?.get(pid) ?? 0);
    positions[pid] = START;
  }

  return {
    phase: 'PLAYING',
    roundNumber,
    exactFinish,
    playerOrder,
    starterIndex,
    turnIndex: starterIndex,
    seed: newSeed(),
    positions,
    turnStart: START, // where the current roller began this turn (for a triple-six forfeit)
    sixes: 0, // consecutive 6s this turn
    rollCount: 0,
    lastRoll: null,
    log: [],
    winnerId: null,
    abortedReason: null,
    scores,
  };
}

const pushLog = (log, entry) => [...log, entry].slice(-LOG_LIMIT);

/** - { type: 'roll' } (PLAYING; your turn) */
/** Apply an action, recording how long the client animates it (see shared/animation.js). */
export function handleAction(state, playerId, action) {
  const res = applyAction(state, playerId, action);
  if (!res?.state) return res;
  // The die lands, the pawn moves (~0.5 s), then slides along any snake or ladder (~0.65 s).
  const lr = res.state.lastRoll;
  return withBotWait(res, DICE_ROLL_MS + 650 + (lr?.via ? 650 : 0));
}

function applyAction(state, playerId, action) {
  if (!state || !action || typeof action.type !== 'string') {
    return { error: 'Invalid action.' };
  }
  if (!state.playerOrder.includes(playerId)) {
    return { error: 'You are not seated in this round.' };
  }
  if (action.type !== 'roll') return { error: `Unknown action: ${action.type}` };
  if (state.phase !== 'PLAYING') return { error: 'The race is over.' };
  if (playerId !== state.playerOrder[state.turnIndex]) return { error: 'Not your turn.' };

  const { value, seed } = rollDie(state.seed);
  const from = state.positions[playerId];
  const rollCount = state.rollCount + 1;
  const nextIndex = (state.turnIndex + 1) % state.playerOrder.length;
  const nextPlayer = state.playerOrder[nextIndex];

  // Third 6 in a row: the turn is forfeited and the pawn goes back to where it began.
  if (value === 6 && state.sixes + 1 >= MAX_SIXES) {
    const to = state.turnStart;
    const lastRoll = { playerId, value, from, to, via: null, bounced: false, rollAgain: false, forfeited: true };
    const positions = { ...state.positions, [playerId]: to };
    return {
      state: {
        ...state,
        seed,
        positions,
        rollCount,
        lastRoll,
        log: pushLog(state.log, lastRoll),
        turnIndex: nextIndex,
        sixes: 0,
        turnStart: positions[nextPlayer],
      },
    };
  }

  const move = resolveMove(from, value, state.exactFinish);
  const positions = { ...state.positions, [playerId]: move.to };

  if (move.to === FINISH) {
    const lastRoll = { playerId, value, from, to: move.to, via: move.via, bounced: false, rollAgain: false, forfeited: false };
    const scores = new Map(state.scores);
    scores.set(playerId, (scores.get(playerId) ?? 0) + 1);
    return {
      state: {
        ...state,
        phase: 'RESULT',
        seed,
        positions,
        rollCount,
        lastRoll,
        log: pushLog(state.log, lastRoll),
        sixes: 0,
        winnerId: playerId,
        scores,
      },
    };
  }

  const rollAgain = value === 6;
  const lastRoll = { playerId, value, from, to: move.to, via: move.via, bounced: move.bounced, rollAgain, forfeited: false };
  const base = { ...state, seed, positions, rollCount, lastRoll, log: pushLog(state.log, lastRoll) };

  if (rollAgain) return { state: { ...base, sixes: state.sixes + 1 } };
  return { state: { ...base, turnIndex: nextIndex, sixes: 0, turnStart: positions[nextPlayer] } };
}

export function currentActors(state) {
  if (!state || state.phase !== 'PLAYING') return [];
  return [state.playerOrder[state.turnIndex]].filter(Boolean);
}

/** Everything is public except the dice seed. */
export function viewFor(state, playerId) {
  if (!state) return null;
  return {
    phase: state.phase,
    roundNumber: state.roundNumber,
    exactFinish: state.exactFinish,
    playerOrder: state.playerOrder,
    turnPlayerId: state.phase === 'PLAYING' ? state.playerOrder[state.turnIndex] ?? null : null,
    positions: state.positions,
    sixes: state.sixes,
    rollCount: state.rollCount,
    lastRoll: state.lastRoll,
    log: state.log,
    board: { size: 10, finish: FINISH, ladders: LADDERS, snakes: SNAKES },
    winnerId: state.winnerId,
    abortedReason: state.abortedReason,
    scores: Object.fromEntries(state.scores),
  };
}

export function isOver(state) {
  return state?.phase === 'RESULT';
}

/**
 * A leaver's pawn is removed. The race carries on with two or more players;
 * otherwise the match ends and the remaining player wins.
 */
export function onPlayerLeft(state, playerId) {
  const removedIdx = state.playerOrder.indexOf(playerId);
  const playerOrder = state.playerOrder.filter((id) => id !== playerId);
  const positions = { ...state.positions };
  delete positions[playerId];

  if (state.phase === 'RESULT') {
    return {
      action: 'CONTINUE',
      code: 'PLAYER_LEFT',
      messageSuffix: 'left the room.',
      state: { ...state, playerOrder, positions },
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
        positions,
        turnIndex: 0,
        winnerId: playerOrder[0] ?? null,
        abortedReason: 'Fewer than 2 players remaining.',
        scores,
      },
    };
  }

  let { turnIndex, starterIndex, sixes, turnStart } = state;
  if (removedIdx !== -1) {
    const wasTurn = removedIdx === turnIndex;
    if (removedIdx < turnIndex) turnIndex -= 1;
    turnIndex %= playerOrder.length;
    if (removedIdx < starterIndex) starterIndex -= 1;
    starterIndex %= playerOrder.length;
    if (wasTurn) {
      sixes = 0;
      turnStart = positions[playerOrder[turnIndex]];
    }
  }

  return {
    action: 'CONTINUE',
    code: 'PLAYER_LEFT',
    messageSuffix: 'left the game. Turn order updated.',
    state: { ...state, playerOrder, positions, turnIndex, starterIndex, sixes, turnStart },
  };
}
