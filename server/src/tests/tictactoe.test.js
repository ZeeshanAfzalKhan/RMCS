import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { WIN_LINES, winLines, checkWinner, isBoardFull } from '../games/tictactoe/engine.js';
import * as ttt from '../games/tictactoe/index.js';

const PLAYERS = [
  { id: 'p1', name: 'Alice' },
  { id: 'p2', name: 'Bob' },
];

describe('Tic-Tac-Toe engine', () => {
  it('detects all 8 winning lines for X and O', () => {
    assert.equal(WIN_LINES.length, 8);
    for (const symbol of ['X', 'O']) {
      for (const line of WIN_LINES) {
        const board = Array(9).fill(null);
        for (const idx of line) board[idx] = symbol;
        const result = checkWinner(board);
        assert.ok(result, `Expected win for ${symbol} on line ${line}`);
        assert.equal(result.winnerSymbol, symbol);
        assert.deepEqual(result.line, line);
      }
    }
  });

  it('detects a draw when board is full with no winner', () => {
    const drawBoard = ['X', 'O', 'X', 'X', 'O', 'O', 'O', 'X', 'X'];
    assert.equal(checkWinner(drawBoard), null);
    assert.equal(isBoardFull(drawBoard), true);
  });
});

describe('Tic-Tac-Toe plugin', () => {
  it('rejects wrong turn, out-of-bounds, and occupied cell moves', () => {
    let state = ttt.init(PLAYERS);
    const first = state.turnPlayerId;
    const second = PLAYERS.find((p) => p.id !== first).id;

    // Wrong turn
    const wrongTurn = ttt.handleAction(state, second, { type: 'move', payload: { index: 0 } });
    assert.ok(wrongTurn.error);

    // Out of bounds
    const oobNeg = ttt.handleAction(state, first, { type: 'move', payload: { index: -1 } });
    const oobHigh = ttt.handleAction(state, first, { type: 'move', payload: { index: 9 } });
    const nonInt = ttt.handleAction(state, first, { type: 'move', payload: { index: 1.5 } });
    assert.ok(oobNeg.error);
    assert.ok(oobHigh.error);
    assert.ok(nonInt.error);

    // Valid move
    const valid = ttt.handleAction(state, first, { type: 'move', payload: { index: 4 } });
    assert.ok(valid.state);
    state = valid.state;

    // Occupied cell
    const occupied = ttt.handleAction(state, second, { type: 'move', payload: { index: 4 } });
    assert.ok(occupied.error);
  });

  it('plays a full win and increments cumulative score', () => {
    let state = ttt.init(PLAYERS);
    const xPlayer = state.turnPlayerId;
    const oPlayer = PLAYERS.find((p) => p.id !== xPlayer).id;

    // X: 0, O: 3, X: 1, O: 4, X: 2 (top row win)
    const moves = [
      [xPlayer, 0],
      [oPlayer, 3],
      [xPlayer, 1],
      [oPlayer, 4],
      [xPlayer, 2],
    ];

    for (const [pid, index] of moves) {
      const res = ttt.handleAction(state, pid, { type: 'move', payload: { index } });
      assert.ok(res.state, res.error);
      state = res.state;
    }

    assert.equal(state.phase, 'RESULT');
    assert.equal(state.winnerId, xPlayer);
    assert.deepEqual(state.winLine, [0, 1, 2]);
    assert.equal(state.scores.get(xPlayer), 1);
    assert.equal(state.scores.get(oPlayer), 0);
    assert.equal(ttt.isOver(state), true);

    // Move after game over is rejected
    const afterEnd = ttt.handleAction(state, oPlayer, { type: 'move', payload: { index: 5 } });
    assert.ok(afterEnd.error);
  });

  it('plays a full draw without changing scores', () => {
    let state = ttt.init(PLAYERS);
    const x = state.turnPlayerId;
    const o = PLAYERS.find((p) => p.id !== x).id;

    // X O X / X O O / O X X -> draw
    const moves = [
      [x, 0], [o, 1], [x, 2],
      [o, 4], [x, 3], [o, 5],
      [x, 7], [o, 6], [x, 8],
    ];
    for (const [pid, index] of moves) {
      const res = ttt.handleAction(state, pid, { type: 'move', payload: { index } });
      assert.ok(res.state, res.error);
      state = res.state;
    }

    assert.equal(state.phase, 'RESULT');
    assert.equal(state.isDraw, true);
    assert.equal(state.winnerId, null);
    assert.equal(state.scores.get(x), 0);
    assert.equal(state.scores.get(o), 0);
  });

  it('alternates starting player across rounds and preserves scores', () => {
    const round1 = ttt.init(PLAYERS);
    assert.equal(round1.turnPlayerId, 'p1');
    assert.equal(round1.symbols.p1, 'X');

    const round2 = ttt.init(PLAYERS, round1);
    assert.equal(round2.turnPlayerId, 'p2');
    assert.equal(round2.symbols.p2, 'X');

    const round3 = ttt.init(PLAYERS, round2);
    assert.equal(round3.turnPlayerId, 'p1');
  });
});

