import React, { createContext, useContext, useReducer, useEffect, useCallback, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSocket } from './SocketContext.jsx';
import { clearTutorial, saveTutorial, tutorialDifficulty } from '../games/tutorials.js';

const PLAYER_ID_KEY = 'gp_playerId';
const TOKEN_KEY = 'gp_token'; // secret proof of seat ownership, from the server
const ROOM_CODE_KEY = 'gp_roomCode';
const NAME_KEY = 'gp_name';
// Seats outlive the tab: { [roomCode]: { playerId, token, savedAt } } in
// localStorage, so closing the tab (or the phone killing it) doesn't lose
// your place. sessionStorage still says which seat *this* tab holds.
const SEATS_KEY = 'gp_seats';
const SEAT_TTL_MS = 24 * 60 * 60 * 1000;

function readSeats() {
  try {
    const all = JSON.parse(localStorage.getItem(SEATS_KEY) || '{}');
    const now = Date.now();
    for (const [code, seat] of Object.entries(all)) {
      if (!seat?.token || now - (seat.savedAt ?? 0) > SEAT_TTL_MS) delete all[code];
    }
    return all;
  } catch {
    return {};
  }
}

function writeSeats(all) {
  try {
    localStorage.setItem(SEATS_KEY, JSON.stringify(all));
  } catch {
    // storage full or disabled: the tab-only seat still works
  }
}

/** A seat in `roomCode` remembered from an earlier (possibly closed) tab. */
function getSavedSeat(roomCode) {
  return readSeats()[roomCode] ?? null;
}

export function getStoredPlayerId() {
  return sessionStorage.getItem(PLAYER_ID_KEY);
}

/** The room this tab holds a seat in (with a token to reclaim it), or null. */
export function getStoredRoomCode() {
  return sessionStorage.getItem(TOKEN_KEY) ? sessionStorage.getItem(ROOM_CODE_KEY) : null;
}

/** Last name used, so players don't retype it for every table. */
export function getRememberedName() {
  try {
    return localStorage.getItem(NAME_KEY) ?? '';
  } catch {
    return '';
  }
}

function claimSeatInTab({ playerId, token, roomCode }) {
  sessionStorage.setItem(PLAYER_ID_KEY, playerId);
  sessionStorage.setItem(TOKEN_KEY, token);
  sessionStorage.setItem(ROOM_CODE_KEY, roomCode);
  writeSeats({ ...readSeats(), [roomCode]: { playerId, token, savedAt: Date.now() } });
}

const RECENT_KEY = 'gp_recent';

/** Game ids played most recently first (max 3), for the hub's "Jump back in". */
export function getRecentGames() {
  try {
    const ids = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]');
    return Array.isArray(ids) ? ids.filter((id) => typeof id === 'string').slice(0, 3) : [];
  } catch {
    return [];
  }
}

function rememberSeat(res, name) {
  claimSeatInTab(res);
  clearTutorial(); // a new seat is a normal game unless startTutorial says so
  try {
    if (name) localStorage.setItem(NAME_KEY, name);
    if (res.gameId) {
      const recent = [res.gameId, ...getRecentGames().filter((id) => id !== res.gameId)].slice(0, 3);
      localStorage.setItem(RECENT_KEY, JSON.stringify(recent));
    }
  } catch {
    // storage disabled: nothing to remember
  }
}

function forgetSeat(roomCode = sessionStorage.getItem(ROOM_CODE_KEY)) {
  sessionStorage.removeItem(TOKEN_KEY);
  sessionStorage.removeItem(ROOM_CODE_KEY);
  if (roomCode) {
    const all = readSeats();
    delete all[roomCode];
    writeSeats(all);
  }
}

const initialState = {
  playerId: getStoredPlayerId(),
  room: null, // { code, gameId, gameMeta, phase, paused, players }
  gameView: null,
  myMoves: 0, // accepted moves by this player; the tutorial Coach counts them
  disconnectInfo: null,
  hostChangedInfo: null,
  toasts: [],
};

let toastSeq = 0;

