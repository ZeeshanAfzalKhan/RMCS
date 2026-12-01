import {
  ALLOWED_GRID_SIZES,
  DEFAULT_GRID_SIZE,
  normalizeGridSize,
  createBoard,
  applyEdge,
  isBoardComplete,
  advanceTurn,
  getStartingPlayerIndex,
  computeWinners,
} from './engine.js';
export { botAction } from './bot.js';

export const meta = {
  id: 'dotsandboxes',
  name: 'Dots & Boxes',
  tagline: 'Draw edges to claim squares — complete a box to move again',
  icon: '🔲',
  minPlayers: 2,
  maxPlayers: 4,
  bots: { supported: true, difficulties: ['easy', 'medium', 'hard'], default: 'medium' },
  options: [
    {
      id: 'gridSize',
      label: 'Grid size',
      type: 'select',
      default: DEFAULT_GRID_SIZE,
      choices: ALLOWED_GRID_SIZES,
    },
  ],
};

/**
 * Initialize a new Dots & Boxes round.
 * Rotates the starting player each round and preserves cumulative match wins.
 */
export function init(players, previousState = null, options = {}) {
  const playerOrder = players.map((p) => p.id);
  const roundNumber = (previousState?.roundNumber ?? 0) + 1;
  const gridSize = normalizeGridSize(options?.gridSize ?? previousState?.gridSize ?? DEFAULT_GRID_SIZE);
  const turnIndex = getStartingPlayerIndex(roundNumber, playerOrder.length);
  const board = createBoard(gridSize);

  const scores = new Map();
  const boxCounts = {};
  for (const pid of playerOrder) {
    scores.set(pid, previousState?.scores?.get(pid) ?? 0);
    boxCounts[pid] = 0;
  }

  return {
    phase: 'PLAYING',
    status: 'PLAYING',
    roundNumber,
    gridSize,
    horizontal: board.horizontal,
    vertical: board.vertical,
    boxes: board.boxes,
    playerOrder,
    turnIndex,
    boxCounts,
    currentStreak: 0,
    lastMove: null,
    winners: [],
    isTie: false,
    abortedReason: null,
    scores,
  };
}

/**
 * Pure state transition for Dots & Boxes:
 * - { type: 'edge', payload: { orientation: 'h'|'v', row, col } }
 */
export function handleAction(state, playerId, action) {
  if (!state || !action || typeof action.type !== 'string') {
    return { error: 'Invalid action.' };
  }

  if (action.type !== 'edge') {
    return { error: `Unknown action: ${action.type}` };
  }

  if (state.status !== 'PLAYING' || state.phase !== 'PLAYING') {
    return { error: 'Game is already over.' };
  }

  const currentPlayerId = state.playerOrder[state.turnIndex];
  if (playerId !== currentPlayerId) {
    return { error: 'Not your turn.' };
  }

  const { orientation, row, col } = action.payload ?? {};
  const result = applyEdge(
    {
      gridSize: state.gridSize,
      horizontal: state.horizontal,
      vertical: state.vertical,
      boxes: state.boxes,
    },
    playerId,
    orientation,
    row,
    col
  );

  if (result.error) {
    return { error: result.error };
  }

  const { board, completedBoxes } = result;
  const boxCounts = {
    ...state.boxCounts,
    [playerId]: (state.boxCounts[playerId] ?? 0) + completedBoxes.length,
  };

  const currentStreak =
    completedBoxes.length > 0 ? state.currentStreak + completedBoxes.length : 0;

  const lastMove = {
    orientation,
    row,
    col,
    playerId,
    completedBoxes,
  };

  if (isBoardComplete(board.boxes)) {
    const { winners, isTie } = computeWinners(boxCounts, state.playerOrder);
    const scores = new Map(state.scores);
    for (const winnerId of winners) {
      scores.set(winnerId, (scores.get(winnerId) ?? 0) + 1);
    }

    return {
      state: {
        ...state,
        phase: 'RESULT',
        status: 'RESULT',
        horizontal: board.horizontal,
        vertical: board.vertical,
        boxes: board.boxes,
        boxCounts,
        currentStreak,
        lastMove,
        winners,
        isTie,
        scores,
      },
    };
  }

  const nextTurnIndex = advanceTurn(state.playerOrder, state.turnIndex, completedBoxes.length);

  return {
    state: {
      ...state,
      horizontal: board.horizontal,
      vertical: board.vertical,
      boxes: board.boxes,
      turnIndex: nextTurnIndex,
      boxCounts,
      currentStreak,
      lastMove,
    },
  };
}

