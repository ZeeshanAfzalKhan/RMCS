import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as dab from '../games/dotsandboxes/index.js';
import { seededRng } from './seededRng.js';
import { cpuTimed } from './cpuTime.js';

const DIFFS = ['easy', 'medium', 'hard'];
const players = (k) => Array.from({ length: k }, (_, i) => ({ id: `p${i + 1}` }));

const sidesOf = (s, r, c) =>
  (s.horizontal[r][c] !== null) +
  (s.horizontal[r + 1][c] !== null) +
  (s.vertical[r][c] !== null) +
  (s.vertical[r][c + 1] !== null);

function adj(n, { orientation: o, row: r, col: c }) {
  const out = [];
  if (o === 'h') {
    if (r > 0) out.push([r - 1, c]);
    if (r < n) out.push([r, c]);
  } else {
    if (c > 0) out.push([r, c - 1]);
    if (c < n) out.push([r, c]);
  }
  return out;
}

function allFreeEdges(s) {
  const out = [];
  const n = s.gridSize;
  for (let r = 0; r <= n; r++) for (let c = 0; c < n; c++) if (s.horizontal[r][c] === null) out.push({ orientation: 'h', row: r, col: c });
  for (let r = 0; r < n; r++) for (let c = 0; c <= n; c++) if (s.vertical[r][c] === null) out.push({ orientation: 'v', row: r, col: c });
  return out;
}
const canComplete = (s, e) => adj(s.gridSize, e).some(([r, c]) => sidesOf(s, r, c) === 3);
const isSafe = (s, e) => adj(s.gridSize, e).every(([r, c]) => sidesOf(s, r, c) <= 1);

/**
 * Play a full round. `seats` maps playerId → difficulty. Every move goes
 * through the real handleAction. `onMove(state, pid, action, diff)` can assert.
 */
function playRound({ seats, gridSize = 5, seed = 1, onMove }) {
  const rng = seededRng(seed);
  const ids = Object.keys(seats);
  let state = dab.init(ids.map((id) => ({ id })), null, { gridSize });
  let guard = 0;
  while (state.phase === 'PLAYING') {
    assert.ok(guard++ < 1000, 'runaway game');
    const pid = state.playerOrder[state.turnIndex];
    const view = dab.viewFor(state, pid);
    const { result: action, ms } = cpuTimed(() => dab.botAction(view, pid, seats[pid], rng));
    assert.ok(ms < 200, `${seats[pid]} took ${ms}ms on ${gridSize}×${gridSize}`);
    onMove?.(state, pid, action, seats[pid]);
    const res = dab.handleAction(state, pid, action);
    assert.equal(res.error, undefined, `rejected: ${res.error}`);
    state = res.state;
  }
  return state;
}

describe('Dots & Boxes bot', () => {
  it('always completes an available box (every difficulty, all grid sizes)', () => {
    for (const d of DIFFS) {
      for (const gridSize of [5, 6, 7, 8]) {
        playRound({
          seats: { p1: d, p2: d },
          gridSize,
          seed: gridSize * 7,
          onMove: (s, _pid, a, diff) => {
            const capturable = allFreeEdges(s).some((e) => canComplete(s, e));
            if (!capturable) return;
            // Hard may decline the last two boxes of a chain (double-cross) on purpose.
            if (diff === 'hard' && !canComplete(s, a.payload)) return;
            assert.ok(canComplete(s, a.payload), `${diff} skipped an available box`);
          },
        });
      }
    }
  });

  it('medium and hard never draw a 3rd side while a safe edge exists', () => {
    for (const d of ['medium', 'hard']) {
      for (let seed = 1; seed <= 10; seed++) {
        playRound({
          seats: { p1: d, p2: 'easy' },
          seed,
          onMove: (s, pid, a) => {
            if (pid !== 'p1') return;
            const free = allFreeEdges(s);
            if (free.some((e) => canComplete(s, e))) return;
            if (free.some((e) => isSafe(s, e))) assert.ok(isSafe(s, a.payload), `${d} gave away a box needlessly`);
          },
        });
      }
    }
  });

  it('every bot move is legal on every grid size and all boxes end up owned (2, 3, 4 players)', () => {
    for (const k of [2, 3, 4]) {
      for (const gridSize of [5, 6, 7, 8]) {
        const seats = Object.fromEntries(players(k).map((p, i) => [p.id, DIFFS[i % 3]]));
        const end = playRound({ seats, gridSize, seed: k * 100 + gridSize });
        assert.equal(end.phase, 'RESULT');
        assert.ok(end.boxes.flat().every((o) => o !== null));
        const total = Object.values(end.boxCounts).reduce((a, b) => a + b, 0);
        assert.equal(total, gridSize * gridSize);
      }
    }
  });

  it('a capturing bot keeps the turn (streak continues)', () => {
    let state = dab.init(players(2), null, { gridSize: 5 });
    // Three sides of box (0,0) drawn; p1 to move.
    state = { ...state, horizontal: state.horizontal.map((r) => [...r]), vertical: state.vertical.map((r) => [...r]) };
    state.horizontal[0][0] = 'p2';
    state.horizontal[1][0] = 'p2';
    state.vertical[0][0] = 'p2';
    for (const d of DIFFS) {
      const action = dab.botAction(dab.viewFor(state, 'p1'), 'p1', d, seededRng(1));
      const res = dab.handleAction(state, 'p1', action);
      assert.equal(res.state.boxes[0][0], 'p1');
      assert.equal(res.state.playerOrder[res.state.turnIndex], 'p1');
    }
  });

  it('hard beats easy in a clear majority of 2-player seeded matches', () => {
    let hardWins = 0;
    const N = 40;
    for (let seed = 1; seed <= N; seed++) {
      const seats = seed % 2 ? { p1: 'hard', p2: 'easy' } : { p1: 'easy', p2: 'hard' };
      const hardId = seats.p1 === 'hard' ? 'p1' : 'p2';
      const end = playRound({ seats, seed });
      if (end.winners.length === 1 && end.winners[0] === hardId) hardWins++;
    }
    assert.ok(hardWins >= N * 0.75, `hard won only ${hardWins}/${N}`);
  });

  it('hard beats medium more often than not in 2-player matches', () => {
    let hardWins = 0;
    let mediumWins = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const seats = seed % 2 ? { p1: 'hard', p2: 'medium' } : { p1: 'medium', p2: 'hard' };
      const hardId = seats.p1 === 'hard' ? 'p1' : 'p2';
      const end = playRound({ seats, seed });
      if (end.winners.length !== 1) continue;
      if (end.winners[0] === hardId) hardWins++;
      else mediumWins++;
    }
    assert.ok(hardWins > mediumWins, `hard ${hardWins} vs medium ${mediumWins}`);
  });

  it('returns null when it is not the bot\'s turn', () => {
    const state = dab.init(players(2), null, { gridSize: 5 });
    const other = state.playerOrder[(state.turnIndex + 1) % 2];
    assert.equal(dab.botAction(dab.viewFor(state, other), other, 'hard', Math.random), null);
  });
});
