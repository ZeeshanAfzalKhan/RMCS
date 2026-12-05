import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as mancala from '../games/mancala/index.js';
import { validateBots } from '../games/index.js';
import { createPits, sow, legalPits, oppositeOf, normalizeSeeds } from '../games/mancala/engine.js';

const players = [
  { id: 'p1', name: 'Asha' },
  { id: 'p2', name: 'Ravi' },
];

function apply(state, pid, pit) {
  const res = mancala.handleAction(state, pid, { type: 'sow', payload: { pit } });
  assert.equal(res.error, undefined, `sow ${pit} by ${pid} rejected: ${res.error}`);
  return res.state;
}

/** Round 1 state (p1 on side 0, to move) with a custom board. */
function withPits(pits, turnPlayerId = 'p1') {
  return { ...mancala.init(players), pits, turnPlayerId };
}

describe('Mancala engine', () => {
  it('sets up 6 pits a side with empty stores', () => {
    assert.deepEqual(createPits(4), [4, 4, 4, 4, 4, 4, 0, 4, 4, 4, 4, 4, 4, 0]);
    assert.equal(normalizeSeeds(6), 6);
    assert.equal(normalizeSeeds('5'), 5);
    assert.equal(normalizeSeeds(9), 4);
    assert.equal(normalizeSeeds(undefined), 4);
  });

  it('sows one seed per pit anticlockwise', () => {
    const r = sow(createPits(4), 0, 0);
    assert.deepEqual(r.pits, [0, 5, 5, 5, 5, 4, 0, 4, 4, 4, 4, 4, 4, 0]);
    assert.deepEqual(r.path, [1, 2, 3, 4]);
    assert.equal(r.extraTurn, false);
    assert.equal(r.capture, null);
  });

  it("passes through your own store and skips the opponent's store", () => {
    // Side 0, pit 5 with 9 seeds: store 6, pits 7–12, (skip 13), pits 0, 1.
    const pits = [0, 0, 0, 0, 0, 9, 0, 1, 1, 1, 1, 1, 1, 0];
    const r = sow(pits, 0, 5);
    assert.deepEqual(r.path, [6, 7, 8, 9, 10, 11, 12, 0, 1]);
    assert.equal(r.pits[13], 0);
    // The last seed lands in empty pit 1 and takes the 2 facing seeds in pit 11.
    assert.deepEqual(r.capture, { pit: 1, opposite: 11, seeds: 3 });
    assert.equal(r.pits[6], 4);
    // Side 1 skips store 6.
    const p2 = [1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 9, 0];
    const r2 = sow(p2, 1, 5);
    assert.deepEqual(r2.path, [13, 0, 1, 2, 3, 4, 5, 7, 8]);
    assert.equal(r2.pits[6], 0);
  });

  it('gives an extra turn when the last seed lands in your store', () => {
    const r = sow(createPits(4), 0, 2); // 3,4,5,6
    assert.equal(r.extraTurn, true);
    assert.equal(r.pits[6], 1);
    const s = apply(mancala.init(players), 'p1', 2);
    assert.equal(s.turnPlayerId, 'p1');
    assert.equal(s.lastMove.extraTurn, true);
  });

  it('captures the facing pit when the last seed lands in your own empty pit', () => {
    // p1 sows pit 0 (2 seeds) → lands in empty pit 2; pit 10 (facing) has 5.
    const pits = [2, 1, 0, 1, 1, 1, 0, 1, 1, 1, 5, 1, 1, 0];
    assert.equal(oppositeOf(2), 10);
    const r = sow(pits, 0, 0);
    assert.deepEqual(r.capture, { pit: 2, opposite: 10, seeds: 6 });
    assert.equal(r.pits[2], 0);
    assert.equal(r.pits[10], 0);
    assert.equal(r.pits[6], 6);

    const s = apply(withPits(pits), 'p1', 0);
    assert.deepEqual(s.lastMove.capture, { pit: 2, opposite: 10, seeds: 6 });
    assert.equal(s.turnPlayerId, 'p2');
  });

  it('does not capture when the facing pit is empty or the pit is on the far side', () => {
    const empty = [2, 1, 0, 1, 1, 1, 0, 1, 1, 1, 0, 1, 1, 0];
    assert.equal(sow(empty, 0, 0).capture, null);
    // Landing in an empty opponent pit never captures.
    const far = [0, 0, 0, 0, 0, 3, 0, 0, 4, 1, 1, 1, 1, 0];
    const r = sow(far, 0, 5); // 6, 7, 8 → last in pit 8 (now 5)
    assert.equal(r.capture, null);
    const far2 = [1, 0, 0, 0, 0, 2, 0, 0, 1, 1, 1, 1, 1, 0];
    assert.equal(sow(far2, 0, 5).capture, null); // last seed in empty pit 7
  });

  it('sweeps the remaining seeds to their owner when one side empties', () => {
    // p1's last seed leaves side 0 empty: side 1's 7 seeds go to store 13.
    const pits = [0, 0, 0, 0, 0, 1, 10, 2, 0, 1, 0, 4, 0, 12];
    const r = sow(pits, 0, 5);
    assert.equal(r.gameOver, true);
    assert.equal(r.extraTurn, false);
    assert.deepEqual(r.sweep, [0, 7]);
    assert.equal(r.pits[6], 11);
    assert.equal(r.pits[13], 19);
    assert.ok(r.pits.every((n, i) => i === 6 || i === 13 || n === 0));
  });

  it('lists only non-empty pits as legal and refuses empty or out-of-range pits', () => {
    const pits = [0, 3, 0, 1, 0, 0, 0, 1, 1, 1, 1, 1, 1, 0];
    assert.deepEqual(legalPits(pits, 0), [1, 3]);
    assert.equal(sow(pits, 0, 0), null);
    assert.equal(sow(pits, 0, 6), null);
    assert.equal(sow(pits, 0, -1), null);
  });

  it('conserves the seed count through any sequence of moves', () => {
    let s = mancala.init(players, null, { seeds: 5 });
    let guard = 0;
    while (s.phase === 'PLAYING' && guard++ < 400) {
      const side = s.sides[s.turnPlayerId];
      const moves = legalPits(s.pits, side);
      s = apply(s, s.turnPlayerId, moves[guard % moves.length]);
      assert.equal(s.pits.reduce((a, b) => a + b, 0), 60);
    }
    assert.equal(s.phase, 'RESULT');
  });
});

