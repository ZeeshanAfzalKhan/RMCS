import {
  ALLOWED_LINES_TO_WIN,
  DEFAULT_LINES_TO_WIN,
  normalizeLinesToWin,
  isValidGrid,
  isValidNumber,
  completedLines,
  getStartingPlayerIndex,
} from './engine.js';
export { botAction } from './bot.js';

export const meta = {
  id: 'bingo',
  name: 'Bingo',
  tagline: 'Arrange 1 to 25 in secret, take turns calling numbers, spell B-I-N-G-O first',
  icon: '🎱',
  minPlayers: 2,
  maxPlayers: 6,
  bots: { supported: true, difficulties: ['easy', 'medium', 'hard'], default: 'medium' },
  options: [
    {
      id: 'linesToWin',
      label: 'Lines to win',
      type: 'select',
      default: DEFAULT_LINES_TO_WIN,
      choices: ALLOWED_LINES_TO_WIN,
    },
  ],
};

/**
 * Phases: SETUP (everyone arranges their grid) → PLAYING (turns calling
 * numbers) → RESULT. Grids are private until RESULT.
 */
export function init(players, previousState = null, options = {}) {
  const playerOrder = players.map((p) => p.id);
  const roundNumber = (previousState?.roundNumber ?? 0) + 1;
  const linesToWin = normalizeLinesToWin(options?.linesToWin ?? previousState?.linesToWin);

  const scores = new Map();
  const grids = {};
  const lines = {};
  for (const pid of playerOrder) {
    scores.set(pid, previousState?.scores?.get(pid) ?? 0);
    grids[pid] = null;
    lines[pid] = 0;
  }

  return {
    phase: 'SETUP',
    roundNumber,
    linesToWin,
    playerOrder,
    starterIndex: getStartingPlayerIndex(roundNumber, playerOrder.length),
    turnIndex: 0,
    grids,
    lines,
    called: [],
    lastCall: null,
    winners: [],
    isTie: false,
    abortedReason: null,
    scores,
  };
}

const allReady = (state, order = state.playerOrder) => order.every((pid) => state.grids[pid] !== null);

function startPlaying(state) {
  return {
    ...state,
    phase: 'PLAYING',
    turnIndex: state.starterIndex % state.playerOrder.length,
  };
}

/**
 * - { type: 'arrange', payload: { grid: number[25] } }  (SETUP; locks your grid)
 * - { type: 'call', payload: { number } }               (PLAYING; your turn)
 */
export function handleAction(state, playerId, action) {
  if (!state || !action || typeof action.type !== 'string') {
    return { error: 'Invalid action.' };
  }
  if (!state.playerOrder.includes(playerId)) {
    return { error: 'You are not seated in this round.' };
  }

  if (action.type === 'arrange') {
    if (state.phase !== 'SETUP') return { error: 'Grids can only be arranged before calling starts.' };
    if (state.grids[playerId] !== null) return { error: 'Your grid is already locked in.' };
    const grid = action.payload?.grid;
    if (!isValidGrid(grid)) return { error: 'Place each number from 1 to 25 exactly once.' };

    const next = { ...state, grids: { ...state.grids, [playerId]: [...grid] } };
    return { state: allReady(next) ? startPlaying(next) : next };
  }

  if (action.type === 'call') {
    if (state.phase !== 'PLAYING') return { error: 'Numbers can only be called during play.' };
    if (playerId !== state.playerOrder[state.turnIndex]) return { error: 'Not your turn.' };
    const number = action.payload?.number;
    if (!isValidNumber(number)) return { error: 'Call a number from 1 to 25.' };
    if (state.called.includes(number)) return { error: `${number} has already been called.` };

    const called = [...state.called, number];
    const lines = {};
    for (const pid of state.playerOrder) lines[pid] = completedLines(state.grids[pid], called).length;
    const lastCall = { number, playerId };

    // Everyone who reaches the target on the same call shares the win.
    const winners = state.playerOrder.filter((pid) => lines[pid] >= state.linesToWin);
    if (winners.length > 0) {
      const scores = new Map(state.scores);
      for (const pid of winners) scores.set(pid, (scores.get(pid) ?? 0) + 1);
      return {
        state: {
          ...state,
          phase: 'RESULT',
          called,
          lines,
          lastCall,
          winners,
          isTie: winners.length > 1,
          scores,
        },
      };
    }

    return {
      state: {
        ...state,
        called,
        lines,
        lastCall,
        turnIndex: (state.turnIndex + 1) % state.playerOrder.length,
      },
    };
  }

  return { error: `Unknown action: ${action.type}` };
}

