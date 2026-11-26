import React from 'react';
import Scoreboard from './Scoreboard.jsx';

export default function RoundResult({ result, players, isHost, onNextRound, onLeave }) {
  if (!result) return null;
  const { outcome, roles, scores, deltas } = result;
  const isCorrect = outcome?.includes('caught');

  const enrichedPlayers = players.map((p) => ({
    ...p,
    score: scores?.[p.id] ?? p.score,
  }));

  return (
    <div
      className="fixed inset-0 bg-black bg-opacity-60 flex items-center justify-center z-50 px-4 py-8 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Round result"
    >
      <div className="w-full max-w-md animate-bounce-in">
        {/* Outcome */}
        <div
          className={`rounded-xl p-6 mb-4 text-center border-4 ${
            isCorrect
              ? 'bg-green-50 border-green-500'
              : 'bg-red-50 border-red-500'
          }`}
        >
          <div className="text-6xl mb-3" aria-hidden="true">
            {isCorrect ? '🎊' : '😈'}
          </div>
          <p className="font-display font-bold text-xl text-maroon-800">{outcome}</p>
        </div>

        {/* Scoreboard */}
        <div className="mb-4">
          <Scoreboard players={enrichedPlayers} deltas={deltas} roles={roles} />
        </div>

        {/* Actions */}
        <div className="flex flex-col gap-3">
          {isHost ? (
            <button className="btn-primary w-full" onClick={onNextRound}>
              ▶ Next Round
            </button>
          ) : (
            <div
              className="text-center py-3 font-body italic text-parchment-500 animate-pulse-soft"
              aria-live="polite"
            >
              Waiting for host to start next round…
            </div>
          )}
          <button className="btn-secondary w-full" onClick={onLeave}>
            Leave Game
          </button>
        </div>
      </div>
    </div>
  );
}
