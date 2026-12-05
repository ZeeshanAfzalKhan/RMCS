import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { ALLOWED_GRID_SIZES, findLineThrough, normalizeGridSize } from '../games/gomoku/engine.js';
import * as gomoku from '../games/gomoku/index.js';
import { validateBots } from '../games/index.js';

const PLAYERS = [
  { id: 'p1', name: 'Alice' },
  { id: 'p2', name: 'Bob' },
];
const N = 15;
const at = (r, c, size = N) => r * size + c;

function place(state, index) {
  const res = gomoku.handleAction(state, state.turnPlayerId, { type: 'place', payload: { index } });
  assert.equal(res.error, undefined, res.error);
  return res.state;
}

/** Alternate black's `blackMoves` with white's `whiteMoves` (black first). */
function playMoves(state, blackMoves, whiteMoves) {
  for (let k = 0; k < blackMoves.length; k++) {
    state = place(state, blackMoves[k]);
    if (state.phase !== 'PLAYING') break;
    if (k < whiteMoves.length) state = place(state, whiteMoves[k]);
  }
  return state;
}

describe('Gomoku engine', () => {
  it('finds five in each direction', () => {
    const lines = {
      horizontal: [0, 1, 2, 3, 4].map((k) => at(7, 3 + k)),
      vertical: [0, 1, 2, 3, 4].map((k) => at(2 + k, 9)),
      diagonalDown: [0, 1, 2, 3, 4].map((k) => at(1 + k, 1 + k)),
      diagonalUp: [0, 1, 2, 3, 4].map((k) => at(10 - k, 2 + k)).sort((a, b) => a - b),
    };
    for (const [name, line] of Object.entries(lines)) {
      const board = Array(N * N).fill(null);
      for (const i of line) board[i] = 'p1';
      for (const i of line) assert.deepEqual(findLineThrough(board, N, i), line, `${name} through ${i}`);
    }
  });

  it('counts six or more as a win (free-style) and four as no win', () => {
    const board = Array(N * N).fill(null);
    for (let c = 0; c < 4; c++) board[at(0, c)] = 'p1';
    assert.equal(findLineThrough(board, N, at(0, 0)), null);
    board[at(0, 5)] = 'p1';
    board[at(0, 4)] = 'p1';
    assert.equal(findLineThrough(board, N, at(0, 4)).length, 6);
  });

  it('does not join stones across the board edge', () => {
    const board = Array(N * N).fill(null);
    for (const i of [at(0, 12), at(0, 13), at(0, 14), at(1, 0), at(1, 1)]) board[i] = 'p1';
    assert.equal(findLineThrough(board, N, at(0, 14)), null);
  });

  it('normalizes the grid size option', () => {
    assert.equal(normalizeGridSize(19), 19);
    assert.equal(normalizeGridSize('13'), 13);
    assert.equal(normalizeGridSize(11), 15);
    assert.equal(normalizeGridSize(undefined), 15);
  });
});

