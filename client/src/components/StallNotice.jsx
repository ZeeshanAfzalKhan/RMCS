import React, { useEffect, useState } from 'react';
import { useGame } from '../context/GameContext.jsx';
import { ConfirmDialog } from './LeaveButton.jsx';

/** How long a human may sit on their turn before the host is offered "Remove". */
export const STALL_AFTER_MS = 60_000;

function formatWait(ms) {
  const s = Math.floor(ms / 1000);
  return s < 60 ? `${s}s` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/**
 * Host-only: when the game has been waiting on another human for a while
 * (or on someone who dropped), offer to remove them so the table isn't stuck.
 * Removing runs the game's normal "player left" rules.
 */
export default function StallNotice() {
  const { state, kickPlayer } = useGame();
  const { room, playerId } = state;
  const [now, setNow] = useState(() => Date.now());
  const [confirming, setConfirming] = useState(null);
  const [busy, setBusy] = useState(false);
  const [dismissedFor, setDismissedFor] = useState(null);

  const me = room?.players.find((p) => p.id === playerId);
  const playing = room && room.phase !== 'LOBBY';
  const waitingOn = playing
    ? (room.actors ?? [])
        .map((id) => room.players.find((p) => p.id === id))
        .filter((p) => p && !p.isBot && p.id !== playerId)
    : [];
  const active = !!me?.isHost && waitingOn.length > 0;

  // Tick only while there is something to count.
  useEffect(() => {
    if (!active) return undefined;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [active]);

  if (!active) return null;

  const waited = (room.waitingMs ?? 0) + Math.max(0, now - (room.receivedAt ?? now));
  const stalled = waitingOn.filter((p) => !p.connected || waited >= STALL_AFTER_MS);
  const key = `${room.actors?.join(',')}`;
  if (!stalled.length || dismissedFor === key) return null;

  const target = stalled[0];

  async function remove() {
    setBusy(true);
    await kickPlayer(target.id);
    setBusy(false);
    setConfirming(null);
  }

  return (
    <>
      <div
        className="pointer-events-auto animate-pop-in flex items-center gap-2 w-full rounded-tile border border-warn/50 glass-sheet shadow-lift pl-3 pr-1 py-1.5"
      >
        <span className="w-2 h-2 rounded-full bg-warn animate-pulse-soft flex-shrink-0" aria-hidden="true" />
        {/* The ticking clock is hidden from screen readers (it would be read
            every second); they get one stable sentence instead. */}
        <p className="text-sm flex-1 py-1" aria-hidden="true">
          Waiting on <strong>{target.name}</strong>
          {target.connected ? ` for ${formatWait(waited)}` : ' — they lost connection'}.
        </p>
        <p className="sr-only" role="status">
          {`Waiting on ${target.name}${target.connected ? ' for over a minute' : ', who lost connection'}. You can remove them.`}
        </p>
        <button
          type="button"
          className="btn-secondary min-h-[40px] px-3 text-sm"
          onClick={() => setConfirming(target)}
          aria-label={`Remove ${target.name}`}
        >
          Remove
        </button>
        <button
          type="button"
          onClick={() => setDismissedFor(key)}
          className="flex-shrink-0 w-10 h-10 rounded-md text-muted hover:text-ink hover:bg-surface-2"
          aria-label="Keep waiting"
        >
          ✕
        </button>
      </div>
      {confirming && (
        <ConfirmDialog
          title={`Remove ${confirming.name}?`}
          body="They lose their seat, just as if they had left. In two-player games this ends the match."
          confirmLabel="Remove"
          cancelLabel="Keep waiting"
          busyLabel="Removing…"
          busy={busy}
          onConfirm={remove}
          onCancel={() => setConfirming(null)}
        />
      )}
    </>
  );
}
