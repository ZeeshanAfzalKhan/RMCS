import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { validateName } from '../utils.js';
import {
  createRoom,
  addPlayer,
  getRoom,
  getRoomsBySocketId,
  resetRoomToLobby,
  startRoomGame,
  removePlayer,
  publicState,
  serializeRooms,
  restoreRooms,
  deleteRoom,
} from '../roomManager.js';
import { getGame } from '../games/index.js';

describe('validateName', () => {
  it('keeps special characters as plain text (no HTML escaping)', () => {
    assert.deepEqual(validateName('  A&B <3  '), { ok: true, name: 'A&B <3' });
  });

  it('strips control characters and enforces length', () => {
    assert.deepEqual(validateName('Ra\u0000ja\n'), { ok: true, name: 'Raja' });
    assert.equal(validateName('\u0007').ok, false);
    assert.equal(validateName('x'.repeat(17)).ok, false);
  });
});

function makeRmcsRoom() {
  const room = createRoom('rmcs');
  for (const id of ['a', 'b', 'c', 'd']) addPlayer(room, id, `sock-${id}`, id.toUpperCase());
  return room;
}

describe('score carry-over on return to lobby', () => {
  it('RMCS keeps remaining players scores when a player leaves mid-game', () => {
    const room = makeRmcsRoom();
    const game = getGame('rmcs');
    startRoomGame(room, game);
    room.gameState.scores = new Map([['a', 1800], ['b', 1000], ['c', 500], ['d', 0]]);

    // Player d leaves → plugin says RETURN_TO_LOBBY
    removePlayer(room, 'd');
    assert.equal(game.onPlayerLeft(room.gameState, 'd').action, 'RETURN_TO_LOBBY');
    resetRoomToLobby(room);

    assert.equal(room.phase, 'LOBBY');
    const lobbyScores = Object.fromEntries(publicState(room).players.map((p) => [p.id, p.score]));
    assert.deepEqual(lobbyScores, { a: 1800, b: 1000, c: 500 });

    // New player joins and the host restarts
    addPlayer(room, 'e', 'sock-e', 'E');
    startRoomGame(room, game);
    assert.equal(room.gameState.scores.get('a'), 1800);
    assert.equal(room.gameState.scores.get('c'), 500);
    assert.equal(room.gameState.scores.get('e'), 0);
    assert.equal(room.gameState.scores.has('d'), false);
    assert.equal(room.previousState, null);

    deleteRoom(room.code);
  });
});

describe('getRoomsBySocketId', () => {
  it('finds every room a socket is registered in', () => {
    const r1 = createRoom('tictactoe');
    const r2 = createRoom('tictactoe');
    addPlayer(r1, 'p1', 'shared-sock', 'One');
    addPlayer(r2, 'p2', 'shared-sock', 'Two');
    assert.deepEqual(new Set(getRoomsBySocketId('shared-sock')), new Set([r1, r2]));
    assert.deepEqual(getRoomsBySocketId(null), []);
    deleteRoom(r1.code);
    deleteRoom(r2.code);
  });
});

describe('room persistence', () => {
  it('round-trips rooms including Map/Set game state, restoring players as disconnected', () => {
    const room = makeRmcsRoom();
    startRoomGame(room, getGame('rmcs'));
    room.players.get('a').disconnectTimer = setTimeout(() => {}, 0);
    const json = serializeRooms();
    clearTimeout(room.players.get('a').disconnectTimer);
    const code = room.code;
    const originalRoles = Object.fromEntries(room.gameState.roleMap);
    deleteRoom(code);
    assert.equal(getRoom(code), null);

    const restored = restoreRooms(json);
    const back = getRoom(code);
    assert.ok(restored.includes(back));
    assert.equal(back.phase, 'PLAYING');
    assert.equal(back.paused, true);
    assert.ok(back.players instanceof Map);
    assert.equal(back.players.size, 4);
    for (const p of back.players.values()) {
      assert.equal(p.connected, false);
      assert.equal(p.socketId, null);
      assert.equal(p.disconnectTimer, null);
    }
    assert.ok(back.gameState.roleMap instanceof Map);
    assert.ok(back.gameState.hasViewed instanceof Set);
    assert.deepEqual(Object.fromEntries(back.gameState.roleMap), originalRoles);
    deleteRoom(code);
  });

  it('skips rooms for unknown games', () => {
    const json = JSON.stringify({
      version: 1,
      rooms: [{ code: 'ZZZZ', gameId: 'nope', players: { __type: 'Map', entries: [] } }],
    });
    assert.deepEqual(restoreRooms(json), []);
    assert.equal(getRoom('ZZZZ'), null);
  });
});
