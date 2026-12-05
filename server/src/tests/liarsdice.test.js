import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as game from '../games/liarsdice/index.js';
import { isRaise, isLegalBid, legalBids, countFace } from '../games/liarsdice/engine.js';
import { validateBots } from '../games/index.js';

const players = (k) => Array.from({ length: k }, (_, i) => ({ id: `p${i + 1}`, name: `P${i + 1}` }));

function act(state, pid, type, payload) {
  const res = game.handleAction(state, pid, { type, payload });
  assert.equal(res.error, undefined, `${type} by ${pid} rejected: ${res.error}`);
  return res.state;
}

const turn = (s) => s.playerOrder[s.turnIndex];

/** A state with fixed dice; p1 to act. */
function withDice(dice, { onesWild = true } = {}) {
  const ids = Object.keys(dice);
  const s = game.init(players(ids.length), null, { onesWild });
  const diceCount = Object.fromEntries(ids.map((id) => [id, dice[id].length]));
  return { ...s, dice, diceCount, turnIndex: 0 };
}

describe("Liar's Dice contract", () => {
  it('has valid meta, bots and a ones-wild option', () => {
    const { meta } = game;
    assert.equal(meta.id, 'liarsdice');
    assert.equal(typeof meta.name, 'string');
    assert.equal(typeof meta.tagline, 'string');
    assert.equal(typeof meta.icon, 'string');
    assert.equal(meta.minPlayers, 2);
    assert.equal(meta.maxPlayers, 6);
    assert.deepEqual(meta.bots.difficulties, ['easy', 'medium', 'hard']);
    const opt = meta.options.find((o) => o.id === 'onesWild');
    assert.deepEqual(opt.choices, [true, false]);
    assert.equal(opt.default, true);
    assert.equal(opt.choiceLabels.true, 'Ones wild');
    assert.equal(opt.choiceLabels.false, 'No wilds');
    assert.doesNotThrow(() => validateBots(game));
  });

  it('init with no options, viewFor and unknown actions behave', () => {
    const s = game.init(players(2));
    assert.equal(s.onesWild, true);
    assert.equal(s.dice.p1.length, 5);
    const view = game.viewFor(s, 'p1');
    assert.ok(view && typeof view === 'object');
    assert.equal(typeof game.handleAction(s, 'p1', { type: '__unknown__' }).error, 'string');
    assert.equal(typeof game.handleAction(s, 'p1', undefined).error, 'string');
  });

  it("each bot difficulty's opening action is accepted", () => {
    for (const difficulty of game.meta.bots.difficulties) {
      const s = game.init(players(2));
      const actor = game.currentActors(s)[0];
      const action = game.botAction(game.viewFor(s, actor), actor, difficulty, Math.random);
      assert.equal(game.handleAction(s, actor, action).error, undefined, `${difficulty}`);
    }
  });
});

describe("Liar's Dice engine", () => {
  it('orders bids: more dice, or same quantity and higher face', () => {
    const cur = { quantity: 3, face: 4 };
    assert.equal(isRaise({ quantity: 4, face: 2 }, cur), true);
    assert.equal(isRaise({ quantity: 3, face: 5 }, cur), true);
    assert.equal(isRaise({ quantity: 3, face: 4 }, cur), false);
    assert.equal(isRaise({ quantity: 3, face: 3 }, cur), false);
    assert.equal(isRaise({ quantity: 2, face: 6 }, cur), false);
    assert.equal(isLegalBid({ quantity: 1, face: 1 }, null, 10, true), false); // ones not biddable when wild
    assert.equal(isLegalBid({ quantity: 1, face: 1 }, null, 10, false), true);
    assert.equal(isLegalBid({ quantity: 11, face: 3 }, null, 10, true), false);
    assert.equal(isLegalBid({ quantity: 0, face: 3 }, null, 10, true), false);
    assert.equal(legalBids({ quantity: 10, face: 6 }, 10, true).length, 0);
    assert.equal(legalBids(null, 2, true).length, 10);
  });

  it('counts ones as wild only when the option is on', () => {
    const dice = { a: [1, 1, 3], b: [3, 5] };
    assert.equal(countFace(dice, 3, true), 4);
    assert.equal(countFace(dice, 3, false), 2);
    assert.equal(countFace(dice, 1, false), 2);
  });
});

