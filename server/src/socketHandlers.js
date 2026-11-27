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
  getPlayerBySocketId,
  updateRoomOptions,
  deleteRoom,
  publicState,
} from './roomManager.js';
import { validateName, validateRoomCode } from './utils.js';

const DISCONNECT_TIMEOUT_MS = 60_000;

function emitGameViews(io, room, game) {
  for (const p of room.players.values()) {
    if (!p.socketId || !p.connected) continue;
    const view = room.gameState ? game.viewFor(room.gameState, p.id) : null;
    io.to(p.socketId).emit('game:view', view);
  }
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
    if (!result.ok) return ack({ ok: false, error: result.error });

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
    socket.join(code);

    io.to(code).emit('player:reconnected', { playerId, name: player.name });
    io.to(code).emit('room:state', publicState(room));

    if (room.gameState && game) {
      io.to(socket.id).emit('game:view', game.viewFor(room.gameState, playerId));
    }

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

    room.gameState = game.init(getPlayerList(room), null, room.options);
    room.phase = 'PLAYING';
    room.paused = false;

    io.to(room.code).emit('room:state', publicState(room));
    emitGameViews(io, room, game);
    ack({ ok: true });
  });

  // ─── game:action ───────────────────────────────────────────────
  socket.on('game:action', ({ type, payload } = {}, ack) => {
    if (typeof ack !== 'function') return;
    const room = getRoomBySocketId(socket.id);
    if (!room) return ack({ ok: false, error: 'Not in a room.' });
    if (room.phase !== 'PLAYING' || !room.gameState) {
      return ack({ ok: false, error: 'Game is not active.' });
    }
    if (room.paused) return ack({ ok: false, error: 'Round is paused.' });

    const player = getPlayerBySocketId(room, socket.id);
    if (!player) return ack({ ok: false, error: 'Player not found.' });

    const game = getGame(room.gameId);
    if (!game) return ack({ ok: false, error: 'Game plugin not found.' });

    const result = game.handleAction(room.gameState, player.id, { type, payload });
    if (result?.error) return ack({ ok: false, error: result.error });

    room.gameState = result.state;
    io.to(room.code).emit('room:state', publicState(room));
    emitGameViews(io, room, game);
    ack({ ok: true });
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
    handleLeave(io, socket, true);
    if (typeof ack === 'function') ack({ ok: true });
  });

  // ─── disconnect ────────────────────────────────────────────────
  socket.on('disconnect', () => {
    handleLeave(io, socket, false);
  });
}

function handleLeave(io, socket, permanent) {
  const room = getRoomBySocketId(socket.id);
  if (!room) return;

  const player = markDisconnected(room, socket.id);
  if (!player) return;

  const code = room.code;

  if (permanent) {
    socket.leave(code);
    cleanupPlayer(io, room, player, code);
    return;
  }

  // Temporary disconnect: give 60s grace
  if (room.phase !== 'LOBBY') room.paused = true;

  io.to(code).emit('player:disconnected', {
    playerId: player.id,
    name: player.name,
    gracePeriodMs: DISCONNECT_TIMEOUT_MS,
  });
  io.to(code).emit('room:state', publicState(room));

  player.disconnectTimer = setTimeout(() => {
    cleanupPlayer(io, room, player, code);
  }, DISCONNECT_TIMEOUT_MS);
}

function cleanupPlayer(io, room, player, code) {
  if (player.disconnectTimer) {
    clearTimeout(player.disconnectTimer);
    player.disconnectTimer = null;
  }

  const wasHost = player.isHost;
  removePlayer(room, player.id);

  if (room.players.size === 0) {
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
