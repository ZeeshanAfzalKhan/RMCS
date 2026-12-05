import {
  ALLOWED_SEEDS,
  DEFAULT_SEEDS,
  normalizeSeeds,
  createPits,
  sidePits,
  storeOf,
  pitIndex,
  sow,
  getStarterIndex,
} from './engine.js';
export { botAction } from './bot.js';

export const meta = {
  id: 'mancala',
  name: 'Mancala',
  tagline: 'Sow seeds round a carved board, capture across it, fill your store',
  icon: '🫘',
  minPlayers: 2,
  maxPlayers: 2,
  bots: { supported: true, difficulties: ['easy', 'medium', 'hard'], default: 'medium' },
  options: [
    {
      id: 'seeds',
      label: 'Seeds per pit',
      type: 'select',
      default: DEFAULT_SEEDS,
      choices: ALLOWED_SEEDS,
      choiceLabels: { 3: '3 seeds (quick)', 4: '4 seeds (classic)', 5: '5 seeds', 6: '6 seeds (long)' },
    },
  ],
};

/**
 * New Kalah round. The starter takes side 0 (pits 0–5) and moves first; the
 * starter alternates each round. Cumulative match wins carry over.
 */
export function init(players, previousState = null, options = {}) {
  const playerOrder = players.map((p) => p.id);
  const roundNumber = (previousState?.roundNumber ?? 0) + 1;
  const seeds = normalizeSeeds(options?.seeds ?? previousState?.seeds);
  const starterIdx = getStarterIndex(roundNumber, playerOrder.length);
  const starterId = playerOrder[starterIdx];
  const secondId = playerOrder[(starterIdx + 1) % playerOrder.length];

  const scores = new Map();
  for (const pid of playerOrder) scores.set(pid, previousState?.scores?.get(pid) ?? 0);

  return {
    phase: 'PLAYING',
    roundNumber,
    seeds,
    playerOrder,
    sides: { [starterId]: 0, [secondId]: 1 },
    pits: createPits(seeds),
    turnPlayerId: starterId,
    moveCount: 0,
    lastMove: null,
    winnerId: null,
    isDraw: false,
    abortedReason: null,
    scores,
  };
}

const playerOnSide = (state, side) => state.playerOrder.find((pid) => state.sides[pid] === side) ?? null;

/**
 * - { type: 'sow', payload: { pit } }   pit 0–5, left to right on your own side
 */
export function handleAction(state, playerId, action) {
  if (!state || !action || typeof action.type !== 'string') {
    return { error: 'Invalid action.' };
  }
  if (action.type !== 'sow') return { error: `Unknown action: ${action.type}` };
  if (state.phase !== 'PLAYING') return { error: 'The round is already over.' };
  if (!(playerId in state.sides)) return { error: 'You are not seated in this round.' };
  if (playerId !== state.turnPlayerId) return { error: 'Not your turn.' };

  const pit = action.payload?.pit;
  if (!Number.isInteger(pit) || pit < 0 || pit > 5) return { error: 'Choose one of your six pits.' };

  const side = state.sides[playerId];
  if (state.pits[pitIndex(side, pit)] === 0) return { error: 'That pit is empty. Choose a pit with seeds.' };

  const result = sow(state.pits, side, pit);
  const lastMove = {
    playerId,
    side,
    pit,
    from: result.from,
    seeds: state.pits[result.from],
    path: result.path,
    capture: result.capture,
    extraTurn: result.extraTurn,
    sweep: result.sweep,
  };
  const base = { ...state, pits: result.pits, lastMove, moveCount: (state.moveCount ?? 0) + 1 };

  if (result.gameOver) {
    const mine = result.pits[storeOf(side)];
    const theirs = result.pits[storeOf(1 - side)];
    if (mine === theirs) {
      return { state: { ...base, phase: 'RESULT', turnPlayerId: null, winnerId: null, isDraw: true } };
    }
    const winnerId = mine > theirs ? playerId : playerOnSide(state, 1 - side);
    const scores = new Map(state.scores);
    scores.set(winnerId, (scores.get(winnerId) ?? 0) + 1);
    return { state: { ...base, phase: 'RESULT', turnPlayerId: null, winnerId, isDraw: false, scores } };
  }

  const turnPlayerId = result.extraTurn ? playerId : playerOnSide(state, 1 - side);
  return { state: { ...base, turnPlayerId } };
}

/**
 * Everything on a Mancala board is public. Adds the board from the viewer's
 * seat: `mySide`, `myPits`/`theirPits` (each in its owner's left-to-right
 * order, so the UI reverses `theirPits` for the far row) and both stores.
 * A spectator (not seated) sees it from side 0.
 */
export function viewFor(state, playerId) {
  if (!state) return null;
  const seated = playerId in (state.sides ?? {});
  const mySide = seated ? state.sides[playerId] : null;
  const near = mySide ?? 0;
  return {
    phase: state.phase,
    roundNumber: state.roundNumber,
    seeds: state.seeds,
    playerOrder: state.playerOrder,
    sides: state.sides,
    mySide,
    opponentId: playerOnSide(state, 1 - near),
    pits: state.pits,
    myPits: sidePits(state.pits, near),
    theirPits: sidePits(state.pits, 1 - near),
    myStore: state.pits[storeOf(near)],
    theirStore: state.pits[storeOf(1 - near)],
    turnPlayerId: state.turnPlayerId,
    moveCount: state.moveCount ?? 0,
    lastMove: state.lastMove,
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
