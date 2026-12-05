import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as pig from '../games/pig/index.js';
import { validateBots } from '../games/index.js';
import { normalizeTarget, appendLog, LOG_LIMIT } from '../games/pig/engine.js';
import { rollDie } from '../games/shared/random.js';

const players = (k) => Array.from({ length: k }, (_, i) => ({ id: `p${i + 1}`, name: `P${i + 1}` }));

function act(state, pid, type) {
  const res = pig.handleAction(state, pid, { type });
  assert.equal(res.error, undefined, `${type} by ${pid} rejected: ${res.error}`);
  return res.state;
}

/** The next `n` die values a seed will produce. */
function upcoming(seed, n) {
  const out = [];
  let s = seed;
  for (let i = 0; i < n; i++) {
    const r = rollDie(s);
    out.push(r.value);
    s = r.seed;
  }
  return out;
}

/** A seed whose first rolls match `pattern` (numbers, or 'x' for any non-1). */
function seedFor(pattern) {
  for (let seed = 1; seed < 1_000_000; seed++) {
    const rolls = upcoming(seed, pattern.length);
    if (pattern.every((p, i) => (p === 'x' ? rolls[i] !== 1 : rolls[i] === p))) return seed;
  }
  throw new Error('no seed found');
}

describe('Pig engine', () => {
  it('normalizes the target and trims the log', () => {
    assert.equal(normalizeTarget(50), 50);
    assert.equal(normalizeTarget('50'), 50);
    assert.equal(normalizeTarget(75), 100);
    assert.equal(normalizeTarget(undefined), 100);
    let log = [];
    for (let i = 0; i < 12; i++) log = appendLog(log, { seq: i });
    assert.equal(log.length, LOG_LIMIT);
    assert.equal(log[log.length - 1].seq, 11);
  });
});

