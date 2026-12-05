import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as memory from '../games/memory/index.js';
import { dealDeck } from '../games/memory/engine.js';
import { seededRng } from './seededRng.js';
import { cpuTimed } from './cpuTime.js';

const DIFFS = ['easy', 'medium', 'hard'];
const SEEDS = [1, 2, 3, 7, 42];
const PAIRED = Array.from({ length: 16 }, (_, i) => Math.floor(i / 2)); // 2k, 2k+1 pair up

/** Bot-only round on a seeded deck, every action through the real handleAction. */
function playRound(seats, { seed = 1, pairs = 12, onAction } = {}) {
  const rng = seededRng(seed);
  const ids = Object.keys(seats);
  let s = { ...memory.init(ids.map((id) => ({ id })), null, { pairs }), cards: dealDeck(pairs, seed).cards };
  let guard = 0;
  while (s.phase !== 'RESULT') {
    assert.ok(guard++ < 2000, 'runaway game');
    const pid = memory.currentActors(s)[0];
    const view = memory.botViewFor(s, pid);
    const { result: action, ms } = cpuTimed(() => memory.botAction(view, pid, seats[pid], rng));
    assert.ok(ms < 200, `bot too slow (${ms} ms CPU)`);
    assert.ok(action, `${seats[pid]} returned no action`);
    onAction?.(view, pid, action);
    const res = memory.handleAction(s, pid, action);
    assert.equal(res.error, undefined, `${seats[pid]} move rejected: ${res.error}`);
    s = res.state;
  }
  return s;
}

/** p1-to-move view on the PAIRED deck with `seen` and optional first flip. */
function viewWith(seen, flipped = []) {
  const s = { ...memory.init([{ id: 'p1' }, { id: 'p2' }], null, { pairs: 8 }), cards: PAIRED, seen, flipped };
  return memory.botViewFor(s, 'p1');
}
const entry = (index) => ({ index, face: PAIRED[index] });

describe('Memory Match bot', () => {
  it('bot-only games always finish with legal actions only, for every difficulty and size', () => {
    for (const pairs of [8, 12, 18]) {
      for (const seed of SEEDS) {
        for (const d of DIFFS) playRound({ p1: d, p2: d }, { seed, pairs });
        const end = playRound({ p1: 'easy', p2: 'medium', p3: 'hard' }, { seed, pairs });
        assert.equal(end.phase, 'RESULT');
        const total = Object.values(end.pairs).reduce((a, b) => a + b, 0);
        assert.equal(total, pairs);
        assert.ok(end.winners.length >= 1);
      }
    }
  });

  it('every difficulty takes a pair it remembers', () => {
    const v = viewWith([entry(9), entry(6), entry(7)]); // 6 and 7 are the last two reveals
    for (const d of DIFFS) {
      for (let seed = 1; seed <= 5; seed++) {
        const first = memory.botAction(v, 'p1', d, seededRng(seed)).payload.index;
        assert.ok([6, 7].includes(first), `${d} turned ${first}`);
      }
    }
  });

  it("flips the first card's twin when it remembers it", () => {
    const v = viewWith([entry(3), entry(11)], [2]); // card 2 is up; its twin 3 was seen
    for (const d of DIFFS) assert.equal(memory.botAction(v, 'p1', d, seededRng(1)).payload.index, 3);
  });

  it('easy forgets older reveals, medium remembers 10, hard everything', () => {
    // Card 0's twin (1) was seen 11 reveals ago.
    const seen = [entry(1), ...[2, 4, 6, 8, 10, 12, 14, 3, 5, 7].map(entry)];
    const v = viewWith(seen, [0]);
    assert.equal(memory.botAction(v, 'p1', 'hard', seededRng(1)).payload.index, 1);
    const recent = viewWith([entry(1), ...[2, 4, 6, 8, 10, 12, 14, 9].map(entry)], [0]); // 9 entries ago
    assert.equal(memory.botAction(recent, 'p1', 'medium', seededRng(1)).payload.index, 1);
    let easyFound = 0;
    for (let seed = 1; seed <= 20; seed++) {
      if (memory.botAction(recent, 'p1', 'easy', seededRng(seed)).payload.index === 1) easyFound++;
    }
    assert.ok(easyFound < 20, 'easy should not remember that far back');
  });

  it('second flip never turns a remembered non-matching card while unknowns remain', () => {
    const v = viewWith([entry(2), entry(4), entry(6)], [0]);
    for (const d of DIFFS) {
      for (let seed = 1; seed <= 20; seed++) {
        const i = memory.botAction(v, 'p1', d, seededRng(seed)).payload.index;
        assert.ok(![0, 2, 4, 6].includes(i), `${d} turned known card ${i}`);
      }
    }
  });

  it('prefers cards nobody has turned yet', () => {
    // Easy remembers only 12 and 14; 2 and 4 were shown before, so it avoids them.
    const v = viewWith([entry(2), entry(4), entry(12), entry(14)]);
    for (let seed = 1; seed <= 20; seed++) {
      const i = memory.botAction(v, 'p1', 'easy', seededRng(seed)).payload.index;
      assert.ok(![2, 4, 12, 14].includes(i), `easy turned ${i}`);
    }
  });

  it('returns null when it is not its turn or the round is over', () => {
    const v = viewWith([]);
    assert.equal(memory.botAction({ ...v, turnPlayerId: 'p2' }, 'p1', 'hard', Math.random), null);
    assert.equal(memory.botAction({ ...v, phase: 'RESULT' }, 'p1', 'hard', Math.random), null);
  });

  it('better memory wins more pairs on average (2 players, seats swapped)', () => {
    const compare = (strong, weak) => {
      const totals = { [strong]: 0, [weak]: 0 };
      for (let seed = 1; seed <= 60; seed++) {
        for (const seats of [
          { p1: strong, p2: weak },
          { p1: weak, p2: strong },
        ]) {
          const end = playRound(seats, { seed, pairs: 18 });
          totals[seats.p1] += end.pairs.p1;
          totals[seats.p2] += end.pairs.p2;
        }
      }
      assert.ok(totals[strong] > totals[weak], `${strong} ${totals[strong]} vs ${weak} ${totals[weak]}`);
    };
    compare('medium', 'easy');
    compare('hard', 'medium');
  });
});
