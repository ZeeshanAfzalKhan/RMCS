import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useGame } from '../context/GameContext.jsx';

export default function RoomHeader({ gameMeta, roomCode, onLeave }) {
  const { leaveRoom } = useGame();
  const navigate = useNavigate();

  async function handleLeave() {
    if (onLeave) return onLeave();
    await leaveRoom();
    navigate('/');
  }

  return (
    <header className="flex items-center justify-between w-full gap-3">
      <div className="flex items-center gap-2 min-w-0">
        {gameMeta?.icon && (
          <span className="text-2xl flex-shrink-0" aria-hidden="true">
            {gameMeta.icon}
          </span>
        )}
        <div className="min-w-0">
          {gameMeta?.name && (
            <p className="font-display font-bold text-maroon-800 text-sm truncate">
              {gameMeta.name}
            </p>
          )}
          <p className="font-display font-bold text-maroon-700 tracking-widest text-xs">
            #{roomCode}
          </p>
        </div>
      </div>

      <button
        className="btn-secondary text-xs py-1.5 px-3 flex-shrink-0"
        onClick={handleLeave}
        aria-label="Leave game"
      >
        Leave
      </button>
    </header>
  );
}
