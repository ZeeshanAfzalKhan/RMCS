import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as checkers from '../games/checkers/index.js';
import { generateTurns } from '../games/checkers/bot.js';
import { seededRng } from './seededRng.js';

const PLAYERS = [{ id: 'p1' }, { id: 'p2' }];
const D = { color: 'dark', king: false };
const L = { color: 'light', king: false };
const LK = { color: 'light', king: true };

/**
 * Play one full game the way the bot runner does: whoever is on turn
 * (including mid multi-jump) is asked for one step, which goes through handleAction.
 */
function playGame(strategies, seed, roundNumber = 1, stats = null) {
  const rng = seededRng(seed);
  let state = checkers.init(PLAYERS, roundNumber > 1 ? { roundNumber: roundNumber - 1, scores: new Map() } : null);
  let guard = 0;
  while (state.phase === 'PLAYING') {
    assert.ok(guard++ < 1000, 'game did not finish');
    const pid = state.turnPlayerId;
    const t0 = process.cpuUsage(); // CPU time, so a busy test machine does not skew it
    const action = strategies[pid](checkers.viewFor(state, pid), pid, rng);
    if (stats) {
      const used = process.cpuUsage(t0);
      stats.max = Math.max(stats.max, (used.user + used.system) / 1000);
    }
    const res = checkers.handleAction(state, pid, action);
    assert.equal(res.error, undefined, `move rejected: ${res.error}`);
    state = res.state;
  }
  return state;
}

const bot = (difficulty) => (view, pid, rng) => checkers.botAction(view, pid, difficulty, rng);

function stateWith(cells, toMove = 'p1', extra = {}) {
  const s = checkers.init(PLAYERS);
  const board = Array(64).fill(null);
  for (const [i, p] of Object.entries(cells)) board[Number(i)] = p;
  return { ...s, board, colors: { p1: 'dark', p2: 'light' }, turnPlayerId: toMove, ...extra };
}

describe('Checkers bot', () => {
  it('random bot vs bot games always finish with only legal moves (every difficulty)', () => {
    const games = { easy: 40, medium: 8, hard: 2 };
    for (const d of ['easy', 'medium', 'hard']) {
      const stats = { max: 0 };
      for (let seed = 1; seed <= games[d]; seed++) {
        // Hard plays easy here so the run stays quick; it plays hard below.
        const opponent = d === 'hard' ? bot('easy') : bot(d);
        const end = playGame({ p1: bot(d), p2: opponent }, seed, (seed % 2) + 1, stats);
        assert.equal(end.phase, 'RESULT');
      }
      assert.ok(stats.max < 200, `${d}: slowest move used ${stats.max} ms of CPU`);
    }
  });

  it('continues a multi-jump with the forced piece at every difficulty', () => {
    // Dark has just jumped onto 35 and must jump again over 26 (to 17).
    const state = stateWith({ 35: D, 26: L, 49: D, 1: L }, 'p1', { mustContinueFrom: 35 });
    for (const d of ['easy', 'medium', 'hard']) {
      const action = checkers.botAction(checkers.viewFor(state, 'p1'), 'p1', d, seededRng(1));
      assert.deepEqual(action.payload, { from: 35, to: 17 }, d);
      assert.ok(checkers.handleAction(state, 'p1', action).state);
    }
  });

  it('expands whole turns: a double jump is one turn ending on the last square', () => {
    const b = new Int8Array(64);
    b[53] = 1; // dark man
    b[44] = -1;
    b[26] = -1;
    const turns = generateTurns(b, 1);
    assert.equal(turns.length, 1);
    assert.deepEqual(turns[0].first, { from: 53, to: 35 });
    assert.equal(turns[0].board[17], 1);
    assert.equal(turns[0].board[44], 0);
    assert.equal(turns[0].board[26], 0);
  });

  it('medium and hard choose the capture route that takes more pieces', () => {
    // From 53: left route 53->35->17 takes two; right route 53->39 takes one.
    const state = stateWith({ 53: D, 44: L, 26: L, 46: L, 7: L });
    for (const d of ['medium', 'hard']) {
      for (let seed = 1; seed <= 5; seed++) {
        const action = checkers.botAction(checkers.viewFor(state, 'p1'), 'p1', d, seededRng(seed));
        assert.deepEqual(action.payload, { from: 53, to: 35 }, d);
      }
    }
  });

  it('hard does not walk a man into a free capture', () => {
    // Dark man on 42 may go to 33 (safe) or 35 (taken at once by the light king on 28).
    const state = stateWith({ 42: D, 28: LK, 7: L });
    for (let seed = 1; seed <= 5; seed++) {
      const action = checkers.botAction(checkers.viewFor(state, 'p1'), 'p1', 'hard', seededRng(seed));
      assert.notDeepEqual(action.payload, { from: 42, to: 35 });
    }
  });

  it('hard and medium beat easy', () => {
    for (let seed = 1; seed <= 2; seed++) {
      const end = playGame({ p1: bot('hard'), p2: bot('easy') }, seed, (seed % 2) + 1);
      assert.equal(end.winnerId, 'p1', `hard did not beat easy on seed ${seed}`);
    }
    let mediumWins = 0;
    for (let seed = 1; seed <= 10; seed++) {
      const end = playGame({ p1: bot('medium'), p2: bot('easy') }, seed, (seed % 2) + 1);
      if (end.winnerId === 'p1') mediumWins++;
    }
    assert.ok(mediumWins >= 8, `medium won only ${mediumWins}/10`);
  });

  it('returns null when it is not its turn or the game is over', () => {
    const state = checkers.init(PLAYERS);
    assert.equal(checkers.botAction(checkers.viewFor(state, 'p2'), 'p2', 'hard', Math.random), null);
    const end = playGame({ p1: bot('easy'), p2: bot('easy') }, 2);
    assert.equal(checkers.botAction(checkers.viewFor(end, 'p1'), 'p1', 'medium', Math.random), null);
  });
});
