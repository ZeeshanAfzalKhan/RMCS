import { CELLS, initialBoard, applyMove, hasLegalMove, legalMoves, countDiscs, opponentOf } from './engine.js';
export { botAction } from './bot.js';

export const meta = {
  id: 'reversi',
  name: 'Reversi',
  tagline: 'Outflank and flip: own the most discs when the board fills',
  icon: '⚪',
  minPlayers: 2,
  maxPlayers: 2,
  bots: { supported: true, difficulties: ['easy', 'medium', 'hard'], default: 'medium' },
};

/**
 * Initialize a new Reversi round. Dark ('B') always moves first; the dark
 * seat alternates each round. Cumulative match wins are preserved.
 */
export function init(players, previousState = null) {
  const playerOrder = players.map((p) => p.id);
  const roundNumber = (previousState?.roundNumber ?? 0) + 1;
  const starterIdx = (roundNumber - 1) % playerOrder.length;
  const darkId = playerOrder[starterIdx];
  const lightId = playerOrder[(starterIdx + 1) % playerOrder.length];

  const scores = new Map();
  for (const pid of playerOrder) {
    scores.set(pid, previousState?.scores?.get(pid) ?? 0);
  }

  const board = initialBoard();
  return {
    phase: 'PLAYING',
    roundNumber,
    playerOrder,
    colors: { [darkId]: 'B', [lightId]: 'W' },
    board,
    turnPlayerId: darkId,
    lastMove: null,
    lastFlipped: [],
    passed: null,
    counts: countDiscs(board),
    winnerId: null,
    isDraw: false,
    abortedReason: null,
    scores,
  };
}

function playerWithColor(state, color) {
  return state.playerOrder.find((id) => state.colors[id] === color) ?? null;
}

/**
 * Pure state transition for Reversi:
 * - { type: 'place', payload: { index } }
 * A player with no legal reply passes automatically; when neither side can
 * move the round ends and the larger disc count wins.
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
  if (!Number.isInteger(index) || index < 0 || index >= CELLS) {
    return { error: 'Invalid cell index.' };
  }
  if (state.board[index] !== null) {
    return { error: 'That square is already taken.' };
  }

  const color = state.colors[playerId];
  const result = applyMove(state.board, index, color);
  if (!result) {
    return { error: 'That move would not flip any discs.' };
  }

  const { board, flipped } = result;
  const counts = countDiscs(board);
  const opp = opponentOf(color);
  const base = { ...state, board, counts, lastMove: index, lastFlipped: flipped };

  if (hasLegalMove(board, opp)) {
    return { state: { ...base, turnPlayerId: playerWithColor(state, opp), passed: null } };
  }
  if (hasLegalMove(board, color)) {
    // Opponent has no move: they pass and the mover goes again.
    return { state: { ...base, turnPlayerId: playerId, passed: playerWithColor(state, opp) } };
  }

  // Neither side can move: count up.
  const winnerColor = counts.B > counts.W ? 'B' : counts.W > counts.B ? 'W' : null;
  const winnerId = winnerColor ? playerWithColor(state, winnerColor) : null;
  const scores = new Map(state.scores);
  if (winnerId) scores.set(winnerId, (scores.get(winnerId) ?? 0) + 1);
  return {
    state: {
      ...base,
      phase: 'RESULT',
      turnPlayerId: null,
      passed: null,
      winnerId,
      isDraw: winnerId === null,
      scores,
    },
  };
}

/** Everything in Reversi is public; adds the mover's legal squares for hints. */
export function viewFor(state, playerId) {
  if (!state) return null;
  const turnColor = state.phase === 'PLAYING' ? state.colors[state.turnPlayerId] : null;
  return {
    phase: state.phase,
    roundNumber: state.roundNumber,
    board: state.board,
    colors: state.colors,
    myColor: state.colors[playerId] ?? null,
    turnPlayerId: state.turnPlayerId,
    legalMoves: turnColor ? legalMoves(state.board, turnColor) : [],
    lastMove: state.lastMove,
    lastFlipped: state.lastFlipped,
    passed: state.passed,
    counts: state.counts,
    winnerId: state.winnerId,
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
