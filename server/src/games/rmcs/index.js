import { assignRoles, computeScores, applyDeltas } from './engine.js';

export const meta = {
  id: 'rmcs',
  name: 'Raja · Mantri · Chor · Sipahi',
  tagline: 'The classic Indian chit game of deduction & bluffing',
  icon: '👑',
  minPlayers: 4,
  maxPlayers: 4,
};

export const rematchPolicy = {
  type: 'host',
  label: 'Next Round',
};

/**
 * Initialize a new RMCS round state.
 * Preserves cumulative scores from previousState if provided.
 */
export function init(players, previousState = null) {
  const playerIds = players.map((p) => p.id);
  const roleMap = assignRoles(playerIds);

  const scores = new Map();
  for (const pid of playerIds) {
    scores.set(pid, previousState?.scores?.get(pid) ?? 0);
  }

  return {
    phase: 'VIEWING',
    roleMap,
    scores,
    hasViewed: new Set(),
    guessedThisRound: false,
    rajaId: null,
    sipahiId: null,
    roundResult: null,
  };
}

/**
 * Pure state transition for RMCS actions:
 * - { type: 'chit:viewed' }
 * - { type: 'sipahi:guess', payload: { targetId } }
 */
export function handleAction(state, playerId, action) {
  if (!state || !action || typeof action.type !== 'string') {
    return { error: 'Invalid action.' };
  }

  if (action.type === 'chit:viewed') {
    if (state.phase !== 'VIEWING') {
      return { error: 'Not in viewing phase.' };
    }
    if (!state.roleMap.has(playerId)) {
      return { error: 'Player not in this round.' };
    }

    const hasViewed = new Set(state.hasViewed);
    hasViewed.add(playerId);

    let phase = state.phase;
    let rajaId = state.rajaId;
    let sipahiId = state.sipahiId;

    if (hasViewed.size === state.roleMap.size) {
      for (const [pid, role] of state.roleMap) {
        if (role === 'Raja') rajaId = pid;
        if (role === 'Sipahi') sipahiId = pid;
      }
      phase = 'GUESSING';
    }

    return {
      state: {
        ...state,
        hasViewed,
        phase,
        rajaId,
        sipahiId,
      },
    };
  }

  if (action.type === 'sipahi:guess') {
    if (state.phase !== 'GUESSING') {
      return { error: 'Not in guessing phase.' };
    }
    if (playerId !== state.sipahiId) {
      return { error: 'Only Sipahi can guess.' };
    }
    if (state.guessedThisRound) {
      return { error: 'Already guessed this round.' };
    }

    const targetId = action.payload?.targetId;
    if (typeof targetId !== 'string' || !state.roleMap.has(targetId)) {
      return { error: 'Invalid target.' };
    }

    const targetRole = state.roleMap.get(targetId);
    if (targetRole !== 'Mantri' && targetRole !== 'Chor') {
      return { error: 'Target must be a hidden player (Mantri or Chor).' };
    }

    const { deltas, outcome, correct } = computeScores(state.roleMap, targetId);
    const scores = applyDeltas(state.scores, deltas);

    const rolesPublic = Object.fromEntries(state.roleMap);
    const scoresSnapshot = Object.fromEntries(scores);
    const deltasSnapshot = Object.fromEntries(deltas);

    return {
      state: {
        ...state,
        scores,
        guessedThisRound: true,
        phase: 'RESULT',
        roundResult: {
          roles: rolesPublic,
          outcome,
          scores: scoresSnapshot,
          deltas: deltasSnapshot,
          correct,
        },
      },
    };
  }

  return { error: `Unknown action: ${action.type}` };
}

/**
 * Security boundary: return only what `playerId` is allowed to see.
 * Secret `roleMap` is never leaked before RESULT.
 */
export function viewFor(state, playerId) {
  if (!state) return null;

  const isRevealed = state.phase === 'GUESSING' || state.phase === 'RESULT';
  return {
    phase: state.phase,
    myRole: state.roleMap.get(playerId) ?? null,
    hasViewedCount: state.hasViewed.size,
    hasViewedMe: state.hasViewed.has(playerId),
    rajaId: isRevealed ? state.rajaId : null,
    sipahiId: isRevealed ? state.sipahiId : null,
    scores: Object.fromEntries(state.scores),
    roundResult: state.phase === 'RESULT' ? state.roundResult : null,
  };
}

export function isOver(state) {
  return state?.phase === 'RESULT';
}

export function onPlayerLeft(_state, _playerId) {
  return {
    action: 'RETURN_TO_LOBBY',
    code: 'PLAYER_LEFT',
    messageSuffix: 'left the game. Round cancelled. Returning to lobby.',
  };
}
