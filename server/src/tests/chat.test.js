import { describe, it, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { registerHandlers } from '../socketHandlers.js';
import { chatLimiter, createRoomLimiter, failedJoinLimiter } from '../rateLimit.js';
import { CHAT_HISTORY, addChatMessage, deleteRoom, getRoom, publicState, restoreRooms, serializeRooms } from '../roomManager.js';
import { CHAT_MAX_LENGTH, validateChatText } from '../utils.js';

function makeIo() {
  const sent = [];
  return { sent, to: (target) => ({ emit: (event, payload) => sent.push({ target, event, payload }) }) };
}

let seq = 0;
function makeSocket(io) {
  const handlers = {};
  const socket = { id: `chat-${++seq}`, on: (e, fn) => (handlers[e] = fn), join() {}, leave() {}, to: () => ({ emit() {} }) };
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
  chatLimiter.reset();
  while (codes.length) deleteRoom(codes.pop());
});

function twoPlayers() {
  const io = makeIo();
  const host = makeSocket(io);
  const h = host.call('room:create', { name: 'Host', gameId: 'pig' });
  codes.push(h.roomCode);
  const guest = makeSocket(io);
  const g = guest.call('room:join', { name: 'Guest', roomCode: h.roomCode });
  return { io, host, guest, h, g, room: getRoom(h.roomCode) };
}
const messages = (io) => io.sent.filter((m) => m.event === 'chat:message');
const historyFor = (io, socket) => io.sent.filter((m) => m.event === 'chat:history' && m.target === socket.id).at(-1)?.payload;

describe('chat text', () => {
  it('trims, joins lines and drops invisible control characters', () => {
    assert.deepEqual(validateChatText('  hi\n\n there\u0000‮  '), { ok: true, text: 'hi there' });
    // Joiners are part of real text: family emoji, Persian, Indic scripts.
    assert.equal(validateChatText('👨‍👩‍👧').text, '👨‍👩‍👧');
    assert.equal(validateChatText('<b>A&B</b>').text, '<b>A&B</b>'); // React escapes on render
  });

  it('refuses empty, invisible, too long and non-text messages', () => {
    for (const bad of ['', '   ', '\n\t', '​‍', null, 5, {}, ['a'], 'x'.repeat(CHAT_MAX_LENGTH + 1)]) {
      assert.equal(validateChatText(bad).ok, false, JSON.stringify(bad));
    }
    assert.equal(validateChatText('x'.repeat(CHAT_MAX_LENGTH)).ok, true);
  });
});

describe('chat:send', () => {
  it('goes to the whole room, signed by the server', () => {
    const { io, guest, g, h } = twoPlayers();
    const res = guest.call('chat:send', { text: 'hello', name: 'Host', playerId: h.playerId });
    assert.equal(res.ok, true);
    assert.deepEqual(messages(io), [
      { target: h.roomCode, event: 'chat:message', payload: { id: 1, playerId: g.playerId, name: 'Guest', text: 'hello' } },
    ]);
  });

  it('works in the lobby and during a game, without touching the game', () => {
    const { io, host, guest, room } = twoPlayers();
    assert.equal(host.call('chat:send', { text: 'ready?' }).ok, true);
    host.call('game:start');
    const before = JSON.stringify(publicState(room).actors);
    assert.equal(guest.call('chat:send', { text: 'go!' }).ok, true);
    assert.equal(JSON.stringify(publicState(room).actors), before);
    assert.deepEqual(messages(io).map((m) => m.payload.id), [1, 2]);
  });

  it('needs a seat: outsiders, leavers and removed players cannot post', () => {
    const { io, host, guest, g } = twoPlayers();
    assert.equal(makeSocket(io).call('chat:send', { text: 'hi' }).ok, false);
    host.call('room:kick', { playerId: g.playerId });
    assert.equal(guest.call('chat:send', { text: 'hi' }).ok, false);
    host.call('room:leave');
    assert.equal(host.call('chat:send', { text: 'hi' }).ok, false);
    assert.equal(messages(io).length, 0);
  });

  it('slows down a player who floods, also after reconnecting, but not the others', () => {
    const { io, host, guest, h, g } = twoPlayers();
    const results = Array.from({ length: 8 }, () => guest.call('chat:send', { text: 'spam' }).ok);
    assert.deepEqual(results, [true, true, true, true, true, false, false, false]);
    guest.drop();
    const back = makeSocket(io);
    assert.equal(back.call('room:rejoin', { roomCode: h.roomCode, playerId: g.playerId, token: g.token }).ok, true);
    assert.equal(back.call('chat:send', { text: 'spam' }).ok, false);
    assert.equal(host.call('chat:send', { text: 'calm down' }).ok, true);
  });
});

describe('chat history', () => {
  it('is sent on joining and rejoining, only to that player', () => {
    const { io, host, guest, h, g } = twoPlayers();
    assert.deepEqual(historyFor(io, guest), { roomCode: h.roomCode, messages: [] });
    host.call('chat:send', { text: 'one' });
    guest.drop();
    const back = makeSocket(io);
    back.call('room:rejoin', { roomCode: h.roomCode, playerId: g.playerId, token: g.token });
    assert.deepEqual(historyFor(io, back).messages.map((m) => m.text), ['one']);
    const late = makeSocket(io);
    late.call('room:join', { name: 'Late', roomCode: h.roomCode });
    assert.deepEqual(historyFor(io, late).messages.map((m) => m.text), ['one']);
    assert.equal(io.sent.filter((m) => m.event === 'chat:history' && m.target === h.roomCode).length, 0);
  });

  it('keeps only the latest messages, with ids that keep rising', () => {
    const { room, h } = twoPlayers();
    for (let i = 1; i <= CHAT_HISTORY + 5; i++) addChatMessage(room, room.players.get(h.playerId), `m${i}`);
    assert.equal(room.chat.length, CHAT_HISTORY);
    assert.equal(room.chat[0].text, 'm6');
    assert.equal(room.chat.at(-1).id, CHAT_HISTORY + 5);
  });

  it('is not repeated in room:state, and survives a server restart', () => {
    const { host, h, room } = twoPlayers();
    host.call('chat:send', { text: 'still here' });
    assert.equal('chat' in publicState(room, { full: true }), false);
    const saved = JSON.parse(serializeRooms());
    saved.rooms = saved.rooms.filter((r) => r.code === h.roomCode);
    deleteRoom(h.roomCode);
    restoreRooms(JSON.stringify(saved));
    assert.equal(getRoom(h.roomCode).chat[0].text, 'still here');
    // A room saved before chat existed gets an empty one.
    delete saved.rooms[0].chat;
    deleteRoom(h.roomCode);
    restoreRooms(JSON.stringify(saved));
    assert.deepEqual(getRoom(h.roomCode).chat, []);
  });
});
