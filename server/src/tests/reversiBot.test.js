import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as reversi from '../games/reversi/index.js';
import { countDiscs } from '../games/reversi/engine.js';
import { seededRng } from './seededRng.js';

const PLAYERS = [{ id: 'p1' }, { id: 'p2' }];

/** Play one full game like the bot runner does; every move goes through handleAction. */
function playGame(strategies, seed, roundNumber = 1, stats = null) {
  const rng = seededRng(seed);
  let state = reversi.init(PLAYERS, roundNumber > 1 ? { roundNumber: roundNumber - 1, scores: new Map() } : null);
  let guard = 0;
  while (state.phase === 'PLAYING') {
    assert.ok(guard++ < 200, 'game did not finish');
    const pid = state.turnPlayerId;
    const t0 = process.cpuUsage(); // CPU time, so a busy test machine does not skew it
    const action = strategies[pid](reversi.viewFor(state, pid), pid, rng);
    if (stats) {
      const used = process.cpuUsage(t0);
      stats.max = Math.max(stats.max, (used.user + used.system) / 1000);
    }
    const res = reversi.handleAction(state, pid, action);
    assert.equal(res.error, undefined, `move rejected: ${res.error}`);
    state = res.state;
  }
  return state;
}

const bot = (difficulty) => (view, pid, rng) => reversi.botAction(view, pid, difficulty, rng);

function stateWith(cells, toMove = 'p1') {
  const s = reversi.init(PLAYERS);
  const board = Array(64).fill(null);
  for (const [i, c] of Object.entries(cells)) board[Number(i)] = c;
  return { ...s, board, counts: countDiscs(board), colors: { p1: 'B', p2: 'W' }, turnPlayerId: toMove };
}

describe('Reversi bot', () => {
  it('random bot vs bot games always finish with only legal moves (every difficulty)', () => {
    const games = { easy: 40, medium: 20, hard: 1 };
    for (const d of ['easy', 'medium', 'hard']) {
      const stats = { max: 0 };
      for (let seed = 1; seed <= games[d]; seed++) {
        const end = playGame({ p1: bot(d), p2: bot(d) }, seed, (seed % 2) + 1, stats);
        assert.equal(end.phase, 'RESULT');
      }
      assert.ok(stats.max < 200, `${d}: slowest move used ${stats.max} ms of CPU`);
    }
  });

  it('medium always grabs an available corner', () => {
    // B can play the corner 0 (flipping 9) or the edge square 3.
    const state = stateWith({ 9: 'W', 18: 'B', 4: 'W', 5: 'B', 27: 'W', 36: 'B' });
    for (let seed = 1; seed <= 20; seed++) {
      const action = reversi.botAction(reversi.viewFor(state, 'p1'), 'p1', 'medium', seededRng(seed));
      assert.equal(action.payload.index, 0);
    }
  });

  it('hard plays legal moves in sparse endgames and takes a forced single option', () => {
    // Two candidate moves (2 and 56) on a near-empty board.
    const state = stateWith({ 0: 'B', 1: 'W', 40: 'B', 48: 'W' });
    for (let seed = 1; seed <= 5; seed++) {
      const action = reversi.botAction(reversi.viewFor(state, 'p1'), 'p1', 'hard', seededRng(seed));
      const res = reversi.handleAction(state, 'p1', action);
      assert.ok(res.state, res.error);
    }
    // A forced single option is returned instantly and legally.
    const forced = stateWith({ 0: 'B', 1: 'W' });
    assert.equal(reversi.botAction(reversi.viewFor(forced, 'p1'), 'p1', 'hard', seededRng(1)).payload.index, 2);
  });

  it('hard beats easy and medium beats easy most of the time', () => {
    let hardWins = 0;
    for (let seed = 1; seed <= 2; seed++) {
      const round = (seed % 2) + 1;
      const end = playGame({ p1: bot('hard'), p2: bot('easy') }, seed, round);
      if (end.winnerId === 'p1') hardWins++;
    }
    assert.equal(hardWins, 2, `hard won only ${hardWins}/2`);

    let mediumWins = 0;
    for (let seed = 1; seed <= 30; seed++) {
      const end = playGame({ p1: bot('medium'), p2: bot('easy') }, seed, (seed % 2) + 1);
      if (end.winnerId === 'p1') mediumWins++;
    }
    assert.ok(mediumWins >= 20, `medium won only ${mediumWins}/30`);
  });

  it('returns null when it is not its turn or the game is over', () => {
    const state = reversi.init(PLAYERS);
    assert.equal(reversi.botAction(reversi.viewFor(state, 'p2'), 'p2', 'hard', Math.random), null);
    const end = playGame({ p1: bot('easy'), p2: bot('easy') }, 3);
    assert.equal(reversi.botAction(reversi.viewFor(end, 'p1'), 'p1', 'medium', Math.random), null);
  });
});
