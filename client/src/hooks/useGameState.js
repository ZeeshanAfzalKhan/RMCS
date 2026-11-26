import { useReducer, useCallback } from 'react';

const initialState = {
  playerId: null,
  roomCode: null,
  phase: 'HOME',
  players: [],
  hasViewedCount: 0,
  paused: false,
  rajaId: null,
  sipahiId: null,
  myRole: null,
  chitFlipped: false,
  roundResult: null,
  disconnectInfo: null,
  hostChangedInfo: null,
  errorInfo: null,
  toasts: [],
};

let toastSeq = 0;

function reducer(state, action) {
  switch (action.type) {
    case 'SET_IDENTITY':
      return { ...state, playerId: action.playerId, roomCode: action.roomCode };

    case 'ROOM_STATE': {
      const rs = action.payload;
      return {
        ...state,
        phase: rs.phase,
        players: rs.players,
        hasViewedCount: rs.hasViewedCount,
        paused: rs.paused,
        rajaId: rs.rajaId,
        sipahiId: rs.sipahiId,
        roomCode: rs.code,
        roundResult: rs.phase !== 'RESULT' ? null : state.roundResult,
      };
    }

    case 'CHIT_YOURS':
      return { ...state, myRole: action.role, chitFlipped: false };

    case 'ROUND_RESULT':
      return { ...state, roundResult: action.payload };

    case 'FLIP_CHIT':
      return { ...state, chitFlipped: !state.chitFlipped };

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

    case 'ERROR':
      return { ...state, errorInfo: action.payload };

    case 'CLEAR_ERROR':
      return { ...state, errorInfo: null };

    case 'ADD_TOAST': {
      const id = ++toastSeq;
      return {
        ...state,
        toasts: [...state.toasts, { id, message: action.message, type: action.toastType || 'info' }],
      };
    }

    case 'REMOVE_TOAST':
      return { ...state, toasts: state.toasts.filter((t) => t.id !== action.id) };

    case 'DISMISS_DISCONNECT':
      return { ...state, disconnectInfo: null };

    case 'DISMISS_HOST_CHANGED':
      return { ...state, hostChangedInfo: null };

    case 'GO_HOME':
      return { ...initialState };

    case 'NEW_ROUND':
      return {
        ...state,
        myRole: null,
        chitFlipped: false,
        roundResult: null,
        disconnectInfo: null,
      };

    default:
      return state;
  }
}

export function useGameState() {
  const [state, dispatch] = useReducer(reducer, initialState);

  const setIdentity = useCallback(
    (playerId, roomCode) => dispatch({ type: 'SET_IDENTITY', playerId, roomCode }),
    []
  );
  const applyRoomState = useCallback(
    (payload) => dispatch({ type: 'ROOM_STATE', payload }),
    []
  );
  const setMyRole = useCallback(
    (role) => dispatch({ type: 'CHIT_YOURS', role }),
    []
  );
  const setRoundResult = useCallback(
    (payload) => dispatch({ type: 'ROUND_RESULT', payload }),
    []
  );
  const flipChit = useCallback(() => dispatch({ type: 'FLIP_CHIT' }), []);
  const setDisconnect = useCallback(
    (payload) => dispatch({ type: 'PLAYER_DISCONNECTED', payload }),
    []
  );
  const setReconnected = useCallback(
    (payload) => dispatch({ type: 'PLAYER_RECONNECTED', payload }),
    []
  );
  const setHostChanged = useCallback(
    (payload) => dispatch({ type: 'HOST_CHANGED', payload }),
    []
  );
  const setError = useCallback(
    (payload) => dispatch({ type: 'ERROR', payload }),
    []
  );
  const clearError = useCallback(() => dispatch({ type: 'CLEAR_ERROR' }), []);
  const addToast = useCallback(
    (message, toastType = 'info') => dispatch({ type: 'ADD_TOAST', message, toastType }),
    []
  );
  const removeToast = useCallback(
    (id) => dispatch({ type: 'REMOVE_TOAST', id }),
    []
  );
  const dismissDisconnect = useCallback(
    () => dispatch({ type: 'DISMISS_DISCONNECT' }),
    []
  );
  const dismissHostChanged = useCallback(
    () => dispatch({ type: 'DISMISS_HOST_CHANGED' }),
    []
  );
  const goHome = useCallback(() => dispatch({ type: 'GO_HOME' }), []);
  const startNewRound = useCallback(() => dispatch({ type: 'NEW_ROUND' }), []);

  return {
    state,
    setIdentity,
    applyRoomState,
    setMyRole,
    setRoundResult,
    flipChit,
    setDisconnect,
    setReconnected,
    setHostChanged,
    setError,
    clearError,
    addToast,
    removeToast,
    dismissDisconnect,
    dismissHostChanged,
    goHome,
    startNewRound,
  };
}
