import React, { useEffect, useState, Suspense } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useGame } from '../context/GameContext.jsx';
import { getClientGame } from '../games/registry.js';
import Lobby from '../components/Lobby.jsx';

export default function RoomPage() {
  const { code } = useParams();
  const navigate = useNavigate();
  const { state, connected, rejoinRoom, leaveRoom, sendAction, addToast } = useGame();
  const [rejoining, setRejoining] = useState(false);

  const normalizedCode = (code || '').toUpperCase();
  const inThisRoom = state.room?.code === normalizedCode;

  useEffect(() => {
    if (!connected || inThisRoom || rejoining) return;

    let cancelled = false;
    setRejoining(true);
    rejoinRoom(normalizedCode).then((res) => {
      if (cancelled) return;
      setRejoining(false);
      if (!res?.ok) {
        addToast(res?.error || 'Room not found or session expired.', 'error');
        navigate('/', { replace: true });
      }
    });

    return () => {
      cancelled = true;
    };
  }, [connected, inThisRoom, normalizedCode, rejoinRoom, addToast, navigate, rejoining]);

  async function handleLeave() {
    await leaveRoom();
    navigate('/');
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
    <Suspense
      fallback={
        <div className="min-h-[100dvh] flex items-center justify-center">
          <p className="font-display font-bold animate-pulse-soft">Setting up the table…</p>
        </div>
      }
    >
      <Board view={gameView} me={me} send={sendAction} room={room} />
    </Suspense>
  );
}
