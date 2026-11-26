import { v4 as uuidv4 } from 'uuid';
import {
  createRoom,
  addPlayer,
  rejoinPlayer,
  markDisconnected,
  removePlayer,
  promoteNewHost,
  dealRoles,
  recordViewed,
  processSipahiGuess,
  resetForNextRound,
  getRoom,
  getRoomBySocketId,
  getPlayerBySocketId,
  deleteRoom,
  publicState,
} from './roomManager.js';
import { validateName, validateRoomCode } from './utils.js';

const DISCONNECT_TIMEOUT_MS = 60_000;

export function registerHandlers(io, socket) {
  // ─── room:create ───────────────────────────────────────────────
  socket.on('room:create', ({ name, playerId: existingId } = {}, ack) => {
    const nameResult = validateName(name);
    if (!nameResult.ok) return ack({ ok: false, error: nameResult.message });

    const playerId = existingId || uuidv4();
    const room = createRoom();

    const result = addPlayer(room, playerId, socket.id, nameResult.name);
    if (!result.ok) return ack({ ok: false, error: result.error });

    socket.join(room.code);
    io.to(room.code).emit('room:state', publicState(room));
    ack({ ok: true, roomCode: room.code, playerId });
  });

  // ─── room:join ─────────────────────────────────────────────────
  socket.on('room:join', ({ name, roomCode, playerId: existingId } = {}, ack) => {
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
    ack({ ok: true, roomCode: code, playerId });
  });

  // ─── room:rejoin ───────────────────────────────────────────────
  socket.on('room:rejoin', ({ roomCode, playerId } = {}, ack) => {
    const code = typeof roomCode === 'string' ? roomCode.toUpperCase() : '';
    const room = getRoom(code);
    if (!room) return ack({ ok: false, error: 'Room not found.' });

    const result = rejoinPlayer(room, playerId, socket.id);
    if (!result.ok) return ack({ ok: false, error: result.error });

    const player = result.player;
    socket.join(code);

    if (room.phase !== 'LOBBY' && room.roleMap) {
      const role = room.roleMap.get(playerId);
      if (role) io.to(socket.id).emit('chit:yours', { role });
    }

    io.to(code).emit('player:reconnected', { playerId, name: player.name });
    io.to(code).emit('room:state', publicState(room));
    ack({ ok: true, roomCode: code });
  });

  // ─── game:start ────────────────────────────────────────────────
  socket.on('game:start', (_, ack) => {
    const room = getRoomBySocketId(socket.id);
    if (!room) return ack({ ok: false, error: 'Not in a room.' });

    const player = getPlayerBySocketId(room, socket.id);
    if (!player?.isHost) return ack({ ok: false, error: 'Only the host can start the game.' });
    if (room.players.size < 4) return ack({ ok: false, error: 'Need 4 players to start.' });
    if (room.phase !== 'LOBBY') return ack({ ok: false, error: 'Game already started.' });

    dealRoles(room);
    io.to(room.code).emit('room:state', publicState(room));

    // Send each player their private role
    for (const [pid, role] of room.roleMap) {
      const p = room.players.get(pid);
      if (p?.socketId) {
        io.to(p.socketId).emit('chit:yours', { role });
      }
    }

    // Transition to VIEWING
    room.phase = 'VIEWING';
    io.to(room.code).emit('room:state', publicState(room));
    ack({ ok: true });
  });

  // ─── chit:viewed ───────────────────────────────────────────────
  socket.on('chit:viewed', (_, ack) => {
    const room = getRoomBySocketId(socket.id);
    if (!room) return ack({ ok: false, error: 'Not in a room.' });
    if (room.phase !== 'VIEWING') return ack({ ok: false, error: 'Not in viewing phase.' });
    if (room.paused) return ack({ ok: false, error: 'Round is paused.' });

    const player = getPlayerBySocketId(room, socket.id);
    if (!player) return ack({ ok: false, error: 'Player not found.' });

    const allViewed = recordViewed(room, player.id);
    io.to(room.code).emit('room:state', publicState(room));

    if (allViewed) {
      io.to(room.code).emit('round:reveal-public', {
        rajaId: room.rajaId,
        sipahiId: room.sipahiId,
      });
    }

    ack({ ok: true });
  });

  // ─── sipahi:guess ──────────────────────────────────────────────
  socket.on('sipahi:guess', ({ targetId } = {}, ack) => {
    const room = getRoomBySocketId(socket.id);
    if (!room) return ack({ ok: false, error: 'Not in a room.' });
    if (room.paused) return ack({ ok: false, error: 'Round is paused.' });

    const result = processSipahiGuess(room, socket.id, targetId);
    if (!result.ok) return ack({ ok: false, error: result.error });

    io.to(room.code).emit('round:result', {
      roles: result.rolesPublic,
      outcome: result.outcome,
      scores: result.scoresSnapshot,
      deltas: result.deltasSnapshot,
    });
    io.to(room.code).emit('room:state', publicState(room));
    ack({ ok: true });
  });

  // ─── round:next ────────────────────────────────────────────────
  socket.on('round:next', (_, ack) => {
    const room = getRoomBySocketId(socket.id);
    if (!room) return ack({ ok: false, error: 'Not in a room.' });

    const player = getPlayerBySocketId(room, socket.id);
    if (!player?.isHost) return ack({ ok: false, error: 'Only the host can advance rounds.' });
    if (room.phase !== 'RESULT') return ack({ ok: false, error: 'Round not finished yet.' });

    resetForNextRound(room);
    dealRoles(room);
    io.to(room.code).emit('room:state', publicState(room));

    for (const [pid, role] of room.roleMap) {
      const p = room.players.get(pid);
      if (p?.socketId) {
        io.to(p.socketId).emit('chit:yours', { role });
      }
    }

    room.phase = 'VIEWING';
    io.to(room.code).emit('room:state', publicState(room));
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
    cleanupPlayer(io, room, player, code, permanent);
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
    cleanupPlayer(io, room, player, code, permanent);
  }, DISCONNECT_TIMEOUT_MS);
}

function cleanupPlayer(io, room, player, code, permanent) {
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

  if (room.phase !== 'LOBBY') {
    room.phase = 'LOBBY';
    room.roleMap = null;
    room.hasViewed = new Set();
    room.guessedThisRound = false;
    room.rajaId = null;
    room.sipahiId = null;
    room.paused = false;
    io.to(code).emit('error', {
      code: 'PLAYER_LEFT',
      message: `${player.name} left the game. Round cancelled. Returning to lobby.`,
    });
  }

  io.to(code).emit('room:state', publicState(room));
}
