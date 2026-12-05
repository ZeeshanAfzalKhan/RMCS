import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as bingo from '../games/bingo/index.js';
import { LINES, isValidGrid, completedLines, randomGrid } from '../games/bingo/engine.js';
import { seededRng } from './seededRng.js';

const players = (k) => Array.from({ length: k }, (_, i) => ({ id: `p${i + 1}`, name: `P${i + 1}` }));
const ORDERED = Array.from({ length: 25 }, (_, i) => i + 1); // rows: 1-5, 6-10, …

function apply(state, pid, type, payload) {
  const res = bingo.handleAction(state, pid, { type, payload });
  assert.equal(res.error, undefined, `${type} by ${pid} rejected: ${res.error}`);
  return res.state;
}

/** Everyone arranges; grids default to the ordered grid. */
function arrangeAll(state, grids = {}) {
  for (const pid of state.playerOrder) state = apply(state, pid, 'arrange', { grid: grids[pid] ?? ORDERED });
  return state;
}

/** Round that ends after `target` lines; the game itself only offers 3–5. */
function initWithTarget(k, target) {
  return { ...bingo.init(players(k)), linesToWin: target };
}

function caller(state) {
  return state.playerOrder[state.turnIndex];
}

describe('Bingo engine', () => {
  it('has 12 distinct lines of 5 cells', () => {
    assert.equal(LINES.length, 12);
    assert.equal(new Set(LINES.map((l) => l.join(','))).size, 12);
    for (const line of LINES) assert.equal(line.length, 5);
  });

  it('validates grids: each of 1–25 exactly once', () => {
    assert.equal(isValidGrid(ORDERED), true);
    assert.equal(isValidGrid(randomGrid(seededRng(3))), true);
    assert.equal(isValidGrid(ORDERED.slice(0, 24)), false);
    assert.equal(isValidGrid([...ORDERED.slice(0, 24), 24]), false); // duplicate
    assert.equal(isValidGrid([...ORDERED.slice(0, 24), 26]), false); // out of range
    assert.equal(isValidGrid([...ORDERED.slice(0, 24), 25.5]), false);
    assert.equal(isValidGrid('nope'), false);
  });

  it('counts rows, columns and both diagonals', () => {
    assert.deepEqual(completedLines(ORDERED, [1, 2, 3, 4, 5]), [0]); // top row
    assert.deepEqual(completedLines(ORDERED, [1, 6, 11, 16, 21]), [5]); // first column
    assert.deepEqual(completedLines(ORDERED, [1, 7, 13, 19, 25]), [10]); // diagonal
    assert.deepEqual(completedLines(ORDERED, [5, 9, 13, 17, 21]), [11]); // anti-diagonal
    assert.equal(completedLines(ORDERED, ORDERED).length, 12);
    assert.deepEqual(completedLines(null, ORDERED), []);
  });

  it('randomGrid is reproducible with a seeded rng', () => {
    assert.deepEqual(randomGrid(seededRng(7)), randomGrid(seededRng(7)));
  });
});

