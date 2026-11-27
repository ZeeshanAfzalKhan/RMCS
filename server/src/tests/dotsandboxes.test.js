import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  ALLOWED_GRID_SIZES,
  isValidGridSize,
  normalizeGridSize,
  createBoard,
  applyEdge,
  computeWinners,
  getStartingPlayerIndex,
} from '../games/dotsandboxes/engine.js';
import { init, handleAction, viewFor, isOver, onPlayerLeft } from '../games/dotsandboxes/index.js';
import { createRoom, addPlayer, updateRoomOptions, publicState, deleteRoom } from '../roomManager.js';

function makePlayers(count) {
  return Array.from({ length: count }, (_, i) => ({
    id: `p${i + 1}`,
    name: `Player ${i + 1}`,
  }));
}

describe('Dots & Boxes engine', () => {
  it('validates grid sizes (5, 6, 7, 8 only) and falls back to 5', () => {
    for (const n of [5, 6, 7, 8]) {
      assert.equal(isValidGridSize(n), true);
      assert.equal(normalizeGridSize(n), n);
      const board = createBoard(n);
      const hCount = board.horizontal.reduce((acc, r) => acc + r.length, 0);
      const vCount = board.vertical.reduce((acc, r) => acc + r.length, 0);
      const boxCount = board.boxes.reduce((acc, r) => acc + r.length, 0);
      assert.equal(hCount + vCount, 2 * n * (n + 1));
      assert.equal(boxCount, n * n);
    }

    for (const bad of [3, 4, 9, 0, -5, '5', '6', null, undefined, 5.5, NaN]) {
      assert.equal(isValidGridSize(bad), false, `Expected ${String(bad)} to be invalid`);
      assert.equal(normalizeGridSize(bad), 5);
      const fallback = createBoard(bad);
      assert.equal(fallback.gridSize, 5);
    }
    assert.deepEqual(ALLOWED_GRID_SIZES, [5, 6, 7, 8]);
  });

  it('completes 1 box and 2 boxes with one edge', () => {
    let board = createBoard(5);
    // Setup box (0,0) with 3 edges: top, bottom, left
    board = applyEdge(board, 'p1', 'h', 0, 0).board;
    board = applyEdge(board, 'p2', 'h', 1, 0).board;
    board = applyEdge(board, 'p1', 'v', 0, 0).board;
    // Complete box (0,0) with right edge v(0,1)
    const oneBox = applyEdge(board, 'p2', 'v', 0, 1);
    assert.equal(oneBox.completedBoxes.length, 1);
    assert.deepEqual(oneBox.completedBoxes[0], { row: 0, col: 0 });
    assert.equal(oneBox.board.boxes[0][0], 'p2');

    // Setup adjacent box (0,1) with 3 edges (already has left edge v(0,1)) and box (0,2) with 3 edges
    // Actually let's test completing 2 boxes (1,1) and (1,2) simultaneously via v(1,2):
    let b2 = createBoard(5);
    b2 = applyEdge(b2, 'p1', 'h', 1, 1).board;
    b2 = applyEdge(b2, 'p1', 'h', 2, 1).board;
    b2 = applyEdge(b2, 'p1', 'v', 1, 1).board;
    b2 = applyEdge(b2, 'p2', 'h', 1, 2).board;
    b2 = applyEdge(b2, 'p2', 'h', 2, 2).board;
    b2 = applyEdge(b2, 'p2', 'v', 1, 3).board;

    const twoBoxes = applyEdge(b2, 'p1', 'v', 1, 2);
    assert.equal(twoBoxes.completedBoxes.length, 2);
    assert.equal(twoBoxes.board.boxes[1][1], 'p1');
    assert.equal(twoBoxes.board.boxes[1][2], 'p1');
  });

  it('computes winners and ties for 2, 3, and 4 players', () => {
    assert.deepEqual(computeWinners({ p1: 15, p2: 10 }, ['p1', 'p2']), {
      winners: ['p1'],
      maxBoxes: 15,
      isTie: false,
    });

    assert.deepEqual(computeWinners({ p1: 8, p2: 9, p3: 8 }, ['p1', 'p2', 'p3']), {
      winners: ['p2'],
      maxBoxes: 9,
      isTie: false,
    });

    assert.deepEqual(computeWinners({ p1: 7, p2: 7, p3: 6, p4: 5 }, ['p1', 'p2', 'p3', 'p4']), {
      winners: ['p1', 'p2'],
      maxBoxes: 7,
      isTie: true,
    });

    assert.deepEqual(computeWinners({ p1: 6, p2: 6, p3: 6, p4: 7 }, ['p1', 'p2', 'p3', 'p4']), {
      winners: ['p4'],
      maxBoxes: 7,
      isTie: false,
    });
  });

  it('rotates starting player each round', () => {
    assert.equal(getStartingPlayerIndex(1, 3), 0);
    assert.equal(getStartingPlayerIndex(2, 3), 1);
    assert.equal(getStartingPlayerIndex(3, 3), 2);
    assert.equal(getStartingPlayerIndex(4, 3), 0);
  });
});

