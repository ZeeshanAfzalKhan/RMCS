import React from 'react';
import { Link } from 'react-router-dom';
import { listClientGames } from '../games/registry.js';
import { useGame } from '../context/GameContext.jsx';
import GameArt from '../components/GameArt.jsx';
import ThemeToggle from '../components/ThemeToggle.jsx';

export function ConnectionDot({ connected }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-sm text-muted" role="status">
      <span
        className={`w-2 h-2 rounded-full ${connected ? 'bg-success' : 'bg-danger animate-pulse-soft'}`}
        aria-hidden="true"
      />
      {connected ? 'Online' : 'Connecting…'}
    </span>
  );
}

export default function HubPage() {
  const { connected } = useGame();
  const games = listClientGames();

  return (
    <div className="min-h-[100dvh] flex flex-col pt-safe pb-safe px-safe">
      <div className="w-full max-w-5xl mx-auto flex items-center justify-between gap-3 py-1">
        <ConnectionDot connected={connected} />
        <ThemeToggle />
      </div>

      <main className="flex-1 w-full max-w-5xl mx-auto flex flex-col justify-center gap-5 sm:gap-10 short:gap-3 py-3 sm:py-8 short:py-1">
        <header className="text-center animate-fade-in">
          <h1 className="font-display font-black text-lacquer tracking-wide leading-none text-[clamp(2.25rem,8vw,4.5rem)] short:text-[2rem]">
            Game Parlour
          </h1>
          <p className="mt-3 short:mt-1 text-muted text-base sm:text-lg short:text-sm max-w-[36ch] mx-auto">
            Pick a table, then invite friends with a room code or play the computer.
          </p>
        </header>

        <section aria-label="Games" className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 short:grid-cols-4 gap-3 sm:gap-5">
          {games.map((game) => (
            <Link
              key={game.id}
              to={`/game/${game.id}`}
              className="panel group flex md:flex-col items-center md:items-stretch gap-4 short:gap-2 p-3 sm:p-4 md:p-5 short:p-3 transition hover:border-brass"
            >
              <div className="flex-shrink-0 w-20 h-20 sm:w-24 sm:h-24 md:w-full md:h-auto md:aspect-[4/3] short:aspect-auto short:h-20 rounded-tile bg-surface-2/40 border border-line/40 flex items-center justify-center">
                <GameArt
                  game={game}
                  className="w-full h-full md:w-auto md:h-[78%] transition-transform duration-300 group-hover:scale-[1.04]"
                />
              </div>
              <div className="min-w-0 flex-1 flex flex-col gap-1.5">
                <h2 className="font-display font-bold text-lg sm:text-xl leading-tight">{game.name}</h2>
                <p className="text-sm text-muted leading-snug line-clamp-2 md:line-clamp-none short:hidden">{game.tagline}</p>
                <div className="flex flex-wrap gap-1.5 mt-1 md:mt-auto md:pt-2">
                  <span className="chip bg-brass/15 text-ink border border-brass/40">{game.playerCountLabel}</span>
                  {game.hasBots && (
                    <span className="chip bg-peacock/15 text-peacock border border-peacock/30">Play the computer</span>
                  )}
                </div>
              </div>
            </Link>
          ))}
        </section>
      </main>
    </div>
  );
}
