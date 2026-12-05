import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as ludo from '../games/ludo/index.js';
import { BASE, HOME } from '../games/ludo/engine.js';
import { seededRng } from './seededRng.js';

const DIFFS = ['easy', 'medium', 'hard'];

/**
 * Play a whole round with bots in every seat. Every action goes through the
 * real handleAction; the dice seed is fixed so games are reproducible.
 */
function playRound(seats, { seed = 1, tokens = 4 } = {}) {
  const rng = seededRng(seed);
  const ids = Object.keys(seats);
  let s = { ...ludo.init(ids.map((id) => ({ id })), null, { tokens }), seed };
  let guard = 0;
  while (s.phase !== 'RESULT') {
    assert.ok(guard++ < 20000, 'runaway game');
    const pid = ludo.currentActors(s)[0];
    const view = ludo.viewFor(s, pid);
    const action = ludo.botAction(view, pid, seats[pid], rng);
    assert.ok(action, `${seats[pid]} bot returned no action in ${s.phase}`);
    if (action.type === 'move') assert.ok(view.movable.includes(action.payload.token));
    const res = ludo.handleAction(s, pid, action);
    assert.equal(res.error, undefined, `${seats[pid]} move rejected: ${res.error}`);
    s = res.state;
  }
  return s;
}

/** A MOVE-phase view for bot b1 (seat 0) against p2 (seat 2). */
function moveView(b1, p2, dice) {
  const s = ludo.init([{ id: 'b1' }, { id: 'p2' }], null, { tokens: b1.length });
  const tokens = { b1, p2 };
  const movable = b1
    .map((p, i) => [p, i])
    .filter(([p]) => (p === BASE ? dice === 6 : p < HOME && p + dice <= HOME))
    .map(([, i]) => i);
  return ludo.viewFor({ ...s, phase: 'MOVE', turnIndex: 0, turnPlayerId: 'b1', tokens, dice, movable }, 'b1');
}

describe('Ludo bot', () => {
  it('rolls in the ROLL phase and does nothing off-turn', () => {
    const s = ludo.init([{ id: 'b1' }, { id: 'p2' }]);
    for (const d of DIFFS) {
      assert.deepEqual(ludo.botAction(ludo.viewFor(s, 'b1'), 'b1', d, seededRng(1)), { type: 'roll' });
      assert.equal(ludo.botAction(ludo.viewFor(s, 'p2'), 'p2', d, seededRng(1)), null);
    }
  });

  it('always picks a movable token', () => {
    const view = moveView([BASE, 10, 54, HOME], [BASE, BASE, BASE, BASE], 3);
    for (const d of DIFFS) {
      for (let seed = 1; seed <= 10; seed++) {
        const a = ludo.botAction(view, 'b1', d, seededRng(seed));
        assert.equal(a.type, 'move');
        assert.ok(view.movable.includes(a.payload.token));
      }
    }
  });

  it('medium and hard take a capture', () => {
    // p2 progress 30 → absolute 4; b1 token 1 at progress 1 rolls 3 onto it.
    const view = moveView([20, 1], [30, BASE], 3);
    for (const d of ['medium', 'hard']) {
      assert.equal(ludo.botAction(view, 'b1', d, seededRng(2)).payload.token, 1, d);
    }
  });

  it('medium and hard bring a token home', () => {
    const view = moveView([10, 52], [BASE, BASE], 4);
    for (const d of ['medium', 'hard']) {
      assert.equal(ludo.botAction(view, 'b1', d, seededRng(3)).payload.token, 1, d);
    }
  });

  it('hard runs a threatened token to safety rather than into danger', () => {
    // p2 progress 28 → absolute 2. b1 token 0 at absolute 4
    // is 2 ahead of it (threatened); rolling 4 takes it to 8, a star square.
    // b1 token 1 at progress 20 (absolute 20) is out of reach and its move to 24 is too.
    const view = moveView([4, 20], [28, BASE], 4);
    assert.equal(ludo.botAction(view, 'b1', 'hard', seededRng(4)).payload.token, 0);
  });

  it('hard avoids landing just ahead of an opponent', () => {
    // p2 at progress 36 → absolute 10. Token 0: 6 → 11 lands 1 ahead of it.
    // Token 1: 30 → 35 is far from every opponent.
    const view = moveView([6, 30], [36, BASE], 5);
    assert.equal(ludo.botAction(view, 'b1', 'hard', seededRng(5)).payload.token, 1);
  });

  it('decides quickly', () => {
    const view = moveView([BASE, 10, 30, 45], [5, 20, 33, 49], 6);
    const t0 = performance.now();
    for (let i = 0; i < 200; i++) ludo.botAction(view, 'b1', 'hard', seededRng(i));
    assert.ok((performance.now() - t0) / 200 < 20);
  });

  it('bot-only games (2–4 bots, mixed difficulties, several seeds) finish with legal actions only', () => {
    for (let k = 2; k <= 4; k++) {
      for (const tokens of [2, 4]) {
        for (const seed of [1, 7, 42]) {
          const seats = Object.fromEntries(Array.from({ length: k }, (_, i) => [`p${i + 1}`, DIFFS[(i + seed) % 3]]));
          const end = playRound(seats, { seed: seed * 100 + k * 10 + tokens, tokens });
          assert.equal(end.phase, 'RESULT');
          assert.equal(end.winners.length, 1);
          assert.ok(end.tokens[end.winners[0]].every((p) => p === HOME));
        }
      }
    }
  });

  it('hard beats easy more often than not', () => {
    let hardWins = 0;
    const games = 40;
    for (let g = 0; g < games; g++) {
      // Alternate who sits first so neither side gets the opening roll every game.
      const seats = g % 2 === 0 ? { h: 'hard', e: 'easy' } : { e: 'easy', h: 'hard' };
      const end = playRound(seats, { seed: 1000 + g, tokens: 4 });
      if (end.winners[0] === 'h') hardWins += 1;
    }
    assert.ok(hardWins > games / 2, `hard won only ${hardWins} of ${games}`);
  });
});
