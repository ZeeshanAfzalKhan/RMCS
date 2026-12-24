import fs from 'fs';
import { randomBytes, timingSafeEqual } from 'crypto';
import path from 'path';
import { generateRoomCode } from './utils.js';
import { v4 as uuidv4 } from 'uuid';
import { getGame } from './games/index.js';
import { cancelBotTurn, currentActorIds } from './botRunner.js';

/** @type {Map<string, Room>} */
const rooms = new Map();

/**
 * socketId → room codes it joined. A hint index so per-event lookups don't
 * scan every room; entries are verified on read and pruned when stale.
 * @type {Map<string, Set<string>>}
 */
const socketRooms = new Map();

function indexSocket(socketId, code) {
  if (!socketId) return;
  if (!socketRooms.has(socketId)) socketRooms.set(socketId, new Set());
  socketRooms.get(socketId).add(code);
}

/** Drop a socket from the index once it has disconnected. */
export function forgetSocket(socketId) {
  socketRooms.delete(socketId);
}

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
    botFailures: null,
    botThinking: null,
    // Who the game is waiting on, and since when (ms). Lets the host spot a
    // stalled turn and remove an idle player.
    actorKey: '',
    turnSince: null,
    chat: [], // latest messages, oldest first: { id, playerId, name, text }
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

/** A fresh secret that proves seat ownership on `room:rejoin`. Never broadcast. */
export function newSessionToken() {
  return randomBytes(24).toString('hex');
}

/**
 * Add a player to the room. Returns { ok, error?, token? }. `token` is the
 * seat's secret: only the joining client gets it, and rejoin requires it.
 */
export function addPlayer(room, playerId, socketId, name) {
  const game = getGame(room.gameId);
  const maxPlayers = game?.meta?.maxPlayers ?? 4;

  if (room.players.size >= maxPlayers) return { ok: false, error: 'Room is full.' };
  if (room.phase !== 'LOBBY') return { ok: false, error: 'Game already in progress.' };
  if (room.players.has(playerId)) return { ok: false, error: 'Player already in this room.' };
  for (const p of room.players.values()) {
    if (p.name === name) return { ok: false, error: 'Name already taken in this room.' };
  }
  const isHost = room.players.size === 0;
  const token = newSessionToken();
  room.players.set(playerId, {
    id: playerId,
    socketId,
    name,
    isHost,
    joinedAt: Date.now(),
    connected: true,
    disconnectTimer: null,
    token,
  });
  indexSocket(socketId, room.code);
  return { ok: true, token };
}

