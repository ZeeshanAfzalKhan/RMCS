import {
  ALLOWED_BOARD_SIZES,
  BOARD_SIZES,
  DEFAULT_BOARD_SIZE,
  normalizeBoardSize,
  createBoard,
  landingRow,
  isBoardFull,
  findLineThrough,
} from './engine.js';
export { botAction } from './bot.js';

export const meta = {
  id: 'fourinarow',
  name: 'Drop Four',
  tagline: 'Gravity duel: drop discs down the columns and stack up four in a line',
  icon: '🔴',
  minPlayers: 2,
  maxPlayers: 2,
  bots: { supported: true, difficulties: ['easy', 'medium', 'hard'], default: 'medium' },
  options: [
    {
      id: 'boardSize',
      label: 'Board',
      type: 'select',
      default: DEFAULT_BOARD_SIZE,
      choices: ALLOWED_BOARD_SIZES,
      choiceLabels: { '7x6': '7×6', '8x7': '8×7', '9x7': '9×7' },
    },
  ],
};

/**
 * Initialize a new round. Disc colours stay with the seat (first seat is
 * colour 1) while the starting player alternates each round; cumulative
 * match wins carry over.
 */
export function init(players, previousState = null, options = {}) {
  const playerOrder = players.map((p) => p.id);
  const roundNumber = (previousState?.roundNumber ?? 0) + 1;
  const boardSize = normalizeBoardSize(options?.boardSize ?? previousState?.boardSize);
  const { cols, rows } = BOARD_SIZES[boardSize];
  const starterId = playerOrder[(roundNumber - 1) % playerOrder.length];

  const colors = {};
  const scores = new Map();
  playerOrder.forEach((pid, i) => {
    colors[pid] = i + 1;
    scores.set(pid, previousState?.scores?.get(pid) ?? 0);
  });

  return {
    phase: 'PLAYING',
    roundNumber,
    playerOrder,
    boardSize,
    cols,
    rows,
    board: createBoard(cols, rows),
    colors,
    starterId,
    turnPlayerId: starterId,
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
 * - { type: 'drop', payload: { col } }
 */
export function handleAction(state, playerId, action) {
  if (!state || !action || typeof action.type !== 'string') {
    return { error: 'Invalid action.' };
  }
  if (action.type !== 'drop') {
    return { error: `Unknown action: ${action.type}` };
  }
  if (state.phase !== 'PLAYING') {
    return { error: 'Game is already over.' };
  }
  if (playerId !== state.turnPlayerId) {
    return { error: 'Not your turn.' };
  }

  const col = action.payload?.col;
  if (!Number.isInteger(col) || col < 0 || col >= state.cols) {
    return { error: 'Pick a column on the board.' };
  }
  const row = landingRow(state.board, state.cols, state.rows, col);
  if (row < 0) {
    return { error: 'That column is full.' };
  }

  const index = row * state.cols + col;
  const board = [...state.board];
  board[index] = playerId;
  const lastMove = { col, row, index, playerId };
  const moveCount = state.moveCount + 1;

  const line = findLineThrough(board, state.cols, state.rows, index);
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

  if (isBoardFull(board, state.cols)) {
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

/** Everything in Drop Four is public. */
export function viewFor(state, playerId) {
  if (!state) return null;
  return {
    phase: state.phase,
    roundNumber: state.roundNumber,
    boardSize: state.boardSize,
    cols: state.cols,
    rows: state.rows,
    board: state.board,
    colors: state.colors,
    myColor: state.colors[playerId] ?? null,
    starterId: state.starterId,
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