describe('Dots & Boxes plugin', () => {
  it('keeps turn on box completion (streak) and passes turn otherwise', () => {
    const players = makePlayers(2);
    let state = init(players, null, { gridSize: 5 });
    assert.equal(viewFor(state, 'p1').turnPlayerId, 'p1');

    // p1 draws top of (0,0) -> non-completing -> turn passes to p2
    state = handleAction(state, 'p1', { type: 'edge', payload: { orientation: 'h', row: 0, col: 0 } }).state;
    assert.equal(viewFor(state, 'p1').turnPlayerId, 'p2');
    assert.equal(state.currentStreak, 0);

    // p2 draws bottom of (0,0) -> passes to p1
    state = handleAction(state, 'p2', { type: 'edge', payload: { orientation: 'h', row: 1, col: 0 } }).state;
    assert.equal(viewFor(state, 'p1').turnPlayerId, 'p1');

    // p1 draws left of (0,0) -> passes to p2
    state = handleAction(state, 'p1', { type: 'edge', payload: { orientation: 'v', row: 0, col: 0 } }).state;
    assert.equal(viewFor(state, 'p1').turnPlayerId, 'p2');

    // p2 draws right of (0,0) -> completes box -> p2 keeps turn with streak 1!
    state = handleAction(state, 'p2', { type: 'edge', payload: { orientation: 'v', row: 0, col: 1 } }).state;
    assert.equal(viewFor(state, 'p2').turnPlayerId, 'p2');
    assert.equal(state.boxCounts.p2, 1);
    assert.equal(state.currentStreak, 1);
  });

  it('rejects wrong turn, out-of-bounds, duplicate edge, and moves after game over', () => {
    const players = makePlayers(2);
    const state = init(players, null, { gridSize: 5 });

    // Wrong turn
    const wrongTurn = handleAction(state, 'p2', { type: 'edge', payload: { orientation: 'h', row: 0, col: 0 } });
    assert.ok(wrongTurn.error);

    // Out-of-bounds
    assert.ok(handleAction(state, 'p1', { type: 'edge', payload: { orientation: 'h', row: -1, col: 0 } }).error);
    assert.ok(handleAction(state, 'p1', { type: 'edge', payload: { orientation: 'h', row: 6, col: 0 } }).error);
    assert.ok(handleAction(state, 'p1', { type: 'edge', payload: { orientation: 'h', row: 0, col: 5 } }).error);
    assert.ok(handleAction(state, 'p1', { type: 'edge', payload: { orientation: 'v', row: 5, col: 0 } }).error);
    assert.ok(handleAction(state, 'p1', { type: 'edge', payload: { orientation: 'v', row: 0, col: 6 } }).error);
    assert.ok(handleAction(state, 'p1', { type: 'edge', payload: { orientation: 'x', row: 0, col: 0 } }).error);

    // Valid move then duplicate
    const after = handleAction(state, 'p1', { type: 'edge', payload: { orientation: 'h', row: 0, col: 0 } }).state;
    const dup = handleAction(after, 'p2', { type: 'edge', payload: { orientation: 'h', row: 0, col: 0 } });
    assert.ok(dup.error);

    // Move after game over
    const finished = { ...after, phase: 'RESULT', status: 'RESULT' };
    const afterOver = handleAction(finished, 'p2', { type: 'edge', payload: { orientation: 'h', row: 0, col: 1 } });
    assert.ok(afterOver.error);
  });

  it('completes full random playouts for all 4 grid sizes (5, 6, 7, 8)', () => {
    for (const gridSize of ALLOWED_GRID_SIZES) {
      const players = makePlayers(gridSize % 2 === 0 ? 4 : 3);
      let state = init(players, null, { gridSize });

      // Build list of all edges and shuffle deterministically
      const edges = [];
      for (let r = 0; r <= gridSize; r++) {
        for (let c = 0; c < gridSize; c++) {
          edges.push({ orientation: 'h', row: r, col: c });
        }
      }
      for (let r = 0; r < gridSize; r++) {
        for (let c = 0; c <= gridSize; c++) {
          edges.push({ orientation: 'v', row: r, col: c });
        }
      }
      assert.equal(edges.length, 2 * gridSize * (gridSize + 1));

      // Deterministic Fisher-Yates shuffle
      let seed = gridSize * 1337;
      for (let i = edges.length - 1; i > 0; i--) {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        const j = seed % (i + 1);
        [edges[i], edges[j]] = [edges[j], edges[i]];
      }

      for (const edge of edges) {
        assert.equal(isOver(state), false);
        const turnPlayerId = state.playerOrder[state.turnIndex];
        const res = handleAction(state, turnPlayerId, { type: 'edge', payload: edge });
        assert.equal(res.error, undefined);
        state = res.state;
      }

      assert.equal(isOver(state), true);
      assert.equal(state.status, 'RESULT');

      // Every box is owned and boxCounts sum to n^2
      let owned = 0;
      for (const row of state.boxes) {
        for (const owner of row) {
          assert.ok(owner !== null);
          owned++;
        }
      }
      assert.equal(owned, gridSize * gridSize);

      const sumBoxes = Object.values(state.boxCounts).reduce((a, b) => a + b, 0);
      assert.equal(sumBoxes, gridSize * gridSize);

      // Winners got +1 match win in scores
      assert.ok(state.winners.length >= 1);
      for (const wid of state.winners) {
        assert.equal(state.scores.get(wid), 1);
      }

      // Next round rotates starting player and preserves cumulative scores
      const round2 = init(players, state, { gridSize });
      assert.equal(round2.roundNumber, 2);
      assert.equal(round2.turnIndex, 1);
      for (const wid of state.winners) {
        assert.equal(round2.scores.get(wid), 1);
      }
    }
  });
});