describe('Tic-Tac-Toe 4×4', () => {
  const FOUR = { boardSize: 4 };

  it('generates the 10 winning lines of a 4×4 board (4 in a row)', () => {
    const lines = winLines(4);
    assert.equal(lines.length, 10);
    for (const line of lines) assert.equal(line.length, 4);
    assert.deepEqual(lines[8], [0, 5, 10, 15]);
    assert.deepEqual(lines[9], [3, 6, 9, 12]);
  });

  it('three in a row is not a win on 4×4; four is', () => {
    const board = Array(16).fill(null);
    board[0] = board[1] = board[2] = 'X';
    assert.equal(checkWinner(board), null);
    board[3] = 'X';
    assert.deepEqual(checkWinner(board).line, [0, 1, 2, 3]);

    const diag = Array(16).fill(null);
    for (const i of [3, 6, 9, 12]) diag[i] = 'O';
    assert.equal(checkWinner(diag).winnerSymbol, 'O');
  });

  it('init honours the option, defaults to 3×3 and keeps the size across rounds', () => {
    assert.equal(ttt.init(PLAYERS).board.length, 9);
    assert.equal(ttt.init(PLAYERS, null, { boardSize: 7 }).board.length, 9);
    const r1 = ttt.init(PLAYERS, null, FOUR);
    assert.equal(r1.size, 4);
    assert.equal(r1.board.length, 16);
    assert.equal(ttt.viewFor(r1, 'p1').size, 4);
    assert.equal(ttt.init(PLAYERS, r1).size, 4);
    assert.equal(ttt.init(PLAYERS, r1, { boardSize: 3 }).size, 3);
  });

  it('accepts indices 0–15 and rejects 16', () => {
    const s = ttt.init(PLAYERS, null, FOUR);
    assert.ok(ttt.handleAction(s, 'p1', { type: 'move', payload: { index: 15 } }).state);
    assert.ok(ttt.handleAction(s, 'p1', { type: 'move', payload: { index: 16 } }).error);
  });

  it('plays a column win and a full-board draw', () => {
    let s = ttt.init(PLAYERS, null, FOUR);
    // X takes column 0 (0,4,8,12); O plays 1,2,3.
    for (const [pid, index] of [['p1', 0], ['p2', 1], ['p1', 4], ['p2', 2], ['p1', 8], ['p2', 3], ['p1', 12]]) {
      s = ttt.handleAction(s, pid, { type: 'move', payload: { index } }).state;
    }
    assert.equal(s.phase, 'RESULT');
    assert.equal(s.winnerId, 'p1');
    assert.deepEqual(s.winLine, [0, 4, 8, 12]);

    // A drawn 4×4 position: no full line for either symbol.
    // X O X O / X O X O / O X O X / O X O X — fill in an order that never wins early.
    const target = 'XOXOXOXOOXOXOXOX';
    const xs = [...target].map((c, i) => (c === 'X' ? i : -1)).filter((i) => i >= 0);
    const os = [...target].map((c, i) => (c === 'O' ? i : -1)).filter((i) => i >= 0);
    s = ttt.init(PLAYERS, null, FOUR);
    for (let k = 0; k < 8; k++) {
      s = ttt.handleAction(s, 'p1', { type: 'move', payload: { index: xs[k] } }).state;
      if (k < 8) s = ttt.handleAction(s, 'p2', { type: 'move', payload: { index: os[k] } }).state;
    }
    assert.equal(s.phase, 'RESULT');
    assert.equal(s.isDraw, true);
    assert.equal(s.winnerId, null);
  });
});
