import fs from 'fs';
import path from 'path';
import { generateRoomCode } from './utils.js';
import { v4 as uuidv4 } from 'uuid';
import { getGame } from './games/index.js';
import { cancelBotTurn } from './botRunner.js';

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
    // Last game state kept when a round is cancelled back to the lobby, so the
    // next `game:start` can carry cumulative scores over via init(previousState).
    previousState: null,
    paused: false,
    options: defaultOptionsForGame(game),
    botTimer: null, // runtime-only (see botRunner.js)
    botTimerFor: null,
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
    if (p.id === excludePlayerId || p.isBot) continue;
    if (!newHost || p.joinedAt < newHost.joinedAt) newHost = p;
  }
  if (newHost) {
    for (const p of room.players.values()) p.isHost = false;
    newHost.isHost = true;
  }
  return newHost;
}

/** True if at least one human (non-bot) player is seated. */
export function hasHuman(room) {
  for (const p of room.players.values()) if (!p.isBot) return true;
  return false;
}

// ─── Bots ─────────────────────────────────────────────────────────

const BOT_NAMES = ['Ruby', 'Jade', 'Onyx', 'Opal', 'Amber', 'Pearl', 'Topaz', 'Coral'];

/** Valid bot config for a game, or null if the game has no bot support. */
export function getBotConfig(game) {
  if (typeof game?.botAction !== 'function' || !game?.meta?.bots?.supported) return null;
  return game.meta.bots;
}

/** Host-only, lobby-only. Returns { ok, error?, bot? }. */
export function addBot(room, requesterId, difficulty, game = getGame(room?.gameId)) {
  if (!room) return { ok: false, error: 'Room not found.' };
  if (!room.players.get(requesterId)?.isHost) return { ok: false, error: 'Only the host can add bots.' };
  if (room.phase !== 'LOBBY') return { ok: false, error: 'Bots can only be added in the lobby.' };
  const cfg = getBotConfig(game);
  if (!cfg) return { ok: false, error: 'This game does not support bots.' };
  const level = difficulty ?? cfg.default;
  if (!cfg.difficulties.includes(level)) return { ok: false, error: 'Invalid bot difficulty.' };
  if (room.players.size >= (game.meta.maxPlayers ?? 4)) return { ok: false, error: 'Room is full.' };

  const taken = new Set([...room.players.values()].map((p) => p.name));
  const base = BOT_NAMES.find((n) => !taken.has(`Bot ${n} 🤖`)) ?? `${room.players.size + 1}`;
  const bot = {
    id: `bot-${uuidv4()}`,
    socketId: null,
    name: `Bot ${base} 🤖`,
    isHost: false,
    isBot: true,
    difficulty: level,
    joinedAt: Date.now(),
    connected: true,
    disconnectTimer: null,
  };
  room.players.set(bot.id, bot);
  return { ok: true, bot };
}

/** Host-only, lobby-only. Returns { ok, error? }. */
export function removeBot(room, requesterId, botId) {
  if (!room) return { ok: false, error: 'Room not found.' };
  if (!room.players.get(requesterId)?.isHost) return { ok: false, error: 'Only the host can remove bots.' };
  if (room.phase !== 'LOBBY') return { ok: false, error: 'Bots can only be removed in the lobby.' };
  if (!room.players.get(botId)?.isBot) return { ok: false, error: 'Bot not found.' };
  room.players.delete(botId);
  return { ok: true };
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

/** Send the room back to the lobby, keeping the last state for score carry-over. */
export function resetRoomToLobby(room) {
  room.previousState = room.gameState ?? room.previousState;
  room.phase = 'LOBBY';
  room.gameState = null;
  room.paused = false;
  cancelBotTurn(room);
}

/** Start (or restart) the game in this room, consuming any carried-over state. */
export function startRoomGame(room, game) {
  room.gameState = game.init(getPlayerList(room), room.previousState, room.options);
  room.previousState = null;
  room.phase = 'PLAYING';
  room.paused = false;
}

export function getRoom(code) {
  return rooms.get(code) ?? null;
}

/** All rooms this socket is registered in (normally at most one). */
export function getRoomsBySocketId(socketId) {
  const found = [];
  if (!socketId) return found;
  for (const room of rooms.values()) {
    for (const p of room.players.values()) {
      if (p.socketId === socketId) {
        found.push(room);
        break;
      }
    }
  }
  return found;
}

export function getRoomBySocketId(socketId) {
  return getRoomsBySocketId(socketId)[0] ?? null;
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
      cancelBotTurn(room);
      break;
    }
  }
  rooms.delete(code);
}

