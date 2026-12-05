import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as fiar from '../games/fourinarow/index.js';
import { toPosition, winningColumns } from '../games/fourinarow/bot.js';
import { seededRng } from './seededRng.js';

const PLAYERS = [{ id: 'p1' }, { id: 'p2' }];
const DIFFICULTIES = ['easy', 'medium', 'hard'];

/** Play one full game; every move goes through the real handleAction. */
function playGame(strategies, seed, { boardSize = '7x6', roundNumber = 1 } = {}) {
  const rng = seededRng(seed);
  const prev = roundNumber > 1 ? { roundNumber: roundNumber - 1, scores: new Map() } : null;
  let state = fiar.init(PLAYERS, prev, { boardSize });
  while (state.phase === 'PLAYING') {
    const pid = state.turnPlayerId;
    const action = strategies[pid](fiar.viewFor(state, pid), pid, rng);
    const res = fiar.handleAction(state, pid, action);
    assert.equal(res.error, undefined, `move rejected: ${res.error}`);
    state = res.state;
  }
  return state;
}

const randomPlayer = (view, _pid, rng) => {
  const open = [];
  for (let c = 0; c < view.cols; c++) if (view.board[c] === null) open.push(c);
  return { type: 'drop', payload: { col: open[Math.floor(rng() * open.length)] } };
};
const bot = (difficulty) => (view, pid, rng) => fiar.botAction(view, pid, difficulty, rng);

/**
 * Mid-game 7×6 state from six row strings (top first): X = p1, O = p2.
 * `toMove` is whose turn it is.
 */
function stateFrom(rows, toMove = 'p1') {
  const s = fiar.init(PLAYERS);
  const board = rows.join('').split('').map((ch) => (ch === 'X' ? 'p1' : ch === 'O' ? 'p2' : null));
  return { ...s, board, turnPlayerId: toMove, moveCount: board.filter(Boolean).length };
}

const EMPTY = '.......';

describe('Drop Four bot', () => {
  it('medium and hard always take an immediate win', () => {
    const cases = [
      [EMPTY, EMPTY, EMPTY, EMPTY, EMPTY, 'XXX.OO.'], // horizontal
      [EMPTY, EMPTY, EMPTY, 'X......', 'XO.....', 'XOO....'], // vertical
      [EMPTY, EMPTY, EMPTY, '..XO...', '.XOO...', 'XOOX..X'], // diagonal at col 3
    ];
    for (const rows of cases) {
      const state = stateFrom(rows);
      for (const d of ['medium', 'hard']) {
        for (let seed = 1; seed <= 5; seed++) {
          const action = fiar.botAction(fiar.viewFor(state, 'p1'), 'p1', d, seededRng(seed));
          const res = fiar.handleAction(state, 'p1', action);
          assert.equal(res.state.winnerId, 'p1', `${d} missed win on ${rows.at(-1)}`);
        }
      }
    }
  });

  it('medium and hard block the opponent’s immediate win', () => {
    const cases = [
      [[EMPTY, EMPTY, EMPTY, EMPTY, 'X......', 'OOO.X..'], 3],
      [[EMPTY, EMPTY, EMPTY, '.O.....', '.O....X', 'XO...XX'], 1],
    ];
    for (const [rows, col] of cases) {
      const state = stateFrom(rows);
      for (const d of ['medium', 'hard']) {
        for (let seed = 1; seed <= 5; seed++) {
          const action = fiar.botAction(fiar.viewFor(state, 'p1'), 'p1', d, seededRng(seed));
          assert.equal(action.payload.col, col, `${d} did not block`);
        }
      }
    }
  });

  it('medium never plays under the opponent’s winning cell', () => {
    // O would win at row 4, col 3 once col 3's bottom cell is filled, so X must not fill it.
    const rows = [EMPTY, EMPTY, EMPTY, EMPTY, 'OOO.X..', 'XXO.XX.'];
    const state = stateFrom(rows);
    const view = fiar.viewFor(state, 'p1');
    const pos = toPosition(view, 'p1');
    assert.deepEqual(winningColumns(pos, 1), []);
    for (let seed = 1; seed <= 30; seed++) {
      const action = fiar.botAction(view, 'p1', 'medium', seededRng(seed));
      assert.notEqual(action.payload.col, 3, 'medium handed the opponent a win');
    }
  });

  it('medium prefers the centre on an empty board', () => {
    const view = fiar.viewFor(fiar.init(PLAYERS), 'p1');
    for (let seed = 1; seed <= 20; seed++) {
      const col = fiar.botAction(view, 'p1', 'medium', seededRng(seed)).payload.col;
      assert.ok([2, 3, 4].includes(col), `medium opened on column ${col}`);
    }
  });

  it('easy takes an available win only some of the time', () => {
    const state = stateFrom([EMPTY, EMPTY, EMPTY, EMPTY, EMPTY, 'XXX.OO.']);
    let wins = 0;
    for (let seed = 1; seed <= 200; seed++) {
      const action = fiar.botAction(fiar.viewFor(state, 'p1'), 'p1', 'easy', seededRng(seed));
      if (action.payload.col === 3) wins++;
    }
    assert.ok(wins > 70 && wins < 170, `easy took the win ${wins}/200 times`);
  });

  it('hard never loses to a random player and beats medium most of the time', () => {
    for (let seed = 1; seed <= 6; seed++) {
      const end = playGame({ p1: bot('hard'), p2: randomPlayer }, seed, { roundNumber: (seed % 2) + 1 });
      assert.equal(end.winnerId, 'p1', `hard did not beat random on seed ${seed}`);
    }
    let hardWins = 0;
    for (let seed = 1; seed <= 4; seed++) {
      const end = playGame({ p1: bot('hard'), p2: bot('medium') }, seed, { roundNumber: (seed % 2) + 1 });
      if (end.winnerId === 'p1') hardWins++;
    }
    assert.ok(hardWins >= 3, `hard beat medium only ${hardWins}/4`);
  });

  it('hard answers within 200 ms', () => {
    const state = stateFrom([EMPTY, EMPTY, EMPTY, '...O...', '..XO...', '..XXO..']);
    const t = Date.now();
    fiar.botAction(fiar.viewFor(state, 'p1'), 'p1', 'hard', seededRng(1));
    assert.ok(Date.now() - t < 200, `took ${Date.now() - t} ms`);
  });

  it('random bot vs bot games always finish with only legal moves, at every difficulty and size', () => {
    for (const d of DIFFICULTIES) {
      const seeds = d === 'hard' ? 2 : 15;
      for (const boardSize of ['7x6', '8x7', '9x7']) {
        for (let seed = 1; seed <= seeds; seed++) {
          const vsRandom = playGame({ p1: bot(d), p2: randomPlayer }, seed, { boardSize, roundNumber: seed });
          assert.equal(vsRandom.phase, 'RESULT');
          if (d !== 'hard' || boardSize === '7x6') {
            const selfPlay = playGame({ p1: bot(d), p2: bot(d) }, seed, { boardSize });
            assert.equal(selfPlay.phase, 'RESULT');
          }
        }
      }
    }
  });

  it('returns null when it is not the bot’s turn or the game is over', () => {
    const state = fiar.init(PLAYERS);
    assert.equal(fiar.botAction(fiar.viewFor(state, 'p2'), 'p2', 'hard', Math.random), null);
    const end = playGame({ p1: bot('medium'), p2: bot('medium') }, 3);
    for (const d of DIFFICULTIES) assert.equal(fiar.botAction(fiar.viewFor(end, 'p1'), 'p1', d, Math.random), null);
  });
});
