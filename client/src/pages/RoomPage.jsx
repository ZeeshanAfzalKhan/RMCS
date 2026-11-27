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
      <div className="min-h-screen flex items-center justify-center px-4">
        <div className="card-parchment text-center max-w-sm w-full">
          <p className="font-display font-bold text-maroon-700 text-lg animate-pulse-soft">
            Entering room #{normalizedCode}…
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
      <div className="min-h-screen flex items-center justify-center px-4">
        <div className="card-parchment text-center max-w-sm w-full">
          <p className="font-display text-red-700 font-bold mb-4">
            Unsupported game: {room.gameId}
          </p>
          <button className="btn-secondary" onClick={handleLeave}>
            Back to Hub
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
        <div className="min-h-screen flex items-center justify-center">
          <p className="font-display text-maroon-700 animate-pulse-soft">Loading board…</p>
        </div>
      }
    >
      <Board view={gameView} me={me} send={sendAction} room={room} />
    </Suspense>
  );
}
