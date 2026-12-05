import { describe, it, beforeEach, afterEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import {
  botDelay,
  BOT_DELAY_MIN_MS,
  BOT_DELAY_MAX_MS,
  MAX_BOT_FAILURES,
  currentActorIds,
  nextBotActor,
  scheduleBotTurn,
  cancelBotTurn,
} from '../botRunner.js';
import {
  createRoom,
  addPlayer,
  addBot,
  removeBot,
  hasHuman,
  promoteNewHost,
  removePlayer,
  resetRoomToLobby,
  publicState,
  serializeRooms,
  restoreRooms,
  getRoom,
  deleteRoom,
} from '../roomManager.js';
import { validateBots } from '../games/index.js';

// ─── A tiny turn-based stub game with bot support ────────────────
// Players alternate adding 1 to a counter; the game ends at `target`.
function makeStubGame({ target = 4, botAction } = {}) {
  return {
    meta: {
      id: 'stub',
      minPlayers: 2,
      maxPlayers: 3,
      bots: { supported: true, difficulties: ['easy', 'medium', 'hard'], default: 'medium' },
    },
    init(players) {
      const playerOrder = players.map((p) => p.id);
      return { phase: 'PLAYING', playerOrder, turnPlayerId: playerOrder[0], n: 0 };
    },
    handleAction(state, playerId, action) {
      if (action?.type !== 'inc') return { error: 'Unknown action.' };
      if (state.phase !== 'PLAYING') return { error: 'Game is already over.' };
      if (playerId !== state.turnPlayerId) return { error: 'Not your turn.' };
      const n = state.n + 1;
      if (n >= target) return { state: { ...state, n, phase: 'RESULT', turnPlayerId: null } };
      const i = state.playerOrder.indexOf(playerId);
      return {
        state: { ...state, n, turnPlayerId: state.playerOrder[(i + 1) % state.playerOrder.length] },
      };
    },
    viewFor(state, playerId) {
      return { ...state, me: playerId };
    },
    isOver(state) {
      return state.phase === 'RESULT';
    },
    botAction: botAction ?? (() => ({ type: 'inc', payload: {} })),
  };
}

function makeStubRoom(game, { humanFirst = true } = {}) {
  const room = {
    code: 'TEST',
    gameId: 'stub',
    players: new Map(),
    phase: 'LOBBY',
    gameState: null,
    previousState: null,
    paused: false,
    options: {},
    botTimer: null,
    botTimerFor: null,
  };
  addPlayer(room, 'h1', 'sock-h1', 'Human');
  const { bot } = addBot(room, 'h1', 'easy', game);
  const order = humanFirst ? ['h1', bot.id] : [bot.id, 'h1'];
  room.gameState = game.init(order.map((id) => ({ id })));
  room.phase = 'PLAYING';
  return { room, bot };
}

/** applyAction stand-in mirroring socketHandlers: validate, apply, reschedule. */
function makeApplier(game, calls) {
  const apply = (room, playerId, action) => {
    calls.push({ playerId, action });
    if (room.paused) return { ok: false, error: 'Round is paused.' };
    const r = game.handleAction(room.gameState, playerId, action);
    if (r.error) return { ok: false, error: r.error };
    room.gameState = r.state;
    scheduleBotTurn(room, game, apply);
    return { ok: true };
  };
  return apply;
}

describe('botRunner helpers', () => {
  it('botDelay stays within 600–1200ms', () => {
    assert.equal(botDelay(() => 0), BOT_DELAY_MIN_MS);
    assert.equal(botDelay(() => 0.999999), BOT_DELAY_MAX_MS);
    for (let i = 0; i < 200; i++) {
      const d = botDelay();
      assert.ok(d >= BOT_DELAY_MIN_MS && d <= BOT_DELAY_MAX_MS);
    }
  });

  it('currentActorIds supports turnPlayerId, playerOrder[turnIndex] and currentActors()', () => {
    assert.deepEqual(currentActorIds({}, { turnPlayerId: 'a' }), ['a']);
    assert.deepEqual(currentActorIds({}, { playerOrder: ['a', 'b'], turnIndex: 1 }), ['b']);
    assert.deepEqual(currentActorIds({ currentActors: () => ['z'] }, {}), ['z']);
    assert.deepEqual(currentActorIds({ isOver: () => true }, { turnPlayerId: 'a' }), []);
  });
});

describe('bot scheduler (fake timers)', () => {
  beforeEach(() => mock.timers.enable({ apis: ['setTimeout'] }));
  afterEach(() => mock.timers.reset());

  it('fires exactly once after the delay and plays through the shared action path', () => {
    const game = makeStubGame();
    const { room, bot } = makeStubRoom(game, { humanFirst: false });
    const calls = [];
    const apply = makeApplier(game, calls);

    assert.equal(scheduleBotTurn(room, game, apply, { rng: () => 0 }), true);
    mock.timers.tick(BOT_DELAY_MIN_MS - 1);
    assert.equal(calls.length, 0);
    mock.timers.tick(1);
    assert.equal(calls.length, 1);
    assert.equal(calls[0].playerId, bot.id);
    assert.equal(room.gameState.n, 1);
    assert.equal(room.gameState.turnPlayerId, 'h1');
    // Now the human's turn: nothing pending, nothing fires.
    assert.equal(room.botTimer, null);
    mock.timers.tick(5000);
    assert.equal(calls.length, 1);
  });

  it('never double-plays when scheduled repeatedly for the same state', () => {
    const game = makeStubGame();
    const { room } = makeStubRoom(game, { humanFirst: false });
    const calls = [];
    const apply = makeApplier(game, calls);
    for (let i = 0; i < 5; i++) scheduleBotTurn(room, game, apply);
    mock.timers.tick(BOT_DELAY_MAX_MS);
    assert.equal(calls.length, 1);
    assert.equal(room.gameState.n, 1);
  });

  it('cancels cleanly: cancelBotTurn, pause, lobby reset and room delete', () => {
    const game = makeStubGame();
    const calls = [];

    const a = makeStubRoom(game, { humanFirst: false }).room;
    scheduleBotTurn(a, game, makeApplier(game, calls));
    cancelBotTurn(a);
    assert.equal(a.botTimer, null);

    const b = makeStubRoom(game, { humanFirst: false }).room;
    scheduleBotTurn(b, game, makeApplier(game, calls));
    b.paused = true;
    scheduleBotTurn(b, game, makeApplier(game, calls)); // pause → cancels
    assert.equal(b.botTimer, null);

    const c = makeStubRoom(game, { humanFirst: false }).room;
    scheduleBotTurn(c, game, makeApplier(game, calls));
    resetRoomToLobby(c);
    assert.equal(c.botTimer, null);

    mock.timers.tick(10_000);
    assert.equal(calls.length, 0);
  });

  it('a stale timer does nothing if the state changed underneath it', () => {
    const game = makeStubGame();
    const { room } = makeStubRoom(game, { humanFirst: false });
    const calls = [];
    scheduleBotTurn(room, game, makeApplier(game, calls));
    room.gameState = { ...room.gameState }; // changed without rescheduling
    mock.timers.tick(BOT_DELAY_MAX_MS);
    assert.equal(calls.length, 0);
  });

  it('pauses while a human is disconnected and resumes once without duplicates', () => {
    const game = makeStubGame();
    const { room } = makeStubRoom(game, { humanFirst: false });
    const calls = [];
    const apply = makeApplier(game, calls);
    scheduleBotTurn(room, game, apply);
    room.paused = true;
    scheduleBotTurn(room, game, apply);
    mock.timers.tick(5000);
    assert.equal(calls.length, 0);

    room.paused = false;
    scheduleBotTurn(room, game, apply);
    scheduleBotTurn(room, game, apply);
    mock.timers.tick(BOT_DELAY_MAX_MS);
    assert.equal(calls.length, 1);
  });

  it('bot-vs-bot plays to the end, one move per timer, then stops', () => {
    const game = makeStubGame({ target: 6 });
    const { room } = makeStubRoom(game, { humanFirst: false });
    room.players.set('b2', { id: 'b2', isBot: true, difficulty: 'hard', connected: true });
    room.gameState = game.init([...room.players.keys()].filter((id) => id !== 'h1').map((id) => ({ id })));
    const calls = [];
    scheduleBotTurn(room, game, makeApplier(game, calls));
    for (let i = 0; i < 6; i++) mock.timers.tick(BOT_DELAY_MAX_MS);
    assert.equal(room.gameState.phase, 'RESULT');
    assert.equal(calls.length, 6);
    mock.timers.tick(10_000);
    assert.equal(calls.length, 6);
    assert.equal(room.botTimer, null);
  });

  it('passes viewFor(state, botId), difficulty and rng to botAction', () => {
    let seen;
    const game = makeStubGame({
      botAction: (view, botId, difficulty, rng) => {
        seen = { view, botId, difficulty, rngType: typeof rng };
        return { type: 'inc' };
      },
    });
    const { room, bot } = makeStubRoom(game, { humanFirst: false });
    scheduleBotTurn(room, game, makeApplier(game, []));
    mock.timers.tick(BOT_DELAY_MAX_MS);
    assert.equal(seen.botId, bot.id);
    assert.equal(seen.view.me, bot.id);
    assert.equal(seen.difficulty, 'easy');
    assert.equal(seen.rngType, 'function');
  });

  it('a rejected bot move is not applied (no special powers)', () => {
    const game = makeStubGame({ botAction: () => ({ type: 'cheat' }) });
    const { room } = makeStubRoom(game, { humanFirst: false });
    const calls = [];
    const errSpy = mock.method(console, 'error', () => {});
    scheduleBotTurn(room, game, makeApplier(game, calls));
    mock.timers.tick(BOT_DELAY_MAX_MS);
    errSpy.mock.restore();
    assert.equal(calls.length, 1);
    assert.equal(room.gameState.n, 0);
  });

  it('a bot that keeps failing is retried, then reported stuck instead of hanging', () => {
    const game = makeStubGame({ botAction: () => ({ type: 'cheat' }) });
    const { room, bot } = makeStubRoom(game, { humanFirst: false });
    const calls = [];
    const stuck = [];
    const errSpy = mock.method(console, 'error', () => {});
    scheduleBotTurn(room, game, makeApplier(game, calls), { onStuck: (r, id) => stuck.push(id) });
    for (let i = 0; i < MAX_BOT_FAILURES + 2; i++) mock.timers.tick(BOT_DELAY_MAX_MS);
    errSpy.mock.restore();
    assert.equal(calls.length, MAX_BOT_FAILURES);
    assert.deepEqual(stuck, [bot.id]);
    assert.equal(room.botTimer, null);
  });

  it('async compute (worker path): the move is applied once it resolves', async () => {
    const game = makeStubGame();
    const { room } = makeStubRoom(game, { humanFirst: false });
    let resolveMove;
    const compute = () => new Promise((r) => (resolveMove = r));
    scheduleBotTurn(room, game, makeApplier(game, []), { compute });
    mock.timers.tick(BOT_DELAY_MAX_MS);
    await new Promise((r) => setImmediate(r)); // compute() starts on a microtask
    // Thinking: a re-schedule for the same turn must not start a second search.
    assert.equal(scheduleBotTurn(room, game, makeApplier(game, []), { compute }), true);
    resolveMove({ type: 'inc', payload: {} });
    await new Promise((r) => setImmediate(r));
    assert.equal(room.gameState.n, 1);
  });

  it('async compute: a stale result (state moved on meanwhile) is dropped', async () => {
    const game = makeStubGame();
    const { room } = makeStubRoom(game, { humanFirst: false });
    let resolveMove;
    scheduleBotTurn(room, game, makeApplier(game, []), { compute: () => new Promise((r) => (resolveMove = r)) });
    mock.timers.tick(BOT_DELAY_MAX_MS);
    await new Promise((r) => setImmediate(r)); // compute() starts on a microtask
    room.paused = true; // e.g. the bot's opponent dropped while it was thinking
    resolveMove({ type: 'inc', payload: {} });
    await new Promise((r) => setImmediate(r));
    assert.equal(room.gameState.n, 0);
  });

  it('a bot whose botAction throws is retried too (no frozen game)', () => {
    let n = 0;
    const game = makeStubGame({
      botAction: () => {
        if (n++ === 0) throw new Error('boom');
        return { type: 'inc', payload: {} };
      },
    });
    const { room } = makeStubRoom(game, { humanFirst: false });
    const errSpy = mock.method(console, 'error', () => {});
    scheduleBotTurn(room, game, makeApplier(game, []));
    mock.timers.tick(BOT_DELAY_MAX_MS);
    mock.timers.tick(BOT_DELAY_MAX_MS);
    errSpy.mock.restore();
    assert.equal(room.gameState.n, 1);
  });
});

describe('room bot management', () => {
  it('addBot / removeBot enforce host, lobby, capacity, difficulty and bot support', () => {
    const game = makeStubGame();
    const room = { code: 'X', gameId: 'stub', players: new Map(), phase: 'LOBBY' };
    addPlayer(room, 'h1', 's1', 'Host');
    addPlayer(room, 'h2', 's2', 'Guest');

    assert.equal(addBot(room, 'h2', 'easy', game).ok, false); // not host
    assert.equal(addBot(room, 'h1', 'insane', game).ok, false); // bad difficulty
    const ok = addBot(room, 'h1', undefined, game);
    assert.equal(ok.ok, true);
    assert.equal(ok.bot.difficulty, 'medium'); // default
    assert.equal(ok.bot.isBot, true);
    assert.match(ok.bot.name, /^Bot \w+ 🤖$/);
    assert.equal(addBot(room, 'h1', 'easy', game).error, 'Room is full.');

    const pub = publicState({ ...room, options: {} }).players.find((p) => p.id === ok.bot.id);
    assert.equal(pub.isBot, true);
    assert.equal(pub.difficulty, 'medium');

    assert.equal(removeBot(room, 'h2', ok.bot.id).ok, false); // not host
    assert.equal(removeBot(room, 'h1', 'h2').ok, false); // not a bot
    room.phase = 'PLAYING';
    assert.equal(removeBot(room, 'h1', ok.bot.id).ok, false); // not lobby
    assert.equal(addBot(room, 'h1', 'easy', game).ok, false);
    room.phase = 'LOBBY';
    assert.equal(removeBot(room, 'h1', ok.bot.id).ok, true);
    assert.equal(room.players.has(ok.bot.id), false);
  });

  it('games without botAction (RMCS) reject bots', () => {
    const room = createRoom('rmcs');
    addPlayer(room, 'h1', 's1', 'Host');
    assert.equal(addBot(room, 'h1', 'easy').error, 'This game does not support bots.');
    deleteRoom(room.code);
  });

  it('host never passes to a bot; hasHuman detects bot-only rooms', () => {
    const game = makeStubGame();
    const room = { code: 'Y', gameId: 'stub', players: new Map(), phase: 'LOBBY' };
    addPlayer(room, 'h1', 's1', 'Host');
    const { bot } = addBot(room, 'h1', 'easy', game);
    room.players.get(bot.id).joinedAt = 0; // bot is "oldest"
    addPlayer(room, 'h2', 's2', 'Guest');
    room.players.get('h2').joinedAt = 1;

    const newHost = promoteNewHost(room, 'h1');
    assert.equal(newHost.id, 'h2');
    removePlayer(room, 'h1');
    assert.equal(hasHuman(room), true);
    removePlayer(room, 'h2');
    assert.equal(hasHuman(room), false);
  });

  it('persistence keeps bots connected and drops runtime timers', () => {
    const room = createRoom('tictactoe');
    addPlayer(room, 'h1', 's1', 'Host');
    room.players.set('bot-x', {
      id: 'bot-x', socketId: null, name: 'Bot Ruby 🤖', isHost: false, isBot: true,
      difficulty: 'hard', joinedAt: Date.now(), connected: true, disconnectTimer: null,
    });
    room.botTimer = setTimeout(() => {}, 0);
    room.botTimerFor = { state: null, botId: 'bot-x' };
    const json = serializeRooms();
    clearTimeout(room.botTimer);
    const code = room.code;
    deleteRoom(code);

    restoreRooms(json);
    const back = getRoom(code);
    assert.equal(back.players.get('bot-x').connected, true);
    assert.equal(back.players.get('bot-x').difficulty, 'hard');
    assert.equal(back.players.get('h1').connected, false);
    assert.equal(back.botTimer, null);
    deleteRoom(code);
  });

  it('validateBots requires botAction and meta.bots together', () => {
    const base = { meta: { id: 'g' } };
    assert.doesNotThrow(() => validateBots(base));
    assert.throws(() => validateBots({ ...base, botAction() {} }));
    assert.throws(() =>
      validateBots({ meta: { id: 'g', bots: { supported: true, difficulties: ['a'], default: 'a' } } })
    );
    assert.throws(() =>
      validateBots({ meta: { id: 'g', bots: { supported: true, difficulties: ['a'], default: 'b' } }, botAction() {} })
    );
    assert.doesNotThrow(() =>
      validateBots({ meta: { id: 'g', bots: { supported: true, difficulties: ['a'], default: 'a' } }, botAction() {} })
    );
  });
});