describe('Mancala plugin', () => {
  it('uses the seeds option, falling back to 4', () => {
    assert.equal(mancala.init(players).seeds, 4);
    assert.equal(mancala.init(players, null, { seeds: 6 }).pits[0], 6);
    assert.equal(mancala.init(players, null, { seeds: 99 }).seeds, 4);
    const prev = mancala.init(players, null, { seeds: 3 });
    assert.equal(mancala.init(players, prev).seeds, 3);
  });

  it('alternates the starter each round and keeps match wins', () => {
    const r1 = mancala.init(players);
    assert.equal(r1.turnPlayerId, 'p1');
    assert.deepEqual(r1.sides, { p1: 0, p2: 1 });
    const prev = { ...r1, scores: new Map([['p1', 2], ['p2', 1]]) };
    const r2 = mancala.init(players, prev);
    assert.equal(r2.roundNumber, 2);
    assert.equal(r2.turnPlayerId, 'p2');
    assert.deepEqual(r2.sides, { p2: 0, p1: 1 });
    assert.equal(r2.scores.get('p1'), 2);
    assert.equal(r2.scores.get('p2'), 1);
  });

  it('validates turn, seat, pit and phase', () => {
    const s = mancala.init(players);
    const sowAs = (state, pid, payload) => mancala.handleAction(state, pid, { type: 'sow', payload });
    assert.match(sowAs(s, 'p2', { pit: 0 }).error, /turn/i);
    assert.match(sowAs(s, 'zz', { pit: 0 }).error, /seated/i);
    assert.match(sowAs(s, 'p1', { pit: 6 }).error, /pits/i);
    assert.match(sowAs(s, 'p1', { pit: '1' }).error, /pits/i);
    assert.match(sowAs(s, 'p1', {}).error, /pits/i);
    const empty = withPits([0, 4, 4, 4, 4, 4, 0, 4, 4, 4, 4, 4, 4, 0]);
    assert.match(sowAs(empty, 'p1', { pit: 0 }).error, /empty/i);
    assert.match(sowAs({ ...s, phase: 'RESULT' }, 'p1', { pit: 0 }).error, /over/i);
    assert.match(mancala.handleAction(s, 'p1', null).error, /invalid/i);
  });

  it('maps the second player’s relative pits onto their own side', () => {
    let s = apply(mancala.init(players), 'p1', 0); // p2 to move
    assert.equal(s.turnPlayerId, 'p2');
    s = apply(s, 'p2', 0); // absolute pit 7
    assert.equal(s.pits[7], 0);
    assert.deepEqual(s.lastMove.path, [8, 9, 10, 11]);
    assert.equal(s.lastMove.pit, 0);
    assert.equal(s.lastMove.from, 7);
  });

  it('never mutates the input state', () => {
    const s = mancala.init(players);
    const snapshot = JSON.stringify({ ...s, scores: [...s.scores] });
    apply(s, 'p1', 2);
    apply(s, 'p1', 3);
    assert.equal(JSON.stringify({ ...s, scores: [...s.scores] }), snapshot);
  });

  it('ends the round with the bigger store winning and scores a match win', () => {
    const pits = [0, 0, 0, 0, 0, 1, 10, 2, 0, 1, 0, 4, 0, 12];
    const s = apply(withPits(pits), 'p1', 5);
    assert.equal(s.phase, 'RESULT');
    assert.equal(s.winnerId, 'p2'); // 11 vs 19
    assert.equal(s.turnPlayerId, null);
    assert.equal(s.scores.get('p2'), 1);
    assert.equal(s.scores.get('p1'), 0);
    assert.equal(mancala.isOver(s), true);
  });

  it('declares a draw on equal stores without scoring', () => {
    const pits = [0, 0, 0, 0, 0, 1, 11, 0, 0, 0, 0, 0, 0, 12];
    const s = apply(withPits(pits), 'p1', 5); // last seed in store, side empty → 12–12
    assert.equal(s.phase, 'RESULT');
    assert.equal(s.isDraw, true);
    assert.equal(s.winnerId, null);
    assert.equal(s.lastMove.extraTurn, false);
    assert.equal(s.scores.get('p1') + s.scores.get('p2'), 0);
  });

  it('gives each player the board from their own seat', () => {
    const s = withPits([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14]);
    const v1 = mancala.viewFor(s, 'p1');
    assert.equal(v1.mySide, 0);
    assert.deepEqual(v1.myPits, [1, 2, 3, 4, 5, 6]);
    assert.deepEqual(v1.theirPits, [8, 9, 10, 11, 12, 13]);
    assert.equal(v1.myStore, 7);
    assert.equal(v1.theirStore, 14);
    assert.equal(v1.opponentId, 'p2');
    const v2 = mancala.viewFor(s, 'p2');
    assert.equal(v2.mySide, 1);
    assert.deepEqual(v2.myPits, [8, 9, 10, 11, 12, 13]);
    assert.equal(v2.myStore, 14);
    assert.deepEqual(v2.scores, { p1: 0, p2: 0 });
    const spectator = mancala.viewFor(s, 'zz');
    assert.equal(spectator.mySide, null);
    assert.deepEqual(spectator.myPits, [1, 2, 3, 4, 5, 6]);
  });

  it('ends the match when the opponent leaves', () => {
    const s = mancala.init(players);
    const res = mancala.onPlayerLeft(s, 'p2');
    assert.equal(res.action, 'END_MATCH');
    assert.equal(res.state.phase, 'RESULT');
    assert.equal(res.state.turnPlayerId, null);
    assert.equal(res.state.abortedReason, 'Opponent left the match.');
  });

  it('meets the registry contract', () => {
    const { meta } = mancala;
    validateBots(mancala);
    for (const key of ['id', 'name', 'tagline', 'icon']) assert.equal(typeof meta[key], 'string');
    assert.equal(meta.id, 'mancala');
    assert.equal(meta.minPlayers, 2);
    assert.equal(meta.maxPlayers, 2);
    const opt = meta.options.find((o) => o.id === 'seeds');
    assert.deepEqual(opt.choices, [3, 4, 5, 6]);
    assert.equal(opt.default, 4);

    const ps = Array.from({ length: meta.minPlayers }, (_, i) => ({ id: `p${i + 1}` }));
    const state = mancala.init(ps);
    assert.ok(state && typeof state === 'object');
    assert.ok(mancala.viewFor(state, 'p1') && typeof mancala.viewFor(state, 'p1') === 'object');
    const bad = mancala.handleAction(state, 'p1', { type: '__unknown__' });
    assert.equal(typeof bad.error, 'string');

    for (const difficulty of meta.bots.difficulties) {
      const s = mancala.init(ps);
      const actor = s.turnPlayerId;
      const action = mancala.botAction(mancala.viewFor(s, actor), actor, difficulty, Math.random);
      const res = mancala.handleAction(s, actor, action);
      assert.equal(res.error, undefined, `${difficulty}: ${res.error}`);
    }
  });
});