/** Who may act now: everyone not yet ready during SETUP, the caller during PLAYING. */
export function currentActors(state) {
  if (!state) return [];
  if (state.phase === 'SETUP') return state.playerOrder.filter((pid) => state.grids[pid] === null);
  if (state.phase === 'PLAYING') return [state.playerOrder[state.turnIndex]].filter(Boolean);
  return [];
}

/**
 * Per-player view. Your own grid only; other grids appear at RESULT.
 * Called numbers, line counts and who is ready are public.
 */
export function viewFor(state, playerId) {
  if (!state) return null;
  const myGrid = state.grids[playerId] ?? null;
  const ready = {};
  for (const pid of state.playerOrder) ready[pid] = state.grids[pid] !== null;
  const isResult = state.phase === 'RESULT';

  let revealed = null;
  if (isResult) {
    revealed = {};
    for (const pid of state.playerOrder) {
      revealed[pid] = {
        grid: state.grids[pid],
        lines: completedLines(state.grids[pid], state.called),
      };
    }
  }

  return {
    phase: state.phase,
    roundNumber: state.roundNumber,
    linesToWin: state.linesToWin,
    playerOrder: state.playerOrder,
    turnPlayerId: state.phase === 'PLAYING' ? state.playerOrder[state.turnIndex] ?? null : null,
    myGrid,
    myLines: completedLines(myGrid, state.called),
    ready,
    called: state.called,
    lastCall: state.lastCall,
    lines: state.lines,
    winners: state.winners,
    isTie: state.isTie,
    abortedReason: state.abortedReason,
    revealed,
    scores: Object.fromEntries(state.scores),
  };
}

export function isOver(state) {
  return state?.phase === 'RESULT';
}

/**
 * A player leaving drops out of the turn order. The round carries on with two
 * or more players; otherwise the match ends and the remaining player wins.
 */
export function onPlayerLeft(state, playerId) {
  const removedIdx = state.playerOrder.indexOf(playerId);
  const playerOrder = state.playerOrder.filter((id) => id !== playerId);
  const grids = { ...state.grids };
  const lines = { ...state.lines };
  delete grids[playerId];
  delete lines[playerId];

  if (state.phase === 'RESULT') {
    return {
      action: 'CONTINUE',
      code: 'PLAYER_LEFT',
      messageSuffix: 'left the room.',
      state: { ...state, playerOrder, grids, lines },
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
        grids,
        lines,
        turnIndex: 0,
        winners: playerOrder,
        isTie: false,
        abortedReason: 'Fewer than 2 players remaining.',
        scores,
      },
    };
  }

  let { turnIndex, starterIndex } = state;
  if (removedIdx !== -1) {
    if (removedIdx < turnIndex) turnIndex -= 1;
    turnIndex %= playerOrder.length;
    if (removedIdx < starterIndex) starterIndex -= 1;
    starterIndex %= playerOrder.length;
  }

  let next = { ...state, playerOrder, grids, lines, turnIndex, starterIndex };
  // If the only player still arranging just left, calling can begin.
  if (next.phase === 'SETUP' && allReady(next)) next = startPlaying(next);

  return {
    action: 'CONTINUE',
    code: 'PLAYER_LEFT',
    messageSuffix: 'left the game. Turn order updated.',
    state: next,
  };
}
