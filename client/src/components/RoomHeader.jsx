import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useGame } from '../context/GameContext.jsx';
import ThemeToggle from './ThemeToggle.jsx';

/** Compact top bar used on every in-game screen. */
export default function RoomHeader({ gameMeta, roomCode, onLeave }) {
  const { leaveRoom } = useGame();
  const navigate = useNavigate();

  async function handleLeave() {
    if (onLeave) return onLeave();
    await leaveRoom();
    navigate('/');
  }

  return (
    <header className="pt-safe px-safe pb-2 border-b border-line/70 bg-surface/70 backdrop-blur-sm">
      <div className="max-w-6xl mx-auto flex items-center gap-2 sm:gap-3">
        {gameMeta?.icon && (
          <span className="text-xl sm:text-2xl flex-shrink-0" aria-hidden="true">
            {gameMeta.icon}
          </span>
        )}
        <h1 className="font-display font-bold text-ink text-sm sm:text-base truncate min-w-0">
          {gameMeta?.name}
        </h1>
        <span
          className="ml-1 flex-shrink-0 font-display font-bold text-xs sm:text-sm tracking-[0.18em] text-lacquer bg-surface-2 border border-line rounded-md px-2 py-0.5"
          aria-label={`Room code ${roomCode}`}
        >
          {roomCode}
        </span>
        <div className="ml-auto flex items-center gap-1 flex-shrink-0">
          <ThemeToggle />
          <button className="btn-secondary min-h-[40px] px-3 text-sm" onClick={handleLeave}>
            Leave
          </button>
        </div>
      </div>
    </header>
  );
}
