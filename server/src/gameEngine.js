import { randomInt } from 'crypto';

export const ROLES = ['Raja', 'Mantri', 'Sipahi', 'Chor'];

/**
 * Fisher-Yates shuffle using crypto.randomInt for fairness.
 * Returns a new array; does not mutate the input.
 */
export function shuffleRoles(roles = ROLES) {
  const arr = [...roles];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = randomInt(0, i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Assign shuffled roles to player IDs.
 * Returns Map<playerId, role>
 */
export function assignRoles(playerIds) {
  const shuffled = shuffleRoles(ROLES);
  const map = new Map();
  playerIds.forEach((id, idx) => map.set(id, shuffled[idx]));
  return map;
}

/**
 * Compute score deltas for a completed round.
 *
 * @param {Map<string,string>} roleMap   playerId -> role
 * @param {string} sipahiGuess           playerId that Sipahi guessed
 * @returns {{ deltas: Map<string,number>, outcome: string, correct: boolean }}
 */
export function computeScores(roleMap, sipahiGuess) {
  const deltas = new Map();
  let chorId = null;
  let sipahiId = null;

  for (const [pid, role] of roleMap) {
    if (role === 'Chor') chorId = pid;
    if (role === 'Sipahi') sipahiId = pid;
    deltas.set(pid, 0);
  }

  // Raja and Mantri always get their points
  for (const [pid, role] of roleMap) {
    if (role === 'Raja') deltas.set(pid, 1000);
    if (role === 'Mantri') deltas.set(pid, 800);
  }

  const correct = sipahiGuess === chorId;

  if (correct) {
    deltas.set(sipahiId, 500);
    deltas.set(chorId, 0);
  } else {
    deltas.set(sipahiId, 0);
    deltas.set(chorId, 500);
  }

  const outcome = correct
    ? 'Sipahi caught the Chor! +500 to Sipahi.'
    : 'Sipahi guessed wrong! Chor stole 500 points!';

  return { deltas, outcome, correct };
}

/**
 * Apply deltas to existing cumulative scores.
 * Returns a new Map.
 */
export function applyDeltas(scores, deltas) {
  const next = new Map(scores);
  for (const [pid, delta] of deltas) {
    next.set(pid, (next.get(pid) ?? 0) + delta);
  }
  return next;
}

/**
 * Phase transition helper.
 */
export function nextPhase(current) {
  const transitions = {
    LOBBY: 'DEALING',
    DEALING: 'VIEWING',
    VIEWING: 'GUESSING',
    GUESSING: 'RESULT',
    RESULT: 'DEALING',
  };
  return transitions[current] ?? current;
}
