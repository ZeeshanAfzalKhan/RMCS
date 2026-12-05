import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as bingo from '../games/bingo/index.js';
import { isValidGrid, completedLines } from '../games/bingo/engine.js';
import { seededRng } from './seededRng.js';

const DIFFS = ['easy', 'medium', 'hard'];
const ORDERED = Array.from({ length: 25 }, (_, i) => i + 1);

/**
 * Play a whole round with bots in every seat. Every action goes through the
 * real handleAction; `onCall(view, pid, number, difficulty)` can assert.
 */
function playRound(seats, { seed = 1, linesToWin = 5, onCall } = {}) {
  const rng = seededRng(seed);
  const ids = Object.keys(seats);
  let s = bingo.init(ids.map((id) => ({ id })), null, { linesToWin });
  let guard = 0;
  while (s.phase !== 'RESULT') {
    assert.ok(guard++ < 200, 'runaway game');
    const pid = bingo.currentActors(s)[0];
    const view = bingo.viewFor(s, pid);
    const action = bingo.botAction(view, pid, seats[pid], rng);
    assert.ok(action, `${seats[pid]} bot returned no action in ${s.phase}`);
    if (action.type === 'call') onCall?.(view, pid, action.payload.number, seats[pid]);
    const res = bingo.handleAction(s, pid, action);
    assert.equal(res.error, undefined, `${seats[pid]} move rejected: ${res.error}`);
    s = res.state;
  }
  return s;
}

/** Mid-game view for p1 with the ordered grid and the given numbers called. */
function viewWith(called) {
  let s = bingo.init([{ id: 'p1' }, { id: 'p2' }]);
  s = bingo.handleAction(s, 'p1', { type: 'arrange', payload: { grid: ORDERED } }).state;
  s = bingo.handleAction(s, 'p2', { type: 'arrange', payload: { grid: ORDERED } }).state;
  return bingo.viewFor({ ...s, called, turnIndex: 0 }, 'p1');
}

describe('Bingo bot', () => {
  it('arranges a valid grid in set-up, reproducibly with a seed', () => {
    const view = bingo.viewFor(bingo.init([{ id: 'b1' }, { id: 'p2' }]), 'b1');
    for (const d of DIFFS) {
      const a = bingo.botAction(view, 'b1', d, seededRng(5));
      assert.equal(a.type, 'arrange');
      assert.ok(isValidGrid(a.payload.grid));
      assert.deepEqual(a.payload.grid, bingo.botAction(view, 'b1', d, seededRng(5)).payload.grid);
    }
  });

  it('full bot-only rounds finish with legal moves for 2–6 players and every target', () => {
    for (let k = 2; k <= 6; k++) {
      for (const linesToWin of [3, 4, 5]) {
        const seats = Object.fromEntries(Array.from({ length: k }, (_, i) => [`p${i + 1}`, DIFFS[i % 3]]));
        const end = playRound(seats, { seed: k * 10 + linesToWin, linesToWin });
        assert.equal(end.phase, 'RESULT');
        assert.ok(end.winners.length >= 1);
        for (const pid of end.winners) assert.ok(end.lines[pid] >= linesToWin);
      }
    }
  });

  it('only ever calls uncalled numbers from its own view', () => {
    for (const d of DIFFS) {
      playRound({ p1: d, p2: d, p3: d }, {
        seed: 9,
        onCall: (view, _pid, n) => {
          assert.ok(view.myGrid.includes(n));
          assert.ok(!view.called.includes(n));
        },
      });
    }
  });

  it('medium and hard finish a line when one number away', () => {
    // Top row 1–4 called: 5 completes it. Scatter other calls so nothing else is close.
    const view = viewWith([1, 2, 3, 4, 12, 18]);
    for (const d of ['medium', 'hard']) {
      for (let seed = 1; seed <= 10; seed++) {
        const a = bingo.botAction(view, 'p1', d, seededRng(seed));
        const after = completedLines(ORDERED, [...view.called, a.payload.number]);
        assert.ok(after.length > completedLines(ORDERED, view.called).length, `${d} missed the finishing call`);
      }
    }
  });

  it('hard prefers a number that finishes two lines at once', () => {
    // Top row needs 5, and column 5 (10, 15, 20, 25 called) also needs 5.
    // 21 would finish only column 1 (1, 6, 11, 16 called).
    const view = viewWith([1, 2, 3, 4, 10, 15, 20, 25, 6, 11, 16]);
    for (let seed = 1; seed <= 10; seed++) {
      assert.equal(bingo.botAction(view, 'p1', 'hard', seededRng(seed)).payload.number, 5);
    }
  });

  it('returns null when it has nothing to do', () => {
    const view = viewWith([1, 2, 3]);
    assert.equal(bingo.botAction({ ...view, turnPlayerId: 'p2' }, 'p1', 'hard', Math.random), null);
    assert.equal(bingo.botAction({ ...view, phase: 'RESULT' }, 'p1', 'hard', Math.random), null);
    const ready = bingo.viewFor({ ...bingo.init([{ id: 'p1' }, { id: 'p2' }]), grids: { p1: ORDERED, p2: null } }, 'p1');
    assert.equal(bingo.botAction(ready, 'p1', 'easy', Math.random), null); // already arranged
  });

  it('hard and medium beat easy in a clear majority of 2-player matches', () => {
    for (const strong of ['medium', 'hard']) {
      let wins = 0;
      const N = 60;
      for (let seed = 1; seed <= N; seed++) {
        const seats = seed % 2 ? { p1: strong, p2: 'easy' } : { p1: 'easy', p2: strong };
        const strongId = seats.p1 === strong ? 'p1' : 'p2';
        const end = playRound(seats, { seed });
        if (end.winners.length === 1 && end.winners[0] === strongId) wins++;
      }
      assert.ok(wins >= N * 0.8, `${strong} won only ${wins}/${N}`);
    }
  });

  it('hard beats medium more often than not', () => {
    let hard = 0;
    let medium = 0;
    for (let seed = 1; seed <= 100; seed++) {
      const seats = seed % 2 ? { p1: 'hard', p2: 'medium' } : { p1: 'medium', p2: 'hard' };
      const hardId = seats.p1 === 'hard' ? 'p1' : 'p2';
      const end = playRound(seats, { seed, linesToWin: 3 });
      if (end.winners.length !== 1) continue;
      if (end.winners[0] === hardId) hard++;
      else medium++;
    }
    assert.ok(hard > medium, `hard ${hard} vs medium ${medium}`);
  });
});
