import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { initialBoard, flipsFor, legalMoves, applyMove, countDiscs, DIRECTIONS } from '../games/reversi/engine.js';
import * as reversi from '../games/reversi/index.js';
import { validateBots } from '../games/index.js';

const PLAYERS = [
  { id: 'p1', name: 'Alice' },
  { id: 'p2', name: 'Bob' },
];

/** Build a state from a sparse map { index: 'B'|'W' } with p1 = B to move. */
function stateWith(cells, toMove = 'p1') {
  const s = reversi.init(PLAYERS);
  const board = Array(64).fill(null);
  for (const [i, c] of Object.entries(cells)) board[Number(i)] = c;
  return { ...s, board, counts: countDiscs(board), colors: { p1: 'B', p2: 'W' }, turnPlayerId: toMove };
}

const place = (state, pid, index) => reversi.handleAction(state, pid, { type: 'place', payload: { index } });

describe('Reversi engine', () => {
  it('starts with the standard four discs and four opening moves for dark', () => {
    const board = initialBoard();
    assert.deepEqual(countDiscs(board), { B: 2, W: 2 });
    assert.deepEqual(legalMoves(board, 'B'), [19, 26, 37, 44]);
    assert.deepEqual(legalMoves(board, 'W'), [20, 29, 34, 43]);
  });

  it('flips lines in all 8 directions at once', () => {
    // Centre square (row 3, col 3): a W neighbour and a B anchor in every direction.
    const board = Array(64).fill(null);
    const centre = 27;
    const expected = [];
    for (const [dr, dc] of DIRECTIONS) {
      const one = (3 + dr) * 8 + (3 + dc);
      const two = (3 + 2 * dr) * 8 + (3 + 2 * dc);
      board[one] = 'W';
      board[two] = 'B';
      expected.push(one);
    }
    const flips = flipsFor(board, centre, 'B');
    assert.deepEqual([...flips].sort((a, b) => a - b), expected.sort((a, b) => a - b));
    const res = applyMove(board, centre, 'B');
    assert.equal(res.board[centre], 'B');
    for (const i of expected) assert.equal(res.board[i], 'B');
    assert.deepEqual(countDiscs(res.board), { B: 17, W: 0 });
  });

  it('does not flip an unanchored line or past a gap', () => {
    const board = Array(64).fill(null);
    board[1] = 'W';
    board[2] = 'W'; // no B at the end of the row segment
    board[9] = 'W';
    board[25] = 'B'; // gap at 17 breaks the column
    assert.deepEqual(flipsFor(board, 0, 'B'), []);
    assert.equal(applyMove(board, 0, 'B'), null);
  });

  it('flips multi-disc lines', () => {
    const board = Array(64).fill(null);
    board[1] = 'W';
    board[2] = 'W';
    board[3] = 'W';
    board[4] = 'B';
    assert.deepEqual(flipsFor(board, 0, 'B'), [1, 2, 3]);
  });
});

