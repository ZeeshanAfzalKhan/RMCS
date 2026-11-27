import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { SocketProvider } from './context/SocketContext.jsx';
import { GameProvider, useGame } from './context/GameContext.jsx';
import HubPage from './pages/HubPage.jsx';
import GameLandingPage from './pages/GameLandingPage.jsx';
import RoomPage from './pages/RoomPage.jsx';
import DisconnectBanner from './components/DisconnectBanner.jsx';
import HostChangedBanner from './components/HostChangedBanner.jsx';
import Toast from './components/Toast.jsx';

function ParlourShell() {
  const { state, removeToast, dismissDisconnect, dismissHostChanged } = useGame();

  return (
    <div
      className="min-h-screen font-body relative"
      style={{
        background: 'radial-gradient(ellipse at top, #f9edd8 0%, #f2d9b0 50%, #e8c07d 100%)',
      }}
    >
      <Toast toasts={state.toasts} onRemove={removeToast} />

      {state.disconnectInfo && (
        <DisconnectBanner info={state.disconnectInfo} onDismiss={dismissDisconnect} />
      )}

      {state.hostChangedInfo && (
        <HostChangedBanner info={state.hostChangedInfo} onDismiss={dismissHostChanged} />
      )}

      <Routes>
        <Route path="/" element={<HubPage />} />
        <Route path="/game/:gameId" element={<GameLandingPage />} />
        <Route path="/room/:code" element={<RoomPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <SocketProvider>
        <GameProvider>
          <ParlourShell />
        </GameProvider>
      </SocketProvider>
    </BrowserRouter>
  );
}
