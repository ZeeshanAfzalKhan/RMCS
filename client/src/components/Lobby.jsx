import React, { useEffect, useRef, useState } from 'react';
import { useGame } from '../context/GameContext.jsx';
import BotBadge from './BotBadge.jsx';
import ThemeToggle from './ThemeToggle.jsx';
import RulesButton from './RulesSheet.jsx';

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

const capitalize = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);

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
  const missing = Math.max(0, minPlayers - playerCount);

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
    navigator.clipboard?.writeText(code).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  }

  const readiness = canStart
    ? isHost
      ? 'Everyone needed is here.'
      : 'Waiting for the host to start.'
    : `Waiting for ${missing} more player${missing === 1 ? '' : 's'}${botConfig && isHost ? ', or add a bot' : ''}.`;

  return (
    <div className="min-h-[100dvh] flex flex-col">
      <header className="relative z-10 pt-safe px-safe pb-2 border-b glass-bar">
        <div className="max-w-5xl mx-auto flex items-center gap-2">
          <span className="text-2xl" aria-hidden="true">
            {gameMeta?.icon || '🎲'}
          </span>
          <h1 className="font-display font-bold text-base sm:text-lg truncate">{gameMeta?.name || 'Lobby'}</h1>
          <div className="ml-auto flex items-center gap-1">
            <RulesButton gameId={gameMeta?.id} />
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main className="flex-1 w-full max-w-5xl mx-auto px-safe py-4 sm:py-6 grid gap-4 md:grid-cols-2 md:gap-6 content-start md:content-center">
        <div className="flex flex-col gap-4">
          {/* Room code */}
          <section className="panel p-4 sm:p-5 flex items-center justify-between gap-4" aria-label="Room code">
            <div className="min-w-0">
              <p className="text-sm text-muted">Share this code to invite friends</p>
              <p className="font-display font-black text-lacquer tracking-[0.2em] leading-none mt-1 text-[clamp(2.25rem,9vw,3.5rem)]">
                {code}
              </p>
            </div>
            <button onClick={copyCode} className="btn-secondary flex-shrink-0" aria-label="Copy room code">
              {copied ? 'Copied' : 'Copy'}
            </button>
          </section>

          {/* Seats */}
          <section className="panel p-4 sm:p-5" aria-labelledby="seats-heading">
            <div className="flex items-baseline justify-between mb-3">
              <h2 id="seats-heading" className="font-display font-bold text-lg">
                Players
              </h2>
              <span className="text-sm text-muted tabular-nums">
                {playerCount} of {maxPlayers} seats
              </span>
            </div>

            <ul className="flex flex-col gap-1.5" aria-label="Player list">
              {players.map((p, i) => (
                <li
                  key={p.id}
                  className="flex items-center gap-2.5 min-h-[44px] rounded-tile bg-surface/40 border border-line/50 pl-2.5 pr-1.5"
                >
                  <span
                    className={`w-7 h-7 rounded-full flex items-center justify-center text-sm font-bold flex-shrink-0 ${
                      p.isBot ? 'bg-peacock/20 text-peacock' : 'bg-lacquer/15 text-lacquer'
                    }`}
                    aria-hidden="true"
                  >
                    {i + 1}
                  </span>
                  <span className="font-bold flex-1 min-w-0 truncate">
                    {p.name}
                    {p.id === playerId && <span className="font-normal text-muted"> (you)</span>}
                  </span>
                  {p.isBot && <BotBadge difficulty={p.difficulty} />}
                  {p.isHost && <span className="chip bg-brass/20 text-ink border border-brass/50">Host</span>}
                  {!p.connected && <span className="chip bg-danger/15 text-danger">offline</span>}
                  {p.isBot && isHost && (
                    <button
                      type="button"
                      onClick={() => removeBot(p.id)}
                      className="w-9 h-9 rounded-md flex-shrink-0 text-muted hover:text-danger hover:bg-danger/10"
                      aria-label={`Remove ${p.name}`}
                      title="Remove bot"
                    >
                      ✕
                    </button>
                  )}
                </li>
              ))}

              {Array.from({ length: Math.max(0, maxPlayers - playerCount) }).map((_, i) => (
                <li
                  key={`empty-${i}`}
                  className="flex items-center gap-2.5 min-h-[44px] rounded-tile border border-dashed border-line pl-2.5 text-muted"
                >
                  <span className="w-7 h-7 rounded-full border border-dashed border-line flex-shrink-0" aria-hidden="true" />
                  <span className="text-sm italic">Open seat</span>
                </li>
              ))}
            </ul>

            <p className="sr-only" aria-live="polite" role="status">
              {botAnnouncement}
            </p>

            {botConfig && isHost && (
              <div className="mt-3 pt-3 border-t border-line/70 flex items-end gap-2 flex-wrap">
                <div className="flex-1 min-w-[8rem]">
                  <label htmlFor="bot-difficulty" className="label">
                    Bot difficulty
                  </label>
                  <select
                    id="bot-difficulty"
                    value={selectedDifficulty}
                    onChange={(e) => setBotDifficulty(e.target.value)}
                    className="input-field min-h-[44px] py-0"
                  >
                    {botConfig.difficulties.map((d) => (
                      <option key={d} value={d}>
                        {capitalize(d)}
                      </option>
                    ))}
                  </select>
                </div>
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={handleAddBot}
                  disabled={isFull || botBusy}
                  aria-label={`Add a ${selectedDifficulty} computer player`}
                  title={isFull ? 'All seats are taken' : 'Add a computer player'}
                >
                  Add bot
                </button>
              </div>
            )}
          </section>
        </div>

        {/* Table settings */}
        {optionDefs.length > 0 && (
          <section className="panel p-4 sm:p-5 self-start" aria-labelledby="settings-heading">
            <h2 id="settings-heading" className="font-display font-bold text-lg mb-3">
              Table settings
            </h2>
            <div className="flex flex-col gap-4">
              {optionDefs.map((opt) => {
                if (opt.type !== 'select') return null;
                const currentVal = options[opt.id] ?? opt.default;
                const formatChoice = (c) =>
                  opt.choiceLabels?.[String(c)] ?? (opt.id === 'gridSize' ? `${c}×${c}` : String(c));

                return (
                  <div key={opt.id}>
                    <div className="flex items-baseline justify-between mb-1.5">
                      <span className="label mb-0">{opt.label}</span>
                      {!isHost && <span className="text-xs text-muted">Chosen by the host</span>}
                    </div>
                    <div
                      role="radiogroup"
                      aria-label={opt.label}
                      className="grid gap-1.5"
                      style={{ gridTemplateColumns: `repeat(${Math.min(opt.choices.length, 4)}, minmax(0, 1fr))` }}
                    >
                      {opt.choices.map((choice) => {
                        const selected = currentVal === choice;
                        return (
                          <button
                            key={String(choice)}
                            type="button"
                            role="radio"
                            aria-checked={selected}
                            disabled={!isHost}
                            onClick={() => updateRoomOptions({ [opt.id]: choice })}
                            className={`min-h-[44px] rounded-tile text-sm font-bold border transition ${
                              selected
                                ? 'bg-lacquer text-on-lacquer border-lacquer'
                                : isHost
                                ? 'bg-surface/50 border-line hover:border-brass'
                                : 'bg-surface/40 border-line/60 text-muted cursor-default'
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
          </section>
        )}
      </main>

      {/* Action bar: always reachable at the bottom of the screen. */}
      <footer className="sticky bottom-0 z-10 border-t glass-bar px-safe pt-3 pb-safe">
        <div className="max-w-5xl mx-auto flex items-center gap-2 sm:gap-3">
          <p className="hidden sm:block flex-1 text-sm text-muted" aria-live="polite">
            {readiness}
          </p>
          <button className="btn-secondary" onClick={onLeave}>
            Leave
          </button>
          {isHost ? (
            <button
              className="btn-primary flex-1 sm:flex-none sm:min-w-[12rem]"
              onClick={handleStart}
              disabled={!canStart || loading}
              aria-describedby="lobby-readiness"
            >
              {loading ? 'Starting…' : canStart ? 'Start game' : `Need ${missing} more`}
            </button>
          ) : (
            <p className="flex-1 sm:hidden text-sm text-muted text-center animate-pulse-soft">{readiness}</p>
          )}
          <span id="lobby-readiness" className="sr-only">
            {readiness}
          </span>
        </div>
      </footer>
    </div>
  );
}
