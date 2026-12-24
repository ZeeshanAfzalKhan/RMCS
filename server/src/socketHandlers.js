import { v4 as uuidv4 } from 'uuid';
import { getGame, listGames } from './games/index.js';
import {
  createRoom,
  addPlayer,
  rejoinPlayer,
  markDisconnected,
  removePlayer,
  promoteNewHost,
  getPlayerList,
  resetRoomToLobby,
  getRoom,
  getRoomBySocketId,
  getRoomsBySocketId,
  startRoomGame,
  getPlayerBySocketId,
  updateRoomOptions,
  deleteRoom,
  publicState,
  hasHuman,
  addBot,
  removeBot,
  updatePause,
  noteTurn,
  forgetSocket,
  roomCount,
  addChatMessage,
} from './roomManager.js';
import { scheduleBotTurn } from './botRunner.js';
import { botPoolEnabled, computeBotAction } from './botPool.js';
import { validateChatText, validateName, validateRoomCode } from './utils.js';
import {
  eventLimiter,
  createRoomLimiter,
  failedJoinLimiter,
  chatLimiter,
  clientIp,
  MAX_ROOMS,
} from './rateLimit.js';

const DISCONNECT_TIMEOUT_MS = 60_000;

/**
 * A socket may only be in one room. After it successfully enters `keepRoom`,
 * permanently leave any other room it is still registered in.
 */
function leaveOtherRooms(io, socket, keepRoom) {
  for (const other of getRoomsBySocketId(socket.id)) {
    if (other !== keepRoom) leaveRoom(io, socket, other, true);
  }
}

/** Recent chat, for someone who just entered the room. */
function sendChatHistory(io, socket, room) {
  io.to(socket.id).emit('chat:history', { roomCode: room.code, messages: room.chat });
}

function startDisconnectTimer(io, room, player) {
  if (player.disconnectTimer) clearTimeout(player.disconnectTimer);
  player.disconnectTimer = setTimeout(() => {
    cleanupPlayer(io, room, player, room.code);
  }, DISCONNECT_TIMEOUT_MS);
}

/**
 * Rooms restored from disk have every player disconnected. Give each the
 * usual grace period to rejoin before they are removed.
 */
export function armRestoredRooms(io, restoredRooms) {
  for (const room of restoredRooms) {
    for (const player of room.players.values()) {
      if (player.isBot) continue;
      startDisconnectTimer(io, room, player);
    }
  }
}

function emitGameViews(io, room, game) {
  for (const p of room.players.values()) {
    if (!p.socketId || !p.connected) continue;
    const view = room.gameState ? game.viewFor(room.gameState, p.id) : null;
    io.to(p.socketId).emit('game:view', view);
  }
  // Every state change ends here, so this is the single hook for the bot loop.
  scheduleBots(io, room);
}

/** Schedule (or cancel) the next bot move for this room. */
function scheduleBots(io, room) {
  const game = getGame(room.gameId);
  scheduleBotTurn(room, game, (r, botId, action) => applyAction(io, r, botId, action), {
    // Bot searches run in worker threads so a hard bot can't stall other rooms.
    compute: botPoolEnabled()
      ? (g, view, botId, difficulty) => computeBotAction(g.meta.id, view, botId, difficulty)
      : undefined,
    // A bot that keeps failing would otherwise leave everyone waiting forever.
    onStuck: (r, botId) => {
      const bot = r.players.get(botId);
      resetRoomToLobby(r);
      io.to(r.code).emit('notice', {
        level: 'warning',
        code: 'BOT_STUCK',
        message: `${bot?.name ?? 'A bot'} couldn't find a move. Round cancelled — back to the lobby.`,
      });
      io.to(r.code).emit('room:state', publicState(r));
      emitGameViews(io, r, game);
    },
  });
}

/**
 * Validate and apply one game action for `playerId` (human or bot), then
 * broadcast. Humans and bots share this exact path. Returns { ok, error? }.
 */
