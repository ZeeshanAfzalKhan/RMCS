import React, { useEffect, useRef, useState } from 'react';
import { useGame } from '../context/GameContext.jsx';
import BotBadge from './BotBadge.jsx';

/** Announce bots joining/leaving for screen readers. */
function useBotAnnouncement(players) {
  const [message, setMessage] = useState('');
  const prev = useRef(null);
  useEffect(() => {
    const bots = new Map((players ?? []).filter((p) => p.isBot).map((p) => [p.id, p.name]));
    if (prev.current) {
      for (const [id, name] of bots) {
        if (!prev.current.has(id)) setMessage(`${name} joined the room.`);
      }
      for (const [id, name] of prev.current) {
        if (!bots.has(id)) setMessage(`${name} left the room.`);
      }
    }
    prev.current = bots;
  }, [players]);
  return message;
}

export default function Lobby({ onLeave }) {
  const { state, startGame, updateRoomOptions, addBot, removeBot } = useGame();
  const { room, playerId } = state;
  const [copied, setCopied] = useState(false);
  const [loading, setLoading] = useState(false);
  const [botDifficulty, setBotDifficulty] = useState(null);
  const [botBusy, setBotBusy] = useState(false);
  const botAnnouncement = useBotAnnouncement(room?.players);

  if (!room) return null;

  const { gameMeta, players, code } = room;
  const optionDefs = gameMeta?.options ?? [];
  const options = room.options ?? {};
  const minPlayers = gameMeta?.minPlayers ?? 2;
  const maxPlayers = gameMeta?.maxPlayers ?? 4;

  const myPlayer = players.find((p) => p.id === playerId);
  const isHost = myPlayer?.isHost ?? false;
  const playerCount = players.length;
  const canStart = playerCount >= minPlayers;
  const botConfig = gameMeta?.bots?.supported ? gameMeta.bots : null;
  const selectedDifficulty = botDifficulty ?? botConfig?.default;
  const isFull = playerCount >= maxPlayers;

  async function handleAddBot() {
    setBotBusy(true);
    await addBot(selectedDifficulty);
    setBotBusy(false);
  }

  async function handleStart() {
    setLoading(true);
    await startGame();
    setLoading(false);
  }

  function copyCode() {
    navigator.clipboard.writeText(code).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  }

  return (
    <div className="min-h-screen flex flex-col items-center justify-center px-4 py-12">
      <div className="w-full max-w-lg animate-fade-in">
        {/* Header */}
        <div className="text-center mb-8">
          <div className="text-4xl mb-2" aria-hidden="true">
            {gameMeta?.icon || '🎲'}
          </div>
          <h2 className="font-display text-3xl font-bold text-maroon-700">
            {gameMeta?.name || 'Game Lobby'}
          </h2>
          <p className="font-body italic text-parchment-500 mt-1" aria-live="polite">
            {canStart
              ? 'All required players joined — ready to start!'
              : `Waiting for players (${playerCount}/${maxPlayers})…`}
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
                {code}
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
            Share this code or link with friends to let them join.
          </p>
        </div>

        {/* Players list */}
        <div className="card-parchment mb-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-display font-bold text-maroon-700">Players</h3>
            <span className="font-display font-bold text-lg text-parchment-500">
              {playerCount} / {maxPlayers}
            </span>
          </div>

          <ul className="space-y-3" aria-label="Player list">
            {players.map((p, i) => (
              <li key={p.id} className="flex items-center gap-3">
                <span className="text-xl w-7 text-center font-display text-maroon-700" aria-hidden="true">
                  {i + 1}.
                </span>
                <span className="font-body font-semibold text-maroon-800 flex-1 truncate">
                  {p.name}
                </span>
                {p.isBot && <BotBadge difficulty={p.difficulty} />}
                {p.isHost && (
                  <span className="bg-gold-400 text-maroon-900 text-xs font-display font-bold px-2 py-0.5 rounded-full">
                    HOST
                  </span>
                )}
                {p.id === playerId && (
                  <span className="text-xs text-parchment-500 font-body italic">(you)</span>
                )}
                {!p.connected && (
                  <span className="text-xs text-red-600 font-display font-semibold">offline</span>
                )}
                {p.isBot && isHost && (
                  <button
                    type="button"
                    onClick={() => removeBot(p.id)}
                    className="text-xs font-display font-bold text-maroon-700 border border-parchment-300 rounded-full w-6 h-6 flex items-center justify-center hover:bg-parchment-200"
                    aria-label={`Remove ${p.name}`}
                    title="Remove bot"
                  >
                    ✕
                  </button>
                )}
              </li>
            ))}

            {Array.from({ length: Math.max(0, maxPlayers - playerCount) }).map((_, i) => (
              <li key={`empty-${i}`} className="flex items-center gap-3 opacity-40">
                <span className="text-xl w-7 text-center" aria-hidden="true">👤</span>
                <span className="font-body italic text-parchment-400">Waiting for player…</span>
              </li>
            ))}
          </ul>

          <p className="sr-only" aria-live="polite" role="status">
            {botAnnouncement}
          </p>

          {botConfig && isHost && (
            <div className="mt-4 pt-4 border-t border-parchment-300 flex items-center gap-2 flex-wrap">
              <label htmlFor="bot-difficulty" className="font-display font-bold text-maroon-700 text-sm">
                Bot difficulty
              </label>
              <select
                id="bot-difficulty"
                value={selectedDifficulty}
                onChange={(e) => setBotDifficulty(e.target.value)}
                className="bg-parchment-50 border-2 border-parchment-300 rounded-lg px-2 py-1 font-display text-sm text-maroon-800"
              >
                {botConfig.difficulties.map((d) => (
                  <option key={d} value={d}>
                    {d[0].toUpperCase() + d.slice(1)}
                  </option>
                ))}
              </select>
              <button
                type="button"
                className="btn-secondary text-sm ml-auto"
                onClick={handleAddBot}
                disabled={isFull || botBusy}
                aria-label={`Add a ${selectedDifficulty} computer player`}
                title={isFull ? 'Room is full' : 'Add a computer player'}
              >
                🤖 Add Bot
              </button>
            </div>
          )}
        </div>

        {/* Game options */}
        {optionDefs.length > 0 && (
          <div className="card-parchment mb-6">
            <div className="space-y-4">
              {optionDefs.map((opt) => {
                if (opt.type !== 'select') return null;
                const currentVal = options[opt.id] ?? opt.default;
                const formatChoice = (c) =>
                  opt.id === 'gridSize' ? `${c}×${c}` : String(c);

                return (
                  <div key={opt.id}>
                    <div className="flex items-center justify-between mb-2">
                      <span className="font-display font-bold text-maroon-700 text-sm">
                        {opt.label}
                      </span>
                      {!isHost && (
                        <span className="text-xs font-body italic text-parchment-500">
                          Host selects
                        </span>
                      )}
                    </div>
                    <div
                      role="radiogroup"
                      aria-label={opt.label}
                      className="grid grid-cols-4 gap-2"
                    >
                      {opt.choices.map((choice) => {
                        const selected = currentVal === choice;
                        return (
                          <button
                            key={choice}
                            type="button"
                            role="radio"
                            aria-checked={selected}
                            disabled={!isHost}
                            onClick={() => updateRoomOptions({ [opt.id]: choice })}
                            className={`py-2 px-3 rounded-lg font-display font-bold text-sm border-2 transition-all ${
                              selected
                                ? 'bg-maroon-700 text-parchment-100 border-gold-500 shadow-sm'
                                : isHost
                                ? 'bg-parchment-50 text-maroon-800 border-parchment-300 hover:bg-parchment-200 hover:border-gold-500 cursor-pointer'
                                : 'bg-parchment-50 text-parchment-500 border-parchment-200 opacity-75 cursor-default'
                            }`}
                          >
                            {formatChoice(choice)}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Actions */}
        <div className="flex flex-col sm:flex-row gap-3">
          {isHost ? (
            <button
              className="btn-primary flex-1"
              onClick={handleStart}
              disabled={!canStart || loading}
              title={!canStart ? `Need ${minPlayers} players to start` : 'Start the game'}
              aria-disabled={!canStart}
            >
              {loading
                ? 'Starting…'
                : !canStart
                ? `Waiting for players (${playerCount}/${minPlayers})…`
                : '▶ Start Game'}
            </button>
          ) : (
            <div
              className="flex-1 text-center py-3 font-body italic text-parchment-500 animate-pulse-soft"
              aria-live="polite"
            >
              Waiting for host to start the game…
            </div>
          )}

          <button
            className="btn-secondary"
            onClick={onLeave}
            aria-label="Leave the lobby"
          >
            Leave
          </button>
        </div>
      </div>
    </div>
  );
}
