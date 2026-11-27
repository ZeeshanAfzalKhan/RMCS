import React from 'react';
import { useNavigate } from 'react-router-dom';
import { listClientGames } from '../games/registry.js';
import { useGame } from '../context/GameContext.jsx';

export default function HubPage() {
  const navigate = useNavigate();
  const { connected } = useGame();
  const games = listClientGames();

  return (
    <main className="min-h-screen flex flex-col items-center justify-center px-4 py-12">
      <div className="w-full max-w-4xl">
        {/* Header */}
        <header className="text-center mb-10 animate-fade-in">
          <p className="font-display text-xs uppercase tracking-[0.25em] text-gold-600 font-bold mb-2">
            Multiplayer Tabletop
          </p>
          <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl font-black text-maroon-700 tracking-wide">
            Game Parlour
          </h1>
          <p className="mt-3 font-body italic text-parchment-500 text-lg">
            Choose a parlour game to host or join a room with friends
          </p>

          <div className="mt-4 inline-flex items-center gap-2 px-3 py-1 rounded-full bg-parchment-100 border border-parchment-300 shadow-sm">
            <span
              className={`w-2.5 h-2.5 rounded-full ${connected ? 'bg-green-500' : 'bg-red-500'}`}
              aria-hidden="true"
            />
            <span className="text-xs text-maroon-700 font-body">
              {connected ? 'Connected to server' : 'Connecting to server…'}
            </span>
          </div>
        </header>

        {/* Game Cards Grid: 1 col at 360px, 2-3 cols on desktop */}
        <section
          aria-label="Available games"
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6"
        >
          {games.map((game) => {
            const isSoon = Boolean(game.comingSoon);
            return (
              <button
                key={game.id}
                type="button"
                disabled={isSoon}
                onClick={() => !isSoon && navigate(`/game/${game.id}`)}
                aria-label={
                  isSoon
                    ? `${game.name} — Coming soon`
                    : `Play ${game.name}, ${game.playerCountLabel}`
                }
                className={`card-parchment text-left flex flex-col justify-between transition-all duration-200 group ${
                  isSoon
                    ? 'opacity-70 cursor-not-allowed'
                    : 'hover:-translate-y-1 hover:shadow-xl hover:border-gold-500 focus-visible:-translate-y-1 cursor-pointer'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-3 mb-4">
                    <span
                      className="text-5xl transition-transform duration-200 group-hover:scale-110"
                      aria-hidden="true"
                    >
                      {game.icon}
                    </span>
                    <span
                      className={`text-xs font-display font-bold px-2.5 py-1 rounded-full border ${
                        isSoon
                          ? 'bg-parchment-200 text-parchment-500 border-parchment-300'
                          : 'bg-gold-400 bg-opacity-25 text-maroon-800 border-gold-500'
                      }`}
                    >
                      {isSoon ? 'Coming Soon' : game.playerCountLabel}
                    </span>
                  </div>

                  <h2 className="font-display text-xl font-bold text-maroon-700 mb-2">
                    {game.name}
                  </h2>
                  <p className="font-body text-sm text-parchment-500 leading-relaxed">
                    {game.tagline}
                  </p>
                </div>

                <div className="mt-6 pt-4 border-t border-parchment-300 border-dashed flex items-center justify-between">
                  <span className="font-display text-xs font-bold uppercase tracking-wider text-maroon-700">
                    {isSoon ? 'In Development' : 'Enter Parlour'}
                  </span>
                  {!isSoon && (
                    <span
                      className="font-display text-maroon-700 transition-transform duration-200 group-hover:translate-x-1"
                      aria-hidden="true"
                    >
                      →
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </section>
      </div>
    </main>
  );
}
