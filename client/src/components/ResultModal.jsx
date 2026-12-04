import React, { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useGame } from '../context/GameContext.jsx';

/** Result outcome card shared by the game result dialogs. */
export function ResultHeadline({ tone = 'neutral', icon, children }) {
  const tones = {
    win: 'border-success/50 bg-success/10',
    loss: 'border-danger/40 bg-danger/10',
    warn: 'border-warn/50 bg-warn/10',
    neutral: 'border-brass/50 bg-brass/10',
  };
  return (
    <div className={`rounded-panel border p-4 sm:p-5 text-center ${tones[tone] || tones.neutral}`}>
      {icon && (
        <div className="text-4xl sm:text-5xl mb-2" aria-hidden="true">
          {icon}
        </div>
      )}
      <div className="font-display font-bold text-lg sm:text-xl text-ink">{children}</div>
    </div>
  );
}

/**
 * Result dialog. Content scrolls inside the sheet, so it fits short screens;
 * on phones it rises from the bottom, on larger screens it is centred.
 */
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
  const primaryRef = useRef(null);

  useEffect(() => {
    if (isOpen) primaryRef.current?.focus();
  }, [isOpen]);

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
      className="fixed inset-0 z-40 bg-black/55 backdrop-blur-[2px] flex items-end sm:items-center justify-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={ariaLabel}
    >
      <div className="w-full sm:max-w-md max-h-[92dvh] flex flex-col bg-bg border border-line rounded-t-panel sm:rounded-panel shadow-tray animate-pop-in">
        <div className="overflow-y-auto overscroll-contain p-4 sm:p-5 flex flex-col gap-3">{children}</div>

        <div className="border-t border-line/70 p-3 sm:p-4 pb-safe flex flex-col-reverse sm:flex-row gap-2">
          <button ref={isHost ? undefined : primaryRef} className="btn-secondary sm:flex-1" onClick={handleLeave}>
            Leave game
          </button>
          {isHost ? (
            <button ref={primaryRef} className="btn-primary sm:flex-[2]" onClick={handleNext}>
              {rematchLabel}
            </button>
          ) : (
            <p className="sm:flex-[2] text-center text-sm text-muted py-2.5 animate-pulse-soft" aria-live="polite">
              Waiting for the host to start the {rematchLabel.toLowerCase()}…
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
