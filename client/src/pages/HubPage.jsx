import React, { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { listClientGames, getClientGame } from '../games/registry.js';
import { useGame, getRecentGames } from '../context/GameContext.jsx';
import GameArt from '../components/GameArt.jsx';
import ThemeToggle from '../components/ThemeToggle.jsx';
import SoundButton from '../components/SoundButton.jsx';
import usePageTitle from '../components/usePageTitle.js';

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

const CODE_RE = /^[A-HJ-NP-Z2-9]{4}$/;

/** "2–6 Players" → { min: 2, max: 6 }. */
function playerRange(label = '') {
  const m = label.match(/(\d+)(?:\s*[–-]\s*(\d+))?/);
  const min = m ? Number(m[1]) : 2;
  return { min, max: m?.[2] ? Number(m[2]) : min };
}

const FILTERS = [
  { id: 'all', label: 'All games', test: () => true },
  { id: 'two', label: '2 players', test: (g) => playerRange(g.playerCountLabel).min <= 2 },
  { id: 'group', label: '3+ players', test: (g) => playerRange(g.playerCountLabel).max >= 3 },
  { id: 'bots', label: 'Vs computer', test: (g) => g.hasBots },
];

/** Lower-case and strip accents, so "liars" finds "Liär's"-style names. */
const norm = (t) => (t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

/** "Have a code?" — goes straight to the room, which asks for a name. */
function JoinByCode() {
  const navigate = useNavigate();
  const [code, setCode] = useState('');
  const [error, setError] = useState('');

  function handleSubmit(e) {
    e.preventDefault();
    const c = code.trim().toUpperCase();
    if (!CODE_RE.test(c)) return setError('Room codes are 4 letters or numbers, like K7QF.');
    navigate(`/room/${c}`);
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="w-full max-w-sm mx-auto flex flex-col gap-1.5">
      <div className="flex gap-2">
        <label htmlFor="hub-code" className="sr-only">
          Room code
        </label>
        <input
          id="hub-code"
          type="text"
          autoCapitalize="characters"
          autoComplete="off"
          maxLength={4}
          placeholder="Have a room code?"
          value={code}
          onChange={(e) => {
            setCode(e.target.value.toUpperCase());
            setError('');
          }}
          className="input-field flex-1 text-center uppercase tracking-[0.2em] font-display font-bold placeholder:tracking-normal placeholder:font-body placeholder:font-normal"
          aria-invalid={!!error}
          aria-describedby={error ? 'hub-code-error' : undefined}
        />
        <button type="submit" className="btn-secondary px-5">
          Join
        </button>
      </div>
      {error && (
        <p id="hub-code-error" className="text-danger text-sm text-center" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}

export default function HubPage() {
  const { connected } = useGame();
  usePageTitle('Game Parlour — play classic games with friends');
  const games = listClientGames();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
  const recent = useMemo(() => getRecentGames().map(getClientGame).filter(Boolean), []);

  const shown = useMemo(() => {
    const q = norm(query.trim());
    const f = FILTERS.find((x) => x.id === filter) ?? FILTERS[0];
    return games.filter((g) => f.test(g) && (!q || norm(`${g.name} ${g.tagline}`).includes(q)));
  }, [games, query, filter]);

  const browsing = !query && filter === 'all';

  return (
    <div className="min-h-[100dvh] flex flex-col pt-safe pb-safe px-safe">
      <div className="w-full max-w-5xl mx-auto flex items-center justify-between gap-3 py-1">
        <ConnectionDot connected={connected} />
        <div className="flex items-center gap-1">
          <SoundButton />
          <ThemeToggle />
        </div>
      </div>

      <main className="flex-1 w-full max-w-5xl mx-auto flex flex-col gap-5 sm:gap-8 short:gap-3 py-3 sm:py-8 short:py-1">
        <header className="text-center animate-fade-in">
          <h1 className="font-display font-black text-lacquer tracking-wide leading-none text-[clamp(2.25rem,8vw,4.5rem)] short:text-[2rem]">
            Game Parlour
          </h1>
          <p className="mt-3 short:mt-1 text-muted text-base sm:text-lg short:text-sm max-w-[36ch] mx-auto">
            Pick a table, then invite friends with a room code or play the computer.
          </p>
          <div className="mt-4 short:mt-2">
            <JoinByCode />
          </div>
        </header>

        {browsing && recent.length > 0 && (
          <nav aria-label="Recently played" className="flex items-center gap-2 flex-wrap justify-center">
            <span className="text-sm text-muted">Jump back in:</span>
            {recent.map((g) => (
              <Link key={g.id} to={`/game/${g.id}`} className="btn-secondary min-h-[40px] px-4 text-sm">
                <span aria-hidden="true">{g.icon}</span> {g.name}
              </Link>
            ))}
          </nav>
        )}

        <div className="flex flex-col sm:flex-row gap-2 sm:items-center">
          <label htmlFor="hub-search" className="sr-only">
            Search games
          </label>
          <input
            id="hub-search"
            type="search"
            className="input-field sm:max-w-xs"
            placeholder="Search games…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            autoComplete="off"
          />
          <div className="flex gap-1.5 overflow-x-auto -mx-1 px-1 pb-1 sm:pb-0" role="group" aria-label="Filter games">
            {FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                aria-pressed={filter === f.id}
                onClick={() => setFilter(f.id)}
                className={`flex-shrink-0 min-h-[40px] px-4 rounded-full text-sm font-bold border transition ${
                  filter === f.id
                    ? 'bg-lacquer text-on-lacquer border-lacquer'
                    : 'bg-surface/50 border-line text-ink hover:border-brass'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        <p className="sr-only" role="status" aria-live="polite">
          {browsing ? '' : `${shown.length} ${shown.length === 1 ? 'game' : 'games'} shown`}
        </p>

        {shown.length === 0 ? (
          <div className="panel p-6 text-center flex flex-col items-center gap-3">
            <p className="font-display font-bold text-lg">No games match that.</p>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => {
                setQuery('');
                setFilter('all');
              }}
            >
              Show all games
            </button>
          </div>
        ) : (
          <section aria-label="Games" className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 short:grid-cols-4 gap-3 sm:gap-5">
            {shown.map((game) => (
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
        )}
      </main>
    </div>
  );
}