function applyAction(io, room, playerId, action) {
  const { type, payload } = action ?? {};
  if (typeof type !== 'string') return { ok: false, error: 'Invalid action.' };
  if (room.phase !== 'PLAYING' || !room.gameState) {
    return { ok: false, error: 'Game is not active.' };
  }
  if (room.paused) return { ok: false, error: 'Round is paused.' };
  if (!room.players.has(playerId)) return { ok: false, error: 'Player not found.' };

  const game = getGame(room.gameId);
  if (!game) return { ok: false, error: 'Game plugin not found.' };

  const result = game.handleAction(room.gameState, playerId, { type, payload });
  if (result?.error) return { ok: false, error: result.error };

  room.gameState = result.state;
  noteTurn(room, game);
  updatePause(room, game);
  io.to(room.code).emit('room:state', publicState(room));
  emitGameViews(io, room, game);
  return { ok: true };
}

export function registerHandlers(io, socket) {
  /**
   * Register a handler that can't take the server down. socket.io runs
   * listeners without a try/catch, so one throw (e.g. a `null` payload hitting
   * a destructuring default) would otherwise crash the process and every room.
   * Payloads that aren't objects become `{}`; the ack fires at most once.
   */
  const limiter = eventLimiter();
  const ip = clientIp(socket);
  /** Count a failed join/rejoin; false once this IP has failed too often. */
  const noteFailedJoin = () => failedJoinLimiter.take(ip);
  const tooManyFailedJoins = () => !failedJoinLimiter.has(ip);

  const handle = (event, fn) =>
    socket.on(event, (data, ack) => {
      // Flood guard. `disconnect` is never limited: cleanup must always run.
      if (event !== 'disconnect' && !limiter.take(socket.id)) {
        if (typeof ack === 'function') ack({ ok: false, error: 'Too many requests. Please slow down.' });
        return;
      }
      let acked = false;
      const reply =
        typeof ack === 'function'
          ? (res) => {
              if (acked) return;
              acked = true;
              ack(res);
            }
          : undefined;
      const args = data !== null && typeof data === 'object' ? data : {};
      try {
        fn(args, reply);
      } catch (err) {
        console.error(`[socket] '${event}' handler failed:`, err);
        reply?.({ ok: false, error: 'Something went wrong on the server. Please try again.' });
      }
    });

  // ─── games:list ────────────────────────────────────────────────
  handle('games:list', (_, ack) => {
    if (typeof ack === 'function') {
      ack({ ok: true, games: listGames() });
    }
  });

  // ─── room:create ───────────────────────────────────────────────
  handle('room:create', ({ name, gameId } = {}, ack) => {
    if (typeof ack !== 'function') return;
    const nameResult = validateName(name);
    if (!nameResult.ok) return ack({ ok: false, error: nameResult.message });

    const game = getGame(gameId);
    if (!game) return ack({ ok: false, error: 'Unknown game.' });
    if (roomCount() >= MAX_ROOMS) {
      return ack({ ok: false, error: 'The parlour is full right now. Please try again in a few minutes.' });
    }
    if (!createRoomLimiter.take(ip)) {
      return ack({ ok: false, error: "You've opened a lot of rooms. Wait a minute, then try again." });
    }

    // Always server-issued: a client-chosen id could collide with (and
    // overwrite) someone else's seat.
    const playerId = uuidv4();
    const room = createRoom(gameId);

    const result = addPlayer(room, playerId, socket.id, nameResult.name);
    if (!result.ok) {
      deleteRoom(room.code);
      return ack({ ok: false, error: result.error });
    }

    leaveOtherRooms(io, socket, room);
    socket.join(room.code);
    io.to(room.code).emit('room:state', publicState(room, { full: true }));
    sendChatHistory(io, socket, room);
    ack({ ok: true, roomCode: room.code, gameId: room.gameId, playerId, token: result.token });
  });

  // ─── room:join ─────────────────────────────────────────────────
  handle('room:join', ({ name, roomCode } = {}, ack) => {
    if (typeof ack !== 'function') return;
    const nameResult = validateName(name);
    if (!nameResult.ok) return ack({ ok: false, error: nameResult.message });

    const code = typeof roomCode === 'string' ? roomCode.toUpperCase() : '';
    if (!validateRoomCode(code)) return ack({ ok: false, error: 'Invalid room code format.' });
    if (tooManyFailedJoins()) return ack({ ok: false, error: 'Too many wrong room codes. Wait a moment, then try again.' });

    const room = getRoom(code);
    if (!room) {
      noteFailedJoin();
      return ack({ ok: false, error: 'Room not found.' });
    }

    // Always server-issued: a client-chosen id could collide with (and
    // overwrite) someone else's seat.
    const playerId = uuidv4();
    const result = addPlayer(room, playerId, socket.id, nameResult.name);
    if (!result.ok) return ack({ ok: false, error: result.error });

    leaveOtherRooms(io, socket, room);
    socket.join(code);
    io.to(code).emit('room:state', publicState(room, { full: true }));
    sendChatHistory(io, socket, room);
    ack({ ok: true, roomCode: code, gameId: room.gameId, playerId, token: result.token });
  });

  // ─── room:rejoin ───────────────────────────────────────────────
  handle('room:rejoin', ({ roomCode, playerId, token, onlyIfAway } = {}, ack) => {
    if (typeof ack !== 'function') return;
    const code = typeof roomCode === 'string' ? roomCode.toUpperCase() : '';
    if (tooManyFailedJoins()) return ack({ ok: false, error: 'Too many attempts. Wait a moment, then try again.' });
    const room = getRoom(code);
    if (!room) {
      noteFailedJoin();
      return ack({ ok: false, error: 'Room not found.' });
    }

    const result = rejoinPlayer(room, playerId, socket.id, token, { onlyIfAway: onlyIfAway === true });
    if (!result.ok) {
      if (!result.inUse) noteFailedJoin(); // a wrong token counts as a guess
      return ack({ ok: false, error: result.error, inUse: !!result.inUse });
    }

    const player = result.player;
    const game = getGame(room.gameId);
    leaveOtherRooms(io, socket, room);
    socket.join(code);

    io.to(code).emit('player:reconnected', { playerId, name: player.name });
    io.to(socket.id).emit('room:state', publicState(room, { full: true }));
    socket.to(code).emit('room:state', publicState(room));
    sendChatHistory(io, socket, room);

    if (room.gameState && game) {
      io.to(socket.id).emit('game:view', game.viewFor(room.gameState, playerId));
    }
    // Room may have just unpaused: resume a pending bot turn (no duplicates).
    scheduleBots(io, room);

    ack({ ok: true, roomCode: code, gameId: room.gameId });
  });

  // ─── room:options ──────────────────────────────────────────────
  handle('room:options', (patch = {}, ack) => {
    if (typeof ack !== 'function') return;
    const room = getRoomBySocketId(socket.id);
    if (!room) return ack({ ok: false, error: 'Not in a room.' });

    const player = getPlayerBySocketId(room, socket.id);
    if (!player) return ack({ ok: false, error: 'Player not found.' });

    const result = updateRoomOptions(room, player.id, patch);
    if (!result.ok) return ack({ ok: false, error: result.error });

    io.to(room.code).emit('room:state', publicState(room));
    ack({ ok: true, options: result.options });
  });

  // ─── room:addBot ───────────────────────────────────────────────
  handle('room:addBot', ({ difficulty } = {}, ack) => {
    if (typeof ack !== 'function') return;
    const room = getRoomBySocketId(socket.id);
    if (!room) return ack({ ok: false, error: 'Not in a room.' });
    const player = getPlayerBySocketId(room, socket.id);
    if (!player) return ack({ ok: false, error: 'Player not found.' });

    const result = addBot(room, player.id, difficulty);
    if (!result.ok) return ack({ ok: false, error: result.error });

    io.to(room.code).emit('room:state', publicState(room));
    ack({ ok: true, botId: result.bot.id });
  });

  // ─── room:removeBot ────────────────────────────────────────────
  handle('room:removeBot', ({ botId } = {}, ack) => {
    if (typeof ack !== 'function') return;
    const room = getRoomBySocketId(socket.id);
    if (!room) return ack({ ok: false, error: 'Not in a room.' });
    const player = getPlayerBySocketId(room, socket.id);
    if (!player) return ack({ ok: false, error: 'Player not found.' });

    const result = removeBot(room, player.id, botId);
    if (!result.ok) return ack({ ok: false, error: result.error });

    io.to(room.code).emit('room:state', publicState(room));
    ack({ ok: true });
  });

  // ─── game:start ────────────────────────────────────────────────
  handle('game:start', (_, ack) => {
    if (typeof ack !== 'function') return;
    const room = getRoomBySocketId(socket.id);
    if (!room) return ack({ ok: false, error: 'Not in a room.' });

    const game = getGame(room.gameId);
    if (!game) return ack({ ok: false, error: 'Game plugin not found.' });

    const player = getPlayerBySocketId(room, socket.id);
    if (!player?.isHost) return ack({ ok: false, error: 'Only the host can start the game.' });
    if (room.players.size < game.meta.minPlayers) {
      return ack({
        ok: false,
        error: `Need at least ${game.meta.minPlayers} players to start.`,
      });
    }
    if (room.phase !== 'LOBBY') return ack({ ok: false, error: 'Game already started.' });

    startRoomGame(room, game);

    io.to(room.code).emit('room:state', publicState(room));
    emitGameViews(io, room, game);
    ack({ ok: true });
  });

  // ─── game:action ───────────────────────────────────────────────
  handle('game:action', ({ type, payload } = {}, ack) => {
    if (typeof ack !== 'function') return;
    const room = getRoomBySocketId(socket.id);
    if (!room) return ack({ ok: false, error: 'Not in a room.' });

    const player = getPlayerBySocketId(room, socket.id);
    if (!player) return ack({ ok: false, error: 'Player not found.' });

    ack(applyAction(io, room, player.id, { type, payload }));
  });

  // ─── round:next ────────────────────────────────────────────────
  handle('round:next', (_, ack) => {
    if (typeof ack !== 'function') return;
    const room = getRoomBySocketId(socket.id);
    if (!room) return ack({ ok: false, error: 'Not in a room.' });

    const game = getGame(room.gameId);
    if (!game) return ack({ ok: false, error: 'Game plugin not found.' });

    const player = getPlayerBySocketId(room, socket.id);
    if (!player?.isHost) return ack({ ok: false, error: 'Only the host can advance rounds.' });
    if (room.phase !== 'PLAYING' || !room.gameState) {
      return ack({ ok: false, error: 'No active game.' });
    }
    if (typeof game.isOver === 'function' && !game.isOver(room.gameState)) {
      return ack({ ok: false, error: 'Round not finished yet.' });
    }
    // Players may have left during the round: games assume at least minPlayers.
    if (room.players.size < game.meta.minPlayers) {
      return ack({
        ok: false,
        error: `Need at least ${game.meta.minPlayers} players for another round. Invite someone or add a bot from the lobby.`,
      });
    }
    if ([...room.players.values()].some((p) => !p.connected)) {
      return ack({ ok: false, error: 'Wait for everyone to reconnect before starting the next round.' });
    }

    room.gameState = game.init(getPlayerList(room), room.gameState, room.options);
    room.paused = false;
    noteTurn(room, game);

    io.to(room.code).emit('room:state', publicState(room));
    emitGameViews(io, room, game);
    ack({ ok: true });
  });

  // ─── chat:send ─────────────────────────────────────────────────
  // A message to everyone in the room. The sender comes from the seat, never
  // from the payload, so nobody can write in someone else's name.
  handle('chat:send', ({ text } = {}, ack) => {
    if (typeof ack !== 'function') return;
    const room = getRoomBySocketId(socket.id);
    if (!room) return ack({ ok: false, error: 'Not in a room.' });
    const player = getPlayerBySocketId(room, socket.id);
    if (!player) return ack({ ok: false, error: 'Player not found.' });

    const result = validateChatText(text);
    if (!result.ok) return ack({ ok: false, error: result.message });
    if (!chatLimiter.take(player.id)) {
      return ack({ ok: false, error: "You're sending messages too fast. Wait a moment, then try again." });
    }

    io.to(room.code).emit('chat:message', addChatMessage(room, player, result.text));
    ack({ ok: true });
  });

  // ─── room:kick ─────────────────────────────────────────────────
  // Host removes a player: someone idle on their turn, gone for good, or
  // unwelcome. In a game it is handled exactly like that player leaving.
  handle('room:kick', ({ playerId } = {}, ack) => {
    if (typeof ack !== 'function') return;
    const room = getRoomBySocketId(socket.id);
    if (!room) return ack({ ok: false, error: 'Not in a room.' });
    const host = getPlayerBySocketId(room, socket.id);
    if (!host?.isHost) return ack({ ok: false, error: 'Only the host can remove players.' });
    const target = typeof playerId === 'string' ? room.players.get(playerId) : null;
    if (!target) return ack({ ok: false, error: 'Player not found.' });
    if (target.id === host.id) return ack({ ok: false, error: "You can't remove yourself. Use Leave instead." });
    if (target.isBot) {
      if (room.phase !== 'LOBBY') return ack({ ok: false, error: 'Bots never stall a game.' });
      removeBot(room, host.id, target.id);
      io.to(room.code).emit('room:state', publicState(room));
      return ack({ ok: true });
    }

    if (target.socketId) {
      io.to(target.socketId).emit('room:kicked', { roomCode: room.code });
      io.sockets?.sockets?.get(target.socketId)?.leave(room.code);
    }
    io.to(room.code).emit('notice', { level: 'info', message: `${host.name} removed ${target.name} from the room.` });
    target.connected = false;
    cleanupPlayer(io, room, target, room.code);
    ack({ ok: true });
  });

  // ─── room:leave ────────────────────────────────────────────────
  handle('room:leave', (_, ack) => {
    const room = getRoomBySocketId(socket.id);
    if (room) leaveRoom(io, socket, room, true);
    if (typeof ack === 'function') ack({ ok: true });
  });

  // ─── disconnect ────────────────────────────────────────────────
  handle('disconnect', () => {
    for (const room of getRoomsBySocketId(socket.id)) leaveRoom(io, socket, room, false);
    forgetSocket(socket.id);
  });
}