function reducer(state, action) {
  switch (action.type) {
    case 'SET_PLAYER_ID':
      return { ...state, playerId: action.playerId };

    case 'ROOM_STATE':
      return {
        ...state,
        // receivedAt lets the UI keep counting `waitingMs` between updates.
        // gameMeta only arrives on join/rejoin; per-move updates are lean.
        room: action.payload && {
          ...action.payload,
          gameMeta:
            action.payload.gameMeta ??
            (state.room?.gameId === action.payload.gameId ? state.room.gameMeta : null),
          receivedAt: Date.now(),
        },
        gameView: action.payload?.phase === 'LOBBY' ? null : state.gameView,
      };

    case 'GAME_VIEW':
      return { ...state, gameView: action.payload };

    case 'MOVED':
      return { ...state, myMoves: state.myMoves + 1 };

    case 'PLAYER_DISCONNECTED':
      return { ...state, disconnectInfo: action.payload };

    case 'PLAYER_RECONNECTED':
      return {
        ...state,
        disconnectInfo:
          state.disconnectInfo?.playerId === action.payload.playerId
            ? null
            : state.disconnectInfo,
      };

    case 'HOST_CHANGED':
      return { ...state, hostChangedInfo: action.payload };

    case 'ADD_TOAST': {
      const id = ++toastSeq;
      return {
        ...state,
        // Keep the newest 4 so persistent errors can't fill the screen.
        toasts: [...state.toasts, { id, message: action.message, type: action.toastType || 'info' }].slice(-4),
      };
    }

    case 'REMOVE_TOAST':
      return { ...state, toasts: state.toasts.filter((t) => t.id !== action.id) };

    case 'DISMISS_DISCONNECT':
      return { ...state, disconnectInfo: null };

    case 'DISMISS_HOST_CHANGED':
      return { ...state, hostChangedInfo: null };

    case 'LEAVE_ROOM':
      return {
        ...state,
        room: null,
        gameView: null,
        disconnectInfo: null,
        hostChangedInfo: null,
      };

    default:
      return state;
  }
}

// Exported for the RMCS practice round, which provides a local stand-in.
export const GameContext = createContext(null);

