import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as ludo from '../games/ludo/index.js';
import {
  BASE,
  HOME,
  LOOP_SIZE,
  absoluteSquare,
  isSafeSquare,
  targetProgress,
  legalMoves,
  applyMove,
  threatCount,
  seatsFor,
} from '../games/ludo/engine.js';
import { rollDie } from '../games/shared/random.js';
import { validateBots } from '../games/index.js';

const players = (k) => Array.from({ length: k }, (_, i) => ({ id: `p${i + 1}`, name: `P${i + 1}` }));

// A seed whose next roll is `value`, so tests can script the die.
const SEED_FOR = {};
for (let s = 1; Object.keys(SEED_FOR).length < 6; s++) {
  const v = rollDie(s).value;
  if (!(v in SEED_FOR)) SEED_FOR[v] = s;
}

function apply(state, pid, type, payload) {
  const res = ludo.handleAction(state, pid, { type, payload });
  assert.equal(res.error, undefined, `${type} by ${pid} rejected: ${res.error}`);
  return res.state;
}

/** Roll a scripted value for the current player. */
function rollAs(state, value) {
  return apply({ ...state, seed: SEED_FOR[value] }, state.turnPlayerId, 'roll');
}

/** Fresh 2-player round (p1 seat 0, p2 seat 2) with p1 to move and custom tokens. */
function setup(tokens, { k = 2, tokensEach = 4 } = {}) {
  const s = ludo.init(players(k), null, { tokens: tokensEach });
  const full = {};
  for (const pid of s.playerOrder) full[pid] = tokens[pid] ?? Array(tokensEach).fill(BASE);
  return { ...s, tokens: full, turnIndex: 0, turnPlayerId: 'p1' };
}

describe('Ludo engine', () => {
  it('maps progress to the absolute loop and wraps', () => {
    assert.equal(absoluteSquare(0, 0), 0);
    assert.equal(absoluteSquare(1, 0), 13);
    assert.equal(absoluteSquare(2, 0), 26);
    assert.equal(absoluteSquare(3, 0), 39);
    assert.equal(absoluteSquare(3, 13), 0); // wraps past square 51
    assert.equal(absoluteSquare(2, 50), (26 + 50) % LOOP_SIZE);
    assert.equal(absoluteSquare(0, BASE), null);
    assert.equal(absoluteSquare(0, 51), null); // home column is private
    assert.equal(absoluteSquare(0, HOME), null);
  });

  it('marks the four start squares and four star squares safe', () => {
    for (const sq of [0, 13, 26, 39, 8, 21, 34, 47]) assert.equal(isSafeSquare(sq), true);
    for (const sq of [1, 7, 9, 12, 14, 30, 51]) assert.equal(isSafeSquare(sq), false);
  });

  it('leaves base only on a 6', () => {
    for (let r = 1; r <= 5; r++) assert.equal(targetProgress(BASE, r), null);
    assert.equal(targetProgress(BASE, 6), 0);
    assert.deepEqual(legalMoves([BASE, BASE, 10, HOME], 6), [0, 1, 2]);
    assert.deepEqual(legalMoves([BASE, BASE, 10, HOME], 3), [2]);
  });

  it('turns from the loop into the home column and needs an exact roll home', () => {
    assert.equal(targetProgress(48, 5), 53); // square 50 is the last loop square
    assert.equal(targetProgress(50, 1), 51);
    assert.equal(targetProgress(53, 3), HOME);
    assert.equal(targetProgress(53, 4), null); // overshoot
    assert.equal(targetProgress(HOME, 1), null);
  });

  it('seats 2 players opposite each other', () => {
    assert.deepEqual(seatsFor(2), [0, 2]);
    assert.deepEqual(seatsFor(3), [0, 1, 2]);
    assert.deepEqual(seatsFor(4), [0, 1, 2, 3]);
  });

  it('captures every opponent token on a non-safe square, never on a safe one', () => {
    const colors = { a: 0, b: 2 };
    // b's progress 30 → absolute (26 + 30) % 52 = 4. a at 1 rolling 3 lands on 4.
    const r = applyMove({ a: [1], b: [30, 30, 5] }, colors, 'a', 0, 3);
    assert.equal(r.to, 4);
    assert.deepEqual(r.tokens.b, [BASE, BASE, 5]);
    assert.equal(r.captured.length, 2);

    // b's progress 34 → absolute 8, a star square: no capture.
    const safe = applyMove({ a: [5], b: [34] }, colors, 'a', 0, 3);
    assert.equal(safe.to, 8);
    assert.deepEqual(safe.tokens.b, [34]);
    assert.deepEqual(safe.captured, []);

    // Own tokens share squares freely.
    const own = applyMove({ a: [2, 5], b: [] }, colors, 'a', 0, 3);
    assert.deepEqual(own.tokens.a, [5, 5]);
  });

  it('counts threats 1–6 squares behind a loop square, ignoring safe squares', () => {
    const colors = { a: 0, b: 2 };
    // b at progress 28 → absolute 2; a token on absolute 5 is 3 ahead of it.
    assert.equal(threatCount(5, { a: [5], b: [28] }, colors, 'a'), 1);
    assert.equal(threatCount(9, { a: [9], b: [28] }, colors, 'a'), 0); // 7 away
    assert.equal(threatCount(8, { a: [8], b: [28] }, colors, 'a'), 0); // star square
    // b at progress 49 can't reach 4 squares ahead: it turns into its home column.
    const abs49 = absoluteSquare(2, 49);
    assert.equal(threatCount((abs49 + 3) % 52, { a: [], b: [49] }, colors, 'a'), 0);
  });
});

