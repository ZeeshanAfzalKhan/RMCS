import React, { createContext, useContext, useEffect, useState, useCallback, useMemo } from 'react';
import { io } from 'socket.io-client';

const SERVER_URL = import.meta.env.VITE_SERVER_URL || 'http://localhost:3000';
const ACK_TIMEOUT_MS = 10_000;

const SocketContext = createContext(null);

export function SocketProvider({ children }) {
  const [socket, setSocket] = useState(null);
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    const s = io(SERVER_URL, {
      autoConnect: true,
      // Keep retrying forever (backoff capped at 5s) so clients come back after a
      // server restart of any length; rooms are restored from disk.
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
    });

    s.on('connect', () => setConnected(true));
    s.on('disconnect', () => setConnected(false));

    setSocket(s);

    return () => {
      s.disconnect();
    };
  }, []);

  const emit = useCallback(
    (event, data) => {
      return new Promise((resolve) => {
        // Don't let socket.io buffer requests while offline: they would be replayed
        // on reconnect *before* we re-claim our seat with room:rejoin.
        if (!socket?.connected) {
          return resolve({ ok: false, error: 'Not connected to server — reconnecting…' });
        }
        // A timeout makes socket.io invoke the ack with an error if the connection
        // drops; a plain ack is silently discarded, leaving callers awaiting forever.
        socket.timeout(ACK_TIMEOUT_MS).emit(event, data, (err, res) => {
          resolve(err ? { ok: false, error: 'Server did not respond. Please try again.' } : res);
        });
      });
    },
    [socket]
  );

  const on = useCallback(
    (event, handler) => {
      if (!socket) return () => {};
      socket.on(event, handler);
      return () => socket.off(event, handler);
    },
    [socket]
  );

  const off = useCallback(
    (event, handler) => {
      socket?.off(event, handler);
    },
    [socket]
  );

  const value = useMemo(() => ({ socket, connected, emit, on, off }), [socket, connected, emit, on, off]);

  return (
    <SocketContext.Provider value={value}>
      {children}
    </SocketContext.Provider>
  );
}

export function useSocket() {
  const ctx = useContext(SocketContext);
  if (!ctx) throw new Error('useSocket must be used within SocketProvider');
  return ctx;
}
