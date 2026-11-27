import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { getClientGame } from '../games/registry.js';
import { useGame } from '../context/GameContext.jsx';

export default function GameLandingPage() {
  const { gameId } = useParams();
  const navigate = useNavigate();
  const { connected, createRoom, joinRoom, addToast } = useGame();

  const game = getClientGame(gameId);

  const [tab, setTab] = useState('create');
  const [name, setName] = useState('');
  const [roomCode, setRoomCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [localError, setLocalError] = useState('');

  useEffect(() => {
    if (!game) {
      addToast(`Game "${gameId}" was not found.`, 'error');
      navigate('/', { replace: true });
    } else if (game.comingSoon) {
      addToast(`${game.name} is coming soon!`, 'info');
      navigate('/', { replace: true });
    }
  }, [game, gameId, addToast, navigate]);

  if (!game || game.comingSoon) return null;

  async function handleCreate(e) {
    e.preventDefault();
    if (!name.trim()) return setLocalError('Please enter your name.');
    setLoading(true);
    setLocalError('');
    const res = await createRoom({ name: name.trim(), gameId: game.id });
    setLoading(false);
    if (res?.ok) {
      navigate(`/room/${res.roomCode}`);
    } else {
      setLocalError(res?.error || 'Failed to create room.');
    }
  }

  async function handleJoin(e) {
    e.preventDefault();
    if (!name.trim()) return setLocalError('Please enter your name.');
    if (!roomCode.trim()) return setLocalError('Please enter a room code.');
    setLoading(true);
    setLocalError('');
    const res = await joinRoom({
      name: name.trim(),
      roomCode: roomCode.trim().toUpperCase(),
    });
    setLoading(false);
    if (res?.ok) {
      if (res.gameId && res.gameId !== game.id) {
        const actualGame = getClientGame(res.gameId);
        addToast(
          `Room ${res.roomCode} is for ${actualGame?.name || res.gameId} — taking you there!`,
          'info'
        );
      }
      navigate(`/room/${res.roomCode}`);
    } else {
      setLocalError(res?.error || 'Failed to join room.');
    }
  }

  return (
    <main className="min-h-screen flex flex-col items-center justify-center px-4 py-12">
      <div className="w-full max-w-md">
        <div className="mb-6">
          <Link
            to="/"
            className="inline-flex items-center gap-1 font-display text-sm font-semibold text-maroon-700 hover:text-maroon-900"
          >
            ← Back to Game Parlour
          </Link>
        </div>

        {/* Header */}
        <div className="text-center mb-8 animate-fade-in">
          <div className="text-5xl mb-3" aria-hidden="true">
            {game.icon}
          </div>
          <h1 className="font-display text-3xl sm:text-4xl font-black text-maroon-700 tracking-wide">
            {game.name}
          </h1>
          <p className="mt-2 font-body italic text-parchment-500 text-base">
            {game.tagline}
          </p>
          <span className="mt-3 inline-block text-xs font-display font-bold px-3 py-1 rounded-full bg-gold-400 bg-opacity-25 text-maroon-800 border border-gold-500">
            {game.playerCountLabel}
          </span>
        </div>

        {/* Card */}
        <div className="card-parchment animate-bounce-in">
          <div className="flex items-center gap-2 mb-6">
            <span
              className={`w-2.5 h-2.5 rounded-full ${connected ? 'bg-green-500' : 'bg-red-500'}`}
              aria-hidden="true"
            />
            <span className="text-sm text-parchment-500 font-body">
              {connected ? 'Connected to server' : 'Connecting to server…'}
            </span>
          </div>

          <div className="flex gap-2 mb-6" role="tablist" aria-label="Room options">
            <button
              role="tab"
              aria-selected={tab === 'create'}
              className={`flex-1 py-2 px-4 rounded-lg font-display font-semibold text-sm transition-all duration-200 ${
                tab === 'create'
                  ? 'bg-maroon-700 text-parchment-100 shadow-md'
                  : 'bg-parchment-200 text-maroon-700 hover:bg-parchment-300'
              }`}
              onClick={() => {
                setTab('create');
                setLocalError('');
              }}
            >
              Create Room
            </button>
            <button
              role="tab"
              aria-selected={tab === 'join'}
              className={`flex-1 py-2 px-4 rounded-lg font-display font-semibold text-sm transition-all duration-200 ${
                tab === 'join'
                  ? 'bg-maroon-700 text-parchment-100 shadow-md'
                  : 'bg-parchment-200 text-maroon-700 hover:bg-parchment-300'
              }`}
              onClick={() => {
                setTab('join');
                setLocalError('');
              }}
            >
              Join Room
            </button>
          </div>

          <form onSubmit={tab === 'create' ? handleCreate : handleJoin} noValidate>
            <div className="space-y-4">
              <div>
                <label
                  htmlFor="player-name"
                  className="block text-sm font-display font-semibold text-maroon-700 mb-1"
                >
                  Your Name
                </label>
                <input
                  id="player-name"
                  type="text"
                  className="input-field"
                  placeholder="e.g. Arjun (1–16 chars)"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  maxLength={16}
                  autoComplete="off"
                  aria-required="true"
                />
              </div>

              {tab === 'join' && (
                <div>
                  <label
                    htmlFor="room-code"
                    className="block text-sm font-display font-semibold text-maroon-700 mb-1"
                  >
                    Room Code
                  </label>
                  <input
                    id="room-code"
                    type="text"
                    className="input-field uppercase tracking-widest text-center text-xl font-display"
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
                <p
                  className="text-red-700 text-sm font-body bg-red-50 border border-red-200 rounded-lg px-3 py-2"
                  role="alert"
                >
                  {localError}
                </p>
              )}

              <button
                type="submit"
                className="btn-primary w-full"
                disabled={loading || !connected}
                aria-busy={loading}
              >
                {loading
                  ? 'Please wait…'
                  : tab === 'create'
                  ? 'Create Room'
                  : 'Join Room'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </main>
  );
}