describe('Ludo plugin', () => {
  it('initialises with defaults, seats, and no seed in the view', () => {
    const s = ludo.init(players(2));
    assert.equal(s.tokensEach, 4);
    assert.deepEqual(s.colors, { p1: 0, p2: 2 });
    assert.deepEqual(s.tokens.p1, [BASE, BASE, BASE, BASE]);
    assert.equal(s.phase, 'ROLL');
    assert.match(s.seed, /^[0-9a-f]{64}$/); // 256-bit secret seed

    const v = ludo.viewFor(s, 'p1');
    assert.equal(v.seed, undefined);
    assert.ok(!JSON.stringify(v).includes('seed'));
    assert.equal(ludo.init(players(3), null, { tokens: 2 }).tokens.p3.length, 2);
    assert.equal(ludo.init(players(2), null, { tokens: 7 }).tokensEach, 4);
  });

  it('rejects wrong turn, wrong phase and bad tokens', () => {
    let s = setup({ p1: [10, BASE, BASE, BASE] });
    assert.match(ludo.handleAction(s, 'p2', { type: 'roll' }).error, /Not your turn/);
    assert.match(ludo.handleAction(s, 'p1', { type: 'move', payload: { token: 0 } }).error, /Roll/);
    assert.match(ludo.handleAction(s, 'zz', { type: 'roll' }).error, /not seated/);
    s = rollAs(s, 3);
    assert.equal(s.phase, 'MOVE');
    assert.deepEqual(s.movable, [0]);
    assert.match(ludo.handleAction(s, 'p1', { type: 'roll' }).error, /Move a token/);
    assert.ok(ludo.handleAction(s, 'p1', { type: 'move', payload: { token: 1 } }).error);
    assert.ok(ludo.handleAction(s, 'p1', { type: 'move', payload: { token: '0' } }).error);
    assert.ok(ludo.handleAction(s, 'p1', { type: 'move', payload: {} }).error);
    assert.ok(ludo.handleAction(s, 'p1', { type: 'move' }).error);
  });

  it('is pure: the input state is never mutated', () => {
    const s = setup({ p1: [10, BASE, BASE, BASE], p2: [BASE, BASE, BASE, BASE] });
    const snapshot = JSON.stringify({ ...s, scores: [...s.scores] });
    const rolled = rollAs(s, 3);
    apply(rolled, 'p1', 'move', { token: 0 });
    assert.equal(JSON.stringify({ ...s, scores: [...s.scores] }), snapshot);
    assert.deepEqual(rolled.tokens.p1, [10, BASE, BASE, BASE]);
  });

  it('auto-passes the turn with no legal move', () => {
    let s = setup({});
    s = rollAs(s, 4);
    assert.equal(s.phase, 'ROLL');
    assert.equal(s.turnPlayerId, 'p2');
    assert.equal(s.lastEvent.type, 'pass');
    assert.equal(s.lastEvent.roll, 4);
    assert.equal(s.log.length, 1);
  });

  it('brings a token out on a 6 and grants a bonus roll', () => {
    let s = setup({});
    s = rollAs(s, 6);
    assert.equal(s.phase, 'MOVE');
    assert.deepEqual(s.movable, [0, 1, 2, 3]);
    s = apply(s, 'p1', 'move', { token: 2 });
    assert.deepEqual(s.tokens.p1, [BASE, BASE, 0, BASE]);
    assert.equal(s.phase, 'ROLL');
    assert.equal(s.turnPlayerId, 'p1');
    assert.equal(s.lastEvent.bonus, true);
    s = rollAs(s, 2);
    s = apply(s, 'p1', 'move', { token: 2 });
    assert.equal(s.tokens.p1[2], 2);
    assert.equal(s.turnPlayerId, 'p2'); // no bonus on a 2
    assert.equal(s.sixes, 0);
  });

  it('a capture sends the victim to base and earns a bonus roll', () => {
    // p2 (seat 2) at progress 30 sits on absolute 4; p1 at 1 rolls 3.
    let s = setup({ p1: [1, BASE, BASE, BASE], p2: [30, BASE, BASE, BASE] });
    s = rollAs(s, 3);
    s = apply(s, 'p1', 'move', { token: 0 });
    assert.equal(s.tokens.p2[0], BASE);
    assert.deepEqual(s.lastEvent.captured, [{ playerId: 'p2', token: 0, from: 30 }]);
    assert.equal(s.lastEvent.bonus, true);
    assert.equal(s.turnPlayerId, 'p1');
    assert.equal(s.phase, 'ROLL');
  });

  it('no capture on a safe square', () => {
    let s = setup({ p1: [5, BASE, BASE, BASE], p2: [34, BASE, BASE, BASE] });
    s = rollAs(s, 3);
    s = apply(s, 'p1', 'move', { token: 0 });
    assert.equal(s.tokens.p2[0], 34);
    assert.equal(s.turnPlayerId, 'p2');
  });

  it('reaching home earns a bonus roll; exact roll required', () => {
    let s = setup({ p1: [53, 10, BASE, BASE] });
    s = rollAs(s, 4);
    assert.deepEqual(s.movable, [1]); // 53 + 4 overshoots
    s = setup({ p1: [53, 10, BASE, BASE] });
    s = rollAs(s, 3);
    s = apply(s, 'p1', 'move', { token: 0 });
    assert.equal(s.tokens.p1[0], HOME);
    assert.equal(s.lastEvent.bonus, true);
    assert.equal(s.turnPlayerId, 'p1');
  });

  it('wraps from the loop into the home column', () => {
    let s = setup({ p1: [48, BASE, BASE, BASE] });
    s = rollAs(s, 5);
    s = apply(s, 'p1', 'move', { token: 0 });
    assert.equal(s.tokens.p1[0], 53);
  });

  it('the third 6 in a row forfeits the turn', () => {
    let s = setup({ p1: [10, BASE, BASE, BASE] });
    s = rollAs(s, 6);
    s = apply(s, 'p1', 'move', { token: 0 });
    s = rollAs(s, 6);
    assert.equal(s.sixes, 2);
    s = apply(s, 'p1', 'move', { token: 0 });
    assert.equal(s.tokens.p1[0], 22);
    s = rollAs(s, 6);
    assert.equal(s.lastEvent.type, 'forfeit');
    assert.equal(s.tokens.p1[0], 22);
    assert.equal(s.turnPlayerId, 'p2');
    assert.equal(s.phase, 'ROLL');
    assert.equal(s.sixes, 0);
  });

  it('bringing every token home wins and scores', () => {
    let s = setup({ p1: [HOME, 55] }, { tokensEach: 2 });
    s = rollAs(s, 1);
    s = apply(s, 'p1', 'move', { token: 1 });
    assert.equal(s.phase, 'RESULT');
    assert.deepEqual(s.winners, ['p1']);
    assert.equal(s.scores.get('p1'), 1);
    assert.equal(ludo.isOver(s), true);
    assert.deepEqual(ludo.currentActors(s), []);
    assert.ok(ludo.handleAction(s, 'p1', { type: 'roll' }).error);

    const next = ludo.init(players(2), s);
    assert.equal(next.scores.get('p1'), 1);
    assert.equal(next.roundNumber, 2);
    assert.equal(next.tokensEach, 2); // option carries over
    assert.equal(next.turnPlayerId, 'p2'); // first player rotates
  });

  it('rotates the first player each round', () => {
    let prev = null;
    const firsts = [];
    for (let r = 0; r < 4; r++) {
      prev = ludo.init(players(3), prev);
      firsts.push(prev.turnPlayerId);
      assert.deepEqual(ludo.currentActors(prev), [prev.turnPlayerId]);
    }
    assert.deepEqual(firsts, ['p1', 'p2', 'p3', 'p1']);
  });

  it('keeps the view in sync and limits the log to 8 events', () => {
    let s = setup({});
    for (let i = 0; i < 12; i++) s = rollAs(s, 3); // everyone passes
    const v = ludo.viewFor(s, 'p2');
    assert.equal(v.log.length, 8);
    assert.equal(v.turnPlayerId, s.turnPlayerId);
    assert.equal(v.rollCount, 12);
    assert.deepEqual(v.colors, { p1: 0, p2: 2 });
    assert.equal(v.seed, undefined);
  });

  it('a multiplayer leaver is dropped and the round continues', () => {
    let s = setup({ p1: [10, BASE, BASE, BASE] }, { k: 3 });
    s = rollAs(s, 3); // p1 is mid-turn in MOVE
    const res = ludo.onPlayerLeft(s, 'p1');
    assert.equal(res.action, 'CONTINUE');
    assert.deepEqual(res.state.playerOrder, ['p2', 'p3']);
    assert.equal(res.state.tokens.p1, undefined);
    assert.equal(res.state.colors.p1, undefined);
    assert.equal(res.state.turnPlayerId, 'p2');
    assert.equal(res.state.phase, 'ROLL');
    assert.deepEqual(res.state.movable, []);

    // Someone later in the order leaving keeps the current player.
    const s2 = { ...setup({}, { k: 3 }), turnIndex: 1, turnPlayerId: 'p2' };
    const res2 = ludo.onPlayerLeft(s2, 'p1');
    assert.equal(res2.state.turnPlayerId, 'p2');
    assert.equal(res2.state.turnIndex, 0);
  });

  it('a 2-player leave ends the match and the other player wins', () => {
    const s = setup({});
    const res = ludo.onPlayerLeft(s, 'p2');
    assert.equal(res.action, 'END_MATCH');
    assert.equal(res.state.phase, 'RESULT');
    assert.deepEqual(res.state.winners, ['p1']);
    assert.equal(res.state.scores.get('p1'), 1);
    assert.ok(res.state.abortedReason);
  });
});

