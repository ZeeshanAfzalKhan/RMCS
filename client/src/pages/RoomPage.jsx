import React, { useEffect, useState, Suspense, memo } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { useGame, getRememberedName } from '../context/GameContext.jsx';
import { getClientGame } from '../games/registry.js';
import Lobby from '../components/Lobby.jsx';
import BoardErrorBoundary from '../components/BoardErrorBoundary.jsx';
import LeaveButton from '../components/LeaveButton.jsx';
import usePageTitle from '../components/usePageTitle.js';

/**
 * Boards only re-render when their own props change — not when a toast,
 * banner or the waiting clock updates elsewhere in the app.
 */
const MemoBoard = memo(function MemoBoard({ Board, ...props }) {
  return <Board {...props} />;
});

export default function RoomPage() {
  const { code } = useParams();
  const navigate = useNavigate();
  const { state, connected, rejoinRoom, leaveRoom, sendAction } = useGame();
  const [rejoining, setRejoining] = useState(false);
  // No seat here (e.g. opened from an invite link): ask for a name instead.
  const [needsJoin, setNeedsJoin] = useState(false);

  const normalizedCode = (code || '').toUpperCase();
  const inThisRoom = state.room?.code === normalizedCode;

  // A different room in the same tab gets a fresh rejoin attempt.
  useEffect(() => setNeedsJoin(false), [normalizedCode]);

  useEffect(() => {
    if (!connected || inThisRoom || rejoining || needsJoin) return;

    let cancelled = false;
    setRejoining(true);
    rejoinRoom(normalizedCode).then((res) => {
      if (cancelled) return;
      setRejoining(false);
      if (!res?.ok) setNeedsJoin(true);
    });

    return () => {
      cancelled = true;
    };
  }, [connected, inThisRoom, normalizedCode, rejoinRoom, rejoining, needsJoin]);

  async function handleLeave() {
    await leaveRoom();
    navigate('/');
  }

  if (!inThisRoom && needsJoin) {
    return <JoinFromLink code={normalizedCode} />;
  }

  if (!inThisRoom) {
    return (
      <div className="min-h-[100dvh] flex items-center justify-center px-safe">
        <div className="panel p-6 text-center max-w-sm w-full">
          <p className="font-display font-bold text-lg animate-pulse-soft">
            Entering room {normalizedCode}…
          </p>
        </div>
      </div>
    );
  }

  const { room, gameView, playerId } = state;

  if (room.phase === 'LOBBY') {
    return <Lobby onLeave={handleLeave} />;
  }

  const clientGame = getClientGame(room.gameId);
  if (!clientGame?.Board) {
    return (
      <div className="min-h-[100dvh] flex items-center justify-center px-safe">
        <div className="panel p-6 text-center max-w-sm w-full">
          <p className="font-bold text-danger mb-4">
            This app can't show "{room.gameId}" games yet.
          </p>
          <button className="btn-secondary" onClick={handleLeave}>
            Back to all games
          </button>
        </div>
      </div>
    );
  }

  const Board = clientGame.Board;
  const me = room.players.find((p) => p.id === playerId) ?? null;

  return (
    <BoardErrorBoundary key={room.gameId} leaveAction={<LeaveButton className="btn-secondary" label="Leave room" />}>
      <Suspense
        fallback={
          <div className="min-h-[100dvh] flex items-center justify-center">
            <p className="font-display font-bold animate-pulse-soft">Setting up the table…</p>
          </div>
        }
      >
        <MemoBoard Board={Board} view={gameView} me={me} send={sendAction} room={room} />
      </Suspense>
    </BoardErrorBoundary>
  );
}

/** Join form for someone arriving at /room/CODE without a seat. */
function JoinFromLink({ code }) {
  const { connected, joinRoom } = useGame();
  const [name, setName] = useState(getRememberedName);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  usePageTitle(`Join room ${code}`);

  async function handleSubmit(e) {
    e.preventDefault();
    if (busy) return;
    if (!name.trim()) return setError('Enter your name to join.');
    setBusy(true);
    setError('');
    const res = await joinRoom({ name: name.trim(), roomCode: code });
    setBusy(false);
    // On success room:state arrives and RoomPage renders the room.
    if (!res?.ok) setError(res?.error || 'Could not join this room.');
  }

  return (
    <div className="min-h-[100dvh] flex items-center justify-center px-safe py-6">
      <form onSubmit={handleSubmit} noValidate className="panel p-5 sm:p-6 w-full max-w-sm flex flex-col gap-4 animate-pop-in">
        <div className="text-center">
          <p className="text-sm text-muted">You're invited to room</p>
          <h1 className="font-display font-black text-lacquer tracking-[0.2em] text-4xl mt-1">{code}</h1>
        </div>
        <div>
          <label htmlFor="join-name" className="label">
            Your name
          </label>
          <input
            id="join-name"
            type="text"
            className="input-field"
            placeholder="Up to 16 characters"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={16}
            autoComplete="nickname"
            autoFocus
            aria-required="true"
            aria-invalid={!!error}
            aria-describedby={error ? 'join-error' : undefined}
          />
        </div>
        {error && (
          <p id="join-error" className="text-danger text-sm bg-danger/10 border border-danger/30 rounded-tile px-3 py-2" role="alert">
            {error}
          </p>
        )}
        <button type="submit" className="btn-primary w-full" disabled={busy || !connected} aria-busy={busy}>
          {busy ? 'Joining…' : 'Join room'}
        </button>
        {!connected && <p className="text-xs text-muted text-center -mt-2">Waiting for the game server…</p>}
        <Link to="/" className="btn-quiet self-center">
          Browse all games
        </Link>
      </form>
    </div>
  );
}
