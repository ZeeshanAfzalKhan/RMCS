import { generateRoomCode } from './utils.js';
import { getGame } from './games/index.js';

/** @type {Map<string, Room>} */
const rooms = new Map();

function defaultOptionsForGame(game) {
  const defaults = {};
  for (const opt of game?.meta?.options ?? []) {
    defaults[opt.id] = opt.default;
  }
  return defaults;
}

function makeRoom(code, gameId, game) {
  return {
    code,
    gameId,
    players: new Map(),
    phase: 'LOBBY', // 'LOBBY' | 'PLAYING'
    gameState: null,
    paused: false,
    options: defaultOptionsForGame(game),
  };
}

/** Create a new room for a specific gameId, retrying until code is unique. */
export function createRoom(gameId) {
  const game = getGame(gameId);
  if (!game) return null;

  let code;
  do {
    code = generateRoomCode();
  } while (rooms.has(code));
  const room = makeRoom(code, gameId, game);
  rooms.set(code, room);
  return room;
}

/** Add a player to the room. Returns { ok, error? } */
export function addPlayer(room, playerId, socketId, name) {
  const game = getGame(room.gameId);
  const maxPlayers = game?.meta?.maxPlayers ?? 4;

  if (room.players.size >= maxPlayers) return { ok: false, error: 'Room is full.' };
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

  // Unpause only if all players are connected
  let anyDisconnected = false;
  for (const p of room.players.values()) {
    if (!p.connected) {
      anyDisconnected = true;
      break;
    }
  }
  if (!anyDisconnected) room.paused = false;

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

/** Return ordered array of { id, name } for game plugins. */
export function getPlayerList(room) {
  return [...room.players.values()].map((p) => ({ id: p.id, name: p.name }));
}

export function updateRoomOptions(room, playerId, patch) {
  if (!room) return { ok: false, error: 'Room not found.' };
  const player = room.players.get(playerId);
  if (!player?.isHost) {
    return { ok: false, error: 'Only the host can change game options.' };
  }
  if (room.phase !== 'LOBBY') {
    return { ok: false, error: 'Options can only be changed in the lobby.' };
  }
  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) {
    return { ok: false, error: 'Invalid options payload.' };
  }

  const game = getGame(room.gameId);
  const optionDefs = game?.meta?.options ?? [];
  const nextOptions = { ...(room.options ?? defaultOptionsForGame(game)) };

  for (const [key, value] of Object.entries(patch)) {
    const def = optionDefs.find((o) => o.id === key);
    if (!def) {
      return { ok: false, error: `Unknown option: ${key}` };
    }
    if (def.type === 'select') {
      if (!Array.isArray(def.choices) || !def.choices.includes(value)) {
        return { ok: false, error: `Invalid value for ${def.label || key}.` };
      }
    }
    nextOptions[key] = value;
  }

  room.options = nextOptions;
  return { ok: true, options: nextOptions };
}

export function resetRoomToLobby(room) {
  room.phase = 'LOBBY';
  room.gameState = null;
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
  for (const room of rooms.values()) {
    if (room.code === code) {
      for (const p of room.players.values()) {
        if (p.disconnectTimer) clearTimeout(p.disconnectTimer);
      }
      break;
    }
  }
  rooms.delete(code);
}

export function publicState(room) {
  const game = getGame(room.gameId);
  const scores = room.gameState?.scores;

  const players = [];
  for (const p of room.players.values()) {
    const score =
      scores instanceof Map
        ? (scores.get(p.id) ?? 0)
        : (scores && typeof scores === 'object' ? (scores[p.id] ?? 0) : 0);
    players.push({
      id: p.id,
      name: p.name,
      isHost: p.isHost,
      connected: p.connected,
      score,
    });
  }

  return {
    code: room.code,
    gameId: room.gameId,
    gameMeta: game ? { ...game.meta } : null,
    phase: room.phase,
    paused: room.paused,
    options: { ...(room.options ?? {}) },
    players,
  };
}
