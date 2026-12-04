import React, { createContext, useContext, useReducer, useEffect, useCallback, useRef } from 'react';
import { useSocket } from './SocketContext.jsx';

const PLAYER_ID_KEY = 'gp_playerId';
const ROOM_CODE_KEY = 'gp_roomCode';

export function getOrCreatePlayerId() {
  let id = sessionStorage.getItem(PLAYER_ID_KEY);
  if (!id) {
    id = crypto.randomUUID();
    sessionStorage.setItem(PLAYER_ID_KEY, id);
  }
  return id;
}

export function getStoredPlayerId() {
  return sessionStorage.getItem(PLAYER_ID_KEY);
}

const initialState = {
  playerId: getStoredPlayerId(),
  room: null, // { code, gameId, gameMeta, phase, paused, players }
  gameView: null,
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
        room: action.payload,
        gameView: action.payload?.phase === 'LOBBY' ? null : state.gameView,
      };

    case 'GAME_VIEW':
      return { ...state, gameView: action.payload };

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
        toasts: [
          ...state.toasts,
          { id, message: action.message, type: action.toastType || 'info' },
        ],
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

const GameContext = createContext(null);

export function GameProvider({ children }) {
  const { emit, on, connected } = useSocket();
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
      if (!code || !playerId) return;
      const res = await emit('room:rejoin', { roomCode: code, playerId });
      if (!res?.ok) {
        // RoomPage will retry once, then toast and send the user home.
        dispatch({ type: 'LEAVE_ROOM' });
      }
    });
  }, [on, emit]);

  const createRoom = useCallback(
    async ({ name, gameId }) => {
      const playerId = getOrCreatePlayerId();
      const res = await emit('room:create', { name, gameId, playerId });
      if (res?.ok) {
        sessionStorage.setItem(PLAYER_ID_KEY, res.playerId);
        sessionStorage.setItem(ROOM_CODE_KEY, res.roomCode);
        dispatch({ type: 'SET_PLAYER_ID', playerId: res.playerId });
      }
      return res;
    },
    [emit]
  );

  const joinRoom = useCallback(
    async ({ name, roomCode }) => {
      const playerId = getOrCreatePlayerId();
      const res = await emit('room:join', { name, roomCode, playerId });
      if (res?.ok) {
        sessionStorage.setItem(PLAYER_ID_KEY, res.playerId);
        sessionStorage.setItem(ROOM_CODE_KEY, res.roomCode);
        dispatch({ type: 'SET_PLAYER_ID', playerId: res.playerId });
      }
      return res;
    },
    [emit]
  );

  const rejoinRoom = useCallback(
    async (roomCode) => {
      const playerId = getStoredPlayerId();
      if (!playerId) return { ok: false, error: 'No stored player session.' };
      const res = await emit('room:rejoin', { roomCode, playerId });
      if (res?.ok) {
        sessionStorage.setItem(ROOM_CODE_KEY, res.roomCode);
        dispatch({ type: 'SET_PLAYER_ID', playerId });
      } else {
        sessionStorage.removeItem(ROOM_CODE_KEY);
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
      if (!res?.ok) addToast(res?.error || 'Action failed.', 'error');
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

  const leaveRoom = useCallback(async () => {
    await emit('room:leave', null);
    sessionStorage.removeItem(ROOM_CODE_KEY);
    dispatch({ type: 'LEAVE_ROOM' });
  }, [emit]);

  const removeToast = useCallback((id) => dispatch({ type: 'REMOVE_TOAST', id }), []);
  const dismissDisconnect = useCallback(() => dispatch({ type: 'DISMISS_DISCONNECT' }), []);
  const dismissHostChanged = useCallback(() => dispatch({ type: 'DISMISS_HOST_CHANGED' }), []);

  return (
    <GameContext.Provider
      value={{
        state,
        connected,
        createRoom,
        joinRoom,
        rejoinRoom,
        startGame,
        sendAction,
        nextRound,
        updateRoomOptions,
        addBot,
        removeBot,
        leaveRoom,
        addToast,
        removeToast,
        dismissDisconnect,
        dismissHostChanged,
      }}
    >
      {children}
    </GameContext.Provider>
  );
}

export function useGame() {
  const ctx = useContext(GameContext);
  if (!ctx) throw new Error('useGame must be used within GameProvider');
  return ctx;
}
