import React, { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { getClientGame } from '../games/registry.js';
import { tutorialFor } from '../games/tutorials.js';
import { useGame, getRememberedName } from '../context/GameContext.jsx';
import GameArt from '../components/GameArt.jsx';
import ThemeToggle from '../components/ThemeToggle.jsx';
import SoundButton from '../components/SoundButton.jsx';
import usePageTitle from '../components/usePageTitle.js';
import RulesButton from '../components/RulesSheet.jsx';
import { ConnectionDot } from './HubPage.jsx';

export default function GameLandingPage() {
  const { gameId } = useParams();
  const navigate = useNavigate();
  const { connected, createRoom, joinRoom, startTutorial, addToast } = useGame();

  const game = getClientGame(gameId);
  usePageTitle(game ? `${game.name} — create or join a room` : null);

  const [tab, setTab] = useState('create');
  const [name, setName] = useState(getRememberedName);
  const [roomCode, setRoomCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [localError, setLocalError] = useState('');
  // Which field the error belongs to, so it can be marked and focused.
  const [errorField, setErrorField] = useState(null); // 'name' | 'code' | null
  const nameRef = useRef(null);
  const codeRef = useRef(null);

  function fail(message, field = null) {
    setLocalError(message);
    setErrorField(field);
    if (field === 'name') nameRef.current?.focus();
    if (field === 'code') codeRef.current?.focus();
  }

  useEffect(() => {
    if (!game) {
      addToast(`Game "${gameId}" was not found.`, 'error');
      navigate('/', { replace: true });
    }
  }, [game, gameId, addToast, navigate]);

  if (!game) return null;

  async function handleCreate(e) {
    e.preventDefault();
    if (!name.trim()) return fail('Enter your name to create a room.', 'name');
    setLoading(true);
    setLocalError('');
    setErrorField(null);
    const res = await createRoom({ name: name.trim(), gameId: game.id });
    setLoading(false);
    if (res?.ok) {
      navigate(`/room/${res.roomCode}`);
    } else {
      fail(res?.error || 'Could not create the room. Try again.', /name/i.test(res?.error ?? '') ? 'name' : null);
    }
  }

  // Raja Mantri has no computer players, so its lesson is a practice round
  // that runs in the browser; the rest are a real game against an easy bot.
  const practicePath = game.id === 'rmcs' ? '/learn/rmcs' : null;

  async function handleLearn() {
    if (practicePath) return navigate(practicePath);
    setLoading(true);
    setLocalError('');
    setErrorField(null);
    const res = await startTutorial({ name: name.trim(), gameId: game.id });
    setLoading(false);
    if (res?.ok) navigate(`/room/${res.roomCode}`);
    else fail(res?.error || 'Could not start the tutorial. Try again.', /name/i.test(res?.error ?? '') ? 'name' : null);
  }

  async function handleJoin(e) {
    e.preventDefault();
    if (!name.trim()) return fail('Enter your name to join.', 'name');
    if (!roomCode.trim()) return fail('Enter the 4-letter room code from the host.', 'code');
    setLoading(true);
    setLocalError('');
    setErrorField(null);
    const res = await joinRoom({
      name: name.trim(),
      roomCode: roomCode.trim().toUpperCase(),
    });
    setLoading(false);
    if (res?.ok) {
      if (res.gameId && res.gameId !== game.id) {
        const actualGame = getClientGame(res.gameId);
        addToast(`Room ${res.roomCode} is a ${actualGame?.name || res.gameId} table. Taking you there.`, 'info');
      }
      navigate(`/room/${res.roomCode}`);
    } else {
      const err = res?.error || 'Could not join the room. Check the code and try again.';
      fail(err, /name/i.test(err) ? 'name' : /room|code/i.test(err) ? 'code' : null);
    }
  }

  function switchTab(next) {
    setTab(next);
    setLocalError('');
    setErrorField(null);
  }

  const tabClass = (active) =>
    `flex-1 min-h-[40px] rounded-[0.5rem] text-sm font-bold transition ${
      active ? 'bg-surface text-ink shadow-lift' : 'text-muted hover:text-ink'
    }`;

  return (
    <div className="min-h-[100dvh] flex flex-col pt-safe pb-safe px-safe">
      <div className="w-full max-w-4xl mx-auto flex items-center justify-between gap-3 py-1">
        <Link to="/" className="btn-quiet -ml-3">
          <span aria-hidden="true">‹</span> All games
        </Link>
        <div className="flex items-center gap-2">
          <ConnectionDot connected={connected} />
          <SoundButton />
          <ThemeToggle />
        </div>
      </div>

      <main className="flex-1 w-full max-w-4xl mx-auto grid md:grid-cols-2 items-center gap-5 md:gap-12 py-4 short:py-1">
        <header className="flex md:flex-col short:flex-row items-center md:items-start short:items-center gap-4 animate-fade-in">
          <div className="flex-shrink-0 w-20 h-20 md:w-56 md:h-56 short:w-20 short:h-20 rounded-panel glass flex items-center justify-center">
            <GameArt game={game} className="w-full h-full md:w-4/5 md:h-4/5" />
          </div>
          <div className="min-w-0">
            <h1 className="font-display font-black text-lacquer leading-tight text-[clamp(1.5rem,5vw,2.75rem)]">
              {game.name}
            </h1>
            <p className="mt-1 md:mt-3 text-muted text-sm md:text-lg leading-snug">{game.tagline}</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <span className="chip bg-brass/15 text-ink border border-brass/40">{game.playerCountLabel}</span>
              {game.hasBots && (
                <span className="chip bg-peacock/15 text-peacock border border-peacock/30">Play the computer</span>
              )}
            </div>
            <div className="mt-3 md:mt-5 short:mt-2 flex flex-wrap gap-2">
              {tutorialFor(game.id) && (
                <button
                  type="button"
                  className="btn-secondary min-h-[40px] px-4"
                  onClick={handleLearn}
                  disabled={loading || (!practicePath && !connected)}
                >
                  Learn to play
                </button>
              )}
              <RulesButton gameId={game.id} variant="full" className="min-h-[40px] px-4" />
            </div>
          </div>
        </header>

        <section className="panel p-4 sm:p-6 short:py-3 w-full max-w-md md:max-w-none mx-auto animate-pop-in">
          <div className="flex gap-1 p-1 mb-5 short:mb-3 rounded-tile bg-surface-2" role="tablist" aria-label="Create or join a room">
            <button role="tab" aria-selected={tab === 'create'} className={tabClass(tab === 'create')} onClick={() => switchTab('create')}>
              Create room
            </button>
            <button role="tab" aria-selected={tab === 'join'} className={tabClass(tab === 'join')} onClick={() => switchTab('join')}>
              Join room
            </button>
          </div>

          <form onSubmit={tab === 'create' ? handleCreate : handleJoin} noValidate className="flex flex-col gap-4 short:gap-2.5">
            <div>
              <label htmlFor="player-name" className="label">
                Your name
              </label>
              <input
                id="player-name"
                ref={nameRef}
                aria-invalid={errorField === 'name' || undefined}
                aria-describedby={errorField === 'name' ? 'landing-error' : undefined}
                type="text"
                className="input-field"
                placeholder="Up to 16 characters"
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={16}
                autoComplete="nickname"
                aria-required="true"
              />
            </div>

            {tab === 'join' && (
              <div>
                <label htmlFor="room-code" className="label">
                  Room code
                </label>
                <input
                  id="room-code"
                  ref={codeRef}
                  aria-invalid={errorField === 'code' || undefined}
                  aria-describedby={errorField === 'code' ? 'landing-error' : undefined}
                  type="text"
                  inputMode="text"
                  autoCapitalize="characters"
                  className="input-field uppercase tracking-[0.4em] text-center text-2xl font-display font-bold"
                  placeholder="ABCD"
                  value={roomCode}
                  onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
                  maxLength={4}
                  autoComplete="off"
                  aria-required="true"
                />
              </div>
            )}

            {localError && (
              <p id="landing-error" className="text-danger text-sm bg-danger/10 border border-danger/30 rounded-tile px-3 py-2" role="alert">
                {localError}
              </p>
            )}

            <button type="submit" className="btn-primary w-full" disabled={loading || !connected} aria-busy={loading}>
              {loading ? 'One moment…' : tab === 'create' ? 'Create room' : 'Join room'}
            </button>
            {!connected && <p className="text-xs text-muted text-center -mt-2">Waiting for the game server…</p>}
          </form>
        </section>
      </main>
    </div>
  );
}
