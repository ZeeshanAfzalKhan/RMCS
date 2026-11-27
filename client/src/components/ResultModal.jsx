import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useGame } from '../context/GameContext.jsx';

export default function ResultModal({
  isOpen,
  ariaLabel = 'Round result',
  isHost,
  rematchLabel = 'Next Round',
  onNextRound,
  onLeave,
  children,
}) {
  const { nextRound, leaveRoom } = useGame();
  const navigate = useNavigate();

  if (!isOpen) return null;

  async function handleNext() {
    if (onNextRound) return onNextRound();
    await nextRound();
  }

  async function handleLeave() {
    if (onLeave) return onLeave();
    await leaveRoom();
    navigate('/');
  }

  return (
    <div
      className="fixed inset-0 bg-black bg-opacity-60 flex items-center justify-center z-50 px-4 py-8 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label={ariaLabel}
    >
      <div className="w-full max-w-md animate-bounce-in">
        {children}

        <div className="flex flex-col gap-3 mt-4">
          {isHost ? (
            <button className="btn-primary w-full" onClick={handleNext}>
              ▶ {rematchLabel}
            </button>
          ) : (
            <div
              className="text-center py-3 font-body italic text-parchment-200 animate-pulse-soft"
              aria-live="polite"
            >
              Waiting for host to start {rematchLabel.toLowerCase()}…
            </div>
          )}
          <button className="btn-secondary w-full bg-parchment-100" onClick={handleLeave}>
            Leave Game
          </button>
        </div>
      </div>
    </div>
  );
}
