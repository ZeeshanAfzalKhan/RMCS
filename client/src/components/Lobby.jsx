import React, { useEffect, useRef, useState } from 'react';
import { useGame } from '../context/GameContext.jsx';
import BotBadge from './BotBadge.jsx';
import ThemeToggle from './ThemeToggle.jsx';
import SoundButton from './SoundButton.jsx';
import RulesButton from './RulesSheet.jsx';
import ChatButton from './ChatButton.jsx';
import ChatPanel from './ChatPanel.jsx';
import LeaveButton, { ConfirmDialog } from './LeaveButton.jsx';
import usePageTitle from './usePageTitle.js';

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
  const { state, startGame, updateRoomOptions, addBot, removeBot, kickPlayer } = useGame();
  const [removingId, setRemovingId] = useState(null); // request in flight
  const [confirmKick, setConfirmKick] = useState(null); // human awaiting confirmation
  const { room, playerId } = state;
  const chatInput = useRef(null);
  const [copied, setCopied] = useState(false);
  const copiedTimer = useRef(null);
  useEffect(() => () => clearTimeout(copiedTimer.current), []);
  const [loading, setLoading] = useState(false);
  const [botDifficulty, setBotDifficulty] = useState(null);
  const [botBusy, setBotBusy] = useState(false);
  const botAnnouncement = useBotAnnouncement(room?.players);
  usePageTitle(room ? `Lobby · Room ${room.code} · ${room.gameMeta?.name ?? 'Game'}` : null);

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

  function goToChat() {
    document.getElementById('lobby-chat')?.scrollIntoView({ block: 'end' });
    chatInput.current?.focus({ preventScroll: true });
  }

  async function handleRemove(p) {
    if (removingId) return;
    setRemovingId(p.id);
    await (p.isBot ? removeBot(p.id) : kickPlayer(p.id));
    setRemovingId(null);
    setConfirmKick(null);
  }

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

  // The link opens this room directly; a new visitor is asked for a name there.
  const inviteUrl = `${window.location.origin}/room/${code}`;

  async function shareInvite() {
    const text = `Join my ${gameMeta?.name ?? 'game'} table at Game Parlour — room ${code}`;
    if (navigator.share && window.matchMedia?.('(pointer: coarse)').matches) {
      try {
        await navigator.share({ title: 'Game Parlour', text, url: inviteUrl });
        return;
      } catch (err) {
        if (err?.name === 'AbortError') return; // user closed the share sheet
      }
    }
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopied(true);
      clearTimeout(copiedTimer.current);
      copiedTimer.current = setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard blocked (e.g. insecure origin): the code on screen still works.
    }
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
            <ChatButton label={false} className="text-muted hover:text-ink hover:bg-surface/50" onClick={goToChat} />
            <RulesButton gameId={gameMeta?.id} />
            <SoundButton />
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main className="flex-1 w-full max-w-5xl mx-auto px-safe py-4 sm:py-6 grid gap-4 md:grid-cols-2 md:gap-6 content-start md:content-center">
        <div className="flex flex-col gap-4">
          {/* Room code */}
          <section className="panel p-4 sm:p-5 flex items-center justify-between gap-4" aria-label="Room code">
            <div className="min-w-0">
              <p className="text-sm text-muted">Send the invite link, or share this code</p>
              <p className="font-display font-black text-lacquer tracking-[0.2em] leading-none mt-1 text-[clamp(2.25rem,9vw,3.5rem)]">
                {code}
              </p>
            </div>
            <button onClick={shareInvite} className="btn-secondary flex-shrink-0" aria-label="Share invite link">
              {copied ? 'Link copied' : 'Invite'}
            </button>
            <span className="sr-only" aria-live="polite">
              {copied ? 'Invite link copied to clipboard' : ''}
            </span>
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
                  {isHost && p.id !== playerId && (
                    <button
                      type="button"
                      onClick={() => (p.isBot ? handleRemove(p) : setConfirmKick(p))}
                      disabled={removingId === p.id}
                      aria-busy={removingId === p.id}
                      className="w-10 h-10 rounded-md flex-shrink-0 text-muted hover:text-danger hover:bg-danger/10 disabled:opacity-50"
                      aria-label={`Remove ${p.name}`}
                      title={p.isBot ? 'Remove bot' : 'Remove player'}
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

        <div className="flex flex-col gap-4 min-w-0">
          {/* Table settings */}
          {optionDefs.length > 0 && (
            <section className="panel p-4 sm:p-5" aria-labelledby="settings-heading">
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
                        {opt.choices.map((choice, ci) => {
                          const selected = currentVal === choice;
                          const hasSelection = opt.choices.includes(currentVal);
                          return (
                            <button
                              key={String(choice)}
                              type="button"
                              role="radio"
                              aria-checked={selected}
                              disabled={!isHost}
                              // Radio group pattern: one Tab stop, arrows move and select.
                              tabIndex={selected || (!hasSelection && ci === 0) ? 0 : -1}
                              onKeyDown={(e) => {
                                const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
                                if (!step || !isHost) return;
                                e.preventDefault();
                                const next = (ci + step + opt.choices.length) % opt.choices.length;
                                e.currentTarget.parentElement?.children[next]?.focus();
                                updateRoomOptions({ [opt.id]: opt.choices[next] });
                              }}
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

          {/* The margin keeps it clear of the action bar when scrolled to. */}
          <section id="lobby-chat" className="panel p-4 sm:p-5 scroll-mb-24" aria-labelledby="chat-heading">
            <h2 id="chat-heading" className="font-display font-bold text-lg mb-2">
              Chat
            </h2>
            <ChatPanel inputRef={chatInput} listClassName="h-40" />
          </section>
        </div>
      </main>

      {/* Action bar: always reachable at the bottom of the screen. */}
      <footer className="sticky bottom-0 z-10 border-t glass-bar px-safe pt-3 pb-safe">
        <div className="max-w-5xl mx-auto flex items-center gap-2 sm:gap-3">
          <p className="hidden sm:block flex-1 text-sm text-muted" aria-live="polite">
            {readiness}
          </p>
          <LeaveButton
            onLeave={onLeave}
            title="Leave this room?"
            body={
              isHost && players.some((p) => p.id !== playerId && !p.isBot)
                ? "You'll give up your seat and someone else becomes the host."
                : "You'll give up your seat. You can join again with the room code."
            }
          />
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
      {confirmKick && (
        <ConfirmDialog
          title={`Remove ${confirmKick.name}?`}
          body="They'll leave the room. They can join again with the room code."
          confirmLabel="Remove"
          cancelLabel="Cancel"
          busyLabel="Removing…"
          busy={removingId === confirmKick.id}
          onConfirm={() => handleRemove(confirmKick)}
          onCancel={() => setConfirmKick(null)}
        />
      )}
    </div>
  );
}
