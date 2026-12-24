import React, { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useState } from 'react';
import { useSocket } from './SocketContext.jsx';
import { useGame } from './GameContext.jsx';

/**
 * Chat between the players in a room. Kept apart from GameContext so a new
 * message doesn't re-render the board. The server signs every message and
 * sends the recent ones on joining, so nothing is stored in the browser.
 */
const ChatContext = createContext(null);

export const CHAT_MAX_LENGTH = 200; // same as the server (utils.js)
const KEEP = 200;
const NONE = [];

const empty = { roomCode: null, messages: NONE, readId: 0 };
const lastId = (messages) => messages.at(-1)?.id ?? 0;

function reducer(chat, action) {
  switch (action.type) {
    case 'HISTORY': {
      const { roomCode, messages } = action.payload;
      // Back in the same room after a dropped connection: what was unread, and
      // anything missed, stays unread. For a newcomer the past counts as read.
      const readId = chat.roomCode === roomCode ? chat.readId : lastId(messages);
      return { roomCode, messages, readId };
    }
    case 'MESSAGE':
      if (!chat.roomCode || action.payload.id <= lastId(chat.messages)) return chat;
      return { ...chat, messages: [...chat.messages, action.payload].slice(-KEEP) };
    case 'READ':
      return chat.readId === lastId(chat.messages) ? chat : { ...chat, readId: lastId(chat.messages) };
    default:
      return chat;
  }
}

export function ChatProvider({ children }) {
  const { emit, on } = useSocket();
  const { state } = useGame();
  const { room, playerId } = state;
  const [chat, dispatch] = useReducer(reducer, empty);
  const [open, setOpen] = useState(false); // the sheet, during a game
  const [draft, setDraft] = useState(''); // survives closing the sheet and leaving the lobby

  useEffect(() => {
    const unsubs = [
      on('chat:history', (payload) => dispatch({ type: 'HISTORY', payload })),
      on('chat:message', (payload) => dispatch({ type: 'MESSAGE', payload })),
    ];
    return () => unsubs.forEach((u) => u && u());
  }, [on]);

  const code = room?.code ?? null;
  const playing = !!room && room.phase !== 'LOBBY';
  // The lobby has its own panel, and another room starts clean.
  useEffect(() => {
    if (!playing) setOpen(false);
  }, [playing]);
  useEffect(() => setDraft(''), [code]);

  const messages = chat.roomCode === code ? chat.messages : NONE;
  const unread = messages.filter((m) => m.id > chat.readId && m.playerId !== playerId).length;
  // Bots don't chat, so a game against them alone has no Chat button.
  const hasCompany = messages.length > 0 || !!room?.players.some((p) => !p.isBot && p.id !== playerId);

  const sendMessage = useCallback((text) => emit('chat:send', { text }), [emit]);
  const markRead = useCallback(() => dispatch({ type: 'READ' }), []);

  const value = useMemo(
    () => ({ messages, unread, hasCompany, open: open && playing, setOpen, draft, setDraft, sendMessage, markRead, playerId }),
    [messages, unread, hasCompany, open, playing, draft, sendMessage, markRead, playerId]
  );

  return <ChatContext.Provider value={value}>{children}</ChatContext.Provider>;
}

export function useChat() {
  const ctx = useContext(ChatContext);
  if (!ctx) throw new Error('useChat must be used within ChatProvider');
  return ctx;
}
