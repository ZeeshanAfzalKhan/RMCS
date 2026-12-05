import {
  SIZE,
  FLEET,
  validateFleet,
  isValidIndex,
  isSunk,
  fleetDestroyed,
  getStartingPlayerIndex,
} from './engine.js';
export { botAction } from './bot.js';

export const meta = {
  id: 'seabattle',
  name: 'Sea Battle',
  tagline: 'Hide your fleet, call your shots and sink every enemy ship first',
  icon: '⚓',
  minPlayers: 2,
  maxPlayers: 2,
  bots: { supported: true, difficulties: ['easy', 'medium', 'hard'], default: 'medium' },
};

/**
 * Phases: SETUP (both place their fleets secretly, at once) → PLAYING
 * (alternate single shots) → RESULT. Fleets stay server-side until RESULT.
 */
export function init(players, previousState = null) {
  const playerOrder = players.map((p) => p.id);
  const roundNumber = (previousState?.roundNumber ?? 0) + 1;

  const scores = new Map();
  const fleets = {};
  const shots = {};
  for (const pid of playerOrder) {
    scores.set(pid, previousState?.scores?.get(pid) ?? 0);
    fleets[pid] = null;
    shots[pid] = [];
  }

  return {
    phase: 'SETUP',
    roundNumber,
    playerOrder,
    starterIndex: getStartingPlayerIndex(roundNumber, playerOrder.length),
    fleets,
    shots, // shots[pid] = cells pid has fired at on the opponent's grid
    turnPlayerId: null,
    lastShot: null,
    winnerId: null,
    abortedReason: null,
    scores,
  };
}

const opponentOf = (state, pid) => state.playerOrder.find((id) => id !== pid) ?? null;

/**
 * - { type: 'place', payload: { ships: [{ row, col, length, horizontal }] } }  (SETUP)
 * - { type: 'fire', payload: { index } }                                       (PLAYING; your turn)
 */
export function handleAction(state, playerId, action) {
  if (!state || !action || typeof action.type !== 'string') {
    return { error: 'Invalid action.' };
  }
  if (!state.playerOrder.includes(playerId)) {
    return { error: 'You are not seated in this round.' };
  }

  if (action.type === 'place') {
    if (state.phase !== 'SETUP') return { error: 'Ships can only be placed before the battle starts.' };
    if (state.fleets[playerId] !== null) return { error: 'Your fleet is already in position.' };
    const res = validateFleet(action.payload?.ships);
    if (res.error) return { error: res.error };

    const fleets = { ...state.fleets, [playerId]: res.ships };
    const next = { ...state, fleets };
    if (state.playerOrder.every((pid) => fleets[pid] !== null)) {
      next.phase = 'PLAYING';
      next.turnPlayerId = state.playerOrder[state.starterIndex % state.playerOrder.length];
    }
    return { state: next };
  }

  if (action.type === 'fire') {
    if (state.phase !== 'PLAYING') return { error: 'Shots can only be fired during the battle.' };
    if (playerId !== state.turnPlayerId) return { error: 'Not your turn.' };
    const index = action.payload?.index;
    if (!isValidIndex(index)) return { error: `Pick a cell from 0 to ${SIZE * SIZE - 1}.` };
    if (state.shots[playerId].includes(index)) return { error: 'You have already fired at that cell.' };

    const enemyId = opponentOf(state, playerId);
    const enemyFleet = state.fleets[enemyId] ?? [];
    const myShots = [...state.shots[playerId], index];
    const shotSet = new Set(myShots);
    const ship = enemyFleet.find((s) => s.cells.includes(index));
    const lastShot = { by: playerId, index, hit: !!ship };
    if (ship && isSunk(ship, shotSet)) {
      lastShot.sunkLength = ship.length;
      lastShot.sunkName = ship.name;
    }
    const shots = { ...state.shots, [playerId]: myShots };

    if (fleetDestroyed(enemyFleet, shotSet)) {
      const scores = new Map(state.scores);
      scores.set(playerId, (scores.get(playerId) ?? 0) + 1);
      return {
        state: { ...state, phase: 'RESULT', shots, lastShot, turnPlayerId: null, winnerId: playerId, scores },
      };
    }
    return { state: { ...state, shots, lastShot, turnPlayerId: enemyId } };
  }

  return { error: `Unknown action: ${action.type}` };
}

