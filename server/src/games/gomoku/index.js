import {
  ALLOWED_GRID_SIZES,
  DEFAULT_GRID_SIZE,
  normalizeGridSize,
  createBoard,
  isBoardFull,
  findLineThrough,
} from './engine.js';
export { botAction } from './bot.js';

export const meta = {
  id: 'gomoku',
  name: 'Gomoku',
  tagline: 'Go-board strategy: place stones anywhere on a wide grid and build five in a line',
  icon: '⚫',
  minPlayers: 2,
  maxPlayers: 2,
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
 * Initialize a new round. Black moves first, and black alternates between
 * the two players each round; cumulative match wins carry over.
 */
export function init(players, previousState = null, options = {}) {
  const playerOrder = players.map((p) => p.id);
  const roundNumber = (previousState?.roundNumber ?? 0) + 1;
  const size = normalizeGridSize(options?.gridSize ?? previousState?.size ?? DEFAULT_GRID_SIZE);
  const blackIdx = (roundNumber - 1) % playerOrder.length;
  const blackId = playerOrder[blackIdx];
  const whiteId = playerOrder[(blackIdx + 1) % playerOrder.length];

  const scores = new Map();
  for (const pid of playerOrder) scores.set(pid, previousState?.scores?.get(pid) ?? 0);

  return {
    phase: 'PLAYING',
    roundNumber,
    playerOrder,
    size,
    board: createBoard(size),
    stones: { [blackId]: 'black', [whiteId]: 'white' },
    turnPlayerId: blackId,
    moveCount: 0,
    lastMove: null,
    winnerId: null,
    winLine: null,
    isDraw: false,
    abortedReason: null,
    scores,
  };
}

/**
 * Pure state transition:
 * - { type: 'place', payload: { index } }
 */
export function handleAction(state, playerId, action) {
  if (!state || !action || typeof action.type !== 'string') {
    return { error: 'Invalid action.' };
  }
  if (action.type !== 'place') {
    return { error: `Unknown action: ${action.type}` };
  }
  if (state.phase !== 'PLAYING') {
    return { error: 'Game is already over.' };
  }
  if (playerId !== state.turnPlayerId) {
    return { error: 'Not your turn.' };
  }

  const index = action.payload?.index;
  if (!Number.isInteger(index) || index < 0 || index >= state.size * state.size) {
    return { error: 'Pick an intersection on the board.' };
  }
  if (state.board[index] !== null) {
    return { error: 'That point already has a stone.' };
  }

  const board = [...state.board];
  board[index] = playerId;
  const lastMove = { index, playerId };
  const moveCount = state.moveCount + 1;

  const line = findLineThrough(board, state.size, index);
  if (line) {
    const scores = new Map(state.scores);
    scores.set(playerId, (scores.get(playerId) ?? 0) + 1);
    return {
      state: {
        ...state,
        board,
        lastMove,
        moveCount,
        phase: 'RESULT',
        turnPlayerId: null,
        winnerId: playerId,
        winLine: line,
        isDraw: false,
        scores,
      },
    };
  }

  if (isBoardFull(board)) {
    return {
      state: {
        ...state,
        board,
        lastMove,
        moveCount,
        phase: 'RESULT',
        turnPlayerId: null,
        winnerId: null,
        winLine: null,
        isDraw: true,
      },
    };
  }

  return {
    state: {
      ...state,
      board,
      lastMove,
      moveCount,
      turnPlayerId: state.playerOrder.find((id) => id !== playerId) ?? null,
    },
  };
}

/** Everything in Gomoku is public. */
export function viewFor(state, playerId) {
  if (!state) return null;
  return {
    phase: state.phase,
    roundNumber: state.roundNumber,
    size: state.size,
    board: state.board,
    stones: state.stones,
    myStone: state.stones[playerId] ?? null,
    turnPlayerId: state.turnPlayerId,
    moveCount: state.moveCount,
    lastMove: state.lastMove,
    winnerId: state.winnerId,
    winLine: state.winLine,
    isDraw: state.isDraw,
    abortedReason: state.abortedReason,
    scores: Object.fromEntries(state.scores),
  };
}

export function isOver(state) {
  return state?.phase === 'RESULT';
}

export function onPlayerLeft(state, _playerId) {
  return {
    action: 'END_MATCH',
    code: 'OPPONENT_LEFT',
    messageSuffix: 'left the game. Match ended.',
    state: {
      ...state,
      phase: 'RESULT',
      turnPlayerId: null,
      abortedReason: 'Opponent left the match.',
    },
  };
}
