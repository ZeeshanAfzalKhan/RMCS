import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as gomoku from '../games/gomoku/index.js';
import { toPosition, threatScore, candidatePoints } from '../games/gomoku/bot.js';
import { seededRng } from './seededRng.js';

const PLAYERS = [{ id: 'p1' }, { id: 'p2' }];
const DIFFICULTIES = ['easy', 'medium', 'hard'];
const N = 15;
const at = (r, c) => r * N + c;

/** Play one full game; every move goes through the real handleAction. */
function playGame(strategies, seed, { gridSize = 15, roundNumber = 1 } = {}) {
  const rng = seededRng(seed);
  const prev = roundNumber > 1 ? { roundNumber: roundNumber - 1, scores: new Map() } : null;
  let state = gomoku.init(PLAYERS, prev, { gridSize });
  while (state.phase === 'PLAYING') {
    const pid = state.turnPlayerId;
    const action = strategies[pid](gomoku.viewFor(state, pid), pid, rng);
    const res = gomoku.handleAction(state, pid, action);
    assert.equal(res.error, undefined, `move rejected: ${res.error}`);
    state = res.state;
  }
  return state;
}

const randomPlayer = (view, _pid, rng) => {
  const free = [];
  view.board.forEach((c, i) => c === null && free.push(i));
  return { type: 'place', payload: { index: free[Math.floor(rng() * free.length)] } };
};
const bot = (difficulty) => (view, pid, rng) => gomoku.botAction(view, pid, difficulty, rng);

/** 15×15 state with p1 (X) stones and p2 (O) stones placed; p1 to move. */
function stateWith(xs, os, toMove = 'p1') {
  const s = gomoku.init(PLAYERS);
  const board = [...s.board];
  for (const i of xs) board[i] = 'p1';
  for (const i of os) board[i] = 'p2';
  return { ...s, board, turnPlayerId: toMove, moveCount: xs.length + os.length };
}

function moveOf(state, difficulty, seed = 1) {
  return gomoku.botAction(gomoku.viewFor(state, 'p1'), 'p1', difficulty, seededRng(seed)).payload.index;
}

