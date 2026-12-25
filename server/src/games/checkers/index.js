import {
  CELLS,
  PIECES_PER_SIDE,
  QUIET_PLY_LIMIT,
  initialBoard,
  legalSteps,
  pieceCaptures,
  applyStep,
  countPieces,
  opponentOf,
} from './engine.js';
export { botAction } from './bot.js';

export const meta = {
  id: 'checkers',
  name: 'Checkers',
  tagline: 'English draughts: jump, chain captures and crown your kings',
  icon: '🏁',
  minPlayers: 2,
  maxPlayers: 2,
  bots: { supported: true, difficulties: ['easy', 'medium', 'hard'], default: 'medium' },
};

/**
 * Initialize a new Checkers round. Dark moves first; the dark seat alternates
 * each round. Cumulative match wins are preserved.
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

  return {
    phase: 'PLAYING',
    roundNumber,
    playerOrder,
    colors: { [darkId]: 'dark', [lightId]: 'light' },
    board: initialBoard(),
    turnPlayerId: darkId,
    mustContinueFrom: null,
    quietPlies: 0,
    lastMove: null,
    winnerId: null,
    isDraw: false,
    abortedReason: null,
    scores,
  };
}

function playerWithColor(state, color) {
  return state.playerOrder.find((id) => state.colors[id] === color) ?? null;
}

function isSquare(n) {
  return Number.isInteger(n) && n >= 0 && n < CELLS;
}

/**
 * Pure state transition for Checkers:
 * - { type: 'move', payload: { from, to } } — one step or one jump.
 * After a jump that can continue, the same player stays on turn with
 * `mustContinueFrom` set to the jumping piece. Crowning always ends the turn.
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

  const from = action.payload?.from;
  const to = action.payload?.to;
  if (!isSquare(from) || !isSquare(to)) {
    return { error: 'Invalid square.' };
  }

  const color = state.colors[playerId];
  if (state.board[from]?.color !== color) {
    return { error: 'Pick one of your own pieces.' };
  }
  if (state.mustContinueFrom !== null && from !== state.mustContinueFrom) {
    return { error: 'You must keep jumping with the same piece.' };
  }

  const legal = legalSteps(state.board, color, state.mustContinueFrom);
  const step = legal.find((s) => s.from === from && s.to === to);
  if (!step) {
    if (legal.length && legal[0].over !== undefined) {
      return { error: 'A capture is available, so you must take it.' };
    }
    return { error: 'That piece cannot move there.' };
  }

  const { board, captured, crowned } = applyStep(state.board, step);
  // `path` and `captures` cover the whole move, including earlier jumps this turn.
  const earlier = state.mustContinueFrom !== null ? state.lastMove : null;
  const lastMove = {
    from,
    to,
    captured,
    crowned,
    by: playerId,
    path: [...(earlier?.path ?? [from]), to],
    captures: [...(earlier?.captures ?? []), ...(captured !== null ? [captured] : [])],
  };

  // Multi-jump: the same piece must keep capturing (unless it was just crowned).
  if (captured !== null && !crowned && pieceCaptures(board, to).length > 0) {
    return {
      state: { ...state, board, lastMove, mustContinueFrom: to, quietPlies: 0 },
    };
  }

  const quietPlies = captured !== null || crowned ? 0 : state.quietPlies + 1;
  const opp = opponentOf(color);
  const base = { ...state, board, lastMove, mustContinueFrom: null, quietPlies };

  if (legalSteps(board, opp).length === 0) {
    // Opponent has no pieces or is completely blocked.
    const scores = new Map(state.scores);
    scores.set(playerId, (scores.get(playerId) ?? 0) + 1);
    return {
      state: { ...base, phase: 'RESULT', turnPlayerId: null, winnerId: playerId, isDraw: false, scores },
    };
  }

  if (quietPlies >= QUIET_PLY_LIMIT) {
    return {
      state: { ...base, phase: 'RESULT', turnPlayerId: null, winnerId: null, isDraw: true },
    };
  }

  return { state: { ...base, turnPlayerId: playerWithColor(state, opp) } };
}

/** Everything is public; adds the mover's legal steps so the UI can highlight them. */
export function viewFor(state, playerId) {
  if (!state) return null;
  const turnColor = state.phase === 'PLAYING' ? state.colors[state.turnPlayerId] : null;
  const counts = countPieces(state.board);
  const captured = {};
  for (const pid of state.playerOrder) {
    const oppColor = opponentOf(state.colors[pid]);
    captured[pid] = PIECES_PER_SIDE - counts[oppColor];
  }
  return {
    phase: state.phase,
    roundNumber: state.roundNumber,
    board: state.board,
    colors: state.colors,
    myColor: state.colors[playerId] ?? null,
    turnPlayerId: state.turnPlayerId,
    mustContinueFrom: state.mustContinueFrom,
    legalMoves: turnColor
      ? legalSteps(state.board, turnColor, state.mustContinueFrom).map(({ from, to, over }) => ({
          from,
          to,
          capture: over !== undefined,
        }))
      : [],
    quietPlies: state.quietPlies,
    quietPlyLimit: QUIET_PLY_LIMIT,
    lastMove: state.lastMove,
    pieceCounts: counts,
    captured,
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
      mustContinueFrom: null,
      abortedReason: 'Opponent left the match.',
    },
  };
}
