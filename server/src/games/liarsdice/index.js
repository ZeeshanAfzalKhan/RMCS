import {
  STARTING_DICE,
  DEFAULT_ONES_WILD,
  normalizeOnesWild,
  isValidBidShape,
  isRaise,
  countFace,
  getStartingPlayerIndex,
} from './engine.js';
import { newSeed, rollDice } from '../shared/random.js';
export { botAction } from './bot.js';
import { DICE_ROLL_MS, READ_MS, withBotWait } from '../shared/animation.js';

export const meta = {
  id: 'liarsdice',
  name: "Liar's Dice",
  tagline: 'Hide your dice under the cup, bid boldly, and call out the liar',
  icon: '🎲',
  minPlayers: 2,
  maxPlayers: 6,
  bots: { supported: true, difficulties: ['easy', 'medium', 'hard'], default: 'medium' },
  options: [
    {
      id: 'onesWild',
      label: 'Ones',
      type: 'select',
      default: DEFAULT_ONES_WILD,
      choices: [true, false],
      choiceLabels: { true: 'Ones wild', false: 'No wilds' },
    },
  ],
};

/** Roll fresh dice for everyone still holding any, in seat order. */
function rollAll(playerOrder, diceCount, seed) {
  const dice = {};
  let s = seed;
  for (const pid of playerOrder) {
    const r = rollDice(s, diceCount[pid] ?? 0);
    dice[pid] = r.values;
    s = r.seed;
  }
  return { dice, seed: s };
}

const totalDiceOf = (state) => state.playerOrder.reduce((n, pid) => n + (state.diceCount[pid] ?? 0), 0);
const activeIds = (state) => state.playerOrder.filter((pid) => (state.diceCount[pid] ?? 0) > 0);

/** First seat at or after `from` (wrapping) whose player still has dice. */
function activeIndexFrom(playerOrder, diceCount, from) {
  const n = playerOrder.length;
  for (let k = 0; k < n; k++) {
    const i = (((from + k) % n) + n) % n;
    if ((diceCount[playerOrder[i]] ?? 0) > 0) return i;
  }
  return 0;
}

/**
 * PLAYING (hands of bidding) → RESULT when one player still has dice.
 * Dice and the seed are server-only; views carry only your own dice.
 */
export function init(players, previousState = null, options = {}) {
  const playerOrder = players.map((p) => p.id);
  const roundNumber = (previousState?.roundNumber ?? 0) + 1;
  const onesWild = normalizeOnesWild(options?.onesWild ?? previousState?.onesWild);
  const starterIndex = getStartingPlayerIndex(roundNumber, playerOrder.length);

  const scores = new Map();
  const diceCount = {};
  for (const pid of playerOrder) {
    scores.set(pid, previousState?.scores?.get(pid) ?? 0);
    diceCount[pid] = STARTING_DICE;
  }
  const { dice, seed } = rollAll(playerOrder, diceCount, newSeed());

  return {
    phase: 'PLAYING',
    roundNumber,
    onesWild,
    playerOrder,
    starterIndex,
    turnIndex: starterIndex,
    seed,
    dice,
    diceCount,
    hand: 1,
    currentBid: null,
    bidHistory: [],
    lastReveal: null,
    winnerId: null,
    abortedReason: null,
    scores,
  };
}

/** Settle a call: reveal, take a die from the loser, then re-roll or finish. */
function resolveCall(state, callerId) {
  const bid = state.currentBid;
  const actual = countFace(state.dice, bid.face, state.onesWild);
  const bidHolds = actual >= bid.quantity;
  const loserId = bidHolds ? callerId : bid.playerId;
  const diceCount = { ...state.diceCount, [loserId]: state.diceCount[loserId] - 1 };
  const eliminatedId = diceCount[loserId] === 0 ? loserId : null;

  const revealed = {};
  for (const pid of state.playerOrder) if ((state.dice[pid] ?? []).length) revealed[pid] = [...state.dice[pid]];
  const lastReveal = { hand: state.hand, dice: revealed, bid, actual, callerId, loserId, eliminatedId, onesWild: state.onesWild };

  const base = { ...state, diceCount, lastReveal, currentBid: null, bidHistory: [] };
  const remaining = state.playerOrder.filter((pid) => diceCount[pid] > 0);

  if (remaining.length <= 1) {
    const winnerId = remaining[0] ?? null;
    const scores = new Map(state.scores);
    if (winnerId) scores.set(winnerId, (scores.get(winnerId) ?? 0) + 1);
    return { ...base, phase: 'RESULT', winnerId, scores, dice: { ...state.dice } };
  }

  const { dice, seed } = rollAll(state.playerOrder, diceCount, state.seed);
  const loserIdx = state.playerOrder.indexOf(loserId);
  const turnIndex = activeIndexFrom(state.playerOrder, diceCount, eliminatedId ? loserIdx + 1 : loserIdx);
  return { ...base, dice, seed, hand: state.hand + 1, turnIndex };
}

/**
 * - { type: 'bid', payload: { quantity, face } }  (your turn; must raise the current bid)
 * - { type: 'call' }                               (your turn; challenge the current bid)
 */
/** Apply an action, recording how long the client animates it (see shared/animation.js). */
export function handleAction(state, playerId, action) {
  const res = applyAction(state, playerId, action);
  if (!res?.state) return res;
  // A call reveals the cups and deals a new hand: let the dice land.
  return withBotWait(res, action.type === 'call' ? DICE_ROLL_MS + READ_MS : 0);
}

