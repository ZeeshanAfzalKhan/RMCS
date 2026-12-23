import { newSeed } from '../shared/random.js';
import {
  ALLOWED_TARGETS,
  DEFAULT_TARGET,
  normalizeTarget,
  getStarterIndex,
  rollFrom,
  appendLog,
} from './engine.js';
export { botAction } from './bot.js';
import { DICE_ROLL_MS, READ_MS, withBotWait } from '../shared/animation.js';

export const meta = {
  id: 'pig',
  name: 'Pig',
  tagline: 'Push your luck: roll for points, bank them before a 1 wipes the turn',
  icon: '🐷',
  minPlayers: 2,
  maxPlayers: 6,
  bots: { supported: true, difficulties: ['easy', 'medium', 'hard'], default: 'medium' },
  options: [
    {
      id: 'target',
      label: 'Target score',
      type: 'select',
      default: DEFAULT_TARGET,
      choices: ALLOWED_TARGETS,
      choiceLabels: { 50: 'First to 50 (quick)', 100: 'First to 100 (classic)' },
    },
  ],
};

/**
 * New round: everyone at 0, the starting seat rotates each round. The die
 * seed lives only in this server-side state (never in `viewFor`).
 */
export function init(players, previousState = null, options = {}) {
  const playerOrder = players.map((p) => p.id);
  const roundNumber = (previousState?.roundNumber ?? 0) + 1;
  const target = normalizeTarget(options?.target ?? previousState?.target);
  const turnIndex = getStarterIndex(roundNumber, playerOrder.length);

  const scores = new Map();
  const totals = {};
  const names = {};
  for (const p of players) {
    scores.set(p.id, previousState?.scores?.get(p.id) ?? 0);
    totals[p.id] = 0;
    names[p.id] = p.name ?? previousState?.names?.[p.id] ?? 'Player';
  }

  return {
    phase: 'PLAYING',
    roundNumber,
    target,
    playerOrder,
    names,
    turnIndex,
    turnPlayerId: playerOrder[turnIndex] ?? null,
    totals,
    turnTotal: 0,
    rolls: [],
    rollCount: 0,
    lastRoll: null,
    lastTurn: null,
    log: [],
    logSeq: 0,
    winnerId: null,
    abortedReason: null,
    scores,
    seed: newSeed(),
  };
}

function withLog(state, entry) {
  const seq = (state.logSeq ?? 0) + 1;
  return { ...state, logSeq: seq, log: appendLog(state.log, { seq, name: state.names?.[entry.playerId] ?? 'Player', ...entry }) };
}

/** Hand the die to the next seat with a fresh turn. */
function passTurn(state, fromIndex = state.turnIndex) {
  const turnIndex = (fromIndex + 1) % state.playerOrder.length;
  return { ...state, turnIndex, turnPlayerId: state.playerOrder[turnIndex], turnTotal: 0, rolls: [] };
}

/**
 * - { type: 'roll' }   roll the die: 2–6 adds to the turn total, 1 busts
 * - { type: 'hold' }   bank the turn total (not allowed with 0)
 */
/** Apply an action, recording how long the client animates it (see shared/animation.js). */
export function handleAction(state, playerId, action) {
  const res = applyAction(state, playerId, action);
  if (!res?.state) return res;
  // A roll: let the die land before the next move.
  return withBotWait(res, action.type === 'roll' ? DICE_ROLL_MS + READ_MS : 0);
}