describe('Reversi plugin', () => {
  it('plays an opening move, flips, and passes the turn', () => {
    const state = reversi.init(PLAYERS);
    assert.equal(state.turnPlayerId, 'p1');
    assert.equal(state.colors.p1, 'B');
    const res = place(state, 'p1', 19);
    assert.ok(res.state, res.error);
    assert.equal(res.state.board[19], 'B');
    assert.equal(res.state.board[27], 'B');
    assert.deepEqual(res.state.counts, { B: 4, W: 1 });
    assert.equal(res.state.lastMove, 19);
    assert.deepEqual(res.state.lastFlipped, [27]);
    assert.equal(res.state.turnPlayerId, 'p2');
    assert.equal(res.state.passed, null);
    // Pure: input untouched
    assert.equal(state.board[19], null);
    assert.equal(state.board[27], 'W');
  });

  it('rejects illegal moves with a message', () => {
    const state = reversi.init(PLAYERS);
    for (const payload of [{ index: -1 }, { index: 64 }, { index: 1.5 }, { index: '19' }, {}, null]) {
      const res = reversi.handleAction(state, 'p1', { type: 'place', payload });
      assert.equal(typeof res.error, 'string');
    }
    assert.ok(place(state, 'p2', 19).error, 'wrong turn');
    assert.ok(place(state, 'p1', 27).error, 'occupied');
    assert.match(place(state, 'p1', 0).error, /flip/);
    assert.ok(reversi.handleAction(state, 'p1', { type: 'nope' }).error);
    assert.ok(reversi.handleAction(state, 'p1', null).error);
  });

  it('auto-passes a player with no legal move', () => {
    // B plays 2 (flipping 1); W then has no move, but B can still take 57-58.
    const state = stateWith({ 0: 'B', 1: 'W', 56: 'B', 57: 'W', 58: 'W' });
    const res = place(state, 'p1', 2);
    assert.ok(res.state, res.error);
    assert.equal(res.state.phase, 'PLAYING');
    assert.equal(res.state.turnPlayerId, 'p1');
    assert.equal(res.state.passed, 'p2');
    assert.ok(place(res.state, 'p2', 59).error, 'passed player cannot move');

    const end = place(res.state, 'p1', 59);
    assert.ok(end.state, end.error);
    assert.equal(end.state.phase, 'RESULT');
    assert.equal(end.state.turnPlayerId, null);
    assert.equal(end.state.winnerId, 'p1');
    assert.deepEqual(end.state.counts, { B: 7, W: 0 });
    assert.equal(end.state.scores.get('p1'), 1);
    assert.equal(end.state.scores.get('p2'), 0);
    assert.equal(reversi.isOver(end.state), true);
    assert.ok(place(end.state, 'p1', 60).error, 'no moves after the end');
  });

  it('ends when neither side can move, most discs wins (W can win too)', () => {
    // After B plays 2: B 3 discs, W 4 discs on row 7, nobody can move.
    const state = stateWith({ 0: 'B', 1: 'W', 60: 'W', 61: 'W', 62: 'W', 63: 'W' });
    const res = place(state, 'p1', 2);
    assert.equal(res.state.phase, 'RESULT');
    assert.deepEqual(res.state.counts, { B: 3, W: 4 });
    assert.equal(res.state.winnerId, 'p2');
    assert.equal(res.state.scores.get('p2'), 1);
  });

  it('ends in a draw on equal counts without changing scores', () => {
    const state = stateWith({ 0: 'B', 1: 'W', 61: 'W', 62: 'W', 63: 'W' });
    const res = place(state, 'p1', 2);
    assert.equal(res.state.phase, 'RESULT');
    assert.equal(res.state.isDraw, true);
    assert.equal(res.state.winnerId, null);
    assert.equal(res.state.scores.get('p1'), 0);
    assert.equal(res.state.scores.get('p2'), 0);
  });

  it('alternates dark (first mover) across rounds and keeps scores', () => {
    const r1 = reversi.init(PLAYERS);
    const r1done = { ...r1, scores: new Map([['p1', 2], ['p2', 1]]) };
    const r2 = reversi.init(PLAYERS, r1done);
    assert.equal(r2.roundNumber, 2);
    assert.equal(r2.turnPlayerId, 'p2');
    assert.equal(r2.colors.p2, 'B');
    assert.equal(r2.scores.get('p1'), 2);
    const r3 = reversi.init(PLAYERS, r2);
    assert.equal(r3.turnPlayerId, 'p1');
    assert.equal(r3.colors.p1, 'B');
  });

  it('view shows legal moves for the player to move and plain-object scores', () => {
    const state = reversi.init(PLAYERS);
    const view = reversi.viewFor(state, 'p2');
    assert.equal(view.myColor, 'W');
    assert.deepEqual(view.legalMoves, [19, 26, 37, 44]);
    assert.deepEqual(view.scores, { p1: 0, p2: 0 });
    assert.deepEqual(view.counts, { B: 2, W: 2 });
  });

  it('ends the match when the opponent leaves', () => {
    const res = reversi.onPlayerLeft(reversi.init(PLAYERS), 'p2');
    assert.equal(res.action, 'END_MATCH');
    assert.equal(res.state.phase, 'RESULT');
    assert.equal(res.state.turnPlayerId, null);
    assert.equal(res.state.abortedReason, 'Opponent left the match.');
  });

  it('satisfies the registry plugin contract', () => {
    const game = reversi;
    const { meta } = game;
    assert.equal(meta.id, 'reversi');
    for (const k of ['name', 'tagline', 'icon']) assert.equal(typeof meta[k], 'string');
    assert.ok(meta.minPlayers >= 2 && meta.maxPlayers >= meta.minPlayers);
    assert.doesNotThrow(() => validateBots(game));

    const players = Array.from({ length: meta.minPlayers }, (_, i) => ({ id: `p${i + 1}`, name: `P${i + 1}` }));
    const state = game.init(players);
    assert.ok(state && typeof state === 'object');
    assert.ok(game.viewFor(state, 'p1') && typeof game.viewFor(state, 'p1') === 'object');
    const bad = game.handleAction(state, 'p1', { type: '__unknown__' });
    assert.equal(typeof bad.error, 'string');

    for (const difficulty of meta.bots.difficulties) {
      const s = game.init(players);
      const actor = s.turnPlayerId;
      const action = game.botAction(game.viewFor(s, actor), actor, difficulty, Math.random);
      const res = game.handleAction(s, actor, action);
      assert.equal(res.error, undefined, `${difficulty}: ${res.error}`);
    }
  });
});
