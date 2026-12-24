import React, { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { CHAT_MAX_LENGTH, useChat } from '../context/ChatContext.jsx';

/** The messages and the box to write one: used in the lobby and in ChatSheet. */
export default function ChatPanel({ inputRef, className = '', listClassName = '' }) {
  const { messages, draft, setDraft, sendMessage, markRead, playerId } = useChat();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [seen, setSeen] = useState(false); // the list is on screen
  const listRef = useRef(null);
  const atEnd = useRef(true); // stay at the newest message, unless reading back
  const id = useId();

  // In the lobby the panel can be below the fold: unread until scrolled to.
  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => setSeen(entry.isIntersecting), { threshold: 0.5 });
    observer.observe(listRef.current);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    if (seen) markRead();
  }, [seen, messages, markRead]);

  useLayoutEffect(() => {
    const list = listRef.current;
    if (atEnd.current || messages.at(-1)?.playerId === playerId) list.scrollTop = list.scrollHeight;
  }, [messages, playerId]);

  // The keyboard or an error line makes the list shorter: keep the newest in view.
  useEffect(() => {
    const list = listRef.current;
    const observer = new ResizeObserver(() => {
      if (atEnd.current) list.scrollTop = list.scrollHeight;
    });
    observer.observe(list);
    return () => observer.disconnect();
  }, []);

  function handleScroll() {
    const { scrollHeight, scrollTop, clientHeight } = listRef.current;
    atEnd.current = scrollHeight - scrollTop - clientHeight < 40;
  }

  async function handleSubmit(e) {
    e.preventDefault();
    const text = draft.trim();
    if (!text || busy) return;
    setBusy(true);
    setError('');
    const res = await sendMessage(text);
    setBusy(false);
    // Keep the text if it didn't go, and anything typed in the meantime.
    if (res?.ok) setDraft((now) => (now === draft ? '' : now));
    else setError(res?.error || 'Message not sent. Try again.');
  }

  return (
    <div className={`flex flex-col gap-3 min-h-0 ${className}`}>
      <div
        ref={listRef}
        onScroll={handleScroll}
        role="log"
        aria-label="Messages"
        tabIndex={0}
        className={`overflow-y-auto overscroll-contain rounded-tile ${listClassName}`}
      >
        {messages.length === 0 ? (
          <p className="text-sm text-muted py-2">No messages yet. Everyone in this room can read what you write.</p>
        ) : (
          <ul className="flex flex-col gap-1.5">
            {messages.map((m, i) => {
              const mine = m.playerId === playerId;
              const newSender = messages[i - 1]?.playerId !== m.playerId;
              return (
                <li key={m.id} className={`flex flex-col ${mine ? 'items-end' : 'items-start'} ${newSender && i > 0 ? 'mt-1.5' : ''}`}>
                  <span className={newSender ? 'text-xs font-bold text-muted px-1 mb-0.5' : 'sr-only'}>{mine ? 'You' : m.name}</span>
                  <span
                    dir="auto"
                    className={`max-w-[85%] rounded-tile border px-3 py-1.5 text-[0.95rem] leading-snug [overflow-wrap:anywhere] ${
                      mine ? 'bg-lacquer/10 border-lacquer/30' : 'bg-surface/60 border-line/60'
                    }`}
                  >
                    {m.text}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <form onSubmit={handleSubmit} className="flex-shrink-0">
        <div className="flex items-center gap-2">
          <label htmlFor={`${id}-text`} className="sr-only">
            Message
          </label>
          <input
            id={`${id}-text`}
            ref={inputRef}
            type="text"
            className="input-field flex-1 min-w-0"
            placeholder="Write a message"
            value={draft}
            onChange={(e) => {
              setDraft(e.target.value);
              setError('');
            }}
            maxLength={CHAT_MAX_LENGTH}
            autoComplete="off"
            enterKeyHint="send"
            aria-invalid={!!error}
            aria-describedby={error ? `${id}-error` : undefined}
          />
          <button type="submit" className="btn-secondary flex-shrink-0" disabled={!draft.trim() || busy} aria-busy={busy}>
            Send
          </button>
        </div>
        {error && (
          <p id={`${id}-error`} role="alert" className="text-danger text-sm mt-1.5">
            {error}
          </p>
        )}
      </form>
    </div>
  );
}