function tokenMatches(expected, given) {
  if (typeof expected !== 'string' || typeof given !== 'string') return false;
  const a = Buffer.from(expected);
  const b = Buffer.from(given);
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * Rejoin an existing player (reconnect scenario). Player ids are public (they
 * are in every room:state), so the seat's secret token must match too —
 * otherwise anyone in the room could take over another seat and its view.
 */
export function rejoinPlayer(room, playerId, socketId, token, { onlyIfAway = false } = {}) {
  const player = typeof playerId === 'string' ? room.players.get(playerId) : null;
  if (!player || player.isBot || !tokenMatches(player.token, token)) {
    return { ok: false, error: 'Player not found in room.' };
  }
  // A seat remembered from an earlier tab is only reclaimed if nobody is
  // using it now: two open tabs must not keep stealing one seat.
  if (onlyIfAway && player.connected) {
    return { ok: false, inUse: true, error: 'That seat is open in another tab.' };
  }
  if (player.disconnectTimer) {
    clearTimeout(player.disconnectTimer);
    player.disconnectTimer = null;
  }
  player.socketId = socketId;
  player.connected = true;
  indexSocket(socketId, room.code);
  updatePause(room);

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

/**
 * Pause only when the game is actually waiting on someone who is away.
 * Others keep playing while a disconnected player isn't needed. Games that
 * don't say whose turn it is (no currentActors / turnPlayerId) fall back to
 * pausing whenever anyone is away. Returns the new value.
 */
export function updatePause(room, game = getGame(room?.gameId)) {
  if (!room) return false;
  if (room.phase === 'LOBBY' || !room.gameState) {
    room.paused = false;
    return false;
  }
  const away = new Set([...room.players.values()].filter((p) => !p.isBot && !p.connected).map((p) => p.id));
  let paused = false;
  if (away.size) {
    const actors = currentActorIds(game, room.gameState);
    if (actors.length) {
      // Simultaneous phases (placing fleets/grids): pause once only the away
      // players are left to act.
      paused = actors.every((id) => away.has(id));
    } else {
      paused = !(typeof game?.isOver === 'function' && game.isOver(room.gameState));
    }
  }
  room.paused = paused;
  if (paused) cancelBotTurn(room);
  return paused;
}

/** Restart the turn clock when the set of players we're waiting on changes. */
export function noteTurn(room, game = getGame(room?.gameId), now = Date.now()) {
  const actors = room?.gameState ? currentActorIds(game, room.gameState) : [];
  const key = actors.join(',');
  if (key !== room.actorKey) {
    room.actorKey = key;
    room.turnSince = actors.length ? now : null;
  }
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
  room.actorKey = '';
  room.turnSince = null;
  cancelBotTurn(room);
}

/** Start (or restart) the game in this room, consuming any carried-over state. */
export function startRoomGame(room, game) {
  room.gameState = game.init(getPlayerList(room), room.previousState, room.options);
  room.previousState = null;
  room.phase = 'PLAYING';
  room.paused = false;
  noteTurn(room, game);
}

/** Messages a room keeps, for people who join or reconnect. */
export const CHAT_HISTORY = 50;

/** Add a (validated) chat message and return it. Ids rise by one per room. */
export function addChatMessage(room, player, text) {
  const message = { id: (room.chat.at(-1)?.id ?? 0) + 1, playerId: player.id, name: player.name, text };
  room.chat.push(message);
  if (room.chat.length > CHAT_HISTORY) room.chat.shift();
  return message;
}

export function roomCount() {
  return rooms.size;
}

export function getRoom(code) {
  return rooms.get(code) ?? null;
}

/** All rooms this socket is registered in (normally at most one). */
export function getRoomsBySocketId(socketId) {
  const found = [];
  const codes = socketId ? socketRooms.get(socketId) : null;
  if (!codes) return found;
  for (const code of [...codes]) {
    const room = rooms.get(code);
    if (room && getPlayerBySocketId(room, socketId)) found.push(room);
    else codes.delete(code); // left, removed, or the room is gone
  }
  if (!codes.size) socketRooms.delete(socketId);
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

/**
 * What every client in the room may see. `gameMeta` (static per game, a few
 * KB with options and bot config) is only sent when `full` — on join and
 * rejoin; clients keep it across the lean per-move updates.
 */
export function publicState(room, { full = false } = {}) {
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
    ...(full ? { gameMeta: game ? { ...game.meta } : null } : {}),
    phase: room.phase,
    paused: room.paused,
    options: { ...(room.options ?? {}) },
    players,
    // Whose move it is (ids) and since when, measured as ms already waited so
    // client clocks don't matter.
    actors: room.gameState && game ? currentActorIds(game, room.gameState) : [],
    waitingMs: room.turnSince ? Date.now() - room.turnSince : 0,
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
    const { botTimer: _bt, botTimerFor: _btf, botFailures: _bf, botThinking: _bth, ...roomRest } = room;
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
    updatePause(room);
    rooms.set(room.code, room);
    restored.push(room);
  }
  return restored;
}

/** Atomically write the snapshot to `filePath` (write temp file, then rename). Sync: use at shutdown. */
export function saveRoomsToFile(filePath, json = serializeRooms()) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tmp = `${filePath}.tmp`;
  fs.writeFileSync(tmp, json);
  fs.renameSync(tmp, filePath);
}

/** Same, without blocking the event loop (periodic snapshots). */
export async function saveRoomsToFileAsync(filePath, json = serializeRooms()) {
  await fs.promises.mkdir(path.dirname(filePath), { recursive: true });
  const tmp = `${filePath}.tmp`;
  await fs.promises.writeFile(tmp, json);
  await fs.promises.rename(tmp, filePath);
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
