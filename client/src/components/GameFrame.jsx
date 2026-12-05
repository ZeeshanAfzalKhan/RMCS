import React, { useEffect, useRef, useState } from 'react';
import RoomHeader from './RoomHeader.jsx';
import usePageTitle from './usePageTitle.js';

// Frosted strip; on your turn it turns to lacquer gel.
const TONES = {
  turn: 'status-turn',
  paused: 'status-strip bg-warn/15 text-warn',
  win: 'status-strip bg-success/15 text-success',
  neutral: 'status-strip text-ink',
};

/**
 * Speaks `text` in a polite live region each time `eventKey` changes, so
 * screen-reader players hear what just happened ("Ruby dropped in column 4").
 * The region is mounted empty first and cleared between messages, so the
 * same sentence twice in a row is still read out. Nothing is announced for
 * the state that was already on screen when the board mounted.
 */
function useMoveAnnouncement(text, eventKey) {
  const [message, setMessage] = useState('');
  const mounted = useRef(false);
  useEffect(() => {
    if (!mounted.current) {
      mounted.current = true;
      return undefined;
    }
    if (!text || eventKey == null) return undefined;
    setMessage('');
    const t = setTimeout(() => setMessage(text), 60);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [eventKey]);
  return message;
}

/**
 * Full-viewport game screen: top bar, one-line status strip, then the board
 * stage and a player rail. The rail sits above the board on tall screens and
 * beside it on wide ones; the page never scrolls.
 *
 * Accessibility props:
 *   announce     – one sentence describing the latest move/event
 *   announceKey  – changes whenever a new move/event happens (e.g. a move
 *                  counter or `${player}-${index}`); triggers the announcement
 */
export default function GameFrame({
  room,
  status,
  tone = 'neutral',
  round,
  rail,
  children,
  overlay,
  fill = false,
  announce,
  announceKey,
}) {
  const moveMessage = useMoveAnnouncement(announce, announceKey);
  const name = room.gameMeta?.name ?? 'Game';
  // The tab title shows "Your turn" so players in another tab or app notice.
  usePageTitle(tone === 'turn' ? `● Your turn · ${name}` : `${name} · Room ${room.code}`);

  function skipToBoard(e) {
    e.preventDefault();
    document.getElementById('game-board')?.focus();
  }

  return (
    <div className="game-shell">
      <a href="#game-board" onClick={skipToBoard} className="skip-link">
        Skip to board
      </a>
      <RoomHeader gameMeta={room.gameMeta} roomCode={room.code} />

      <div className={`relative z-[9] px-safe py-2 transition-colors ${TONES[tone] || TONES.neutral}`} role="status" aria-live="polite">
        <div className="max-w-6xl mx-auto flex items-center justify-between gap-3 min-h-[1.5rem]">
          <p className="font-bold text-sm sm:text-base leading-tight truncate">{status}</p>
          {round != null && (
            <span className="flex-shrink-0 text-xs sm:text-sm font-bold opacity-80">Round {round}</span>
          )}
        </div>
      </div>

      {/* Move-by-move narration for screen readers; always mounted. */}
      <p className="sr-only" role="log" aria-live="polite" aria-atomic="true">
        {moveMessage}
      </p>

      <main className={`game-body ${fill ? 'game-body--fill' : ''}`}>
        {rail && (
          <section className="game-rail" aria-label="Players">
            {rail}
          </section>
        )}
        <div className="stage outline-none" id="game-board" tabIndex={-1} aria-label={`${name} board`} role="region">
          {children}
        </div>
      </main>

      {overlay}
    </div>
  );
}
