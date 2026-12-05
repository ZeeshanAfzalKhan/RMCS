import { newSeed } from '../shared/random.js';
import {
  ALLOWED_PAIRS,
  DEFAULT_PAIRS,
  GRID_SHAPES,
  normalizePairs,
  dealDeck,
  leaders,
  getStartingPlayerIndex,
} from './engine.js';
export { botAction } from './bot.js';

export const meta = {
  id: 'memory',
  name: 'Memory Match',
  tagline: 'Turn two cards, remember every motif and collect the most pairs',
  icon: '🃏',
  minPlayers: 2,
  maxPlayers: 6,
  bots: { supported: true, difficulties: ['easy', 'medium', 'hard'], default: 'medium' },
  options: [
    {
      id: 'pairs',
      label: 'Pairs',
      type: 'select',
      default: DEFAULT_PAIRS,
      choices: ALLOWED_PAIRS,
      choiceLabels: { 8: '8 pairs', 12: '12 pairs', 18: '18 pairs' },
    },
  ],
};

/**
 * One PLAYING phase → RESULT. `cards` and `seed` never leave the server;
 * a face is only visible while flipped, in the pending mismatch, or matched.
 */
export function init(players, previousState = null, options = {}) {
  const playerOrder = players.map((p) => p.id);
  const roundNumber = (previousState?.roundNumber ?? 0) + 1;
  const pairCount = normalizePairs(options?.pairs ?? previousState?.pairCount);
  const { cards, seed } = dealDeck(pairCount, newSeed());

  const scores = new Map();
  const pairs = {};
  for (const pid of playerOrder) {
    scores.set(pid, previousState?.scores?.get(pid) ?? 0);
    pairs[pid] = 0;
  }
  const starterIndex = getStartingPlayerIndex(roundNumber, playerOrder.length);

  return {
    phase: 'PLAYING',
    roundNumber,
    pairCount,
    playerOrder,
    starterIndex,
    turnIndex: starterIndex,
    seed,
    cards,
    matched: {}, // { [index]: pid }
    flipped: [], // 0–1 indices turned this turn (a second flip resolves at once)
    mismatch: null, // { indices, faces, playerId } shown until the next flip
    lastEvent: null, // { type: 'match' | 'mismatch', playerId, indices }
    pairs,
    seen: [], // public log of unmatched cards shown face up, oldest first
    winners: [],
    isTie: false,
    abortedReason: null,
    scores,
  };
}

const turnPlayer = (state) => state.playerOrder[state.turnIndex] ?? null;

/** Log a reveal: the card moves to the end of `seen` (most recent last). */
function remember(seen, index, face) {
  return [...seen.filter((e) => e.index !== index), { index, face }];
}

/** - { type: 'flip', payload: { index } }  (PLAYING; your turn) */
export function handleAction(state, playerId, action) {
  if (!state || !action || typeof action.type !== 'string') {
    return { error: 'Invalid action.' };
  }
  if (!state.playerOrder.includes(playerId)) {
    return { error: 'You are not seated in this round.' };
  }
  if (action.type !== 'flip') return { error: `Unknown action: ${action.type}` };
  if (state.phase !== 'PLAYING') return { error: 'The round is already over.' };
  if (playerId !== turnPlayer(state)) return { error: 'Not your turn.' };

  const index = action.payload?.index;
  if (!Number.isInteger(index) || index < 0 || index >= state.cards.length) {
    return { error: `Pick a card from 0 to ${state.cards.length - 1}.` };
  }
  if (state.matched[index] !== undefined) return { error: 'That pair has already been matched.' };
  if (state.flipped.includes(index)) return { error: 'That card is already face up.' };

  const face = state.cards[index];

  // First card of a turn: the previous mismatch turns back over.
  if (state.flipped.length === 0) {
    return {
      state: {
        ...state,
        flipped: [index],
        mismatch: null,
        lastEvent: null,
        seen: remember(state.seen, index, face),
      },
    };
  }

  const first = state.flipped[0];
  const indices = [first, index];

  if (state.cards[first] === face) {
    const matched = { ...state.matched, [first]: playerId, [index]: playerId };
    const pairs = { ...state.pairs, [playerId]: (state.pairs[playerId] ?? 0) + 1 };
    const seen = state.seen.filter((e) => e.index !== first && e.index !== index);
    const next = {
      ...state,
      matched,
      pairs,
      seen,
      flipped: [],
      lastEvent: { type: 'match', playerId, indices },
    };

    if (Object.keys(matched).length === state.cards.length) {
      const winners = leaders(pairs, state.playerOrder);
      const scores = new Map(state.scores);
      for (const pid of winners) scores.set(pid, (scores.get(pid) ?? 0) + 1);
      return { state: { ...next, phase: 'RESULT', winners, isTie: winners.length > 1, scores } };
    }
    return { state: next }; // a match keeps the turn
  }

  return {
    state: {
      ...state,
      flipped: [],
      mismatch: { indices, faces: [state.cards[first], face], playerId },
      lastEvent: { type: 'mismatch', playerId, indices },
      seen: remember(state.seen, index, face),
      turnIndex: (state.turnIndex + 1) % state.playerOrder.length,
    },
  };
}

