import React from 'react';

const PHASE_MESSAGES = {
  DEALING: '🃏 Dealing chits…',
  VIEWING: '👀 Tap your chit to secretly peek at your role',
  GUESSING: '🤔 Sipahi is making a decision…',
  RESULT: '🎉 Round complete!',
};

export default function StatusBar({ phase, hasViewedCount, totalPlayers, paused }) {
  if (paused) {
    return (
      <div className="bg-amber-100 border-b-2 border-amber-400 px-4 py-3 text-center" role="status">
        <p className="font-display font-bold text-amber-800 text-sm">
          ⏸ Round paused — waiting for player reconnection…
        </p>
      </div>
    );
  }

  return (
    <div className="bg-maroon-700 bg-opacity-90 px-4 py-3 text-center" role="status" aria-live="polite">
      <p className="font-display font-semibold text-parchment-100 text-sm tracking-wide">
        {PHASE_MESSAGES[phase] || phase}
      </p>
      {phase === 'VIEWING' && (
        <p className="font-body text-parchment-300 text-xs mt-0.5">
          {hasViewedCount} / {totalPlayers} players have viewed their chit
        </p>
      )}
    </div>
  );
}