describe("Liar's Dice plugin", () => {
  it('validates turn, payload and raises', () => {
    let s = withDice({ p1: [2, 2, 3, 4, 5], p2: [6, 6, 6, 1, 1] });
    assert.match(game.handleAction(s, 'p2', { type: 'bid', payload: { quantity: 1, face: 2 } }).error, /Not your turn/);
    assert.match(game.handleAction(s, 'p1', { type: 'call' }).error, /no bid/);
    assert.match(game.handleAction(s, 'p1', { type: 'bid', payload: { quantity: 11, face: 2 } }).error, /between 1 and 10/);
    assert.match(game.handleAction(s, 'p1', { type: 'bid', payload: { quantity: 2, face: 1 } }).error, /ones are wild/);
    assert.match(game.handleAction(s, 'p1', { type: 'bid', payload: { quantity: '2', face: 3 } }).error, /Bid between/);
    assert.match(game.handleAction(s, 'zz', { type: 'call' }).error, /not seated/);
    s = act(s, 'p1', 'bid', { quantity: 3, face: 4 });
    assert.equal(turn(s), 'p2');
    assert.match(game.handleAction(s, 'p2', { type: 'bid', payload: { quantity: 3, face: 3 } }).error, /Raise/);
    assert.match(game.handleAction(s, 'p1', { type: 'call' }).error, /Not your turn/);
    s = act(s, 'p2', 'bid', { quantity: 3, face: 6 });
    assert.equal(s.bidHistory.length, 2);
    // p2 cannot call their own bid even if it somehow became their turn
    assert.match(game.handleAction({ ...s, turnIndex: 1 }, 'p2', { type: 'call' }).error, /own bid/);
  });

  it('a call on a true bid (with wilds) costs the caller a die; the loser opens the next hand', () => {
    let s = withDice({ p1: [2, 2, 3, 4, 5], p2: [6, 6, 1, 1, 3], p3: [2, 5, 5, 5, 5] });
    s = act(s, 'p1', 'bid', { quantity: 5, face: 2 }); // 2,2 + 2 + ones 1,1 = 5 → true
    s = act(s, 'p2', 'call');
    assert.equal(s.lastReveal.actual, 5);
    assert.equal(s.lastReveal.loserId, 'p2');
    assert.equal(s.lastReveal.callerId, 'p2');
    assert.equal(s.lastReveal.eliminatedId, null);
    assert.deepEqual(s.lastReveal.dice.p3, [2, 5, 5, 5, 5]);
    assert.equal(s.diceCount.p2, 4);
    assert.equal(s.dice.p2.length, 4);
    assert.equal(s.currentBid, null);
    assert.deepEqual(s.bidHistory, []);
    assert.equal(s.hand, 2);
    assert.equal(turn(s), 'p2');
  });

  it('a call on a false bid costs the bidder; no wilds means ones count only as ones', () => {
    let s = withDice({ p1: [2, 2, 3, 4, 5], p2: [6, 6, 1, 1, 3] }, { onesWild: false });
    s = act(s, 'p1', 'bid', { quantity: 3, face: 2 }); // only two 2s
    s = act(s, 'p2', 'call');
    assert.equal(s.lastReveal.actual, 2);
    assert.equal(s.lastReveal.loserId, 'p1');
    assert.equal(s.diceCount.p1, 4);
    assert.equal(turn(s), 'p1');
  });

  it('eliminated players are skipped; the next player opens; last with dice wins', () => {
    let s = withDice({ p1: [2], p2: [3, 3], p3: [4, 4] });
    s = act(s, 'p1', 'bid', { quantity: 2, face: 2 }); // false
    s = act(s, 'p2', 'call');
    assert.equal(s.lastReveal.eliminatedId, 'p1');
    assert.equal(s.diceCount.p1, 0);
    assert.deepEqual(s.dice.p1, []);
    assert.equal(turn(s), 'p2');
    assert.equal(game.viewFor(s, 'p1').myDice.length, 0);

    s = { ...s, dice: { p1: [], p2: [5, 5], p3: [6] }, diceCount: { p1: 0, p2: 2, p3: 1 } };
    s = act(s, 'p2', 'bid', { quantity: 1, face: 6 });
    assert.equal(turn(s), 'p3');
    s = act(s, 'p3', 'bid', { quantity: 2, face: 6 }); // false (only one 6)
    assert.equal(turn(s), 'p2'); // p1 skipped
    s = act(s, 'p2', 'call');
    assert.equal(s.phase, 'RESULT');
    assert.equal(s.winnerId, 'p2');
    assert.equal(s.scores.get('p2'), 1);
    assert.equal(game.isOver(s), true);
    assert.deepEqual(game.currentActors(s), []);
    assert.match(game.handleAction(s, 'p2', { type: 'bid', payload: { quantity: 1, face: 2 } }).error, /over/);
  });

  it('never shows other players dice or the seed', () => {
    const s = withDice({ p1: [2, 2, 3, 4, 5], p2: [6, 6, 1, 1, 3] });
    const view = game.viewFor(s, 'p1');
    assert.deepEqual(view.myDice, [2, 2, 3, 4, 5]);
    assert.deepEqual(view.diceCounts, { p1: 5, p2: 5 });
    assert.equal(view.totalDice, 10);
    assert.equal(view.seed, undefined);
    assert.equal(view.dice, undefined);
    const json = JSON.stringify(view);
    assert.ok(!json.includes('"seed"'));
    assert.ok(!json.includes('[6,6,1,1,3]'));
    for (const key of ['myDice', 'diceCounts', 'totalDice', 'currentBid', 'bidHistory', 'lastReveal', 'onesWild', 'turnPlayerId', 'order']) {
      assert.ok(key in view, key);
    }
  });

  it('does not mutate state; keeps scores, option and rotates the opener between rounds', () => {
    const s = withDice({ p1: [2, 2, 3, 4, 5], p2: [6, 6, 1, 1, 3] });
    const snap = JSON.stringify({ ...s, scores: [...s.scores] });
    game.handleAction(s, 'p1', { type: 'bid', payload: { quantity: 2, face: 3 } });
    assert.equal(JSON.stringify({ ...s, scores: [...s.scores] }), snap);

    const done = { ...s, phase: 'RESULT', scores: new Map([['p1', 2], ['p2', 1]]) };
    const r2 = game.init(players(3), done, { onesWild: false });
    assert.equal(r2.roundNumber, 2);
    assert.equal(r2.onesWild, false);
    assert.equal(turn(r2), 'p2');
    assert.equal(r2.scores.get('p1'), 2);
    assert.equal(r2.scores.get('p3'), 0);
    assert.equal(game.init(players(3), r2).onesWild, false);
    assert.equal(turn(game.init(players(3), r2)), 'p3');
  });

  it('a leaver voids the hand and play continues; fewer than 2 ends the match', () => {
    let s = withDice({ p1: [2, 2], p2: [3, 3], p3: [4, 4] });
    s = act(s, 'p1', 'bid', { quantity: 2, face: 3 });
    let out = game.onPlayerLeft(s, 'p2');
    assert.equal(out.action, 'CONTINUE');
    assert.deepEqual(out.state.playerOrder, ['p1', 'p3']);
    assert.equal(out.state.currentBid, null);
    assert.equal(out.state.dice.p1.length, 2);
    assert.equal(turn(out.state), 'p3');

    out = game.onPlayerLeft(out.state, 'p3');
    assert.equal(out.action, 'END_MATCH');
    assert.equal(out.state.phase, 'RESULT');
    assert.equal(out.state.winnerId, 'p1');
    assert.equal(out.state.scores.get('p1'), 1);

    // Two seated but only one still holding dice: that player wins.
    s = { ...withDice({ p1: [2], p2: [], p3: [4] }), diceCount: { p1: 1, p2: 0, p3: 1 } };
    out = game.onPlayerLeft(s, 'p3');
    assert.equal(out.action, 'CONTINUE');
    assert.equal(out.state.phase, 'RESULT');
    assert.equal(out.state.winnerId, 'p1');
  });
});
