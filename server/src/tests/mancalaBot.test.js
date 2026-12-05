import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as mancala from '../games/mancala/index.js';
import { legalPits, sow, pitIndex } from '../games/mancala/engine.js';
import { hardMove } from '../games/mancala/bot.js';
import { seededRng } from './seededRng.js';
import { cpuTimed } from './cpuTime.js';

const DIFFS = ['easy', 'medium', 'hard'];

/**
 * Play a round with bots in both seats. Every move goes through the real
 * handleAction. Returns the final state and the slowest move in ms of CPU time
 * (wall-clock time jumps when the whole suite runs in parallel).
 */
function playRound(seats, { seed = 1, seeds = 4 } = {}) {
  const rng = seededRng(seed);
  const ids = Object.keys(seats);
  let s = mancala.init(ids.map((id) => ({ id })), null, { seeds });
  let slowest = 0;
  let guard = 0;
  while (s.phase !== 'RESULT') {
    assert.ok(guard++ < 500, 'runaway game');
    const pid = s.turnPlayerId;
    const view = mancala.viewFor(s, pid);
    const { result: action, ms } = cpuTimed(() => mancala.botAction(view, pid, seats[pid], rng));
    slowest = Math.max(slowest, ms);
    assert.ok(action, `${seats[pid]} bot returned no action`);
    assert.ok(legalPits(view.pits, view.mySide).includes(action.payload.pit), 'bot chose an empty pit');
    const res = mancala.handleAction(s, pid, action);
    assert.equal(res.error, undefined, `${seats[pid]} move rejected: ${res.error}`);
    s = res.state;
  }
  return { state: s, slowest };
}

/** View for p1 (side 0, to move) on a custom board. */
function viewWith(pits) {
  const s = { ...mancala.init([{ id: 'p1' }, { id: 'p2' }]), pits, turnPlayerId: 'p1' };
  return mancala.viewFor(s, 'p1');
}