describe('Dots & Boxes lobby options', () => {
  it('allows host in LOBBY to set 5, 6, 7, 8 and rejects non-host, in-game, and invalid values', () => {
    const room = createRoom('dotsandboxes');
    assert.ok(room);
    try {
      addPlayer(room, 'p1', 's1', 'Alice');
      addPlayer(room, 'p2', 's2', 'Bob');

      assert.equal(publicState(room).options.gridSize, 5);

      for (const size of [6, 7, 8, 5]) {
        const res = updateRoomOptions(room, 'p1', { gridSize: size });
        assert.equal(res.ok, true);
        assert.equal(publicState(room).options.gridSize, size);
      }

      // Invalid values rejected
      for (const bad of [3, 4, 9, 0, -5, '6', null, undefined]) {
        const res = updateRoomOptions(room, 'p1', { gridSize: bad });
        assert.equal(res.ok, false);
      }
      assert.equal(publicState(room).options.gridSize, 5);

      // Non-host rejected
      const nonHost = updateRoomOptions(room, 'p2', { gridSize: 7 });
      assert.equal(nonHost.ok, false);

      // In-game option change rejected
      room.phase = 'PLAYING';
      const inGame = updateRoomOptions(room, 'p1', { gridSize: 7 });
      assert.equal(inGame.ok, false);
    } finally {
      deleteRoom(room.code);
    }
  });
});

describe('Dots & Boxes disconnect handling', () => {
  it('removes timed-out player from turn order while keeping boxes, and ends match if <2 remain', () => {
    const players = makePlayers(3);
    let state = init(players, null, { gridSize: 5 });

    // p1 claims box (0,0)
    state = handleAction(state, 'p1', { type: 'edge', payload: { orientation: 'h', row: 0, col: 0 } }).state;
    state = handleAction(state, 'p2', { type: 'edge', payload: { orientation: 'h', row: 1, col: 0 } }).state;
    state = handleAction(state, 'p3', { type: 'edge', payload: { orientation: 'v', row: 0, col: 0 } }).state;
    state = handleAction(state, 'p1', { type: 'edge', payload: { orientation: 'v', row: 0, col: 1 } }).state;
    assert.equal(state.boxCounts.p1, 1);
    assert.equal(viewFor(state, 'p1').turnPlayerId, 'p1');

    // p1 leaves on their turn -> 2 players remain -> CONTINUE, p2 gets turn, p1 box stays
    const left1 = onPlayerLeft(state, 'p1');
    assert.equal(left1.action, 'CONTINUE');
    assert.deepEqual(left1.state.playerOrder, ['p2', 'p3']);
    assert.equal(viewFor(left1.state, 'p2').turnPlayerId, 'p2');
    assert.equal(left1.state.boxes[0][0], 'p1');
    assert.equal(left1.state.boxCounts.p1, 1);

    // p2 leaves -> only 1 player remains -> END_MATCH
    const left2 = onPlayerLeft(left1.state, 'p2');
    assert.equal(left2.action, 'END_MATCH');
    assert.equal(isOver(left2.state), true);
    assert.equal(left2.state.status, 'RESULT');
  });
});