export function publicState(room) {
  const game = getGame(room.gameId);
  const scores = room.gameState?.scores ?? room.previousState?.scores;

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
      isBot: !!p.isBot,
      difficulty: p.isBot ? (p.difficulty ?? null) : null,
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

// ─── Persistence ──────────────────────────────────────────────────
// Rooms are snapshotted to a JSON file so they survive a server restart.
// Map/Set (used by game states) are tagged so they round-trip faithfully.

function replacer(_key, value) {
  if (value instanceof Map) return { __type: 'Map', entries: [...value.entries()] };
  if (value instanceof Set) return { __type: 'Set', values: [...value.values()] };
  return value;
}

function reviver(_key, value) {
  if (value && typeof value === 'object') {
    if (value.__type === 'Map' && Array.isArray(value.entries)) return new Map(value.entries);
    if (value.__type === 'Set' && Array.isArray(value.values)) return new Set(value.values);
  }
  return value;
}

/** Serialize all rooms (minus runtime-only fields such as timers). */
export function serializeRooms() {
  const out = [];
  for (const room of rooms.values()) {
    const players = new Map();
    for (const [id, p] of room.players) {
      const { disconnectTimer: _timer, ...rest } = p;
      players.set(id, rest);
    }
    const { botTimer: _bt, botTimerFor: _btf, ...roomRest } = room;
    out.push({ ...roomRest, players });
  }
  return JSON.stringify({ version: 1, rooms: out }, replacer);
}

/**
 * Restore rooms from a serialized snapshot. Every restored player starts as
 * disconnected (their old sockets are gone) and in-game rooms start paused;
 * clients reconnect via `room:rejoin`. Returns the restored rooms.
 */
export function restoreRooms(json) {
  const data = JSON.parse(json, reviver);
  const restored = [];
  for (const raw of data?.rooms ?? []) {
    if (!raw?.code || !getGame(raw.gameId) || !(raw.players instanceof Map)) continue;
    for (const p of raw.players.values()) {
      p.socketId = null;
      p.connected = !!p.isBot; // bots have no socket and never disconnect
      p.disconnectTimer = null;
    }
    if (![...raw.players.values()].some((p) => !p.isBot)) continue;
    const room = { ...makeRoom(raw.code, raw.gameId, getGame(raw.gameId)), ...raw };
    room.paused = room.phase !== 'LOBBY';
    rooms.set(room.code, room);
    restored.push(room);
  }
  return restored;
}

/** Atomically write the snapshot to `filePath` (write temp file, then rename). */
export function saveRoomsToFile(filePath, json = serializeRooms()) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tmp = `${filePath}.tmp`;
  fs.writeFileSync(tmp, json);
  fs.renameSync(tmp, filePath);
}

/** Load rooms from `filePath` if it exists. Returns restored rooms ([] on missing/corrupt file). */
export function loadRoomsFromFile(filePath) {
  if (!fs.existsSync(filePath)) return [];
  try {
    return restoreRooms(fs.readFileSync(filePath, 'utf8'));
  } catch (err) {
    console.error(`[persist] Could not restore rooms from ${filePath}:`, err.message);
    return [];
  }
}