function applyAction(state, playerId, action) {
  if (!state || !action || typeof action.type !== 'string') {
    return { error: 'Invalid action.' };
  }
  if (action.type !== 'roll' && action.type !== 'hold') return { error: `Unknown action: ${action.type}` };
  if (state.phase !== 'PLAYING') return { error: 'The round is already over.' };
  if (!state.playerOrder.includes(playerId)) return { error: 'You are not seated in this round.' };
  if (playerId !== state.turnPlayerId) return { error: 'Not your turn.' };

  if (action.type === 'roll') {
    const { value, seed } = rollFrom(state.seed);
    const rollCount = (state.rollCount ?? 0) + 1;
    const rolls = [...state.rolls, value];
    if (value === 1) {
      const lost = state.turnTotal;
      let next = {
        ...state,
        seed,
        rollCount,
        lastRoll: { playerId, value, bust: true, n: rollCount },
        lastTurn: { playerId, rolls, outcome: 'bust', amount: lost },
      };
      next = withLog(next, { type: 'bust', playerId, amount: lost, total: state.totals[playerId] });
      return { state: passTurn(next) };
    }
    return {
      state: {
        ...state,
        seed,
        rollCount,
        rolls,
        turnTotal: state.turnTotal + value,
        lastRoll: { playerId, value, bust: false, n: rollCount },
      },
    };
  }

  // hold
  if (state.turnTotal <= 0) return { error: 'Roll at least once before you hold.' };
  const amount = state.turnTotal;
  const total = (state.totals[playerId] ?? 0) + amount;
  const totals = { ...state.totals, [playerId]: total };
  const lastTurn = { playerId, rolls: state.rolls, outcome: 'hold', amount };

  if (total >= state.target) {
    const scores = new Map(state.scores);
    scores.set(playerId, (scores.get(playerId) ?? 0) + 1);
    const next = withLog(
      { ...state, totals, lastTurn, turnTotal: 0, rolls: [], phase: 'RESULT', turnPlayerId: null, winnerId: playerId, scores },
      { type: 'win', playerId, amount, total }
    );
    return { state: next };
  }

  const next = withLog({ ...state, totals, lastTurn }, { type: 'hold', playerId, amount, total });
  return { state: passTurn(next) };
}

export function currentActors(state) {
  if (!state || state.phase !== 'PLAYING' || !state.turnPlayerId) return [];
  return [state.turnPlayerId];
}

/** Everything in Pig is public except the die seed. */
export function viewFor(state, playerId) {
  if (!state) return null;
  return {
    phase: state.phase,
    roundNumber: state.roundNumber,
    target: state.target,
    playerOrder: state.playerOrder,
    turnPlayerId: state.turnPlayerId,
    isMyTurn: state.phase === 'PLAYING' && state.turnPlayerId === playerId,
    totals: state.totals,
    turnTotal: state.turnTotal,
    rolls: state.rolls,
    lastRoll: state.lastRoll,
    lastTurn: state.lastTurn,
    log: state.log,
    winnerId: state.winnerId,
    abortedReason: state.abortedReason,
    scores: Object.fromEntries(state.scores),
  };
}

export function isOver(state) {
  return state?.phase === 'RESULT';
}

/**
 * A leaver drops out of the turn order (their banked points go with them).
 * The round carries on with two or more players; otherwise the match ends and
 * the remaining player wins.
 */
export function onPlayerLeft(state, playerId) {
  const removedIdx = state.playerOrder.indexOf(playerId);
  const playerOrder = state.playerOrder.filter((id) => id !== playerId);
  const totals = { ...state.totals };
  delete totals[playerId];

  if (state.phase === 'RESULT' || removedIdx === -1) {
    return {
      action: 'CONTINUE',
      code: 'PLAYER_LEFT',
      messageSuffix: 'left the room.',
      state: { ...state, playerOrder, totals },
    };
  }

  const logged = withLog(state, { type: 'left', playerId, total: state.totals[playerId] ?? 0 });

  if (playerOrder.length < 2) {
    const scores = new Map(state.scores);
    const winnerId = playerOrder[0] ?? null;
    if (winnerId) scores.set(winnerId, (scores.get(winnerId) ?? 0) + 1);
    return {
      action: 'END_MATCH',
      code: 'NOT_ENOUGH_PLAYERS',
      messageSuffix: 'left the game. Not enough players remaining — match ended.',
      state: {
        ...logged,
        phase: 'RESULT',
        playerOrder,
        totals,
        turnIndex: 0,
        turnPlayerId: null,
        turnTotal: 0,
        rolls: [],
        winnerId,
        abortedReason: 'Fewer than 2 players remaining.',
        scores,
      },
    };
  }

  const wasTheirTurn = removedIdx === state.turnIndex;
  let turnIndex = state.turnIndex;
  if (removedIdx < turnIndex) turnIndex -= 1;
  turnIndex %= playerOrder.length;
  const next = {
    ...logged,
    playerOrder,
    totals,
    turnIndex,
    turnPlayerId: playerOrder[turnIndex],
    // The die passes on with a fresh turn when the roller leaves.
    ...(wasTheirTurn ? { turnTotal: 0, rolls: [] } : {}),
  };

  return {
    action: 'CONTINUE',
    code: 'PLAYER_LEFT',
    messageSuffix: 'left the game. Turn order updated.',
    state: next,
  };
}
