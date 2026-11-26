import React, { useEffect, useRef } from 'react';
import { SocketProvider, useSocket } from './context/SocketContext.jsx';
import { useGameState } from './hooks/useGameState.js';
import Home from './components/Home.jsx';
import Lobby from './components/Lobby.jsx';
import GameTable from './components/GameTable.jsx';
import DisconnectBanner from './components/DisconnectBanner.jsx';
import Toast from './components/Toast.jsx';
import HostChangedBanner from './components/HostChangedBanner.jsx';

function GameApp() {
  const { on } = useSocket();
  const game = useGameState();
  const { state } = game;
  // Use ref so event handlers always access the latest game actions without
  // needing to re-register listeners on every render.
  const gameRef = useRef(game);
  gameRef.current = game;

  useEffect(() => {
    const unsubs = [
      on('room:state', (payload) => {
        gameRef.current.applyRoomState(payload);
      }),
      on('chit:yours', ({ role }) => {
        gameRef.current.setMyRole(role);
      }),
      on('round:reveal-public', () => {
        // rajaId/sipahiId flow through room:state; nothing extra needed here
      }),
      on('round:result', (payload) => {
        gameRef.current.setRoundResult(payload);
      }),
      on('player:disconnected', (payload) => {
        gameRef.current.setDisconnect(payload);
        gameRef.current.addToast(`${payload.name} disconnected — waiting 60s…`, 'warning');
      }),
      on('player:reconnected', (payload) => {
        gameRef.current.setReconnected(payload);
        gameRef.current.addToast(`${payload.name} reconnected!`, 'success');
      }),
      on('host:changed', (payload) => {
        gameRef.current.setHostChanged(payload);
        gameRef.current.addToast(`${payload.name} is now the host.`, 'info');
      }),
      on('error', (payload) => {
        gameRef.current.addToast(payload.message, 'error');
      }),
    ];
    return () => unsubs.forEach((u) => u && u());
  }, [on]);

  const isInGame = state.phase !== 'HOME';
  const isInLobby = state.phase === 'LOBBY';

  return (
    <div className="min-h-screen font-body relative" style={{ background: 'radial-gradient(ellipse at top, #f9edd8 0%, #f2d9b0 50%, #e8c07d 100%)' }}>
      <Toast toasts={state.toasts} onRemove={game.removeToast} />

      {state.disconnectInfo && (
        <DisconnectBanner info={state.disconnectInfo} onDismiss={game.dismissDisconnect} />
      )}

      {state.hostChangedInfo && (
        <HostChangedBanner info={state.hostChangedInfo} onDismiss={game.dismissHostChanged} />
      )}

      {!isInGame && <Home game={game} />}
      {isInGame && isInLobby && <Lobby game={game} />}
      {isInGame && !isInLobby && <GameTable game={game} />}
    </div>
  );
}

export default function App() {
  return (
    <SocketProvider>
      <GameApp />
    </SocketProvider>
  );
}
