import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { initialBoard, legalSteps, countPieces, isPlayable, QUIET_PLY_LIMIT } from '../games/checkers/engine.js';
import * as checkers from '../games/checkers/index.js';
import { validateBots } from '../games/index.js';

const PLAYERS = [
  { id: 'p1', name: 'Alice' },
  { id: 'p2', name: 'Bob' },
];

const D = { color: 'dark', king: false };
const DK = { color: 'dark', king: true };
const L = { color: 'light', king: false };
const LK = { color: 'light', king: true };

/** State from a sparse map { index: piece } with p1 = dark. */
function stateWith(cells, toMove = 'p1', extra = {}) {
  const s = checkers.init(PLAYERS);
  const board = Array(64).fill(null);
  for (const [i, p] of Object.entries(cells)) {
    assert.ok(isPlayable(Number(i)), `square ${i} is not a dark square`);
    board[Number(i)] = p;
  }
  return { ...s, board, colors: { p1: 'dark', p2: 'light' }, turnPlayerId: toMove, ...extra };
}

const move = (state, pid, from, to) => checkers.handleAction(state, pid, { type: 'move', payload: { from, to } });

describe('Checkers engine', () => {
  it('sets up 12 men each on dark squares; dark has 7 opening moves', () => {
    const board = initialBoard();
    assert.deepEqual(countPieces(board), { dark: 12, light: 12 });
    board.forEach((p, i) => {
      if (p) assert.ok(isPlayable(i));
    });
    assert.equal(legalSteps(board, 'dark').length, 7);
    assert.equal(legalSteps(board, 'light').length, 7);
    assert.ok(legalSteps(board, 'dark').every((s) => s.to < s.from), 'dark moves up');
  });

  it('men only move forward, kings both ways', () => {
    const board = Array(64).fill(null);
    board[44] = D; // row 5, col 4
    assert.deepEqual(legalSteps(board, 'dark').map((s) => s.to).sort(), [35, 37]);
    board[44] = DK;
    assert.deepEqual(legalSteps(board, 'dark').map((s) => s.to).sort((a, b) => a - b), [35, 37, 51, 53]);
  });

  it('only captures are legal when one exists', () => {
    const board = Array(64).fill(null);
    board[44] = D;
    board[35] = L;
    board[49] = D; // could step, but must not
    const steps = legalSteps(board, 'dark');
    assert.deepEqual(steps, [{ from: 44, to: 26, over: 35 }]);
  });
});

