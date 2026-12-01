import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as ttt from '../games/tictactoe/index.js';
import { winningMoves } from '../games/tictactoe/bot.js';
import { seededRng } from './seededRng.js';

const PLAYERS = [{ id: 'p1' }, { id: 'p2' }];

/** Play one full game; every move goes through the real handleAction. */
function playGame(strategies, seed, roundNumber = 1) {
  const rng = seededRng(seed);
  let state = ttt.init(PLAYERS, roundNumber > 1 ? { roundNumber: roundNumber - 1, scores: new Map() } : null);
  while (state.phase === 'PLAYING') {
    const pid = state.turnPlayerId;
    const action = strategies[pid](ttt.viewFor(state, pid), pid, rng);
    const res = ttt.handleAction(state, pid, action);
    assert.equal(res.error, undefined, `move rejected: ${res.error}`);
    state = res.state;
  }
  return state;
}

const randomPlayer = (view, _pid, rng) => {
  const free = view.board.map((c, i) => (c === null ? i : -1)).filter((i) => i >= 0);
  return { type: 'move', payload: { index: free[Math.floor(rng() * free.length)] } };
};
const bot = (difficulty) => (view, pid, rng) => ttt.botAction(view, pid, difficulty, rng);

/** Build a mid-game state from a board string like "XX.O.O..." with X to move. */
function stateFrom(boardStr, toMove = 'p1') {
  const s = ttt.init(PLAYERS);
  return {
    ...s,
    board: [...boardStr].map((c) => (c === '.' ? null : c)),
    symbols: { p1: 'X', p2: 'O' },
    turnPlayerId: toMove,
  };
}

describe('Tic-Tac-Toe bot', () => {
  it('hard never loses against a random player (400 seeded games, both seats)', () => {
    for (let seed = 1; seed <= 400; seed++) {
      const round = (seed % 2) + 1; // alternate who starts
      const end = playGame({ p1: bot('hard'), p2: randomPlayer }, seed, round);
      assert.notEqual(end.winnerId, 'p2', `hard lost on seed ${seed}`);
    }
  });

  it('hard vs hard always draws', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const end = playGame({ p1: bot('hard'), p2: bot('hard') }, seed);
      assert.equal(end.isDraw, true);
    }
  });

  it('medium always takes an immediate win', () => {
    const cases = ['XX.OO....', 'X..X...OO', 'X.O.X.O..', 'OO.XX....'];
    for (const b of cases) {
      const state = stateFrom(b);
      for (let seed = 1; seed <= 20; seed++) {
        const action = ttt.botAction(ttt.viewFor(state, 'p1'), 'p1', 'medium', seededRng(seed));
        const res = ttt.handleAction(state, 'p1', action);
        assert.equal(res.state.winnerId, 'p1', `missed win on ${b}`);
      }
    }
  });

  it('medium always blocks when it cannot win', () => {
    const cases = ['OO.X.....', 'O..O...X.', '..O.O..X.', '.X..O...O'];
    for (const b of cases) {
      const state = stateFrom(b);
      const threats = winningMoves(state.board, 'O');
      assert.ok(threats.length > 0);
      for (let seed = 1; seed <= 20; seed++) {
        const action = ttt.botAction(ttt.viewFor(state, 'p1'), 'p1', 'medium', seededRng(seed));
        assert.ok(threats.includes(action.payload.index), `did not block on ${b}`);
      }
    }
  });

  it('medium prefers center, then corners, then edges', () => {
    const view = ttt.viewFor(stateFrom('.........'), 'p1');
    assert.equal(ttt.botAction(view, 'p1', 'medium', seededRng(3)).payload.index, 4);
    const view2 = ttt.viewFor(stateFrom('....O....'), 'p1');
    for (let seed = 1; seed <= 20; seed++) {
      assert.ok([0, 2, 6, 8].includes(ttt.botAction(view2, 'p1', 'medium', seededRng(seed)).payload.index));
    }
  });

  it('easy plays only legal moves and its games complete', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const end = playGame({ p1: bot('easy'), p2: randomPlayer }, seed);
      assert.equal(end.phase, 'RESULT');
    }
  });

  it('every difficulty is accepted by the real handleAction in every position', () => {
    for (const d of ['easy', 'medium', 'hard']) {
      for (let seed = 1; seed <= 50; seed++) {
        playGame({ p1: bot(d), p2: bot(d) }, seed); // playGame asserts acceptance
      }
    }
  });

  it('returns null when the game is over', () => {
    const end = playGame({ p1: bot('hard'), p2: bot('hard') }, 1);
    assert.equal(ttt.botAction(ttt.viewFor(end, 'p1'), 'p1', 'hard', Math.random), null);
  });
});