describe('Gomoku plugin', () => {
  it('meets the registry contract (meta, init, view, unknown action, opening bot moves)', () => {
    const { meta } = gomoku;
    assert.equal(meta.id, 'gomoku');
    for (const key of ['name', 'tagline', 'icon']) assert.equal(typeof meta[key], 'string');
    assert.equal(meta.minPlayers, 2);
    assert.equal(meta.maxPlayers, 2);
    assert.doesNotThrow(() => validateBots(gomoku));
    const opt = meta.options.find((o) => o.id === 'gridSize');
    assert.deepEqual(opt.choices, ALLOWED_GRID_SIZES);
    assert.equal(opt.default, 15);

    const players = Array.from({ length: meta.minPlayers }, (_, i) => ({ id: `p${i + 1}` }));
    const state = gomoku.init(players);
    assert.ok(state && typeof state === 'object');
    assert.ok(gomoku.viewFor(state, 'p1') && typeof gomoku.viewFor(state, 'p1') === 'object');
    assert.equal(typeof gomoku.handleAction(state, 'p1', { type: '__unknown__' }).error, 'string');

    for (const difficulty of meta.bots.difficulties) {
      const s = gomoku.init(players);
      const actor = s.turnPlayerId;
      const action = gomoku.botAction(gomoku.viewFor(s, actor), actor, difficulty, Math.random);
      assert.equal(gomoku.handleAction(s, actor, action).error, undefined, difficulty);
    }
  });

  it('uses the grid size option and falls back to 15×15', () => {
    for (const size of ALLOWED_GRID_SIZES) {
      const s = gomoku.init(PLAYERS, null, { gridSize: size });
      assert.equal(s.size, size);
      assert.equal(s.board.length, size * size);
    }
    assert.equal(gomoku.init(PLAYERS, null, { gridSize: 7 }).size, 15);
    assert.equal(gomoku.init(PLAYERS).size, 15);
  });

  it('rejects wrong turn, bad indices, occupied points and moves after the end', () => {
    let state = gomoku.init(PLAYERS);
    assert.ok(gomoku.handleAction(state, 'p2', { type: 'place', payload: { index: 0 } }).error);
    for (const index of [-1, N * N, 2.5, '4', null]) {
      assert.ok(gomoku.handleAction(state, 'p1', { type: 'place', payload: { index } }).error, `index ${index}`);
    }
    assert.ok(gomoku.handleAction(state, 'p1', { type: 'place' }).error);
    state = place(state, at(7, 7));
    const occupied = gomoku.handleAction(state, 'p2', { type: 'place', payload: { index: at(7, 7) } });
    assert.equal(occupied.error, 'That point already has a stone.');

    state = playMoves(
      gomoku.init(PLAYERS),
      [0, 1, 2, 3, 4].map((k) => at(7, 3 + k)),
      [0, 1, 2, 3].map((k) => at(9, 3 + k))
    );
    assert.equal(state.phase, 'RESULT');
    assert.ok(gomoku.handleAction(state, 'p2', { type: 'place', payload: { index: 0 } }).error);
  });

  it('does not mutate the previous state', () => {
    const state = gomoku.init(PLAYERS);
    const before = JSON.stringify({ ...state, scores: [...state.scores] });
    gomoku.handleAction(state, 'p1', { type: 'place', payload: { index: 5 } });
    assert.equal(JSON.stringify({ ...state, scores: [...state.scores] }), before);
  });

  it('plays a diagonal win through handleAction, records the line and the score', () => {
    const black = [0, 1, 2, 3, 4].map((k) => at(10 - k, 2 + k));
    const white = [0, 1, 2, 3].map((k) => at(0, k));
    const state = playMoves(gomoku.init(PLAYERS), black, white);
    assert.equal(state.winnerId, 'p1');
    assert.deepEqual(state.winLine, [...black].sort((a, b) => a - b));
    assert.equal(state.turnPlayerId, null);
    assert.deepEqual(state.lastMove, { index: black[4], playerId: 'p1' });
    assert.equal(state.scores.get('p1'), 1);
    assert.equal(gomoku.isOver(state), true);
  });

  it('a sixth stone joining two groups wins', () => {
    const black = [at(5, 0), at(5, 1), at(5, 2), at(5, 4), at(5, 5), at(5, 3)];
    const white = [at(0, 0), at(0, 2), at(0, 4), at(0, 6), at(0, 8)];
    const state = playMoves(gomoku.init(PLAYERS), black, white);
    assert.equal(state.winnerId, 'p1');
    assert.equal(state.winLine.length, 6);
  });

  it('declares a draw when the board fills without five', () => {
    const base = gomoku.init(PLAYERS, null, { gridSize: 13 });
    const size = 13;
    // Pairs of columns alternate colour and flip every row: no five anywhere.
    const board = [];
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) board.push((Math.floor(c / 2) + r) % 2 ? 'p1' : 'p2');
    }
    for (let i = 0; i < board.length; i++) assert.equal(findLineThrough(board, size, i), null, `pattern has a five at ${i}`);
    const last = board[0];
    board[0] = null;
    const state = { ...base, board, turnPlayerId: last, moveCount: size * size - 1 };
    const res = gomoku.handleAction(state, last, { type: 'place', payload: { index: 0 } });
    assert.equal(res.state.isDraw, true);
    assert.equal(res.state.phase, 'RESULT');
    assert.equal(res.state.turnPlayerId, null);
    assert.equal(res.state.scores.get(last), 0);
  });

  it('alternates black between rounds and keeps scores and grid size', () => {
    const r1 = gomoku.init(PLAYERS, null, { gridSize: 19 });
    assert.equal(r1.turnPlayerId, 'p1');
    assert.deepEqual(r1.stones, { p1: 'black', p2: 'white' });
    const won = { ...r1, scores: new Map([['p1', 2], ['p2', 1]]) };
    const r2 = gomoku.init(PLAYERS, won);
    assert.equal(r2.turnPlayerId, 'p2');
    assert.deepEqual(r2.stones, { p1: 'white', p2: 'black' });
    assert.equal(r2.size, 19);
    assert.equal(r2.scores.get('p1'), 2);
    assert.equal(gomoku.init(PLAYERS, r2).turnPlayerId, 'p1');
  });

  it('ends the match when the opponent leaves', () => {
    const res = gomoku.onPlayerLeft(gomoku.init(PLAYERS), 'p2');
    assert.equal(res.action, 'END_MATCH');
    assert.equal(res.state.phase, 'RESULT');
    assert.equal(res.state.turnPlayerId, null);
    assert.equal(res.state.abortedReason, 'Opponent left the match.');
  });

  it('view is public and serializable', () => {
    const state = place(gomoku.init(PLAYERS), at(7, 7));
    const view = gomoku.viewFor(state, 'p2');
    assert.equal(view.myStone, 'white');
    assert.equal(view.board[at(7, 7)], 'p1');
    assert.deepEqual(view.lastMove, { index: at(7, 7), playerId: 'p1' });
    assert.doesNotThrow(() => JSON.stringify(view));
  });
});
