import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { WIN_LINES, checkWinner, isBoardFull } from '../games/tictactoe/engine.js';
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
