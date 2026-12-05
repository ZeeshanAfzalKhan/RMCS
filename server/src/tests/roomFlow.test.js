import { describe, it, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { registerHandlers } from '../socketHandlers.js';
import { createRoomLimiter, failedJoinLimiter } from '../rateLimit.js';
import { getRoom, deleteRoom, publicState } from '../roomManager.js';

function makeIo() {
  const sent = [];
  return { sent, to: (target) => ({ emit: (event, payload) => sent.push({ target, event, payload }) }) };
}

let seq = 0;
function makeSocket(io) {
  const handlers = {};
  const socket = { id: `flow-${++seq}`, on: (e, fn) => (handlers[e] = fn), join() {}, leave() {}, to: () => ({ emit() {} }) };
  registerHandlers(io, socket);
  socket.call = (event, data) => {
    let res;
    handlers[event](data, (r) => (res = r));
    return res;
  };
  socket.drop = () => handlers.disconnect('transport close');
  return socket;
}

const codes = [];
afterEach(() => {
  createRoomLimiter.reset();
  failedJoinLimiter.reset();
  while (codes.length) deleteRoom(codes.pop());
});

/** Two humans in a started Pig room. Returns sockets keyed by player id. */
function pigRoom(io) {
  const host = makeSocket(io);
  const h = host.call('room:create', { name: 'Host', gameId: 'pig' });
  codes.push(h.roomCode);
  const guest = makeSocket(io);
  const g = guest.call('room:join', { name: 'Guest', roomCode: h.roomCode });
  assert.equal(host.call('game:start').ok, true);
  const room = getRoom(h.roomCode);
  return { room, host, guest, h, g, byId: { [h.playerId]: host, [g.playerId]: guest } };
}

describe('pause only when the game waits on an away player', () => {
  it('a player dropping while it is NOT their turn does not pause the game', () => {
    const io = makeIo();
    const { room, byId, h, g } = pigRoom(io);
    const actor = publicState(room).actors[0];
    const idle = actor === h.playerId ? g.playerId : h.playerId;
    byId[idle].drop();
    assert.equal(room.paused, false);
    assert.equal(byId[actor].call('game:action', { type: 'roll' }).ok, true);
  });

  it('the player whose turn it is dropping pauses, and rejoining resumes', () => {
    const io = makeIo();
    const { room, byId, h, g } = pigRoom(io);
    const actor = publicState(room).actors[0];
    byId[actor].drop();
    assert.equal(room.paused, true);
    const seat = actor === h.playerId ? h : g;
    const back = makeSocket(io);
    assert.equal(back.call('room:rejoin', { roomCode: h.roomCode, playerId: actor, token: seat.token }).ok, true);
    assert.equal(room.paused, false);
  });

  it('publicState reports who we wait on and for how long', () => {
    const io = makeIo();
    const { room } = pigRoom(io);
    const st = publicState(room);
    assert.equal(st.actors.length, 1);
    assert.ok(st.waitingMs >= 0 && st.waitingMs < 5000);
  });
});

describe('room:kick', () => {
  it('only the host can remove, never themselves', () => {
    const io = makeIo();
    const { host, guest, h, g } = pigRoom(io);
    assert.equal(guest.call('room:kick', { playerId: h.playerId }).ok, false);
    assert.equal(host.call('room:kick', { playerId: h.playerId }).ok, false);
    assert.equal(host.call('room:kick', { playerId: 'nobody' }).ok, false);
    assert.equal(host.call('room:kick', { playerId: g.playerId }).ok, true);
  });

  it('removing a player mid-game runs the game’s leave rules and tells them', () => {
    const io = makeIo();
    const { room, host, guest, g } = pigRoom(io);
    host.call('room:kick', { playerId: g.playerId });
    assert.equal(room.players.has(g.playerId), false);
    assert.ok(io.sent.some((m) => m.event === 'room:kicked' && m.target === guest.id));
    assert.ok(io.sent.some((m) => m.event === 'notice'));
  });

  it('a kicked player cannot rejoin with their old token', () => {
    const io = makeIo();
    const { host, h, g } = pigRoom(io);
    host.call('room:kick', { playerId: g.playerId });
    const again = makeSocket(io);
    assert.equal(again.call('room:rejoin', { roomCode: h.roomCode, playerId: g.playerId, token: g.token }).ok, false);
  });
});

describe('reclaiming a seat from another tab', () => {
  it('onlyIfAway refuses a seat that is still connected, allows it once away', () => {
    const io = makeIo();
    const { host, h } = pigRoom(io);
    const tab2 = makeSocket(io);
    const busy = tab2.call('room:rejoin', { roomCode: h.roomCode, playerId: h.playerId, token: h.token, onlyIfAway: true });
    assert.equal(busy.ok, false);
    assert.equal(busy.inUse, true);
    host.drop();
    const ok = tab2.call('room:rejoin', { roomCode: h.roomCode, playerId: h.playerId, token: h.token, onlyIfAway: true });
    assert.equal(ok.ok, true);
  });
});
