import { describe, it, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { registerHandlers } from '../socketHandlers.js';
import { createRoomLimiter, failedJoinLimiter } from '../rateLimit.js';
import { getRoom, deleteRoom, publicState, addPlayer, createRoom } from '../roomManager.js';
import * as memory from '../games/memory/index.js';
import { newSeed, nextRandom } from '../games/shared/random.js';

/** Minimal io/socket doubles: enough to drive registerHandlers directly. */
function makeIo() {
  const sent = [];
  return {
    sent,
    to: (target) => ({ emit: (event, payload) => sent.push({ target, event, payload }) }),
  };
}

let sockSeq = 0;
function makeSocket(io) {
  const handlers = {};
  const socket = {
    id: `sock-${++sockSeq}`,
    on: (event, fn) => (handlers[event] = fn),
    join() {},
    leave() {},
    to: () => ({ emit() {} }), // broadcast to the room except this socket
  };
  registerHandlers(io, socket);
  /** Call a handler and return its ack (synchronous handlers). */
  socket.call = (event, data) => {
    let res;
    handlers[event](data, (r) => (res = r));
    return res;
  };
  socket.handlers = handlers;
  return socket;
}

const created = [];
afterEach(() => {
  createRoomLimiter.reset();
  failedJoinLimiter.reset();
  while (created.length) deleteRoom(created.pop());
});

function createAs(io, name, gameId = 'tictactoe', extra = {}) {
  const sock = makeSocket(io);
  const res = sock.call('room:create', { name, gameId, ...extra });
  assert.equal(res.ok, true, res.error);
  created.push(res.roomCode);
  return { sock, res };
}

describe('socket handlers survive malformed input', () => {
  it('null / non-object payloads never throw, and still get an ack', () => {
    const io = makeIo();
    const events = Object.keys(makeSocket(io).handlers).filter((e) => e !== 'disconnect');
    for (const event of events) {
      for (const bad of [null, 42, 'x', undefined, []]) {
        const sock = makeSocket(io); // fresh socket: test the handler, not the flood guard
        let acks = 0;
        let reply;
        assert.doesNotThrow(() => sock.handlers[event](bad, (r) => (acks++, (reply = r))), `${event}(${bad})`);
        assert.ok(acks <= 1, `${event} acked twice`);
        assert.ok(!/server/i.test(reply?.error ?? ''), `${event}(${bad}) hit the crash guard: ${reply?.error}`);
        assert.doesNotThrow(() => sock.handlers.disconnect('transport close'));
      }
    }
  });

  it('game:action with a null body is rejected, not crashed on', () => {
    const io = makeIo();
    const { sock } = createAs(io, 'Host');
    sock.call('room:addBot', {});
    assert.equal(sock.call('game:start').ok, true);
    const res = sock.call('game:action', null);
    assert.equal(res.ok, false);
  });
});

describe('seat ownership', () => {
  it('create/join return a secret token that is never broadcast', () => {
    const io = makeIo();
    const { res } = createAs(io, 'Host');
    assert.match(res.token, /^[0-9a-f]{48}$/);
    const state = publicState(getRoom(res.roomCode));
    assert.ok(!JSON.stringify(state).includes(res.token));
    assert.ok(!io.sent.some((m) => JSON.stringify(m.payload ?? null).includes(res.token)));
  });

  it('rejoin with only the (public) player id is refused — no seat hijack', () => {
    const io = makeIo();
    const { res: host } = createAs(io, 'Host');
    const guest = makeSocket(io);
    const joined = guest.call('room:join', { name: 'Guest', roomCode: host.roomCode });
    assert.equal(joined.ok, true);

    const attacker = guest;
    const hijack = attacker.call('room:rejoin', { roomCode: host.roomCode, playerId: host.playerId });
    assert.equal(hijack.ok, false);
    const wrong = attacker.call('room:rejoin', { roomCode: host.roomCode, playerId: host.playerId, token: joined.token });
    assert.equal(wrong.ok, false);
    assert.equal(getRoom(host.roomCode).players.get(host.playerId).socketId !== guest.id, true);

    const owner = makeSocket(io);
    const ok = owner.call('room:rejoin', { roomCode: host.roomCode, playerId: host.playerId, token: host.token });
    assert.equal(ok.ok, true);
  });

  it('client-supplied player ids are ignored, so a joiner cannot overwrite a seat', () => {
    const io = makeIo();
    const { res: host } = createAs(io, 'Host');
    const guest = makeSocket(io);
    const joined = guest.call('room:join', { name: 'Guest', roomCode: host.roomCode, playerId: host.playerId });
    assert.equal(joined.ok, true);
    assert.notEqual(joined.playerId, host.playerId);
    const room = getRoom(host.roomCode);
    assert.equal(room.players.get(host.playerId).name, 'Host');
    assert.equal(room.players.get(host.playerId).isHost, true);
  });

  it('addPlayer refuses an id already seated', () => {
    const room = createRoom('tictactoe');
    created.push(room.code);
    assert.equal(addPlayer(room, 'p1', 's1', 'A').ok, true);
    assert.equal(addPlayer(room, 'p1', 's2', 'B').ok, false);
  });

  it('bot seats cannot be claimed by rejoin', () => {
    const io = makeIo();
    const { sock, res } = createAs(io, 'Host');
    const { botId } = sock.call('room:addBot', {});
    const other = makeSocket(io);
    assert.equal(other.call('room:rejoin', { roomCode: res.roomCode, playerId: botId, token: undefined }).ok, false);
  });
});

describe('round:next', () => {
  it('refuses to start a round with fewer than minPlayers', () => {
    const io = makeIo();
    const { sock, res } = createAs(io, 'Host');
    sock.call('room:addBot', {});
    assert.equal(sock.call('game:start').ok, true);
    const room = getRoom(res.roomCode);
    for (const p of [...room.players.values()]) if (p.isBot) room.players.delete(p.id);
    room.gameState = { ...room.gameState, phase: 'RESULT' };
    const next = sock.call('round:next');
    assert.equal(next.ok, false);
    assert.match(next.error, /at least 2/);
  });
});

describe('hidden information', () => {
  it("Memory's `seen` log goes to bots only, never to the player view", () => {
    const s = { ...memory.init([{ id: 'p1' }, { id: 'p2' }]), seen: [{ index: 0, face: 3 }] };
    assert.equal(memory.viewFor(s, 'p1').seen, undefined);
    assert.deepEqual(memory.botViewFor(s, 'p1').seen, [{ index: 0, face: 3 }]);
  });

  it('dice seeds are 256-bit secrets and the chain does not repeat quickly', () => {
    const seed = newSeed();
    assert.match(seed, /^[0-9a-f]{64}$/);
    assert.notEqual(newSeed(), seed);
    let s = seed;
    const values = new Set();
    for (let i = 0; i < 1000; i++) {
      const r = nextRandom(s);
      assert.ok(r.value >= 0 && r.value < 1);
      values.add(r.value);
      s = r.seed;
    }
    assert.equal(values.size, 1000);
  });
});

describe('rate limits', () => {
  it('a socket flooding events is told to slow down', () => {
    const io = makeIo();
    const sock = makeSocket(io);
    const replies = Array.from({ length: 60 }, () => sock.call('games:list'));
    assert.ok(replies.slice(0, 30).every((r) => r.ok));
    assert.ok(replies.some((r) => r?.error?.includes('slow down')));
  });

  it('guessing room codes is throttled per IP', () => {
    const io = makeIo();
    let blocked = false;
    for (let i = 0; i < 40 && !blocked; i++) {
      const res = makeSocket(io).call('room:join', { name: `G${i}`, roomCode: 'ZZZZ' });
      blocked = /Too many wrong room codes/.test(res.error);
    }
    assert.equal(blocked, true);
  });

  it('wrong seat tokens count as guesses too', () => {
    const io = makeIo();
    const { res } = createAs(io, 'Host');
    let blocked = false;
    for (let i = 0; i < 40 && !blocked; i++) {
      const r = makeSocket(io).call('room:rejoin', { roomCode: res.roomCode, playerId: res.playerId, token: `x${i}` });
      blocked = /Too many attempts/.test(r.error);
    }
    assert.equal(blocked, true);
  });

  it('room creation is capped per IP', () => {
    const io = makeIo();
    let blocked = false;
    for (let i = 0; i < 20 && !blocked; i++) {
      const r = makeSocket(io).call('room:create', { name: 'H', gameId: 'pig' });
      if (r.ok) created.push(r.roomCode);
      else blocked = /a lot of rooms/.test(r.error);
    }
    assert.equal(blocked, true);
  });
});
