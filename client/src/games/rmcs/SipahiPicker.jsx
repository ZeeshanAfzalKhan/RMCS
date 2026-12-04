import React from 'react';

/** Compact accusation row for the Sipahi; sits under their chit. */
export default function SipahiPicker({ hiddenPlayers, onGuess, loading }) {
  return (
    <div className="w-full max-w-md text-center animate-pop-in">
      <p className="font-bold text-sm sm:text-base mb-2">Who is the Chor?</p>
      <div className="flex gap-2 justify-center flex-wrap" role="group" aria-label="Accuse a player of being the Chor">
        {hiddenPlayers.map((player) => (
          <button
            key={player.id}
            className="btn-primary sipahi-thinking flex-1 min-w-[7.5rem] max-w-[12rem]"
            onClick={() => onGuess(player.id)}
            disabled={loading}
            aria-label={`Accuse ${player.name}`}
          >
            <span className="truncate">{player.name}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
