import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as pig from '../games/pig/index.js';
import { hardThreshold } from '../games/pig/bot.js';
import { seededRng } from './seededRng.js';

const DIFFS = ['easy', 'medium', 'hard'];

/** Play a round with bots in every seat through the real handleAction. */
function playRound(seats, { seed = 1, target = 100 } = {}) {
  const rng = seededRng(seed);
  const ids = Object.keys(seats);
  let s = { ...pig.init(ids.map((id) => ({ id, name: id })), null, { target }), seed };
  let guard = 0;
  while (s.phase !== 'RESULT') {
    assert.ok(guard++ < 5000, 'runaway game');
    const pid = pig.currentActors(s)[0];
    const view = pig.viewFor(s, pid);
    const action = pig.botAction(view, pid, seats[pid], rng);
    assert.ok(action, `${seats[pid]} bot returned no action`);
    assert.ok(action.type === 'roll' || action.type === 'hold');
    if (action.type === 'hold') assert.ok(view.turnTotal > 0, 'bot held with 0');
    const res = pig.handleAction(s, pid, action);
    assert.equal(res.error, undefined, `${seats[pid]} move rejected: ${res.error}`);
    s = res.state;
  }
  return s;
}

/** View for p1 on its turn with the given totals and turn total. */
function viewWith({ totals, turnTotal, target = 100 }) {
  const ids = Object.keys(totals);
  const s = { ...pig.init(ids.map((id) => ({ id }))), target, totals, turnTotal, turnIndex: 0, turnPlayerId: ids[0] };
  return pig.viewFor(s, ids[0]);
}

describe('Pig bot', () => {
  it('bot vs bot games always finish with only legal moves (mixed difficulties, 2–4 bots)', () => {
    let seed = 1;
    for (let k = 2; k <= 4; k++) {
      for (const target of [50, 100]) {
        for (let offset = 0; offset < 3; offset++) {
          const seats = Object.fromEntries(Array.from({ length: k }, (_, i) => [`p${i + 1}`, DIFFS[(i + offset) % 3]]));
          const end = playRound(seats, { seed: seed++, target });
          assert.equal(end.phase, 'RESULT');
          assert.ok(end.totals[end.winnerId] >= target);
        }
      }
    }
    for (const d of DIFFS) assert.equal(playRound({ a: d, b: d }, { seed: 99 }).phase, 'RESULT');
  });

  it('never holds with 0 and always holds when banking wins', () => {
    for (const d of DIFFS) {
      for (let seed = 1; seed <= 5; seed++) {
        assert.equal(pig.botAction(viewWith({ totals: { p1: 0, p2: 0 }, turnTotal: 0 }), 'p1', d, seededRng(seed)).type, 'roll');
        assert.equal(pig.botAction(viewWith({ totals: { p1: 95, p2: 0 }, turnTotal: 5 }), 'p1', d, seededRng(seed)).type, 'hold');
      }
    }
  });

  it('easy holds somewhere between 8 and 15', () => {
    for (let seed = 1; seed <= 20; seed++) {
      assert.equal(pig.botAction(viewWith({ totals: { p1: 0, p2: 0 }, turnTotal: 7 }), 'p1', 'easy', seededRng(seed)).type, 'roll');
      assert.equal(pig.botAction(viewWith({ totals: { p1: 0, p2: 0 }, turnTotal: 15 }), 'p1', 'easy', seededRng(seed)).type, 'hold');
    }
  });

  it('medium holds at 20', () => {
    assert.equal(pig.botAction(viewWith({ totals: { p1: 0, p2: 0 }, turnTotal: 19 }), 'p1', 'medium', Math.random).type, 'roll');
    assert.equal(pig.botAction(viewWith({ totals: { p1: 0, p2: 0 }, turnTotal: 20 }), 'p1', 'medium', Math.random).type, 'hold');
  });

  it('hard rolls longer when behind, banks sooner when ahead, and chases a near-winning leader', () => {
    assert.ok(hardThreshold(0, 40, 100) > hardThreshold(0, 0, 100));
    assert.ok(hardThreshold(40, 0, 100) < hardThreshold(0, 0, 100));
    assert.equal(pig.botAction(viewWith({ totals: { p1: 50, p2: 10 }, turnTotal: 17 }), 'p1', 'hard', Math.random).type, 'hold');
    assert.equal(pig.botAction(viewWith({ totals: { p1: 10, p2: 50 }, turnTotal: 22 }), 'p1', 'hard', Math.random).type, 'roll');
    // Leader on 90 of 100: keep rolling until this turn wins.
    assert.equal(pig.botAction(viewWith({ totals: { p1: 40, p2: 10, p3: 90 }, turnTotal: 35 }), 'p1', 'hard', Math.random).type, 'roll');
    assert.equal(pig.botAction(viewWith({ totals: { p1: 40, p2: 10, p3: 90 }, turnTotal: 60 }), 'p1', 'hard', Math.random).type, 'hold');
  });

  it('returns null when it is not its turn or the round is over', () => {
    const view = viewWith({ totals: { p1: 0, p2: 0 }, turnTotal: 5 });
    for (const d of DIFFS) {
      assert.equal(pig.botAction(view, 'p2', d, Math.random), null);
      assert.equal(pig.botAction({ ...view, phase: 'RESULT' }, 'p1', d, Math.random), null);
      assert.equal(pig.botAction(null, 'p1', d, Math.random), null);
    }
  });

  it('medium and hard beat easy more often than not', () => {
    for (const strong of ['medium', 'hard']) {
      let wins = 0;
      const N = 400;
      for (let seed = 1; seed <= N; seed++) {
        const seats = seed % 2 ? { p1: strong, p2: 'easy' } : { p1: 'easy', p2: strong };
        const strongId = seats.p1 === strong ? 'p1' : 'p2';
        if (playRound(seats, { seed }).winnerId === strongId) wins++;
      }
      assert.ok(wins > N * 0.55, `${strong} won only ${wins}/${N}`);
    }
  });

  it('hard beats medium more often than not', () => {
    let wins = 0;
    const N = 600;
    for (let seed = 1; seed <= N; seed++) {
      const seats = seed % 2 ? { p1: 'hard', p2: 'medium' } : { p1: 'medium', p2: 'hard' };
      const hardId = seats.p1 === 'hard' ? 'p1' : 'p2';
      if (playRound(seats, { seed, target: 50 + 50 * (seed % 3 === 0) }).winnerId === hardId) wins++;
    }
    assert.ok(wins > N / 2, `hard won only ${wins}/${N}`);
  });
});
