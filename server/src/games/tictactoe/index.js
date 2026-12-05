import { ALLOWED_SIZES, DEFAULT_SIZE, normalizeSize, checkWinner, isBoardFull } from './engine.js';
export { botAction } from './bot.js';

export const meta = {
  id: 'tictactoe',
  name: 'Tic-Tac-Toe',
  tagline: 'Ink-on-parchment duel of X and O, on the classic 3×3 or a tougher 4×4',
  icon: '⭕',
  minPlayers: 2,
  maxPlayers: 2,
  bots: { supported: true, difficulties: ['easy', 'medium', 'hard'], default: 'medium' },
  options: [
    {
      id: 'boardSize',
      label: 'Board',
      type: 'select',
      default: DEFAULT_SIZE,
      choices: ALLOWED_SIZES,
      choiceLabels: { 3: '3×3 · 3 in a row', 4: '4×4 · 4 in a row' },
    },
  ],
};

/**
 * Initialize a new Tic-Tac-Toe round.
 * Alternates the starting player ('X') each round and preserves cumulative win counts.
 * `options.boardSize` is 3 (3 in a row) or 4 (4 in a row on a 4×4 board).
 */
export function init(players, previousState = null, options = {}) {
  const size = normalizeSize(options?.boardSize ?? previousState?.size);
  const playerOrder = players.map((p) => p.id);
  const roundNumber = (previousState?.roundNumber ?? 0) + 1;
  const starterIdx = (roundNumber - 1) % playerOrder.length;
  const secondIdx = (starterIdx + 1) % playerOrder.length;

  const starterId = playerOrder[starterIdx];
  const secondId = playerOrder[secondIdx];

  const symbols = {
    [starterId]: 'X',
    [secondId]: 'O',
  };

  const scores = new Map();
  for (const pid of playerOrder) {
    scores.set(pid, previousState?.scores?.get(pid) ?? 0);
  }

  return {
    phase: 'PLAYING',
    roundNumber,
    playerOrder,
    symbols,
    size,
    board: Array(size * size).fill(null),
    turnPlayerId: starterId,
    winnerId: null,
    winLine: null,
    lastMove: null,
    isDraw: false,
    abortedReason: null,
    scores,
  };
}

/**
 * Pure state transition for Tic-Tac-Toe:
 * - { type: 'move', payload: { index } }
 */
export function handleAction(state, playerId, action) {
  if (!state || !action || typeof action.type !== 'string') {
    return { error: 'Invalid action.' };
  }

  if (action.type !== 'move') {
    return { error: `Unknown action: ${action.type}` };
  }

  if (state.phase !== 'PLAYING') {
    return { error: 'Game is already over.' };
  }

  if (playerId !== state.turnPlayerId) {
    return { error: 'Not your turn.' };
  }

  const index = action.payload?.index;
  if (!Number.isInteger(index) || index < 0 || index >= state.board.length) {
    return { error: 'Invalid cell index.' };
  }

  if (state.board[index] !== null) {
    return { error: 'Cell is already occupied.' };
  }

  const symbol = state.symbols[playerId];
  const board = [...state.board];
  board[index] = symbol;
  const lastMove = { index, playerId };

  const win = checkWinner(board);
  if (win) {
    const scores = new Map(state.scores);
    scores.set(playerId, (scores.get(playerId) ?? 0) + 1);
    return {
      state: {
        ...state,
        board,
        lastMove,
        phase: 'RESULT',
        turnPlayerId: null,
        winnerId: playerId,
        winLine: win.line,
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
        phase: 'RESULT',
        turnPlayerId: null,
        winnerId: null,
        winLine: null,
        isDraw: true,
      },
    };
  }

  const nextTurn = state.playerOrder.find((id) => id !== playerId) ?? null;
  return {
    state: {
      ...state,
      board,
      lastMove,
      turnPlayerId: nextTurn,
    },
  };
}

/**
 * Sanitized per-player view.
 */
export function viewFor(state, playerId) {
  if (!state) return null;
  return {
    phase: state.phase,
    roundNumber: state.roundNumber,
    size: state.size ?? Math.round(Math.sqrt(state.board.length)),
    board: state.board,
    symbols: state.symbols,
    mySymbol: state.symbols[playerId] ?? null,
    turnPlayerId: state.turnPlayerId,
    winnerId: state.winnerId,
    winLine: state.winLine,
    lastMove: state.lastMove ?? null,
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