function leaveRoom(io, socket, room, permanent) {
  const player = markDisconnected(room, socket.id);
  if (!player) return;

  const code = room.code;

  if (permanent) {
    socket.leave(code);
    cleanupPlayer(io, room, player, code);
    return;
  }

  // Temporary disconnect: give 60s grace. The game only pauses if it is
  // waiting on this player; everyone else plays on meanwhile.
  updatePause(room);

  io.to(code).emit('player:disconnected', {
    playerId: player.id,
    name: player.name,
    gracePeriodMs: DISCONNECT_TIMEOUT_MS,
  });
  io.to(code).emit('room:state', publicState(room));

  startDisconnectTimer(io, room, player);
}

function cleanupPlayer(io, room, player, code) {
  if (player.disconnectTimer) {
    clearTimeout(player.disconnectTimer);
    player.disconnectTimer = null;
  }

  const wasHost = player.isHost;
  removePlayer(room, player.id);

  // No humans left (only bots, or nobody): delete the room and its bot timers.
  if (!hasHuman(room)) {
    deleteRoom(code);
    return;
  }

  if (wasHost) {
    const newHost = promoteNewHost(room, player.id);
    if (newHost) {
      io.to(code).emit('host:changed', { playerId: newHost.id, name: newHost.name });
    }
  }

  const game = getGame(room.gameId);

  if (room.phase !== 'LOBBY' && room.gameState && game) {
    const outcome =
      typeof game.onPlayerLeft === 'function'
        ? game.onPlayerLeft(room.gameState, player.id)
        : {
            action: 'RETURN_TO_LOBBY',
            code: 'PLAYER_LEFT',
            messageSuffix: 'left the game. Returning to lobby.',
          };

    if (outcome?.action === 'CONTINUE') {
      room.gameState = outcome.state ?? room.gameState;
      noteTurn(room, game);
      updatePause(room, game);
      io.to(code).emit('notice', {
        level: 'warning',
        code: outcome.code || 'PLAYER_LEFT',
        message: `${player.name} ${outcome.messageSuffix || 'left the game.'}`,
      });
      io.to(code).emit('room:state', publicState(room));
      emitGameViews(io, room, game);
      return;
    }

    if (outcome?.action === 'END_MATCH') {
      room.gameState = outcome.state ?? room.gameState;
      room.paused = false;
      noteTurn(room, game);
      io.to(code).emit('notice', {
        level: 'warning',
        code: outcome.code || 'PLAYER_LEFT',
        message: `${player.name} ${outcome.messageSuffix || 'left the game. Match ended.'}`,
      });
      io.to(code).emit('room:state', publicState(room));
      emitGameViews(io, room, game);
      return;
    }

    // Default: RETURN_TO_LOBBY
    resetRoomToLobby(room);
    io.to(code).emit('notice', {
      level: 'warning',
      code: outcome?.code || 'PLAYER_LEFT',
      message: `${player.name} ${outcome?.messageSuffix || 'left the game. Round cancelled. Returning to lobby.'}`,
    });
    io.to(code).emit('room:state', publicState(room));
    emitGameViews(io, room, game);
    return;
  }

  io.to(code).emit('room:state', publicState(room));
}