describe('Pig plugin', () => {
  it('starts everyone at 0 with the target option, falling back to 100', () => {
    const s = pig.init(players(3));
    assert.equal(s.target, 100);
    assert.deepEqual(s.totals, { p1: 0, p2: 0, p3: 0 });
    assert.equal(s.turnPlayerId, 'p1');
    assert.equal(pig.init(players(2), null, { target: 50 }).target, 50);
    assert.equal(pig.init(players(2), null, { target: 7 }).target, 100);
    assert.equal(pig.init(players(2), pig.init(players(2), null, { target: 50 })).target, 50);
  });

  it('rotates the starter each round and keeps match wins', () => {
    const r1 = pig.init(players(3));
    const prev = { ...r1, scores: new Map([['p1', 1], ['p2', 0], ['p3', 4]]) };
    const r2 = pig.init(players(3), prev);
    assert.equal(r2.turnPlayerId, 'p2');
    assert.equal(r2.scores.get('p3'), 4);
    const r3 = pig.init(players(3), r2);
    assert.equal(r3.turnPlayerId, 'p3');
    assert.equal(pig.init(players(3), r3).turnPlayerId, 'p1');
  });

  it('rolls deterministically from the seed and adds 2–6 to the turn total', () => {
    const seed = seedFor(['x', 'x', 'x']);
    const expected = upcoming(seed, 3);
    let s = { ...pig.init(players(2)), seed };
    let total = 0;
    for (const value of expected) {
      s = act(s, 'p1', 'roll');
      total += value;
      assert.equal(s.lastRoll.value, value);
      assert.equal(s.lastRoll.bust, false);
      assert.equal(s.turnTotal, total);
      assert.equal(s.turnPlayerId, 'p1');
    }
    assert.deepEqual(s.rolls, expected);
    // Same seed, same game.
    let again = { ...pig.init(players(2)), seed };
    for (let i = 0; i < 3; i++) again = act(again, 'p1', 'roll');
    assert.equal(again.turnTotal, s.turnTotal);
  });

  it('a 1 busts: the turn total is lost and the die passes at once', () => {
    const seed = seedFor(['x', 'x', 1]);
    let s = { ...pig.init(players(3)), seed };
    s = act(s, 'p1', 'roll');
    s = act(s, 'p1', 'roll');
    const lost = s.turnTotal;
    s = act(s, 'p1', 'roll');
    assert.equal(s.turnPlayerId, 'p2');
    assert.equal(s.turnIndex, 1);
    assert.equal(s.turnTotal, 0);
    assert.deepEqual(s.rolls, []);
    assert.equal(s.totals.p1, 0);
    assert.deepEqual({ ...s.lastRoll, n: undefined }, { playerId: 'p1', value: 1, bust: true, n: undefined });
    assert.equal(s.lastTurn.outcome, 'bust');
    assert.equal(s.lastTurn.amount, lost);
    const entry = s.log[s.log.length - 1];
    assert.equal(entry.type, 'bust');
    assert.equal(entry.playerId, 'p1');
    assert.equal(entry.name, 'P1');
    assert.equal(entry.amount, lost);
  });

  it('hold banks the turn total and passes the die; holding with 0 is refused', () => {
    const seed = seedFor(['x', 'x']);
    let s = { ...pig.init(players(2)), seed };
    assert.match(pig.handleAction(s, 'p1', { type: 'hold' }).error, /roll/i);
    s = act(s, 'p1', 'roll');
    s = act(s, 'p1', 'roll');
    const banked = s.turnTotal;
    s = act(s, 'p1', 'hold');
    assert.equal(s.totals.p1, banked);
    assert.equal(s.turnPlayerId, 'p2');
    assert.equal(s.turnTotal, 0);
    assert.equal(s.lastTurn.outcome, 'hold');
    assert.equal(s.log[s.log.length - 1].type, 'hold');
    assert.equal(s.log[s.log.length - 1].total, banked);
  });

  it('wins on banking the target and scores a match win', () => {
    const seed = seedFor(['x']);
    let s = { ...pig.init(players(2), null, { target: 50 }), seed, totals: { p1: 48, p2: 30 } };
    s = act(s, 'p1', 'roll');
    s = act(s, 'p1', 'hold');
    assert.equal(s.phase, 'RESULT');
    assert.equal(s.winnerId, 'p1');
    assert.equal(s.turnPlayerId, null);
    assert.ok(s.totals.p1 >= 50);
    assert.equal(s.scores.get('p1'), 1);
    assert.equal(s.log[s.log.length - 1].type, 'win');
    assert.equal(pig.isOver(s), true);
    assert.match(pig.handleAction(s, 'p2', { type: 'roll' }).error, /over/i);
  });

  it('reaching the target without holding does not win yet', () => {
    const seed = seedFor(['x']);
    let s = { ...pig.init(players(2), null, { target: 50 }), seed, totals: { p1: 49, p2: 0 } };
    s = act(s, 'p1', 'roll');
    assert.equal(s.phase, 'PLAYING');
    assert.equal(s.totals.p1, 49);
  });

  it('validates turn, seat and action type without mutating state', () => {
    const s = pig.init(players(2));
    const snapshot = JSON.stringify({ ...s, scores: [...s.scores] });
    assert.match(pig.handleAction(s, 'p2', { type: 'roll' }).error, /turn/i);
    assert.match(pig.handleAction(s, 'zz', { type: 'roll' }).error, /seated/i);
    assert.match(pig.handleAction(s, 'p1', { type: 'pass' }).error, /unknown/i);
    assert.match(pig.handleAction(s, 'p1', null).error, /invalid/i);
    act(s, 'p1', 'roll');
    act(s, 'p1', 'roll');
    assert.equal(JSON.stringify({ ...s, scores: [...s.scores] }), snapshot);
  });

  it('never puts the seed in the view', () => {
    let s = pig.init(players(3));
    for (let i = 0; i < 20 && s.phase === 'PLAYING'; i++) {
      s = act(s, s.turnPlayerId, s.turnTotal >= 10 ? 'hold' : 'roll');
      for (const pid of ['p1', 'p2', 'p3', 'zz']) {
        const view = pig.viewFor(s, pid);
        assert.equal(view.seed, undefined);
        assert.ok(!JSON.stringify(view).includes(`"seed"`));
        assert.ok(!Object.values(view).includes(s.seed));
      }
    }
    const v = pig.viewFor(s, 'p1');
    assert.equal(v.isMyTurn, s.turnPlayerId === 'p1');
    assert.equal(typeof v.scores, 'object');
  });

  it('a leaver drops out and the round continues; the last one standing wins', () => {
    let s = pig.init(players(3));
    s = { ...s, turnIndex: 1, turnPlayerId: 'p2', turnTotal: 9, rolls: [4, 5], totals: { p1: 10, p2: 20, p3: 30 } };

    // A player before the roller leaves: the roller keeps the die and turn.
    let res = pig.onPlayerLeft(s, 'p1');
    assert.equal(res.action, 'CONTINUE');
    assert.deepEqual(res.state.playerOrder, ['p2', 'p3']);
    assert.equal(res.state.turnPlayerId, 'p2');
    assert.equal(res.state.turnIndex, 0);
    assert.equal(res.state.turnTotal, 9);
    assert.equal(res.state.totals.p1, undefined);
    assert.equal(res.state.log[res.state.log.length - 1].type, 'left');

    // The roller leaves: the next seat starts a fresh turn.
    res = pig.onPlayerLeft(s, 'p2');
    assert.equal(res.action, 'CONTINUE');
    assert.equal(res.state.turnPlayerId, 'p3');
    assert.equal(res.state.turnTotal, 0);
    assert.deepEqual(res.state.rolls, []);

    // The last seat's roller leaves: wraps to the first seat.
    const atEnd = { ...s, turnIndex: 2, turnPlayerId: 'p3' };
    assert.equal(pig.onPlayerLeft(atEnd, 'p3').state.turnPlayerId, 'p1');

    // Down to one player: match over, they win.
    const two = pig.init(players(2));
    res = pig.onPlayerLeft(two, 'p1');
    assert.equal(res.action, 'END_MATCH');
    assert.equal(res.state.phase, 'RESULT');
    assert.equal(res.state.winnerId, 'p2');
    assert.equal(res.state.turnPlayerId, null);
    assert.equal(res.state.scores.get('p2'), 1);
    assert.ok(res.state.abortedReason);
    assert.deepEqual(pig.currentActors(res.state), []);
  });

  it('a leaver after the result only leaves the order', () => {
    const s = { ...pig.init(players(3)), phase: 'RESULT', winnerId: 'p3', turnPlayerId: null };
    const res = pig.onPlayerLeft(s, 'p1');
    assert.equal(res.action, 'CONTINUE');
    assert.equal(res.state.phase, 'RESULT');
    assert.equal(res.state.winnerId, 'p3');
  });

  it('meets the registry contract', () => {
    const { meta } = pig;
    validateBots(pig);
    for (const key of ['id', 'name', 'tagline', 'icon']) assert.equal(typeof meta[key], 'string');
    assert.equal(meta.id, 'pig');
    assert.equal(meta.minPlayers, 2);
    assert.equal(meta.maxPlayers, 6);
    const opt = meta.options.find((o) => o.id === 'target');
    assert.deepEqual(opt.choices, [50, 100]);
    assert.equal(opt.default, 100);

    const ps = Array.from({ length: meta.minPlayers }, (_, i) => ({ id: `p${i + 1}` }));
    const state = pig.init(ps);
    assert.ok(state && typeof state === 'object');
    assert.ok(pig.viewFor(state, 'p1') && typeof pig.viewFor(state, 'p1') === 'object');
    assert.equal(typeof pig.handleAction(state, 'p1', { type: '__unknown__' }).error, 'string');

    for (const difficulty of meta.bots.difficulties) {
      const s = pig.init(ps);
      const actor = pig.currentActors(s)[0];
      assert.equal(actor, s.turnPlayerId);
      const action = pig.botAction(pig.viewFor(s, actor), actor, difficulty, Math.random);
      const res = pig.handleAction(s, actor, action);
      assert.equal(res.error, undefined, `${difficulty}: ${res.error}`);
    }
  });
});