describe('Bingo plugin', () => {
  it('starts in SETUP with hidden grids and the lines-to-win option', () => {
    const s = bingo.init(players(3), null, { linesToWin: 3 });
    assert.equal(s.phase, 'SETUP');
    assert.equal(s.linesToWin, 3);
    assert.deepEqual(bingo.currentActors(s), ['p1', 'p2', 'p3']);
    assert.equal(bingo.init(players(2), null, { linesToWin: 9 }).linesToWin, 5); // invalid → default
  });

  it('rejects invalid arrangements and double locking', () => {
    let s = bingo.init(players(2));
    assert.match(bingo.handleAction(s, 'p1', { type: 'arrange', payload: { grid: [1, 2, 3] } }).error, /exactly once/);
    assert.match(bingo.handleAction(s, 'p9', { type: 'arrange', payload: { grid: ORDERED } }).error, /not seated/);
    s = apply(s, 'p1', 'arrange', { grid: ORDERED });
    assert.match(bingo.handleAction(s, 'p1', { type: 'arrange', payload: { grid: ORDERED } }).error, /already locked/);
    assert.deepEqual(bingo.currentActors(s), ['p2']);
    assert.match(bingo.handleAction(s, 'p1', { type: 'call', payload: { number: 1 } }).error, /during play/);
  });

  it('moves to PLAYING when everyone is ready; starter rotates by round', () => {
    let s = arrangeAll(bingo.init(players(3)));
    assert.equal(s.phase, 'PLAYING');
    assert.equal(caller(s), 'p1');
    assert.deepEqual(bingo.currentActors(s), ['p1']);

    let r2 = arrangeAll(bingo.init(players(3), s));
    assert.equal(r2.roundNumber, 2);
    assert.equal(caller(r2), 'p2');
  });

  it('validates calls: turn, range, repeats; turns rotate', () => {
    let s = arrangeAll(bingo.init(players(2)));
    assert.match(bingo.handleAction(s, 'p2', { type: 'call', payload: { number: 1 } }).error, /Not your turn/);
    assert.match(bingo.handleAction(s, 'p1', { type: 'call', payload: { number: 0 } }).error, /1 to 25/);
    assert.match(bingo.handleAction(s, 'p1', { type: 'call', payload: { number: 26 } }).error, /1 to 25/);
    s = apply(s, 'p1', 'call', { number: 13 });
    assert.equal(caller(s), 'p2');
    assert.deepEqual(s.lastCall, { number: 13, playerId: 'p1' });
    assert.match(bingo.handleAction(s, 'p2', { type: 'call', payload: { number: 13 } }).error, /already been called/);
    assert.match(bingo.handleAction(s, 'p1', { type: 'dance' }).error, /Unknown action/);
  });

  it('first player to reach the target wins and scores carry over', () => {
    // p2 swaps 5 and 6, so calling 1–5 completes no line for p2.
    const swapped = [...ORDERED];
    [swapped[4], swapped[5]] = [swapped[5], swapped[4]];
    let s = arrangeAll(initWithTarget(2, 1), { p2: swapped });
    for (const n of [1, 2, 3, 4]) s = apply(s, caller(s), 'call', { number: n });
    assert.equal(s.phase, 'PLAYING');
    s = apply(s, caller(s), 'call', { number: 5 }); // completes p1's top row
    assert.equal(s.phase, 'RESULT');
    assert.deepEqual(s.winners, ['p1']);
    assert.equal(s.isTie, false);
    assert.equal(s.scores.get('p1'), 1);
    assert.equal(bingo.isOver(s), true);
    assert.deepEqual(bingo.currentActors(s), []);

    const next = bingo.init(players(2), s, { linesToWin: 1 });
    assert.equal(next.scores.get('p1'), 1);
    assert.equal(next.scores.get('p2'), 0);
  });

  it('players reaching the target on the same call share the win', () => {
    let s = arrangeAll(initWithTarget(3, 1)); // identical grids
    for (const n of [1, 2, 3, 4, 5]) s = apply(s, caller(s), 'call', { number: n });
    assert.equal(s.phase, 'RESULT');
    assert.deepEqual(s.winners, ['p1', 'p2', 'p3']);
    assert.equal(s.isTie, true);
    for (const pid of ['p1', 'p2', 'p3']) assert.equal(s.scores.get(pid), 1);
  });

  it('a full game always ends with a winner by the 25th call (5 lines)', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const rng = seededRng(seed);
      const grids = { p1: randomGrid(rng), p2: randomGrid(rng), p3: randomGrid(rng) };
      let s = arrangeAll(bingo.init(players(3)), grids);
      const order = randomGrid(rng);
      for (const n of order) {
        if (s.phase !== 'PLAYING') break;
        s = apply(s, caller(s), 'call', { number: n });
      }
      assert.equal(s.phase, 'RESULT');
      assert.ok(s.winners.length >= 1);
      for (const pid of s.winners) assert.ok(s.lines[pid] >= 5);
    }
  });

  it('viewFor hides other grids until RESULT, then reveals them with lines', () => {
    let s = arrangeAll(initWithTarget(2, 1), { p2: [...ORDERED].reverse() });
    let v = bingo.viewFor(s, 'p1');
    assert.deepEqual(v.myGrid, ORDERED);
    assert.equal(v.revealed, null);
    assert.equal(JSON.stringify(v).includes('"grids"'), false);
    assert.deepEqual(v.ready, { p1: true, p2: true });
    assert.equal(v.turnPlayerId, 'p1');

    const setup = bingo.viewFor(bingo.init(players(2)), 'p2');
    assert.equal(setup.myGrid, null);
    assert.deepEqual(setup.ready, { p1: false, p2: false });

    for (const n of [1, 2, 3, 4, 5]) s = apply(s, caller(s), 'call', { number: n });
    v = bingo.viewFor(s, 'p2');
    assert.deepEqual(v.revealed.p1.grid, ORDERED);
    assert.deepEqual(v.revealed.p1.lines, [0]);
    assert.deepEqual(v.myLines, [4]); // reversed grid: 1–5 sit on the bottom row
  });

  it('a leaver drops out of the turn order; the round continues with 2+', () => {
    let s = arrangeAll(bingo.init(players(3)));
    s = apply(s, 'p1', 'call', { number: 1 }); // p2's turn
    const out = bingo.onPlayerLeft(s, 'p2');
    assert.equal(out.action, 'CONTINUE');
    assert.deepEqual(out.state.playerOrder, ['p1', 'p3']);
    assert.equal(caller(out.state), 'p3');
    assert.equal(out.state.grids.p2, undefined);
  });

  it('the last player still arranging leaving starts the calling', () => {
    let s = bingo.init(players(3));
    s = apply(s, 'p1', 'arrange', { grid: ORDERED });
    s = apply(s, 'p2', 'arrange', { grid: ORDERED });
    const out = bingo.onPlayerLeft(s, 'p3');
    assert.equal(out.action, 'CONTINUE');
    assert.equal(out.state.phase, 'PLAYING');
  });

  it('dropping below 2 players ends the match and the remaining player wins', () => {
    const s = arrangeAll(bingo.init(players(2)));
    const out = bingo.onPlayerLeft(s, 'p1');
    assert.equal(out.action, 'END_MATCH');
    assert.equal(out.state.phase, 'RESULT');
    assert.deepEqual(out.state.winners, ['p2']);
    assert.equal(out.state.scores.get('p2'), 1);
    assert.ok(out.state.abortedReason);
  });

  it('leaving after the result keeps the result', () => {
    let s = arrangeAll(initWithTarget(2, 1));
    for (const n of [1, 2, 3, 4, 5]) s = apply(s, caller(s), 'call', { number: n });
    const out = bingo.onPlayerLeft(s, 'p2');
    assert.equal(out.action, 'CONTINUE');
    assert.equal(out.state.phase, 'RESULT');
  });
});
