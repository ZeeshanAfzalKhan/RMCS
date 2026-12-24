import React, { lazy, Suspense } from 'react';
import { createPortal } from 'react-dom';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { SocketProvider } from './context/SocketContext.jsx';
import { GameProvider, useGame } from './context/GameContext.jsx';
import { ChatProvider } from './context/ChatContext.jsx';
import HubPage from './pages/HubPage.jsx';
import GameLandingPage from './pages/GameLandingPage.jsx';
import RoomPage from './pages/RoomPage.jsx';
import DisconnectBanner from './components/DisconnectBanner.jsx';
import HostChangedBanner from './components/HostChangedBanner.jsx';
import Toast from './components/Toast.jsx';
import StallNotice from './components/StallNotice.jsx';
import ChatSheet from './components/ChatSheet.jsx';
import RouteFocus from './components/RouteFocus.jsx';
import { ToastAnnouncer } from './components/Toast.jsx';

const PracticePage = lazy(() => import('./games/rmcs/PracticePage.jsx'));
const LessonPage = lazy(() => import('./pages/LessonPage.jsx'));

function ParlourShell() {
  const { state, removeToast, dismissDisconnect, dismissHostChanged } = useGame();

  return (
    <div className="min-h-[100dvh] font-body relative">
      <RouteFocus />
      {/* Notices are portalled to <body>, outside #root: when a dialog makes
          #root inert they must stay visible, dismissible and announced.
          ToastAnnouncer holds the stable live regions that speak the toasts. */}
      {createPortal(
        <>
          {/* One notification stack, top-centre, clear of the safe areas. */}
          <div
            className="fixed inset-x-0 top-0 z-50 pt-safe px-safe pointer-events-none flex justify-center"
          >
            <div className="w-full max-w-md flex flex-col gap-2">
              {state.disconnectInfo && (
                <DisconnectBanner info={state.disconnectInfo} onDismiss={dismissDisconnect} />
              )}
              {state.hostChangedInfo && (
                <HostChangedBanner info={state.hostChangedInfo} onDismiss={dismissHostChanged} />
              )}
              <StallNotice />
              <Toast toasts={state.toasts} onRemove={removeToast} />
            </div>
          </div>
          <ToastAnnouncer toasts={state.toasts} />
        </>,
        document.body
      )}
      <Routes>
        <Route path="/" element={<HubPage />} />
        <Route path="/game/:gameId" element={<GameLandingPage />} />
        <Route path="/room/:code" element={<RoomPage />} />
        <Route
          path="/learn/rmcs"
          element={
            <Suspense fallback={null}>
              <PracticePage />
            </Suspense>
          }
        />
        <Route
          path="/learn/:gameId"
          element={
            <Suspense fallback={null}>
              <LessonPage />
            </Suspense>
          }
        />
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
          <ChatProvider>
            <ParlourShell />
            <ChatSheet />
          </ChatProvider>
        </GameProvider>
      </SocketProvider>
    </BrowserRouter>
  );
}
