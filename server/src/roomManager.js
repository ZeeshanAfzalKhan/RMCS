import { v4 as uuidv4 } from 'uuid';
import { generateRoomCode } from './utils.js';
import { assignRoles, computeScores, applyDeltas } from './gameEngine.js';

/** @type {Map<string, Room>} */
const rooms = new Map();

function makeRoom(code) {
  return {
    code,
    players: new Map(),
    phase: 'LOBBY',
    roleMap: null,
    scores: new Map(),
    hasViewed: new Set(),
    guessedThisRound: false,
    rajaId: null,
    sipahiId: null,
    paused: false,
  };
}

/** Create a new room, retrying until code is unique. */
export function createRoom() {
  let code;
  do {
    code = generateRoomCode();
  } while (rooms.has(code));
  const room = makeRoom(code);
  rooms.set(code, room);
  return room;
}

/** Add a player to the room. Returns { ok, error? } */
export function addPlayer(room, playerId, socketId, name) {
  if (room.players.size >= 4) return { ok: false, error: 'Room is full.' };
  if (room.phase !== 'LOBBY') return { ok: false, error: 'Game already in progress.' };
  for (const p of room.players.values()) {
    if (p.name === name) return { ok: false, error: 'Name already taken in this room.' };
  }
  const isHost = room.players.size === 0;
  room.players.set(playerId, {
    id: playerId,
    socketId,
    name,
    isHost,
    joinedAt: Date.now(),
    connected: true,
    disconnectTimer: null,
  });
  room.scores.set(playerId, 0);
  return { ok: true };
}

/** Rejoin an existing player (reconnect scenario). */
export function rejoinPlayer(room, playerId, socketId) {
  const player = room.players.get(playerId);
  if (!player) return { ok: false, error: 'Player not found in room.' };
  if (player.disconnectTimer) {
    clearTimeout(player.disconnectTimer);
    player.disconnectTimer = null;
  }
  player.socketId = socketId;
  player.connected = true;
  room.paused = false;
  return { ok: true, player };
}

/** Mark player as disconnected. Returns the player or null. */
export function markDisconnected(room, socketId) {
  for (const player of room.players.values()) {
    if (player.socketId === socketId) {
      player.connected = false;
      return player;
    }
  }
  return null;
}

/** Remove a player entirely. */
export function removePlayer(room, playerId) {
  room.players.delete(playerId);
  room.scores.delete(playerId);
  room.hasViewed.delete(playerId);
}

/** Assign host to the longest-connected remaining player. */
export function promoteNewHost(room, excludePlayerId) {
  let newHost = null;
  for (const p of room.players.values()) {
    if (p.id === excludePlayerId) continue;
    if (!newHost || p.joinedAt < newHost.joinedAt) newHost = p;
  }
  if (newHost) {
    for (const p of room.players.values()) p.isHost = false;
    newHost.isHost = true;
  }
  return newHost;
}

/** Deal roles and transition to DEALING. */
export function dealRoles(room) {
  const playerIds = [...room.players.keys()];
  room.roleMap = assignRoles(playerIds);
  room.hasViewed = new Set();
  room.guessedThisRound = false;
  room.rajaId = null;
  room.sipahiId = null;
  room.phase = 'DEALING';
}

/** Record that a player has viewed their chit. Returns true if all have viewed. */
export function recordViewed(room, playerId) {
  room.hasViewed.add(playerId);
  if (room.hasViewed.size === room.players.size) {
    for (const [pid, role] of room.roleMap) {
      if (role === 'Raja') room.rajaId = pid;
      if (role === 'Sipahi') room.sipahiId = pid;
    }
    room.phase = 'GUESSING';
    return true;
  }
  return false;
}

/** Process Sipahi's guess. Returns result object or error. */
export function processSipahiGuess(room, sipahiSocketId, targetId) {
  if (room.phase !== 'GUESSING') return { ok: false, error: 'Not in guessing phase.' };
  const sipahiPlayer = room.players.get(room.sipahiId);
  if (!sipahiPlayer || sipahiPlayer.socketId !== sipahiSocketId) {
    return { ok: false, error: 'Only Sipahi can guess.' };
  }
  if (room.guessedThisRound) return { ok: false, error: 'Already guessed this round.' };

  const targetPlayer = room.players.get(targetId);
  if (!targetPlayer) return { ok: false, error: 'Invalid target.' };
  const targetRole = room.roleMap.get(targetId);
  if (targetRole !== 'Mantri' && targetRole !== 'Chor') {
    return { ok: false, error: 'Target must be a hidden player (Mantri or Chor).' };
  }

  room.guessedThisRound = true;
  const { deltas, outcome, correct } = computeScores(room.roleMap, targetId);
  room.scores = applyDeltas(room.scores, deltas);
  room.phase = 'RESULT';

  const rolesPublic = {};
  for (const [pid, role] of room.roleMap) rolesPublic[pid] = role;

  const scoresSnapshot = {};
  for (const [pid, score] of room.scores) scoresSnapshot[pid] = score;

  const deltasSnapshot = {};
  for (const [pid, delta] of deltas) deltasSnapshot[pid] = delta;

  return { ok: true, rolesPublic, outcome, scoresSnapshot, deltasSnapshot, correct };
}

/** Reset room for the next round (scores persist). */
export function resetForNextRound(room) {
  room.roleMap = null;
  room.hasViewed = new Set();
  room.guessedThisRound = false;
  room.rajaId = null;
  room.sipahiId = null;
  room.paused = false;
}

export function getRoom(code) {
  return rooms.get(code) ?? null;
}

export function getRoomBySocketId(socketId) {
  for (const room of rooms.values()) {
    for (const p of room.players.values()) {
      if (p.socketId === socketId) return room;
    }
  }
  return null;
}

export function getPlayerBySocketId(room, socketId) {
  for (const p of room.players.values()) {
    if (p.socketId === socketId) return p;
  }
  return null;
}

export function deleteRoom(code) {
  rooms.delete(code);
}

export function publicState(room) {
  const players = [];
  for (const p of room.players.values()) {
    players.push({
      id: p.id,
      name: p.name,
      isHost: p.isHost,
      connected: p.connected,
      score: room.scores.get(p.id) ?? 0,
    });
  }
  return {
    code: room.code,
    phase: room.phase,
    players,
    hasViewedCount: room.hasViewed.size,
    paused: room.paused,
    rajaId:
      room.phase === 'GUESSING' || room.phase === 'RESULT' ? room.rajaId : null,
    sipahiId:
      room.phase === 'GUESSING' || room.phase === 'RESULT' ? room.sipahiId : null,
  };
}
