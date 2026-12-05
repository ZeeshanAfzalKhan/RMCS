import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as sea from '../games/seabattle/index.js';
import { validateFleet } from '../games/seabattle/engine.js';
import { seededRng } from './seededRng.js';
import { cpuTimed } from './cpuTime.js';

const DIFFS = ['easy', 'medium', 'hard'];
const SEEDS = [1, 2, 3, 7, 42];

/** Bot-only round through the real handleAction. Returns the final state and shot counts. */
function playRound(seats, seed = 1, onAction) {
  const rng = seededRng(seed);
  const ids = Object.keys(seats);
  let s = sea.init(ids.map((id) => ({ id })));
  let guard = 0;
  while (s.phase !== 'RESULT') {
    assert.ok(guard++ < 250, 'runaway game');
    const pid = sea.currentActors(s)[0];
    const view = sea.viewFor(s, pid);
    const { result: action, ms } = cpuTimed(() => sea.botAction(view, pid, seats[pid], rng));
    assert.ok(ms < 200, `bot too slow (${ms} ms CPU)`);
    assert.ok(action, `${seats[pid]} bot returned no action in ${s.phase}`);
    onAction?.(view, pid, action);
    const res = sea.handleAction(s, pid, action);
    assert.equal(res.error, undefined, `${seats[pid]} move rejected: ${res.error}`);
    s = res.state;
  }
  return s;
}

/** Shots one bot needs to sink a fixed random fleet on its own (opponent passes). */
function shotsToWin(difficulty, seed) {
  const rng = seededRng(seed);
  let s = sea.init([{ id: 'b' }, { id: 't' }]);
  s = sea.handleAction(s, 'b', { type: 'place', payload: { ships: sea.botAction(sea.viewFor(s, 'b'), 'b', 'easy', rng).payload.ships } }).state;
  s = sea.handleAction(s, 't', { type: 'place', payload: { ships: sea.botAction(sea.viewFor(s, 't'), 't', 'easy', seededRng(seed * 31)).payload.ships } }).state;
  let n = 0;
  while (s.phase === 'PLAYING') {
    s = { ...s, turnPlayerId: 'b' };
    const a = sea.botAction(sea.viewFor(s, 'b'), 'b', difficulty, rng);
    const res = sea.handleAction(s, 'b', a);
    assert.equal(res.error, undefined);
    s = res.state;
    n++;
  }
  return n;
}

/** A PLAYING view for p1 with the given shots fired at p2's FLEET. */
const FLEET = [
  { row: 0, col: 0, length: 5, horizontal: true },
  { row: 2, col: 0, length: 4, horizontal: true },
  { row: 4, col: 0, length: 3, horizontal: true },
  { row: 6, col: 0, length: 3, horizontal: true },
  { row: 5, col: 5, length: 2, horizontal: false },
];
function viewAfter(p1Shots) {
  let s = sea.init([{ id: 'p1' }, { id: 'p2' }]);
  s = sea.handleAction(s, 'p1', { type: 'place', payload: { ships: FLEET } }).state;
  s = sea.handleAction(s, 'p2', { type: 'place', payload: { ships: FLEET } }).state;
  return sea.viewFor({ ...s, shots: { p1: p1Shots, p2: [] }, turnPlayerId: 'p1' }, 'p1');
}

describe('Sea Battle bot', () => {
  it('places a legal random fleet, reproducibly with a seed', () => {
    const view = sea.viewFor(sea.init([{ id: 'b' }, { id: 'p' }]), 'b');
    for (const d of DIFFS) {
      const a = sea.botAction(view, 'b', d, seededRng(5));
      assert.equal(a.type, 'place');
      assert.equal(validateFleet(a.payload.ships).error, undefined);
      assert.deepEqual(a.payload.ships, sea.botAction(view, 'b', d, seededRng(5)).payload.ships);
    }
  });

  it('bot-only games always finish with legal actions only, for every difficulty', () => {
    for (const a of DIFFS) {
      for (const b of DIFFS) {
        for (const seed of SEEDS) {
          const end = playRound({ p1: a, p2: b }, seed, (view, _pid, action) => {
            if (action.type === 'fire') assert.ok(!view.myShots.some((x) => x.index === action.payload.index));
          });
          assert.equal(end.phase, 'RESULT');
          assert.ok(['p1', 'p2'].includes(end.winnerId));
        }
      }
    }
  });

  it('returns null when it is not its turn, after placing, or at RESULT', () => {
    const v = viewAfter([]);
    assert.equal(sea.botAction({ ...v, turnPlayerId: 'p2' }, 'p1', 'hard', Math.random), null);
    assert.equal(sea.botAction({ ...v, phase: 'RESULT' }, 'p1', 'hard', Math.random), null);
    const setup = sea.viewFor(
      sea.handleAction(sea.init([{ id: 'p1' }, { id: 'p2' }]), 'p1', { type: 'place', payload: { ships: FLEET } }).state,
      'p1'
    );
    assert.equal(sea.botAction(setup, 'p1', 'easy', Math.random), null);
  });

  it('medium and hard chase a lone hit with a neighbouring cell', () => {
    // 55 is the top of the vertical Patrol; 99 a miss.
    const v = viewAfter([99, 55]);
    for (const d of ['medium', 'hard']) {
      for (let seed = 1; seed <= 10; seed++) {
        const i = sea.botAction(v, 'p1', d, seededRng(seed)).payload.index;
        assert.ok([45, 65, 54, 56].includes(i), `${d} fired ${i}`);
      }
    }
  });

  it('medium and hard follow a line of two hits', () => {
    const v = viewAfter([1, 2]); // Flagship cells, not sunk
    for (const d of ['medium', 'hard']) {
      for (let seed = 1; seed <= 10; seed++) {
        const i = sea.botAction(v, 'p1', d, seededRng(seed)).payload.index;
        assert.ok([0, 3].includes(i), `${d} fired ${i}`);
      }
    }
  });

  it('after a sink, hard goes back to hunting on a grid spaced by the shortest ship left', () => {
    const v = viewAfter([55, 65]); // Patrol sunk: the shortest ship left is 3 long
    assert.equal(v.enemySunk.length, 1);
    for (let seed = 1; seed <= 10; seed++) {
      const i = sea.botAction(v, 'p1', 'hard', seededRng(seed)).payload.index;
      assert.ok((Math.floor(i / 10) + (i % 10)) % 3 === 0, `hard hunted off-grid at ${i}`);
    }
  });

  it('hard sinks a fleet in fewer shots than medium, and medium fewer than easy', () => {
    const avg = (d) => {
      let total = 0;
      for (let seed = 1; seed <= 30; seed++) total += shotsToWin(d, seed);
      return total / 30;
    };
    const easy = avg('easy');
    const medium = avg('medium');
    const hard = avg('hard');
    assert.ok(medium < easy, `medium ${medium} vs easy ${easy}`);
    assert.ok(hard < medium, `hard ${hard} vs medium ${medium}`);
  });
});
