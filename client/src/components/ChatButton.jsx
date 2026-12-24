import React, { useEffect, useRef, useState } from 'react';
import { useChat } from '../context/ChatContext.jsx';

/** Speech-bubble button with the number of unread messages. */
export default function ChatButton({ onClick, className = '', label = true }) {
  const { unread } = useChat();
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex flex-shrink-0 items-center justify-center gap-1.5 min-w-[2.5rem] h-10 px-2 rounded-full font-bold text-sm transition ${className}`}
      aria-label={unread ? `Chat, ${unread} unread` : 'Chat'}
      title="Chat"
    >
      <span className="relative" aria-hidden="true">
        <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M5 4h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-7l-5 4v-4H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z" />
        </svg>
        {unread > 0 && (
          <span className="absolute -top-2 -right-2.5 min-w-[1.15rem] h-[1.15rem] px-1 rounded-full bg-ink text-surface text-[0.7rem] leading-[1.15rem] text-center tabular-nums">
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </span>
      {label && (
        <span className={unread ? 'ml-1.5' : ''} aria-hidden="true">
          Chat
        </span>
      )}
    </button>
  );
}

/** In a game with other people: opens the chat, and says who wrote. */
export function GameChatButton({ className = '' }) {
  const { messages, hasCompany, open, setOpen, playerId } = useChat();
  const last = messages.at(-1);
  const heard = useRef(last?.id ?? 0);
  const [news, setNews] = useState('');

  // The badge is silent, so tell screen readers. An open chat reads itself out.
  useEffect(() => {
    if (!last || last.id <= heard.current) return;
    heard.current = last.id;
    if (!open && last.playerId !== playerId) setNews(`${last.name}: ${last.text}`);
  }, [last, open, playerId]);

  if (!hasCompany) return null;
  return (
    <>
      <ChatButton onClick={() => setOpen(true)} className={className} />
      <span className="sr-only" role="status">
        {news}
      </span>
    </>
  );
}