/**
 * Full-state view (Dots & Boxes has no hidden information).
 */
export function viewFor(state, _playerId) {
  if (!state) return null;
  const isPlaying = state.status === 'PLAYING' && state.phase === 'PLAYING';
  const turnPlayerId = isPlaying ? (state.playerOrder[state.turnIndex] ?? null) : null;

  return {
    phase: state.phase,
    status: state.status,
    roundNumber: state.roundNumber,
    gridSize: state.gridSize,
    horizontal: state.horizontal,
    vertical: state.vertical,
    boxes: state.boxes,
    playerOrder: state.playerOrder,
    turnIndex: state.turnIndex,
    turnPlayerId,
    boxCounts: state.boxCounts,
    currentStreak: state.currentStreak,
    lastMove: state.lastMove,
    winners: state.winners,
    isTie: state.isTie,
    abortedReason: state.abortedReason,
    scores: Object.fromEntries(state.scores),
  };
}

export function isOver(state) {
  return state?.status === 'RESULT' || state?.phase === 'RESULT';
}

/**
 * Handle a player leaving or timing out after the 60s disconnect window.
 * Removes them from turn order (preserving their claimed boxes).
 * Ends the match if fewer than 2 players remain.
 */
export function onPlayerLeft(state, playerId) {
  if (!state) {
    return {
      action: 'END_MATCH',
      code: 'PLAYER_LEFT',
      messageSuffix: 'left the game. Match ended.',
      state,
    };
  }

  const removedIdx = state.playerOrder.indexOf(playerId);
  const remainingOrder = state.playerOrder.filter((id) => id !== playerId);

  if (state.status === 'RESULT' || state.phase === 'RESULT') {
    return {
      action: 'CONTINUE',
      code: 'PLAYER_LEFT',
      messageSuffix: 'left the room.',
      state: {
        ...state,
        playerOrder: remainingOrder,
      },
    };
  }

  if (remainingOrder.length < 2) {
    const { winners, isTie } = computeWinners(state.boxCounts, remainingOrder);
    const scores = new Map(state.scores);
    for (const winnerId of winners) {
      scores.set(winnerId, (scores.get(winnerId) ?? 0) + 1);
    }

    return {
      action: 'END_MATCH',
      code: 'NOT_ENOUGH_PLAYERS',
      messageSuffix: 'left the game. Not enough players remaining — match ended.',
      state: {
        ...state,
        phase: 'RESULT',
        status: 'RESULT',
        playerOrder: remainingOrder,
        turnIndex: 0,
        currentStreak: 0,
        winners,
        isTie,
        abortedReason: 'Fewer than 2 players remaining.',
        scores,
      },
    };
  }

  let nextTurnIndex = state.turnIndex;
  let nextStreak = state.currentStreak;
  if (removedIdx !== -1) {
    if (removedIdx < state.turnIndex) {
      nextTurnIndex = state.turnIndex - 1;
    } else if (removedIdx === state.turnIndex) {
      nextTurnIndex = state.turnIndex % remainingOrder.length;
      nextStreak = 0;
    }
  }

  return {
    action: 'CONTINUE',
    code: 'PLAYER_LEFT',
    messageSuffix: 'left the game. Turn order updated.',
    state: {
      ...state,
      playerOrder: remainingOrder,
      turnIndex: nextTurnIndex,
      currentStreak: nextStreak,
    },
  };
}
