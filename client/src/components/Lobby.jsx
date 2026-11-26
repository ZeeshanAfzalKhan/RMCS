import React, { useState } from 'react';
import { useSocket } from '../context/SocketContext.jsx';

export default function Lobby({ game }) {
  const { emit } = useSocket();
  const { state } = game;
  const [copied, setCopied] = useState(false);
  const [loading, setLoading] = useState(false);

  const myPlayer = state.players.find((p) => p.id === state.playerId);
  const isHost = myPlayer?.isHost ?? false;
  const playerCount = state.players.length;

  async function handleStart() {
    setLoading(true);
    const res = await emit('game:start', null);
    setLoading(false);
    if (!res?.ok) {
      game.addToast(res?.error || 'Could not start game.', 'error');
    }
  }

  async function handleLeave() {
    await emit('room:leave', null);
    localStorage.removeItem('rmcs_roomCode');
    game.goHome();
  }

  function copyCode() {
    navigator.clipboard.writeText(state.roomCode).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  }

  const SEAT_ICONS = ['👑', '🏛️', '🗡️', '🚔'];

  return (
    <div className="min-h-screen flex flex-col items-center justify-center px-4 py-12">
      <div className="w-full max-w-lg animate-fade-in">
        {/* Header */}
        <div className="text-center mb-8">
          <h2 className="font-display text-3xl font-bold text-maroon-700">Game Lobby</h2>
          <p className="font-body italic text-parchment-500 mt-1">
            Waiting for all 4 players to join…
          </p>
        </div>

        {/* Room code */}
        <div className="card-parchment mb-6">
          <div className="flex items-center justify-between gap-4 flex-wrap">
            <div>
              <p className="text-xs font-display font-semibold text-parchment-500 uppercase tracking-wider mb-1">
                Room Code
              </p>
              <p className="font-display text-5xl font-black text-maroon-700 tracking-widest">
                {state.roomCode}
              </p>
            </div>
            <button
              onClick={copyCode}
              className="btn-secondary text-sm"
              aria-label="Copy room code to clipboard"
            >
              {copied ? '✓ Copied!' : '📋 Copy Code'}
            </button>
          </div>
          <p className="mt-3 text-sm font-body text-parchment-500">
            Share this code with your friends to let them join.
          </p>
        </div>

        {/* Players list */}
        <div className="card-parchment mb-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-display font-bold text-maroon-700">Players</h3>
            <span className="font-display font-bold text-lg text-parchment-500">
              {playerCount} / 4
            </span>
          </div>

          <ul className="space-y-3" aria-label="Player list">
            {state.players.map((p, i) => (
              <li key={p.id} className="flex items-center gap-3">
                <span className="text-xl w-7 text-center" aria-hidden="true">
                  {SEAT_ICONS[i] || '👤'}
                </span>
                <span className="font-body font-semibold text-maroon-800 flex-1 truncate">
                  {p.name}
                </span>
                {p.isHost && (
                  <span className="bg-gold-400 text-maroon-900 text-xs font-display font-bold px-2 py-0.5 rounded-full">
                    HOST
                  </span>
                )}
                {p.id === state.playerId && (
                  <span className="text-xs text-parchment-500 font-body italic">(you)</span>
                )}
                {!p.connected && (
                  <span className="text-xs text-red-600 font-display font-semibold">offline</span>
                )}
              </li>
            ))}

            {/* Empty slots */}
            {Array.from({ length: Math.max(0, 4 - playerCount) }).map((_, i) => (
              <li key={`empty-${i}`} className="flex items-center gap-3 opacity-40">
                <span className="text-xl w-7 text-center" aria-hidden="true">👤</span>
                <span className="font-body italic text-parchment-400">Waiting for player…</span>
              </li>
            ))}
          </ul>
        </div>

        {/* Actions */}
        <div className="flex flex-col sm:flex-row gap-3">
          {isHost ? (
            <button
              className="btn-primary flex-1"
              onClick={handleStart}
              disabled={playerCount < 4 || loading}
              title={playerCount < 4 ? 'Need 4 players to start' : 'Start the game'}
              aria-disabled={playerCount < 4}
            >
              {loading
                ? 'Starting…'
                : playerCount < 4
                ? `Waiting for players (${playerCount}/4)…`
                : '▶ Start Game'}
            </button>
          ) : (
            <div className="flex-1 text-center py-3 font-body italic text-parchment-500 animate-pulse-soft">
              Waiting for host to start the game…
            </div>
          )}

          <button
            className="btn-secondary"
            onClick={handleLeave}
            aria-label="Leave the lobby"
          >
            Leave
          </button>
        </div>
      </div>
    </div>
  );
}
