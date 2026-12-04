import React from 'react';
import RoomHeader from './RoomHeader.jsx';

const TONES = {
  turn: 'bg-lacquer text-on-lacquer',
  paused: 'bg-warn/15 text-warn border-b border-warn/40',
  win: 'bg-success/15 text-success',
  neutral: 'bg-surface-2 text-ink',
};

/**
 * Full-viewport game screen: top bar, one-line status strip, then the board
 * stage and a player rail. The rail sits above the board on tall screens and
 * beside it on wide ones; the page never scrolls.
 */
export default function GameFrame({ room, status, tone = 'neutral', round, rail, children, overlay, fill = false }) {
  return (
    <div className="game-shell">
      <RoomHeader gameMeta={room.gameMeta} roomCode={room.code} />

      <div className={`px-safe py-2 transition-colors ${TONES[tone] || TONES.neutral}`} role="status" aria-live="polite">
        <div className="max-w-6xl mx-auto flex items-center justify-between gap-3 min-h-[1.5rem]">
          <p className="font-bold text-sm sm:text-base leading-tight truncate">{status}</p>
          {round != null && (
            <span className="flex-shrink-0 text-xs sm:text-sm font-bold opacity-80">Round {round}</span>
          )}
        </div>
      </div>

      <main className={`game-body ${fill ? 'game-body--fill' : ''}`}>
        {rail && (
          <section className="game-rail" aria-label="Players">
            {rail}
          </section>
        )}
        <div className="stage">{children}</div>
      </main>

      {overlay}
    </div>
  );
}
