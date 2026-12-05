import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as game from '../games/liarsdice/index.js';
import { binomialAtLeast } from '../games/liarsdice/bot.js';
import { isLegalBid } from '../games/liarsdice/engine.js';
import { seededRng } from './seededRng.js';

const DIFFS = ['easy', 'medium', 'hard'];

function playRound(seats, { seed = 1, onesWild = true } = {}) {
  const rng = seededRng(seed);
  const ids = Object.keys(seats);
  let s = { ...game.init(ids.map((id) => ({ id })), null, { onesWild }) };
  let guard = 0;
  while (s.phase !== 'RESULT') {
    assert.ok(guard++ < 5000, 'runaway game');
    const pid = game.currentActors(s)[0];
    const view = game.viewFor(s, pid);
    const t0 = performance.now();
    const action = game.botAction(view, pid, seats[pid], rng);
    assert.ok(performance.now() - t0 < 200, 'bot too slow');
    assert.ok(action, `${seats[pid]} returned no action`);
    if (action.type === 'bid') assert.ok(isLegalBid(action.payload, view.currentBid, view.totalDice, view.onesWild));
    const res = game.handleAction(s, pid, action);
    assert.equal(res.error, undefined, `${seats[pid]} rejected: ${res.error}`);
    s = res.state;
  }
  return s;
}

/** A view for p1 with fixed dice and an optional current bid by p2. */
function viewWith(myDice, totalDice, currentBid, onesWild = true) {
  return {
    phase: 'PLAYING',
    onesWild,
    turnPlayerId: 'p1',
    myDice,
    totalDice,
    diceCounts: { p1: myDice.length, p2: totalDice - myDice.length },
    currentBid: currentBid ? { playerId: 'p2', ...currentBid } : null,
    bidHistory: [],
  };
}

describe("Liar's Dice bot", () => {
  it('binomial tail is correct', () => {
    assert.equal(binomialAtLeast(5, 0.5, 0), 1);
    assert.equal(binomialAtLeast(5, 0.5, 6), 0);
    assert.ok(Math.abs(binomialAtLeast(2, 0.5, 1) - 0.75) < 1e-9);
    assert.ok(Math.abs(binomialAtLeast(3, 1 / 6, 3) - 1 / 216) < 1e-9);
  });

  it('returns null when it is not its turn or the round is over', () => {
    const v = viewWith([2, 3], 4, null);
    assert.equal(game.botAction({ ...v, turnPlayerId: 'p2' }, 'p1', 'hard', Math.random), null);
    assert.equal(game.botAction({ ...v, phase: 'RESULT' }, 'p1', 'hard', Math.random), null);
  });

  it('every difficulty calls when no raise is possible', () => {
    const v = viewWith([2, 3], 4, { quantity: 4, face: 6 });
    for (const d of DIFFS) assert.deepEqual(game.botAction(v, 'p1', d, seededRng(3)), { type: 'call' });
  });

  it('medium and hard call an impossible-looking bid and raise a safe one', () => {
    const wild = viewWith([2, 3, 4, 5, 6], 10, { quantity: 9, face: 2 });
    const safe = viewWith([4, 4, 4, 1, 1], 10, { quantity: 2, face: 4 });
    for (const d of ['medium', 'hard']) {
      for (let seed = 1; seed <= 10; seed++) {
        assert.deepEqual(game.botAction(wild, 'p1', d, seededRng(seed)), { type: 'call' }, d);
        assert.equal(game.botAction(safe, 'p1', d, seededRng(seed)).type, 'bid', d);
      }
    }
  });

  it('easy calls once the bid passes half of all dice', () => {
    const v = viewWith([4, 4, 4, 4, 4], 10, { quantity: 6, face: 4 });
    assert.deepEqual(game.botAction(v, 'p1', 'easy', seededRng(1)), { type: 'call' });
  });

  it('bot-only games (2–6 bots, mixed difficulties, several fixed seeds) always finish with legal actions only', () => {
    for (let k = 2; k <= 6; k++) {
      for (const seed of [1, 9, 77]) {
        for (const onesWild of [true, false]) {
          const seats = Object.fromEntries(Array.from({ length: k }, (_, i) => [`p${i + 1}`, DIFFS[(i + seed) % 3]]));
          const end = playRound(seats, { seed: seed * 10 + k, onesWild });
          assert.equal(end.phase, 'RESULT');
          assert.ok(end.winnerId);
          assert.equal(end.diceCount[end.winnerId] > 0, true);
          assert.equal(Object.values(end.diceCount).filter((n) => n > 0).length, 1);
        }
      }
    }
  });

  it('hard beats easy in most 2-player games', () => {
    let wins = 0;
    const N = 40;
    for (let seed = 1; seed <= N; seed++) {
      const seats = seed % 2 ? { p1: 'hard', p2: 'easy' } : { p1: 'easy', p2: 'hard' };
      const end = playRound(seats, { seed });
      if (seats[end.winnerId] === 'hard') wins++;
    }
    assert.ok(wins >= N * 0.6, `hard won ${wins}/${N}`);
  });
});