describe('Ludo plugin contract', () => {
  it('has valid meta and bot declaration', () => {
    const { meta } = ludo;
    assert.equal(meta.id, 'ludo');
    for (const key of ['name', 'tagline', 'icon']) assert.equal(typeof meta[key], 'string');
    assert.equal(meta.minPlayers, 2);
    assert.equal(meta.maxPlayers, 4);
    assert.deepEqual(meta.options[0].choices, [2, 4]);
    assert.doesNotThrow(() => validateBots(ludo));
  });

  it('init with no options, viewFor, unknown action', () => {
    const s = ludo.init(players(2));
    assert.ok(s && typeof s === 'object');
    assert.ok(ludo.viewFor(s, 'p1') && typeof ludo.viewFor(s, 'p1') === 'object');
    const bad = ludo.handleAction(s, 'p1', { type: '__unknown__' });
    assert.equal(typeof bad.error, 'string');
    assert.equal(typeof ludo.handleAction(s, 'p1', null).error, 'string');
  });

  it("each difficulty's opening action is accepted", () => {
    for (const difficulty of ludo.meta.bots.difficulties) {
      const s = ludo.init(players(2));
      const actor = ludo.currentActors(s)[0];
      const action = ludo.botAction(ludo.viewFor(s, actor), actor, difficulty, Math.random);
      const res = ludo.handleAction(s, actor, action);
      assert.equal(res.error, undefined, `${difficulty}: ${res.error}`);
    }
  });
});