/** Who may act now: everyone still placing during SETUP, the shooter during PLAYING. */
export function currentActors(state) {
  if (!state) return [];
  if (state.phase === 'SETUP') return state.playerOrder.filter((pid) => state.fleets[pid] === null);
  if (state.phase === 'PLAYING') return [state.turnPlayerId].filter(Boolean);
  return [];
}

/** A fleet with per-cell hit flags against the given shot set. */
function fleetWithHits(fleet, shotSet) {
  if (!fleet) return null;
  return fleet.map((s) => {
    const hits = s.cells.map((c) => shotSet.has(c));
    return { name: s.name, length: s.length, cells: s.cells, hits, sunk: hits.every(Boolean) };
  });
}

/**
 * Per-player view. Your own fleet and the shots against it; your shots with
 * hit/miss; enemy ships only once sunk. Both fleets are revealed at RESULT.
 */
export function viewFor(state, playerId) {
  if (!state) return null;
  const enemyId = opponentOf(state, playerId);
  const myFleet = state.fleets[playerId] ?? null;
  const enemyFleet = state.fleets[enemyId] ?? null;
  const myShotSet = new Set(state.shots[playerId] ?? []);
  const incomingList = enemyId ? state.shots[enemyId] ?? [] : [];
  const incomingSet = new Set(incomingList);
  const myCells = new Set((myFleet ?? []).flatMap((s) => s.cells));
  const enemyCells = new Set((enemyFleet ?? []).flatMap((s) => s.cells));

  const ready = {};
  for (const pid of state.playerOrder) ready[pid] = state.fleets[pid] !== null;

  const enemySunk = (enemyFleet ?? [])
    .filter((s) => isSunk(s, myShotSet))
    .map((s) => ({ name: s.name, length: s.length, cells: s.cells }));

  let revealed = null;
  if (state.phase === 'RESULT') {
    revealed = {};
    for (const pid of state.playerOrder) {
      const other = opponentOf(state, pid);
      revealed[pid] = fleetWithHits(state.fleets[pid], new Set(other ? state.shots[other] ?? [] : []));
    }
  }

  return {
    phase: state.phase,
    roundNumber: state.roundNumber,
    size: SIZE,
    fleetSpec: FLEET,
    playerOrder: state.playerOrder,
    opponentId: enemyId,
    turnPlayerId: state.phase === 'PLAYING' ? state.turnPlayerId : null,
    ready,
    myFleet: fleetWithHits(myFleet, incomingSet),
    incoming: incomingList.map((index) => ({ index, hit: myCells.has(index) })),
    myShots: (state.shots[playerId] ?? []).map((index) => ({ index, hit: enemyCells.has(index) })),
    enemySunk,
    enemyShipsRemaining: enemyFleet ? enemyFleet.length - enemySunk.length : FLEET.length,
    lastShot: state.lastShot,
    winnerId: state.winnerId,
    abortedReason: state.abortedReason,
    revealed,
    scores: Object.fromEntries(state.scores),
  };
}

export function isOver(state) {
  return state?.phase === 'RESULT';
}

/**
 * Two-player game: anyone leaving ends the match. Fleets stay in the state so
 * the result sheet can still show both grids; a finished round keeps its winner.
 */
export function onPlayerLeft(state, _playerId) {
  const finished = state.phase === 'RESULT';
  return {
    action: 'END_MATCH',
    code: 'OPPONENT_LEFT',
    messageSuffix: 'left the game. Match ended.',
    state: {
      ...state,
      phase: 'RESULT',
      turnPlayerId: null,
      winnerId: finished ? state.winnerId : null,
      abortedReason: 'Opponent left the match.',
    },
  };
}
