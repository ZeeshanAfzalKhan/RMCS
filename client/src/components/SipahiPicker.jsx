import React from 'react';

export default function SipahiPicker({ hiddenPlayers, onGuess, loading }) {
  return (
    <div className="card-parchment text-center animate-bounce-in">
      <div className="text-5xl mb-3" aria-hidden="true">🚔</div>
      <h3 className="font-display font-bold text-maroon-700 text-xl mb-2">
        You are the Sipahi!
      </h3>
      <p className="font-body text-parchment-500 text-sm mb-6">
        One of the players below is the Chor. Choose wisely!
      </p>

      <div className="flex gap-4 justify-center flex-wrap" role="group" aria-label="Guess who is the Chor">
        {hiddenPlayers.map((player) => (
          <button
            key={player.id}
            className="btn-primary min-w-28 sipahi-thinking flex flex-col items-center gap-1 py-4"
            onClick={() => onGuess(player.id)}
            disabled={loading}
            aria-label={`Guess ${player.name} is the Chor`}
          >
            <span className="text-2xl" aria-hidden="true">❓</span>
            <span className="font-display font-bold">{player.name}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