export function GameProvider({ children }) {
  const { emit, on, connected } = useSocket();
  const navigate = useNavigate();
  const navigateRef = useRef(navigate);
  navigateRef.current = navigate;
  const [state, dispatch] = useReducer(reducer, initialState);

  const addToast = useCallback((message, toastType = 'info') => {
    dispatch({ type: 'ADD_TOAST', message, toastType });
  }, []);

  const addToastRef = useRef(addToast);
  addToastRef.current = addToast;

  useEffect(() => {
    const unsubs = [
      on('room:state', (payload) => {
        dispatch({ type: 'ROOM_STATE', payload });
      }),
      on('game:view', (payload) => {
        dispatch({ type: 'GAME_VIEW', payload });
      }),
      on('player:disconnected', (payload) => {
        dispatch({ type: 'PLAYER_DISCONNECTED', payload });
        addToastRef.current(`${payload.name} disconnected — waiting 60s…`, 'warning');
      }),
      on('player:reconnected', (payload) => {
        dispatch({ type: 'PLAYER_RECONNECTED', payload });
        // Only announce other people; your own rejoin needs no toast.
        if (payload.playerId !== getStoredPlayerId()) {
          addToastRef.current(`${payload.name} is back.`, 'success');
        }
      }),
      on('host:changed', (payload) => {
        dispatch({ type: 'HOST_CHANGED', payload });
        addToastRef.current(`${payload.name} is now the host.`, 'info');
      }),
      on('error', (payload) => {
        if (payload?.message) {
          addToastRef.current(payload.message, 'error');
        }
      }),
      // Room events that aren't errors (someone left, a round was cancelled…).
      on('notice', (payload) => {
        if (!payload?.message) return;
        const level = ['info', 'success', 'warning'].includes(payload.level) ? payload.level : 'info';
        addToastRef.current(payload.message, level);
      }),
      on('room:kicked', (payload) => {
        forgetSeat(payload?.roomCode);
        dispatch({ type: 'LEAVE_ROOM' });
        addToastRef.current('The host removed you from the room.', 'warning');
        navigateRef.current('/', { replace: true });
      }),
    ];
    return () => unsubs.forEach((u) => u && u());
  }, [on]);

  // After a reconnect (network blip or server restart) the server sees a new
  // socket, so re-claim our seat. Otherwise we'd be dropped after the grace period.
  const roomCodeRef = useRef(null);
  roomCodeRef.current = state.room?.code ?? null;

  useEffect(() => {
    return on('connect', async () => {
      const code = roomCodeRef.current;
      const playerId = getStoredPlayerId();
      const token = sessionStorage.getItem(TOKEN_KEY);
      if (!code || !playerId || !token) return;
      const res = await emit('room:rejoin', { roomCode: code, playerId, token });
      if (!res?.ok) {
        // RoomPage will retry once, then toast and send the user home.
        dispatch({ type: 'LEAVE_ROOM' });
      }
    });
  }, [on, emit]);

  const createRoom = useCallback(
    async ({ name, gameId }) => {
      const res = await emit('room:create', { name, gameId });
      if (res?.ok) {
        rememberSeat(res, name);
        dispatch({ type: 'SET_PLAYER_ID', playerId: res.playerId });
      }
      return res;
    },
    [emit]
  );

  const joinRoom = useCallback(
    async ({ name, roomCode }) => {
      const res = await emit('room:join', { name, roomCode });
      if (res?.ok) {
        rememberSeat(res, name);
        dispatch({ type: 'SET_PLAYER_ID', playerId: res.playerId });
      }
      return res;
    },
    [emit]
  );

  const rejoinRoom = useCallback(
    async (roomCode) => {
      // This tab's own seat first; otherwise one remembered from a closed tab,
      // which the server only hands back if no other tab is using it.
      const ownSeat = getStoredRoomCode() === roomCode;
      const saved = ownSeat ? null : getSavedSeat(roomCode);
      const playerId = ownSeat ? getStoredPlayerId() : saved?.playerId;
      const token = ownSeat ? sessionStorage.getItem(TOKEN_KEY) : saved?.token;
      if (!playerId || !token) {
        return { ok: false, noSeat: true, error: 'No seat in this room yet.' };
      }
      const res = await emit('room:rejoin', { roomCode, playerId, token, onlyIfAway: !ownSeat });
      if (res?.ok) {
        claimSeatInTab({ playerId, token, roomCode });
        dispatch({ type: 'SET_PLAYER_ID', playerId });
      } else if (res?.inUse) {
        // Seat is live in another tab: leave it alone, this tab can join fresh.
      } else if (res?.error !== 'Not connected to server — reconnecting…') {
        forgetSeat(roomCode);
      }
      return res;
    },
    [emit]
  );

  const startGame = useCallback(async () => {
    const res = await emit('game:start', null);
    if (!res?.ok) addToast(res?.error || 'Could not start game.', 'error');
    return res;
  }, [emit, addToast]);

  const sendAction = useCallback(
    async (type, payload) => {
      const res = await emit('game:action', { type, payload });
      if (res?.ok) dispatch({ type: 'MOVED' });
      else addToast(res?.error || 'Action failed.', 'error');
      return res;
    },
    [emit, addToast]
  );

  const nextRound = useCallback(async () => {
    const res = await emit('round:next', null);
    if (!res?.ok) addToast(res?.error || 'Could not advance round.', 'error');
    return res;
  }, [emit, addToast]);

  const updateRoomOptions = useCallback(
    async (patch) => {
      const res = await emit('room:options', patch);
      if (!res?.ok) addToast(res?.error || 'Could not update game options.', 'error');
      return res;
    },
    [emit, addToast]
  );

  const addBot = useCallback(
    async (difficulty) => {
      const res = await emit('room:addBot', { difficulty });
      if (!res?.ok) addToast(res?.error || 'Could not add bot.', 'error');
      return res;
    },
    [emit, addToast]
  );

  const removeBot = useCallback(
    async (botId) => {
      const res = await emit('room:removeBot', { botId });
      if (!res?.ok) addToast(res?.error || 'Could not remove bot.', 'error');
      return res;
    },
    [emit, addToast]
  );

  const kickPlayer = useCallback(
    async (playerId) => {
      const res = await emit('room:kick', { playerId });
      if (!res?.ok) addToast(res?.error || 'Could not remove that player.', 'error');
      return res;
    },
    [emit, addToast]
  );

  const leaveRoom = useCallback(async () => {
    await emit('room:leave', null);
    forgetSeat();
    dispatch({ type: 'LEAVE_ROOM' });
  }, [emit]);

  /**
   * A guided first game: a new room with one easy computer player, started
   * straight away, with the Coach's tips on. Resolves like createRoom.
   */
  const startTutorial = useCallback(
    async ({ name, gameId }) => {
      const res = await emit('room:create', { name: name || 'Player', gameId });
      if (!res?.ok) return res;
      rememberSeat(res, name);
      dispatch({ type: 'SET_PLAYER_ID', playerId: res.playerId });
      let started = await emit('room:addBot', { difficulty: tutorialDifficulty(gameId) });
      if (started?.ok) started = await emit('game:start', null);
      if (!started?.ok) {
        await leaveRoom();
        return started;
      }
      saveTutorial(res.roomCode);
      return res;
    },
    [emit, leaveRoom]
  );

  const removeToast = useCallback((id) => dispatch({ type: 'REMOVE_TOAST', id }), []);
  const dismissDisconnect = useCallback(() => dispatch({ type: 'DISMISS_DISCONNECT' }), []);
  const dismissHostChanged = useCallback(() => dispatch({ type: 'DISMISS_HOST_CHANGED' }), []);

  // Memoised so consumers only re-render when something they use changes.
  const value = useMemo(
    () => ({ state, connected, startTutorial, createRoom, joinRoom, rejoinRoom, startGame, sendAction, nextRound, updateRoomOptions, addBot, removeBot, kickPlayer, leaveRoom, addToast, removeToast, dismissDisconnect, dismissHostChanged }),
    [state, connected, startTutorial, createRoom, joinRoom, rejoinRoom, startGame, sendAction, nextRound, updateRoomOptions, addBot, removeBot, kickPlayer, leaveRoom, addToast, removeToast, dismissDisconnect, dismissHostChanged]
  );

  return (
    <GameContext.Provider value={value}>
      {children}
    </GameContext.Provider>
  );
}

export function useGame() {
  const ctx = useContext(GameContext);
  if (!ctx) throw new Error('useGame must be used within GameProvider');
  return ctx;
}
