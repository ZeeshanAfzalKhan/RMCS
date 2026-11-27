import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { shuffleRoles, assignRoles, computeScores, applyDeltas, ROLES } from '../games/rmcs/engine.js';

describe('shuffleRoles', () => {
  it('returns exactly 4 roles', () => {
    const result = shuffleRoles();
    assert.equal(result.length, 4);
  });

  it('contains all 4 unique roles', () => {
    const result = shuffleRoles();
    const unique = new Set(result);
    assert.equal(unique.size, 4);
    for (const role of ROLES) {
      assert.ok(unique.has(role), `Missing role: ${role}`);
    }
  });

  it('produces different orderings over multiple runs', () => {
    const results = new Set();
    for (let i = 0; i < 20; i++) {
      results.add(shuffleRoles().join(','));
    }
    // With 4! = 24 permutations, 20 runs should yield > 1 unique ordering
    assert.ok(results.size > 1, 'Shuffle appears deterministic');
  });
});

describe('assignRoles', () => {
  it('assigns a role to each player', () => {
    const ids = ['p1', 'p2', 'p3', 'p4'];
    const map = assignRoles(ids);
    assert.equal(map.size, 4);
    const roles = [...map.values()];
    const unique = new Set(roles);
    assert.equal(unique.size, 4);
  });
});

describe('computeScores', () => {
  function setupRoles(assignment) {
    const map = new Map();
    for (const [role, pid] of Object.entries(assignment)) {
      map.set(pid, role);
    }
    return map;
  }

  it('correct guess: Sipahi +500, Chor 0, Raja 1000, Mantri 800', () => {
    const roleMap = setupRoles({ Raja: 'r', Mantri: 'm', Sipahi: 's', Chor: 'c' });
    const { deltas, outcome, correct } = computeScores(roleMap, 'c');
    assert.equal(correct, true);
    assert.equal(deltas.get('r'), 1000);
    assert.equal(deltas.get('m'), 800);
    assert.equal(deltas.get('s'), 500);
    assert.equal(deltas.get('c'), 0);
    assert.ok(outcome.includes('caught'));
  });

  it('wrong guess: Chor +500, Sipahi 0, Raja 1000, Mantri 800', () => {
    const roleMap = setupRoles({ Raja: 'r', Mantri: 'm', Sipahi: 's', Chor: 'c' });
    const { deltas, outcome, correct } = computeScores(roleMap, 'm'); // guessed Mantri (wrong)
    assert.equal(correct, false);
    assert.equal(deltas.get('r'), 1000);
    assert.equal(deltas.get('m'), 800);
    assert.equal(deltas.get('s'), 0);
    assert.equal(deltas.get('c'), 500);
    assert.ok(outcome.includes('wrong'));
  });
});

describe('applyDeltas', () => {
  it('accumulates scores correctly', () => {
    const scores = new Map([['a', 1000], ['b', 800]]);
    const deltas = new Map([['a', 500], ['b', 0], ['c', 300]]);
    const next = applyDeltas(scores, deltas);
    assert.equal(next.get('a'), 1500);
    assert.equal(next.get('b'), 800);
    assert.equal(next.get('c'), 300);
  });
});
