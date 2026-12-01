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
} from './roomManager.js';
import { scheduleBotTurn, cancelBotTurn } from './botRunner.js';
import { validateName, validateRoomCode } from './utils.js';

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
  scheduleBotTurn(room, game, (r, botId, action) => applyAction(io, r, botId, action));
}

/**
 * Validate and apply one game action for `playerId` (human or bot), then
 * broadcast. Humans and bots share this exact path. Returns { ok, error? }.
 */
function applyAction(io, room, playerId, { type, payload } = {}) {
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
  io.to(room.code).emit('room:state', publicState(room));
  emitGameViews(io, room, game);
  return { ok: true };
}

export function registerHandlers(io, socket) {
  // ─── games:list ────────────────────────────────────────────────
  socket.on('games:list', (_, ack) => {
    if (typeof ack === 'function') {
      ack({ ok: true, games: listGames() });
    }
  });

  // ─── room:create ───────────────────────────────────────────────
  socket.on('room:create', ({ name, gameId, playerId: existingId } = {}, ack) => {
    if (typeof ack !== 'function') return;
    const nameResult = validateName(name);
    if (!nameResult.ok) return ack({ ok: false, error: nameResult.message });

    const game = getGame(gameId);
    if (!game) return ack({ ok: false, error: 'Unknown game.' });

    const playerId = existingId || uuidv4();
    const room = createRoom(gameId);

    const result = addPlayer(room, playerId, socket.id, nameResult.name);
    if (!result.ok) {
      deleteRoom(room.code);
      return ack({ ok: false, error: result.error });
    }

    leaveOtherRooms(io, socket, room);
    socket.join(room.code);
    io.to(room.code).emit('room:state', publicState(room));
    ack({ ok: true, roomCode: room.code, gameId: room.gameId, playerId });
  });

  // ─── room:join ─────────────────────────────────────────────────
  socket.on('room:join', ({ name, roomCode, playerId: existingId } = {}, ack) => {
    if (typeof ack !== 'function') return;
    const nameResult = validateName(name);
    if (!nameResult.ok) return ack({ ok: false, error: nameResult.message });

    const code = typeof roomCode === 'string' ? roomCode.toUpperCase() : '';
    if (!validateRoomCode(code)) return ack({ ok: false, error: 'Invalid room code format.' });

    const room = getRoom(code);
    if (!room) return ack({ ok: false, error: 'Room not found.' });

    const playerId = existingId || uuidv4();
    const result = addPlayer(room, playerId, socket.id, nameResult.name);
    if (!result.ok) return ack({ ok: false, error: result.error });

    leaveOtherRooms(io, socket, room);
    socket.join(code);
    io.to(code).emit('room:state', publicState(room));
    ack({ ok: true, roomCode: code, gameId: room.gameId, playerId });
  });

  // ─── room:rejoin ───────────────────────────────────────────────
  socket.on('room:rejoin', ({ roomCode, playerId } = {}, ack) => {
    if (typeof ack !== 'function') return;
    const code = typeof roomCode === 'string' ? roomCode.toUpperCase() : '';
    const room = getRoom(code);
    if (!room) return ack({ ok: false, error: 'Room not found.' });

    const result = rejoinPlayer(room, playerId, socket.id);
    if (!result.ok) return ack({ ok: false, error: result.error });

    const player = result.player;
    const game = getGame(room.gameId);
    leaveOtherRooms(io, socket, room);
    socket.join(code);

    io.to(code).emit('player:reconnected', { playerId, name: player.name });
    io.to(code).emit('room:state', publicState(room));

    if (room.gameState && game) {
      io.to(socket.id).emit('game:view', game.viewFor(room.gameState, playerId));
    }
    // Room may have just unpaused: resume a pending bot turn (no duplicates).
    scheduleBots(io, room);

    ack({ ok: true, roomCode: code, gameId: room.gameId });
  });

  // ─── room:options ──────────────────────────────────────────────
  socket.on('room:options', (patch = {}, ack) => {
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
  socket.on('room:addBot', ({ difficulty } = {}, ack) => {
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
  socket.on('room:removeBot', ({ botId } = {}, ack) => {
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
  socket.on('game:start', (_, ack) => {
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
  socket.on('game:action', ({ type, payload } = {}, ack) => {
    if (typeof ack !== 'function') return;
    const room = getRoomBySocketId(socket.id);
    if (!room) return ack({ ok: false, error: 'Not in a room.' });

    const player = getPlayerBySocketId(room, socket.id);
    if (!player) return ack({ ok: false, error: 'Player not found.' });

    ack(applyAction(io, room, player.id, { type, payload }));
  });

  // ─── round:next ────────────────────────────────────────────────
  socket.on('round:next', (_, ack) => {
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

    room.gameState = game.init(getPlayerList(room), room.gameState, room.options);
    room.paused = false;

    io.to(room.code).emit('room:state', publicState(room));
    emitGameViews(io, room, game);
    ack({ ok: true });
  });

  // ─── room:leave ────────────────────────────────────────────────
  socket.on('room:leave', (_, ack) => {
    const room = getRoomBySocketId(socket.id);
    if (room) leaveRoom(io, socket, room, true);
    if (typeof ack === 'function') ack({ ok: true });
  });

  // ─── disconnect ────────────────────────────────────────────────
  socket.on('disconnect', () => {
    for (const room of getRoomsBySocketId(socket.id)) leaveRoom(io, socket, room, false);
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

  // Temporary disconnect: give 60s grace
  if (room.phase !== 'LOBBY') {
    room.paused = true;
    cancelBotTurn(room); // bot turns pause with the room
  }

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
      let anyDisconnected = false;
      for (const p of room.players.values()) {
        if (!p.connected) {
          anyDisconnected = true;
          break;
        }
      }
      room.paused = anyDisconnected;
      io.to(code).emit('error', {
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
      io.to(code).emit('error', {
        code: outcome.code || 'PLAYER_LEFT',
        message: `${player.name} ${outcome.messageSuffix || 'left the game. Match ended.'}`,
      });
      io.to(code).emit('room:state', publicState(room));
      emitGameViews(io, room, game);
      return;
    }

    // Default: RETURN_TO_LOBBY
    resetRoomToLobby(room);
    io.to(code).emit('error', {
      code: outcome?.code || 'PLAYER_LEFT',
      message: `${player.name} ${outcome?.messageSuffix || 'left the game. Round cancelled. Returning to lobby.'}`,
    });
    io.to(code).emit('room:state', publicState(room));
    emitGameViews(io, room, game);
    return;
  }

  io.to(code).emit('room:state', publicState(room));
}