describe('Mancala bot', () => {
  it('bot vs bot games always finish with only legal moves, for every difficulty', () => {
    for (const d of DIFFS) {
      const games = d === 'hard' ? 1 : 4;
      for (let seed = 1; seed <= games; seed++) {
        const { state } = playRound({ p1: d, p2: d }, { seed, seeds: 3 + (seed % 4) });
        assert.equal(state.phase, 'RESULT');
        assert.equal(state.pits[6] + state.pits[13], 12 * state.seeds);
      }
    }
    // Mixed pairings, both seat orders.
    for (const [a, b] of [['easy', 'medium'], ['medium', 'easy'], ['easy', 'hard'], ['hard', 'medium']]) {
      const { state } = playRound({ p1: a, p2: b }, { seed: 7, seeds: 3 });
      assert.equal(state.phase, 'RESULT');
    }
  });

  it('returns null when it is not its turn, the round is over, or it is not seated', () => {
    const view = viewWith([4, 4, 4, 4, 4, 4, 0, 4, 4, 4, 4, 4, 4, 0]);
    for (const d of DIFFS) {
      assert.equal(mancala.botAction(view, 'p2', d, Math.random), null);
      assert.equal(mancala.botAction({ ...view, phase: 'RESULT' }, 'p1', d, Math.random), null);
      assert.equal(mancala.botAction({ ...view, mySide: null }, 'p1', d, Math.random), null);
      assert.equal(mancala.botAction(null, 'p1', d, Math.random), null);
    }
  });

  it('is reproducible with a seeded rng', () => {
    const view = viewWith([4, 4, 4, 4, 4, 4, 0, 4, 4, 4, 4, 4, 4, 0]);
    for (const d of ['easy', 'medium']) {
      assert.deepEqual(mancala.botAction(view, 'p1', d, seededRng(3)), mancala.botAction(view, 'p1', d, seededRng(3)));
    }
  });

  it('medium takes an extra turn when one is on offer', () => {
    // Pit 2 (4 seeds) ends in the store; nothing else is tactical.
    const view = viewWith([1, 1, 4, 1, 3, 3, 0, 2, 2, 2, 2, 2, 2, 0]);
    for (let seed = 1; seed <= 5; seed++) {
      const a = mancala.botAction(view, 'p1', 'medium', seededRng(seed));
      assert.ok(sow(view.pits, 0, a.payload.pit).extraTurn, 'medium skipped the extra turn');
    }
  });

  it('medium takes the biggest capture', () => {
    // Pit 0 (2 seeds) lands in empty pit 2, facing pit 10 with 9 seeds.
    const view = viewWith([2, 3, 0, 1, 4, 0, 0, 3, 3, 3, 9, 1, 3, 0]);
    for (let seed = 1; seed <= 5; seed++) {
      assert.equal(mancala.botAction(view, 'p1', 'medium', seededRng(seed)).payload.pit, 0);
    }
  });

  it('hard chains extra turns into a capture that wins the round', () => {
    // Pit 0 (1 seed) → empty pit 1 captures the 20 seeds facing it; pit 5 first
    // (1 seed into the store) keeps the move and the capture. Anything else
    // lets the opponent empty pit 11.
    const view = viewWith([1, 0, 2, 2, 2, 1, 5, 2, 2, 2, 2, 20, 2, 5]);
    const pit = hardMove(view.pits, 0, seededRng(1));
    const r = sow(view.pits, 0, pit);
    assert.ok(r.extraTurn || r.capture?.seeds >= 21, `hard played pit ${pit}`);
  });

  it('hard moves within the time limit', () => {
    const view = viewWith([6, 6, 6, 6, 6, 6, 0, 6, 6, 6, 6, 6, 6, 0]);
    const { result: a, ms } = cpuTimed(() => mancala.botAction(view, 'p1', 'hard', seededRng(2)));
    assert.ok(ms < 200, `took ${ms} ms CPU`);
    assert.ok(view.pits[pitIndex(0, a.payload.pit)] > 0);
  });

  it('medium beats easy in a clear majority of rounds', () => {
    let wins = 0;
    const N = 40;
    for (let seed = 1; seed <= N; seed++) {
      const seats = seed % 2 ? { p1: 'medium', p2: 'easy' } : { p1: 'easy', p2: 'medium' };
      const strongId = seats.p1 === 'medium' ? 'p1' : 'p2';
      if (playRound(seats, { seed }).state.winnerId === strongId) wins++;
    }
    assert.ok(wins >= N * 0.8, `medium won only ${wins}/${N}`);
  });

  it('hard beats medium', () => {
    // Strength is checked at a fixed search depth so the result doesn't depend
    // on machine load (the live bot is time-boxed and searches deeper when it can).
    const fixedHard = (view, pid, rng) => ({
      type: 'sow',
      payload: { pit: hardMove(view.pits, view.mySide, rng, { budgetMs: 60_000, maxDepth: 7 }) },
    });
    let wins = 0;
    const N = 4;
    for (let seed = 1; seed <= N; seed++) {
      const hardId = seed % 2 ? 'p1' : 'p2';
      const rng = seededRng(seed);
      let s = mancala.init([{ id: 'p1' }, { id: 'p2' }], null, { seeds: 4 });
      while (s.phase !== 'RESULT') {
        const pid = s.turnPlayerId;
        const view = mancala.viewFor(s, pid);
        const action = pid === hardId ? fixedHard(view, pid, rng) : mancala.botAction(view, pid, 'medium', rng);
        const res = mancala.handleAction(s, pid, action);
        assert.equal(res.error, undefined, res.error);
        s = res.state;
      }
      if (s.winnerId === hardId) wins++;
    }
    assert.ok(wins >= 3, `hard won only ${wins}/${N}`);
  });

  it('a live hard move costs well under 200 ms of CPU', () => {
    const view = viewWith([4, 4, 4, 4, 4, 4, 0, 4, 4, 4, 4, 4, 4, 0]);
    let worst = 0;
    for (let i = 0; i < 5; i++) {
      worst = Math.max(worst, cpuTimed(() => mancala.botAction(view, 'p1', 'hard', seededRng(i + 1))).ms);
    }
    assert.ok(worst < 200, `worst hard move used ${worst.toFixed(0)} ms CPU`);
  });
});
