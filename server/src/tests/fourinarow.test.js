import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  ALLOWED_BOARD_SIZES,
  BOARD_SIZES,
  findLineThrough,
  landingRow,
  legalColumns,
  normalizeBoardSize,
} from '../games/fourinarow/engine.js';
import * as fiar from '../games/fourinarow/index.js';
import { validateBots } from '../games/index.js';

const PLAYERS = [
  { id: 'p1', name: 'Alice' },
  { id: 'p2', name: 'Bob' },
];

/** Play a list of columns, alternating from whoever starts; asserts each drop is accepted. */
function playColumns(state, cols) {
  for (const col of cols) {
    const res = fiar.handleAction(state, state.turnPlayerId, { type: 'drop', payload: { col } });
    assert.equal(res.error, undefined, res.error);
    state = res.state;
  }
  return state;
}

/** A full 7×6 board with no four in a row (pattern by column pairs and rows). */
function drawPattern(cols, rows) {
  const board = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) board.push((Math.floor(c / 2) + r) % 2 ? 'p1' : 'p2');
  return board;
}

describe('Drop Four engine', () => {
  it('finds wins in all four directions', () => {
    const cols = 7;
    const rows = 6;
    const lines = {
      horizontal: [35, 36, 37, 38],
      vertical: [14, 21, 28, 35],
      diagonalDown: [14, 22, 30, 38],
      diagonalUp: [17, 23, 29, 35],
    };
    for (const [name, line] of Object.entries(lines)) {
      const board = Array(cols * rows).fill(null);
      for (const i of line) board[i] = 'p1';
      for (const i of line) {
        assert.deepEqual(findLineThrough(board, cols, rows, i), line, `${name} through ${i}`);
      }
    }
  });

  it('does not report three in a row or mixed lines', () => {
    const board = Array(42).fill(null);
    board[35] = board[36] = board[37] = 'p1';
    board[38] = 'p2';
    assert.equal(findLineThrough(board, 7, 6, 36), null);
    assert.equal(findLineThrough(board, 7, 6, 0), null);
  });

  it('applies gravity and reports full columns', () => {
    const board = Array(42).fill(null);
    assert.equal(landingRow(board, 7, 6, 3), 5);
    board[5 * 7 + 3] = 'p1';
    assert.equal(landingRow(board, 7, 6, 3), 4);
    for (let r = 0; r < 6; r++) board[r * 7 + 0] = 'p2';
    assert.equal(landingRow(board, 7, 6, 0), -1);
    assert.deepEqual(legalColumns(board, 7), [1, 2, 3, 4, 5, 6]);
  });

  it('normalizes the board size option', () => {
    assert.equal(normalizeBoardSize('8x7'), '8x7');
    assert.equal(normalizeBoardSize('4x4'), '7x6');
    assert.equal(normalizeBoardSize(undefined), '7x6');
  });
});