function applyAction(state, playerId, action) {
  if (!state || !action || typeof action.type !== 'string') {
    return { error: 'Invalid action.' };
  }
  if (!state.playerOrder.includes(playerId)) {
    return { error: 'You are not seated in this round.' };
  }
  if (action.type !== 'bid' && action.type !== 'call') return { error: `Unknown action: ${action.type}` };
  if (state.phase !== 'PLAYING') return { error: 'This round is over.' };
  if (playerId !== state.playerOrder[state.turnIndex]) return { error: 'Not your turn.' };

  if (action.type === 'bid') {
    const quantity = action.payload?.quantity;
    const face = action.payload?.face;
    const bid = { quantity, face };
    const total = totalDiceOf(state);
    if (!isValidBidShape(bid, total, state.onesWild)) {
      return {
        error: state.onesWild
          ? `Bid between 1 and ${total} dice on a face from 2 to 6 (ones are wild).`
          : `Bid between 1 and ${total} dice on a face from 1 to 6.`,
      };
    }
    if (!isRaise(bid, state.currentBid)) {
      return { error: 'Raise the bid: more dice, or the same number of a higher face.' };
    }
    const placed = { playerId, quantity, face };
    return {
      state: {
        ...state,
        currentBid: placed,
        bidHistory: [...state.bidHistory, placed],
        turnIndex: activeIndexFrom(state.playerOrder, state.diceCount, state.turnIndex + 1),
      },
    };
  }

  // call
  if (!state.currentBid) return { error: 'There is no bid to call yet. Open the bidding.' };
  if (state.currentBid.playerId === playerId) return { error: 'You cannot call your own bid.' };
  return { state: resolveCall(state, playerId) };
}

export function currentActors(state) {
  if (!state || state.phase !== 'PLAYING') return [];
  return [state.playerOrder[state.turnIndex]].filter(Boolean);
}

/**
 * Per-player view: your own dice only, everyone's die counts, the public
 * bidding and the last reveal. Never the seed or other players' current dice.
 */
export function viewFor(state, playerId) {
  if (!state) return null;
  return {
    phase: state.phase,
    roundNumber: state.roundNumber,
    hand: state.hand,
    onesWild: state.onesWild,
    order: state.playerOrder,
    playerOrder: state.playerOrder,
    turnPlayerId: state.phase === 'PLAYING' ? state.playerOrder[state.turnIndex] ?? null : null,
    myDice: state.phase === 'PLAYING' ? [...(state.dice[playerId] ?? [])] : [],
    diceCounts: { ...state.diceCount },
    totalDice: totalDiceOf(state),
    currentBid: state.currentBid,
    bidHistory: state.bidHistory,
    lastReveal: state.lastReveal,
    winnerId: state.winnerId,
    abortedReason: state.abortedReason,
    scores: Object.fromEntries(state.scores),
  };
}

export function isOver(state) {
  return state?.phase === 'RESULT';
}

/**
 * A leaver drops out with their dice. If they held dice mid-hand, the hand is
 * void: bids clear and everyone re-rolls. Play continues while two or more
 * players hold dice; otherwise the last one wins.
 */
export function onPlayerLeft(state, playerId) {
  const removedIdx = state.playerOrder.indexOf(playerId);
  const playerOrder = state.playerOrder.filter((id) => id !== playerId);
  const dice = { ...state.dice };
  const diceCount = { ...state.diceCount };
  const hadDice = (diceCount[playerId] ?? 0) > 0;
  delete dice[playerId];
  delete diceCount[playerId];

  if (state.phase === 'RESULT') {
    return {
      action: 'CONTINUE',
      code: 'PLAYER_LEFT',
      messageSuffix: 'left the room.',
      state: { ...state, playerOrder, dice, diceCount },
    };
  }

  const holders = playerOrder.filter((pid) => diceCount[pid] > 0);
  if (playerOrder.length < 2 || holders.length < 2) {
    const winnerId = holders[0] ?? playerOrder[0] ?? null;
    const scores = new Map(state.scores);
    if (winnerId) scores.set(winnerId, (scores.get(winnerId) ?? 0) + 1);
    const ended = {
      ...state,
      phase: 'RESULT',
      playerOrder,
      dice,
      diceCount,
      turnIndex: 0,
      currentBid: null,
      winnerId,
      scores,
    };
    if (playerOrder.length < 2) {
      return {
        action: 'END_MATCH',
        code: 'NOT_ENOUGH_PLAYERS',
        messageSuffix: 'left the game. Not enough players remaining — match ended.',
        state: { ...ended, abortedReason: 'Fewer than 2 players remaining.' },
      };
    }
    return {
      action: 'CONTINUE',
      code: 'PLAYER_LEFT',
      messageSuffix: 'left the game. Only one player still has dice.',
      state: { ...ended, abortedReason: 'Only one player still has dice.' },
    };
  }

  let { turnIndex, starterIndex } = state;
  if (removedIdx !== -1) {
    if (removedIdx < turnIndex) turnIndex -= 1;
    turnIndex %= playerOrder.length;
    if (removedIdx < starterIndex) starterIndex -= 1;
    starterIndex %= playerOrder.length;
  }
  turnIndex = activeIndexFrom(playerOrder, diceCount, turnIndex);

  let next = { ...state, playerOrder, dice, diceCount, turnIndex, starterIndex };
  if (hadDice) {
    const rolled = rollAll(playerOrder, diceCount, state.seed);
    next = { ...next, dice: rolled.dice, seed: rolled.seed, currentBid: null, bidHistory: [], hand: state.hand + 1 };
  }

  return {
    action: 'CONTINUE',
    code: 'PLAYER_LEFT',
    messageSuffix: hadDice ? 'left the game. The hand is re-rolled.' : 'left the game. Turn order updated.',
    state: next,
  };
}
