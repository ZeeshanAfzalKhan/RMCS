import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as ttt from '../games/tictactoe/index.js';
import { winningMoves } from '../games/tictactoe/bot.js';
import { seededRng } from './seededRng.js';
import { cpuTimed } from './cpuTime.js';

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

describe('Tic-Tac-Toe bot on 4×4', () => {
  function play4(strategies, seed, xFirst = 'p1') {
    const rng = seededRng(seed);
    let state = ttt.init(PLAYERS, xFirst === 'p2' ? { roundNumber: 1, scores: new Map() } : null, { boardSize: 4 });
    while (state.phase === 'PLAYING') {
      const pid = state.turnPlayerId;
      const action = strategies[pid](ttt.viewFor(state, pid), pid, rng);
      const res = ttt.handleAction(state, pid, action);
      assert.equal(res.error, undefined, `move rejected: ${res.error}`);
      state = res.state;
    }
    return state;
  }

  it('every difficulty plays only legal moves to a finished game', () => {
    for (const d of ['easy', 'medium', 'hard']) {
      for (let seed = 1; seed <= 3; seed++) {
        const end = play4({ p1: bot(d), p2: randomPlayer }, seed);
        assert.equal(end.phase, 'RESULT');
      }
    }
  });

  it('medium and hard complete their own four and block the opponent', () => {
    // X to move: X X X . on the top row → win at 3.
    const s1 = { ...stateFrom('XXX.OO.O........'.slice(0, 16)), size: 4 };
    s1.board = [...'XXX.OO.O........'].map((c) => (c === '.' ? null : c));
    for (const d of ['medium', 'hard']) {
      assert.equal(ttt.botAction(ttt.viewFor(s1, 'p1'), 'p1', d, seededRng(1)).payload.index, 3);
    }
    // X to move, O threatens column 3 (3,7,11 → 15).
    const s2 = { ...stateFrom('X..OX..O...O.X..'), size: 4 };
    for (const d of ['medium', 'hard']) {
      assert.equal(ttt.botAction(ttt.viewFor(s2, 'p1'), 'p1', d, seededRng(2)).payload.index, 15);
    }
  });

  it('hard never loses to random or medium, from either seat', () => {
    for (let seed = 1; seed <= 12; seed++) {
      for (const first of ['p1', 'p2']) {
        const opp = seed % 2 ? randomPlayer : bot('medium');
        const end = play4({ p1: bot('hard'), p2: opp }, seed, first);
        assert.notEqual(end.winnerId, 'p2', `hard lost (seed ${seed}, ${first} first)`);
      }
    }
  });

  it('hard vs hard is a draw', () => {
    const end = play4({ p1: bot('hard'), p2: bot('hard') }, 7);
    assert.equal(end.isDraw, true);
  });

  it('a hard move stays inside the time budget', () => {
    const s = ttt.init(PLAYERS, null, { boardSize: 4 });
    const after = ttt.handleAction(s, 'p1', { type: 'move', payload: { index: 5 } }).state;
    const { ms } = cpuTimed(() => ttt.botAction(ttt.viewFor(after, 'p2'), 'p2', 'hard', seededRng(3)));
    assert.ok(ms < 250, `took ${ms} ms CPU`);
  });
});