describe('Checkers plugin', () => {
  it('forces a capture and rejects a plain step', () => {
    const state = stateWith({ 44: D, 35: L, 49: D, 1: L });
    const res = move(state, 'p1', 49, 40);
    assert.match(res.error, /capture/);
    const ok = move(state, 'p1', 44, 26);
    assert.ok(ok.state, ok.error);
    assert.equal(ok.state.board[35], null);
    assert.equal(ok.state.turnPlayerId, 'p2');
    assert.equal(ok.state.lastMove.captured, 35);
    assert.equal(state.board[35].color, 'light', 'input not mutated');
  });

  it('continues a multi-jump with the same piece, one action per jump', () => {
    const state = stateWith({ 53: D, 44: L, 26: L, 49: D, 1: L });
    const first = move(state, 'p1', 53, 35);
    assert.ok(first.state, first.error);
    assert.equal(first.state.turnPlayerId, 'p1');
    assert.equal(first.state.mustContinueFrom, 35);
    const view = checkers.viewFor(first.state, 'p1');
    assert.deepEqual(view.legalMoves, [{ from: 35, to: 17, capture: true }]);

    assert.match(move(first.state, 'p1', 49, 40).error, /same piece/);
    assert.ok(move(first.state, 'p2', 1, 10).error, 'opponent cannot move mid-jump');

    const second = move(first.state, 'p1', 35, 17);
    assert.ok(second.state, second.error);
    assert.equal(second.state.mustContinueFrom, null);
    // Both jumps are kept, so every player can be shown the whole move.
    assert.equal(second.state.lastMove.path.length, 3);
    assert.deepEqual(second.state.lastMove.path.slice(0, 2), first.state.lastMove.path);
    assert.deepEqual(second.state.lastMove.captures, [first.state.lastMove.captured, second.state.lastMove.captured]);
    assert.equal(second.state.turnPlayerId, 'p2');
    assert.deepEqual(countPieces(second.state.board), { dark: 2, light: 1 });
    assert.equal(checkers.viewFor(second.state, 'p2').captured.p1, 11);
  });

  it('crowning ends the turn even if the new king could jump again', () => {
    // Dark jumps 21 -> 3 over 12 and is crowned; as a king it could jump 3 -> 17 over 10.
    const state = stateWith({ 21: D, 12: L, 10: L, 46: L });
    const res = move(state, 'p1', 21, 3);
    assert.ok(res.state, res.error);
    assert.deepEqual(res.state.board[3], { color: 'dark', king: true });
    assert.equal(res.state.lastMove.crowned, true);
    assert.equal(res.state.mustContinueFrom, null);
    assert.equal(res.state.turnPlayerId, 'p2');
    assert.equal(res.state.quietPlies, 0);
  });

  it('a plain move onto the far row also crowns', () => {
    const state = stateWith({ 10: D, 46: L });
    const res = move(state, 'p1', 10, 1);
    assert.equal(res.state.board[1].king, true);
    assert.equal(res.state.quietPlies, 0);
  });

  it('capturing the last piece wins', () => {
    const state = stateWith({ 44: D, 35: L });
    const res = move(state, 'p1', 44, 26);
    assert.equal(res.state.phase, 'RESULT');
    assert.equal(res.state.winnerId, 'p1');
    assert.equal(res.state.turnPlayerId, null);
    assert.equal(res.state.scores.get('p1'), 1);
    assert.equal(checkers.isOver(res.state), true);
    assert.ok(move(res.state, 'p2', 26, 17).error);
  });

  it('a player left with no legal moves loses', () => {
    // Light man on 40 is blocked by dark men on 49 and 58; dark makes any move.
    const state = stateWith({ 40: L, 49: D, 58: D, 42: D });
    const res = move(state, 'p1', 42, 33);
    assert.ok(res.state, res.error);
    assert.equal(res.state.phase, 'RESULT');
    assert.equal(res.state.winnerId, 'p1');
  });

  it('declares a draw after 40 moves each without a capture or crowning', () => {
    assert.equal(QUIET_PLY_LIMIT, 80);
    const state = stateWith({ 28: DK, 62: LK }, 'p1', { quietPlies: QUIET_PLY_LIMIT - 1 });
    const res = move(state, 'p1', 28, 19);
    assert.equal(res.state.phase, 'RESULT');
    assert.equal(res.state.isDraw, true);
    assert.equal(res.state.winnerId, null);
    assert.equal(res.state.scores.get('p1'), 0);

    const counting = stateWith({ 28: DK, 62: LK }, 'p1', { quietPlies: 10 });
    assert.equal(move(counting, 'p1', 28, 19).state.quietPlies, 11);
    const reset = stateWith({ 28: DK, 19: L, 62: LK }, 'p1', { quietPlies: 50 });
    assert.equal(move(reset, 'p1', 28, 10).state.quietPlies, 0);
  });

  it('rejects bad payloads, wrong turn and wrong pieces', () => {
    const state = checkers.init(PLAYERS);
    for (const payload of [{}, null, { from: -1, to: 0 }, { from: 40, to: 64 }, { from: '40', to: 33 }, { from: 40.5, to: 33 }]) {
      assert.equal(typeof checkers.handleAction(state, 'p1', { type: 'move', payload }).error, 'string');
    }
    assert.match(move(state, 'p2', 17, 24).error, /turn/);
    assert.match(move(state, 'p1', 17, 24).error, /own pieces/);
    assert.match(move(state, 'p1', 40, 32).error, /cannot move/);
    assert.match(move(state, 'p1', 56, 49).error, /cannot move/);
    assert.ok(checkers.handleAction(state, 'p1', { type: 'jump' }).error);
    assert.ok(move(state, 'p1', 40, 33).state);
  });

  it('alternates dark (first mover) across rounds and keeps scores', () => {
    const r1 = checkers.init(PLAYERS);
    assert.equal(r1.colors.p1, 'dark');
    assert.equal(r1.turnPlayerId, 'p1');
    const r2 = checkers.init(PLAYERS, { ...r1, scores: new Map([['p1', 1], ['p2', 3]]) });
    assert.equal(r2.colors.p2, 'dark');
    assert.equal(r2.turnPlayerId, 'p2');
    assert.equal(r2.scores.get('p2'), 3);
    assert.equal(checkers.init(PLAYERS, r2).turnPlayerId, 'p1');
  });

  it('view lists legal steps for the player to move', () => {
    const view = checkers.viewFor(checkers.init(PLAYERS), 'p2');
    assert.equal(view.myColor, 'light');
    assert.equal(view.legalMoves.length, 7);
    assert.ok(view.legalMoves.every((m) => m.capture === false));
    assert.deepEqual(view.captured, { p1: 0, p2: 0 });
    assert.deepEqual(view.scores, { p1: 0, p2: 0 });
  });

  it('ends the match when the opponent leaves', () => {
    const res = checkers.onPlayerLeft(checkers.init(PLAYERS), 'p2');
    assert.equal(res.action, 'END_MATCH');
    assert.equal(res.state.phase, 'RESULT');
    assert.equal(res.state.turnPlayerId, null);
    assert.equal(res.state.abortedReason, 'Opponent left the match.');
  });

  it('satisfies the registry plugin contract', () => {
    const game = checkers;
    const { meta } = game;
    assert.equal(meta.id, 'checkers');
    for (const k of ['name', 'tagline', 'icon']) assert.equal(typeof meta[k], 'string');
    assert.ok(meta.minPlayers >= 2 && meta.maxPlayers >= meta.minPlayers);
    assert.doesNotThrow(() => validateBots(game));

    const players = Array.from({ length: meta.minPlayers }, (_, i) => ({ id: `p${i + 1}`, name: `P${i + 1}` }));
    const state = game.init(players);
    assert.ok(state && typeof state === 'object');
    assert.ok(game.viewFor(state, 'p1') && typeof game.viewFor(state, 'p1') === 'object');
    assert.equal(typeof game.handleAction(state, 'p1', { type: '__unknown__' }).error, 'string');

    for (const difficulty of meta.bots.difficulties) {
      const s = game.init(players);
      const actor = s.turnPlayerId;
      const action = game.botAction(game.viewFor(s, actor), actor, difficulty, Math.random);
      const res = game.handleAction(s, actor, action);
      assert.equal(res.error, undefined, `${difficulty}: ${res.error}`);
    }
  });
});