export function currentActors(state) {
  if (state?.phase !== 'PLAYING') return [];
  return [turnPlayer(state)].filter(Boolean);
}

/**
 * Per-player view (the same for everyone). Faces only for matched cards, the
 * card turned this turn and the pending mismatch. The `seen` log is NOT
 * included: it would hand humans perfect recall. Bots get it via botViewFor.
 */
export function viewFor(state, _playerId) {
  if (!state) return null;
  const faces = state.cards.map(() => null);
  for (const i of Object.keys(state.matched)) faces[i] = state.cards[i];
  for (const i of state.flipped) faces[i] = state.cards[i];
  if (state.mismatch) state.mismatch.indices.forEach((i, k) => (faces[i] = state.mismatch.faces[k]));

  const { rows, cols } = GRID_SHAPES[state.pairCount] ?? GRID_SHAPES[DEFAULT_PAIRS];
  return {
    phase: state.phase,
    roundNumber: state.roundNumber,
    pairCount: state.pairCount,
    rows,
    cols,
    playerOrder: state.playerOrder,
    turnPlayerId: state.phase === 'PLAYING' ? turnPlayer(state) : null,
    faces,
    matched: state.matched,
    flipped: state.flipped,
    mismatch: state.mismatch,
    lastEvent: state.lastEvent,
    pairs: state.pairs,
    winners: state.winners,
    isTie: state.isTie,
    abortedReason: state.abortedReason,
    scores: Object.fromEntries(state.scores),
  };
}

/**
 * The view a bot decides from: the public view plus `seen`, the log of
 * unmatched faces shown so far (bots model memory from it). Server-only.
 */
export function botViewFor(state, botId) {
  const view = viewFor(state, botId);
  return view && { ...view, seen: state.seen };
}

export function isOver(state) {
  return state?.phase === 'RESULT';
}

/**
 * A leaver drops out of the turn order; their pairs stay on the table. The
 * round continues with 2+ players (a leaver mid-turn turns their card back
 * and the turn passes on); otherwise the remaining player wins the match.
 */
export function onPlayerLeft(state, playerId) {
  const removedIdx = state.playerOrder.indexOf(playerId);
  const playerOrder = state.playerOrder.filter((id) => id !== playerId);
  const pairs = { ...state.pairs };
  delete pairs[playerId];

  if (state.phase === 'RESULT') {
    return {
      action: 'CONTINUE',
      code: 'PLAYER_LEFT',
      messageSuffix: 'left the room.',
      state: { ...state, playerOrder, pairs },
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
        pairs,
        turnIndex: 0,
        flipped: [],
        winners: playerOrder,
        isTie: false,
        abortedReason: 'Fewer than 2 players remaining.',
        scores,
      },
    };
  }

  let { turnIndex, starterIndex, flipped } = state;
  if (removedIdx !== -1) {
    if (removedIdx === turnIndex) flipped = []; // their half-turn is undone; the next player is up
    else if (removedIdx < turnIndex) turnIndex -= 1;
    turnIndex %= playerOrder.length;
    if (removedIdx < starterIndex) starterIndex -= 1;
    starterIndex %= playerOrder.length;
  }

  return {
    action: 'CONTINUE',
    code: 'PLAYER_LEFT',
    messageSuffix: 'left the game. Turn order updated.',
    state: { ...state, playerOrder, pairs, turnIndex, starterIndex, flipped },
  };
}
