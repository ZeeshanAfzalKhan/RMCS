/*
 * A practice round of Raja Mantri Chor Sipahi against three pretend players,
 * for the tutorial. Pure state, no server. Views have the same shape as the
 * real plugin's viewFor(), and tutorials.test.js checks that the scoring
 * matches server/src/games/rmcs/engine.js.
 */
export const ME = 'me';
export const PRETEND_PLAYERS = [
  { id: 'p1', name: 'Asha' },
  { id: 'p2', name: 'Kabir' },
  { id: 'p3', name: 'Meera' },
];
const IDS = [ME, ...PRETEND_PLAYERS.map((p) => p.id)];

// You start as the Sipahi, the role with a decision to make, then try the rest.
const MY_ROLES = ['Sipahi', 'Chor', 'Mantri', 'Raja'];

/** Deal a round; pass the finished one to carry its scores forward. */
export function deal(previous = null, rng = Math.random) {
  const roundNumber = (previous?.roundNumber ?? 0) + 1;
  const mine = MY_ROLES[(roundNumber - 1) % MY_ROLES.length];
  const rest = MY_ROLES.filter((r) => r !== mine);
  for (let i = rest.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [rest[i], rest[j]] = [rest[j], rest[i]];
  }
  return {
    phase: 'VIEWING',
    roundNumber,
    roles: Object.fromEntries(IDS.map((id, i) => [id, i === 0 ? mine : rest[i - 1]])),
    scores: previous?.scores ?? Object.fromEntries(IDS.map((id) => [id, 0])),
    looked: false,
    roundResult: null,
  };
}

export const holderOf = (state, role) => IDS.find((id) => state.roles[id] === role);

/** The two players the Sipahi has to choose between. */
export const suspects = (state) => IDS.filter((id) => ['Mantri', 'Chor'].includes(state.roles[id]));

export const look = (state) => (state.phase === 'VIEWING' ? { ...state, looked: true } : state);

/** The pretend players have looked too: the Raja and the Sipahi are revealed. */
export const reveal = (state) => (state.phase === 'VIEWING' && state.looked ? { ...state, phase: 'GUESSING' } : state);

export function guess(state, targetId) {
  if (state.phase !== 'GUESSING' || !suspects(state).includes(targetId)) return state;
  const correct = state.roles[targetId] === 'Chor';
  const points = { Raja: 1000, Mantri: 800, Sipahi: correct ? 500 : 0, Chor: correct ? 0 : 500 };
  const deltas = Object.fromEntries(IDS.map((id) => [id, points[state.roles[id]]]));
  const scores = Object.fromEntries(IDS.map((id) => [id, state.scores[id] + deltas[id]]));
  const outcome = correct ? 'Sipahi caught the Chor! +500 to Sipahi.' : 'Sipahi guessed wrong! Chor stole 500 points!';
  return { ...state, phase: 'RESULT', scores, roundResult: { roles: state.roles, outcome, scores, deltas, correct } };
}

/** What the learner sees. */
export function viewOf(state) {
  const revealed = state.phase !== 'VIEWING';
  return {
    phase: state.phase,
    roundNumber: state.roundNumber,
    myRole: state.roles[ME],
    hasViewedMe: state.looked,
    hasViewedCount: state.looked ? IDS.length - 1 : 0,
    rajaId: revealed ? holderOf(state, 'Raja') : null,
    sipahiId: revealed ? holderOf(state, 'Sipahi') : null,
    scores: state.scores,
    roundResult: state.roundResult,
  };
}