describe('Drop Four plugin', () => {
  it('meets the registry contract (meta, init, view, unknown action, opening bot moves)', () => {
    const { meta } = fiar;
    assert.equal(meta.id, 'fourinarow');
    for (const key of ['name', 'tagline', 'icon']) assert.equal(typeof meta[key], 'string');
    assert.equal(meta.minPlayers, 2);
    assert.equal(meta.maxPlayers, 2);
    assert.doesNotThrow(() => validateBots(fiar));
    const opt = meta.options.find((o) => o.id === 'boardSize');
    assert.deepEqual(opt.choices, ALLOWED_BOARD_SIZES);
    assert.ok(opt.choices.includes(opt.default));
    for (const c of opt.choices) assert.equal(typeof opt.choiceLabels[c], 'string');

    const players = Array.from({ length: meta.minPlayers }, (_, i) => ({ id: `p${i + 1}` }));
    const state = fiar.init(players);
    assert.ok(state && typeof state === 'object');
    assert.ok(fiar.viewFor(state, 'p1') && typeof fiar.viewFor(state, 'p1') === 'object');
    const bad = fiar.handleAction(state, 'p1', { type: '__unknown__' });
    assert.equal(typeof bad.error, 'string');

    for (const difficulty of meta.bots.difficulties) {
      const s = fiar.init(players);
      const actor = s.turnPlayerId;
      const action = fiar.botAction(fiar.viewFor(s, actor), actor, difficulty, Math.random);
      assert.equal(fiar.handleAction(s, actor, action).error, undefined, difficulty);
    }
  });

  it('uses the board size option and falls back to 7×6', () => {
    for (const size of ALLOWED_BOARD_SIZES) {
      const s = fiar.init(PLAYERS, null, { boardSize: size });
      assert.equal(s.cols, BOARD_SIZES[size].cols);
      assert.equal(s.rows, BOARD_SIZES[size].rows);
      assert.equal(s.board.length, s.cols * s.rows);
    }
    const fallback = fiar.init(PLAYERS, null, { boardSize: 'huge' });
    assert.equal(fallback.boardSize, '7x6');
    assert.equal(fiar.init(PLAYERS).board.length, 42);
  });

  it('drops discs to the lowest free cell', () => {
    let state = fiar.init(PLAYERS);
    state = playColumns(state, [3, 3, 3]);
    assert.equal(state.board[5 * 7 + 3], 'p1');
    assert.equal(state.board[4 * 7 + 3], 'p2');
    assert.equal(state.board[3 * 7 + 3], 'p1');
    assert.deepEqual(state.lastMove, { col: 3, row: 3, index: 24, playerId: 'p1' });
    assert.equal(state.turnPlayerId, 'p2');
  });

  it('rejects wrong turn, bad columns, full columns and moves after the end', () => {
    let state = fiar.init(PLAYERS);
    assert.ok(fiar.handleAction(state, 'p2', { type: 'drop', payload: { col: 0 } }).error);
    for (const col of [-1, 7, 1.5, '3', null]) {
      assert.ok(fiar.handleAction(state, 'p1', { type: 'drop', payload: { col } }).error, `col ${col}`);
    }
    assert.ok(fiar.handleAction(state, 'p1', { type: 'drop' }).error);
    assert.ok(fiar.handleAction(state, 'p1', null).error);

    state = playColumns(state, [0, 0, 0, 0, 0, 0]);
    const full = fiar.handleAction(state, 'p1', { type: 'drop', payload: { col: 0 } });
    assert.equal(full.error, 'That column is full.');

    // p1 wins along the bottom row with columns 2–5 (p2 stacks on 6).
    state = playColumns(state, [2, 6, 3, 6, 4, 6, 5]);
    assert.deepEqual(state.winLine, [37, 38, 39, 40]);
    assert.equal(state.phase, 'RESULT');
    assert.ok(fiar.handleAction(state, 'p2', { type: 'drop', payload: { col: 5 } }).error);
  });

  it('does not mutate the previous state', () => {
    const state = fiar.init(PLAYERS);
    const before = JSON.stringify({ ...state, scores: [...state.scores] });
    fiar.handleAction(state, 'p1', { type: 'drop', payload: { col: 2 } });
    assert.equal(JSON.stringify({ ...state, scores: [...state.scores] }), before);
  });

  it('plays vertical, horizontal and diagonal wins through handleAction and scores them', () => {
    // Vertical: p1 stacks column 0.
    let s = playColumns(fiar.init(PLAYERS), [0, 1, 0, 1, 0, 1, 0]);
    assert.equal(s.winnerId, 'p1');
    assert.deepEqual(s.winLine, [14, 21, 28, 35]);
    assert.equal(s.scores.get('p1'), 1);
    assert.equal(s.turnPlayerId, null);
    assert.equal(fiar.isOver(s), true);

    // Diagonal (rising to the right) for p1.
    s = playColumns(fiar.init(PLAYERS), [0, 1, 1, 2, 2, 3, 2, 3, 3, 6, 3]);
    assert.equal(s.winnerId, 'p1');
    assert.deepEqual(s.winLine, [17, 23, 29, 35]);

    // Diagonal (falling to the right) for p1.
    s = playColumns(fiar.init(PLAYERS), [6, 5, 5, 4, 4, 3, 4, 3, 3, 0, 3]);
    assert.equal(s.winnerId, 'p1');
    assert.deepEqual(s.winLine, [17, 25, 33, 41]);
  });

  it('declares a draw on a full board without changing scores', () => {
    const base = fiar.init(PLAYERS);
    const board = drawPattern(7, 6);
    const lastOwner = board[0];
    board[0] = null; // top-left cell is the final move
    const state = { ...base, board, moveCount: 41, turnPlayerId: lastOwner };
    const res = fiar.handleAction(state, lastOwner, { type: 'drop', payload: { col: 0 } });
    assert.equal(res.state.phase, 'RESULT');
    assert.equal(res.state.isDraw, true);
    assert.equal(res.state.winnerId, null);
    assert.equal(res.state.turnPlayerId, null);
    assert.equal(res.state.scores.get('p1'), 0);
    assert.equal(res.state.scores.get('p2'), 0);
  });

  it('alternates the first player across rounds and keeps scores, colours and board size', () => {
    let r1 = fiar.init(PLAYERS, null, { boardSize: '9x7' });
    assert.equal(r1.turnPlayerId, 'p1');
    r1 = playColumns(r1, [0, 1, 0, 1, 0, 1, 0]);
    const r2 = fiar.init(PLAYERS, r1);
    assert.equal(r2.turnPlayerId, 'p2');
    assert.equal(r2.scores.get('p1'), 1);
    assert.deepEqual(r2.colors, { p1: 1, p2: 2 });
    assert.equal(r2.boardSize, '9x7');
    const r3 = fiar.init(PLAYERS, r2);
    assert.equal(r3.turnPlayerId, 'p1');
    assert.equal(r3.roundNumber, 3);
  });

  it('ends the match when the opponent leaves', () => {
    const state = fiar.init(PLAYERS);
    const res = fiar.onPlayerLeft(state, 'p2');
    assert.equal(res.action, 'END_MATCH');
    assert.equal(res.state.phase, 'RESULT');
    assert.equal(res.state.turnPlayerId, null);
    assert.equal(res.state.abortedReason, 'Opponent left the match.');
  });

  it('view exposes the public board and the viewer colour', () => {
    const state = playColumns(fiar.init(PLAYERS), [3]);
    const view = fiar.viewFor(state, 'p2');
    assert.equal(view.myColor, 2);
    assert.equal(view.board[38], 'p1');
    assert.deepEqual(view.scores, { p1: 0, p2: 0 });
    assert.doesNotThrow(() => JSON.stringify(view));
  });
});
