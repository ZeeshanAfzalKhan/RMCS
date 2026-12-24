import React, { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useChat } from '../context/ChatContext.jsx';
import { useGame } from '../context/GameContext.jsx';
import useFocusTrap from './useFocusTrap.js';
import ChatPanel from './ChatPanel.jsx';

/** Room chat during a game, opened by GameChatButton. Mounted once, in App. */
export default function ChatSheet() {
  const { open, setOpen, playerId } = useChat();
  const { room } = useGame().state;
  if (!open || !room) return null;
  return <Sheet onClose={() => setOpen(false)} yourTurn={!room.paused && !!room.actors?.includes(playerId)} />;
}

/** The part of the screen the on-screen keyboard leaves free. */
function useVisibleArea() {
  const [area, setArea] = useState(null);
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return undefined;
    const update = () => setArea({ height: vv.height, top: vv.offsetTop });
    update();
    vv.addEventListener('resize', update);
    vv.addEventListener('scroll', update);
    return () => {
      vv.removeEventListener('resize', update);
      vv.removeEventListener('scroll', update);
    };
  }, []);
  return area;
}

/** From the bottom on phones, centred on larger screens. */
function Sheet({ onClose, yourTurn }) {
  const sheetRef = useRef(null);
  const inputRef = useRef(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const titleId = useId();
  const area = useVisibleArea();
  useFocusTrap(sheetRef);

  useEffect(() => {
    const opener = document.activeElement;
    // On touch screens, show the messages first: focusing the text box would
    // bring up the keyboard over them.
    const touch = window.matchMedia('(pointer: coarse)').matches;
    (touch ? sheetRef : inputRef).current?.focus();
    const onKey = (e) => {
      if (e.key === 'Escape') onCloseRef.current();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus();
    };
  }, []);

  return createPortal(
    <div className="fixed inset-0 z-50 glass-scrim" onClick={(e) => !sheetRef.current?.contains(e.target) && onClose()}>
      <div
        className="absolute inset-x-0 flex items-end sm:items-center justify-center sm:p-4"
        style={area ?? { top: 0, height: '100%' }}
      >
        <div
          ref={sheetRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          tabIndex={-1}
          className="w-full sm:max-w-md h-[32rem] max-h-[92%] flex flex-col glass-sheet rounded-t-panel sm:rounded-panel animate-pop-in outline-none"
        >
          <div className="flex items-center gap-3 pl-4 sm:pl-5 pr-3 pt-3 pb-2 border-b border-line/70">
            <h2 id={titleId} className="font-display font-bold text-xl leading-tight">
              Chat
            </h2>
            <p role="status" className="flex-1 text-sm font-bold text-lacquer">
              {yourTurn ? 'Your turn' : ''}
            </p>
            <button
              type="button"
              onClick={onClose}
              className="w-10 h-10 rounded-tile inline-flex items-center justify-center text-muted hover:text-ink hover:bg-surface-2 transition flex-shrink-0"
              aria-label="Close chat"
            >
              <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" aria-hidden="true">
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>
          </div>
          <ChatPanel inputRef={inputRef} className="flex-1 px-4 sm:px-5 pt-3 pb-safe" listClassName="flex-1 min-h-0" />
        </div>
      </div>
    </div>,
    document.body
  );
}
