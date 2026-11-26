import React, { useState, useEffect } from 'react';
import { useSocket } from '../context/SocketContext.jsx';

function getOrCreatePlayerId() {
  let id = localStorage.getItem('rmcs_playerId');
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem('rmcs_playerId', id);
  }
  return id;
}

export default function Home({ game }) {
  const { emit, connected } = useSocket();
  const [tab, setTab] = useState('create');
  const [name, setName] = useState('');
  const [roomCode, setRoomCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [localError, setLocalError] = useState('');

  // Try to auto-rejoin on first connect if stored room info exists
  useEffect(() => {
    if (!connected) return;
    const storedCode = localStorage.getItem('rmcs_roomCode');
    const storedPlayerId = localStorage.getItem('rmcs_playerId');
    if (!storedCode || !storedPlayerId) return;

    emit('room:rejoin', { roomCode: storedCode, playerId: storedPlayerId }).then((res) => {
      if (res?.ok) {
        game.setIdentity(storedPlayerId, storedCode);
      } else {
        localStorage.removeItem('rmcs_roomCode');
      }
    });
    // Only run once when connected
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [connected]);

  async function handleCreate(e) {
    e.preventDefault();
    if (!name.trim()) return setLocalError('Please enter your name.');
    setLoading(true);
    setLocalError('');
    const playerId = getOrCreatePlayerId();
    const res = await emit('room:create', { name: name.trim(), playerId });
    setLoading(false);
    if (res?.ok) {
      localStorage.setItem('rmcs_playerId', res.playerId);
      localStorage.setItem('rmcs_roomCode', res.roomCode);
      game.setIdentity(res.playerId, res.roomCode);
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
    const playerId = getOrCreatePlayerId();
    const res = await emit('room:join', {
      name: name.trim(),
      roomCode: roomCode.trim().toUpperCase(),
      playerId,
    });
    setLoading(false);
    if (res?.ok) {
      localStorage.setItem('rmcs_playerId', res.playerId);
      localStorage.setItem('rmcs_roomCode', res.roomCode);
      game.setIdentity(res.playerId, res.roomCode);
    } else {
      setLocalError(res?.error || 'Failed to join room.');
    }
  }

  return (
    <div className="min-h-screen flex flex-col items-center justify-center px-4 py-12">
      {/* Header */}
      <div className="text-center mb-10 animate-fade-in">
        <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl font-black text-maroon-700 mb-2 tracking-wide">
          Raja · Mantri
        </h1>
        <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl font-black text-maroon-700 tracking-wide">
          Chor · Sipahi
        </h1>
        <p className="mt-4 font-body italic text-parchment-500 text-lg">
          The classic Indian chit game — now multiplayer online
        </p>
        <div className="mt-3 flex justify-center gap-3 text-3xl" aria-hidden="true">
          👑 🏛️ 🗡️ 🚔
        </div>
      </div>

      {/* Card */}
      <div className="card-parchment w-full max-w-md animate-bounce-in">
        {/* Connection indicator */}
        <div className="flex items-center gap-2 mb-6">
          <span
            className={`w-2.5 h-2.5 rounded-full ${connected ? 'bg-green-500' : 'bg-red-500'}`}
            aria-hidden="true"
          />
          <span className="text-sm text-parchment-500 font-body">
            {connected ? 'Connected to server' : 'Connecting to server…'}
          </span>
        </div>

        {/* Tabs */}
        <div className="flex gap-2 mb-6" role="tablist" aria-label="Room options">
          <button
            role="tab"
            aria-selected={tab === 'create'}
            className={`flex-1 py-2 px-4 rounded-lg font-display font-semibold text-sm transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-500
              ${tab === 'create'
                ? 'bg-maroon-700 text-parchment-100 shadow-md'
                : 'bg-parchment-200 text-maroon-700 hover:bg-parchment-300'}`}
            onClick={() => { setTab('create'); setLocalError(''); }}
          >
            Create Room
          </button>
          <button
            role="tab"
            aria-selected={tab === 'join'}
            className={`flex-1 py-2 px-4 rounded-lg font-display font-semibold text-sm transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-500
              ${tab === 'join'
                ? 'bg-maroon-700 text-parchment-100 shadow-md'
                : 'bg-parchment-200 text-maroon-700 hover:bg-parchment-300'}`}
            onClick={() => { setTab('join'); setLocalError(''); }}
          >
            Join Room
          </button>
        </div>

        {/* Form */}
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

      <p className="mt-8 text-parchment-500 text-sm text-center font-body">
        4 players required · Roles shuffled fairly each round
      </p>
    </div>
  );
}