describe('Gomoku bot', () => {
  it('medium and hard complete their own four', () => {
    const xs = [at(7, 3), at(7, 4), at(7, 5), at(7, 6)];
    const os = [at(7, 2), at(8, 4), at(8, 5), at(9, 9)];
    const state = stateWith(xs, os);
    for (const d of ['medium', 'hard']) {
      for (let seed = 1; seed <= 5; seed++) {
        const res = gomoku.handleAction(state, 'p1', { type: 'place', payload: { index: moveOf(state, d, seed) } });
        assert.equal(res.state.winnerId, 'p1', `${d} missed its five`);
      }
    }
  });

  it('medium and hard block an open four (and a closed four)', () => {
    const openFour = stateWith([at(3, 3), at(10, 10), at(11, 2)], [at(6, 4), at(6, 5), at(6, 6), at(6, 7)]);
    const closedFour = stateWith([at(5, 5), at(6, 3), at(11, 2)], [at(5, 6), at(5, 7), at(5, 8), at(5, 9)]);
    for (const d of ['medium', 'hard']) {
      for (let seed = 1; seed <= 5; seed++) {
        assert.ok([at(6, 3), at(6, 8)].includes(moveOf(openFour, d, seed)), `${d} ignored the open four`);
        assert.equal(moveOf(closedFour, d, seed), at(5, 10), `${d} ignored the closed four`);
      }
    }
  });

  it('prefers its own five over blocking', () => {
    const state = stateWith(
      [at(2, 2), at(2, 3), at(2, 4), at(2, 5)],
      [at(9, 2), at(9, 3), at(9, 4), at(9, 5), at(3, 3)]
    );
    for (const d of ['medium', 'hard']) {
      assert.ok([at(2, 1), at(2, 6)].includes(moveOf(state, d)), `${d} blocked instead of winning`);
    }
  });

  it('hard always answers an open three', () => {
    const cases = [
      [[at(3, 3), at(11, 11)], [at(7, 6), at(7, 7), at(7, 8)]],
      [[at(2, 12), at(12, 2)], [at(5, 5), at(6, 6), at(8, 8)]], // split three
      [[at(1, 1), at(13, 13)], [at(4, 9), at(5, 9), at(6, 9)]],
    ];
    for (const [xs, os] of cases) {
      const state = stateWith(xs, os);
      for (let seed = 1; seed <= 3; seed++) {
        const move = moveOf(state, 'hard', seed);
        const pos = toPosition(gomoku.viewFor(state, 'p1'), 'p1');
        pos.cells[move] = 1;
        pos.stones++;
        const worst = Math.max(...candidatePoints(pos, 2).map((i) => threatScore(pos, i, 2)));
        assert.ok(worst < 1_000_000, `opponent can still make an open four after ${move}`);
      }
    }
  });

  it('easy plays next to existing stones and sometimes misses a win', () => {
    const xs = [at(7, 3), at(7, 4), at(7, 5), at(7, 6)];
    const os = [at(7, 2), at(8, 4), at(8, 5), at(9, 9)];
    const state = stateWith(xs, os);
    let wins = 0;
    for (let seed = 1; seed <= 100; seed++) {
      const move = moveOf(state, 'easy', seed);
      if (move === at(7, 7)) wins++;
      const r = Math.floor(move / N);
      const c = move % N;
      const near = [...xs, ...os].some((i) => Math.abs(Math.floor(i / N) - r) <= 1 && Math.abs((i % N) - c) <= 1);
      assert.ok(near, `easy played far from the stones at ${move}`);
    }
    assert.ok(wins > 30 && wins < 90, `easy took the win ${wins}/100 times`);
  });

  it('hard opens at the centre and beats medium most of the time', () => {
    const opening = gomoku.botAction(gomoku.viewFor(gomoku.init(PLAYERS), 'p1'), 'p1', 'hard', seededRng(1));
    assert.equal(opening.payload.index, at(7, 7));
    let hardWins = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const end = playGame({ p1: bot('hard'), p2: bot('medium') }, seed, { roundNumber: (seed % 2) + 1 });
      if (end.winnerId === 'p1') hardWins++;
    }
    assert.ok(hardWins >= 4, `hard beat medium only ${hardWins}/6`);
  });

  it('hard answers within 200 ms on a busy 19×19 board', () => {
    let state = gomoku.init(PLAYERS, null, { gridSize: 19 });
    const rng = seededRng(7);
    for (let k = 0; k < 40 && state.phase === 'PLAYING'; k++) {
      const pid = state.turnPlayerId;
      state = gomoku.handleAction(state, pid, gomoku.botAction(gomoku.viewFor(state, pid), pid, 'medium', rng)).state;
    }
    if (state.phase === 'PLAYING') {
      const pid = state.turnPlayerId;
      const t = Date.now();
      gomoku.botAction(gomoku.viewFor(state, pid), pid, 'hard', rng);
      assert.ok(Date.now() - t < 200, `took ${Date.now() - t} ms`);
    }
  });

  it('random bot vs bot games always finish with only legal moves, at every difficulty and size', () => {
    for (const d of DIFFICULTIES) {
      const seeds = d === 'hard' ? 1 : 6;
      for (const gridSize of [13, 15, 19]) {
        for (let seed = 1; seed <= seeds; seed++) {
          const vsRandom = playGame({ p1: bot(d), p2: randomPlayer }, seed, { gridSize, roundNumber: seed });
          assert.equal(vsRandom.phase, 'RESULT');
          const selfPlay = playGame({ p1: bot(d), p2: bot(d) }, seed, { gridSize });
          assert.equal(selfPlay.phase, 'RESULT');
        }
      }
    }
  });

  it('returns null when it is not the bot’s turn or the game is over', () => {
    const state = gomoku.init(PLAYERS);
    assert.equal(gomoku.botAction(gomoku.viewFor(state, 'p2'), 'p2', 'hard', Math.random), null);
    const end = playGame({ p1: bot('medium'), p2: bot('easy') }, 2);
    for (const d of DIFFICULTIES) assert.equal(gomoku.botAction(gomoku.viewFor(end, 'p1'), 'p1', d, Math.random), null);
  });
});
