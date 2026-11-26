import React, { useState } from 'react';
import { useSocket } from '../context/SocketContext.jsx';
import ChitCard from './ChitCard.jsx';
import StatusBar from './StatusBar.jsx';
import SipahiPicker from './SipahiPicker.jsx';
import RoundResult from './RoundResult.jsx';
import Scoreboard from './Scoreboard.jsx';

export default function GameTable({ game }) {
  const { emit } = useSocket();
  const { state } = game;
  const [guessing, setGuessing] = useState(false);

  const myPlayer = state.players.find((p) => p.id === state.playerId);
  const isHost = myPlayer?.isHost ?? false;
  const isSipahi = state.myRole === 'Sipahi';

  const others = state.players.filter((p) => p.id !== state.playerId);

  async function handleChitViewed() {
    // Optimistically flip, server confirms
    game.flipChit();
    const res = await emit('chit:viewed', null);
    if (!res?.ok) {
      game.addToast(res?.error || 'Error recording view.', 'error');
      game.flipChit(); // revert
    }
  }

  async function handleGuess(targetId) {
    setGuessing(true);
    const res = await emit('sipahi:guess', { targetId });
    setGuessing(false);
    if (!res?.ok) {
      game.addToast(res?.error || 'Could not submit guess.', 'error');
    }
  }

  async function handleNextRound() {
    game.startNewRound();
    const res = await emit('round:next', null);
    if (!res?.ok) {
      game.addToast(res?.error || 'Could not advance round.', 'error');
    }
  }

  async function handleLeave() {
    await emit('room:leave', null);
    localStorage.removeItem('rmcs_roomCode');
    game.goHome();
  }

  // Hidden players for Sipahi to pick from (not Raja, not Sipahi themselves)
  const hiddenPlayers =
    state.phase === 'GUESSING'
      ? state.players.filter(
          (p) =>
            p.id !== state.rajaId &&
            p.id !== state.sipahiId &&
            p.id !== state.playerId
        )
      : [];

  function getRevealedRole(playerId) {
    if (!state.roundResult?.roles) return null;
    return state.roundResult.roles[playerId] || null;
  }

  function isPubliclyRevealed(playerId) {
    if (state.phase === 'RESULT') return true;
    if (state.phase === 'GUESSING') {
      return playerId === state.rajaId || playerId === state.sipahiId;
    }
    return false;
  }

  return (
    <div className="min-h-screen flex flex-col">
      <StatusBar
        phase={state.phase}
        hasViewedCount={state.hasViewedCount}
        totalPlayers={state.players.length}
        paused={state.paused}
      />

      <div className="flex-1 flex flex-col items-center px-4 py-6 gap-6 max-w-2xl mx-auto w-full">
        {/* Top bar: room code + leave */}
        <div className="flex items-center justify-between w-full">
          <div className="font-display font-bold text-maroon-700 tracking-widest text-lg">
            #{state.roomCode}
          </div>
          <button className="btn-secondary text-xs py-1.5 px-3" onClick={handleLeave} aria-label="Leave game">
            Leave
          </button>
        </div>

        {/* Other players */}
        {others.length > 0 && (
          <div className="w-full">
            <div className="flex justify-center gap-6 flex-wrap">
              {others.map((player) => {
                const revealed = isPubliclyRevealed(player.id);
                const revealedRole = getRevealedRole(player.id);

                return (
                  <div key={player.id} className="flex flex-col items-center gap-2">
                    <div className="text-center">
                      <span className="font-body text-sm font-semibold text-maroon-800">
                        {player.name}
                      </span>
                      {player.isHost && (
                        <span className="ml-1 text-xs text-gold-500 font-display">HOST</span>
                      )}
                      {!player.connected && (
                        <span className="block text-xs text-red-500 font-display">offline</span>
                      )}
                      {player.id === state.sipahiId && state.phase === 'GUESSING' && (
                        <span className="block text-xs text-green-700 font-display animate-pulse-soft">
                          Sipahi 🚔
                        </span>
                      )}
                      {player.id === state.rajaId &&
                        (state.phase === 'GUESSING' || state.phase === 'RESULT') && (
                          <span className="block text-xs text-gold-500 font-display">
                            Raja 👑
                          </span>
                        )}
                    </div>

                    <ChitCard
                      role={revealedRole}
                      flipped={false}
                      revealed={revealed}
                      disabled={true}
                      size="sm"
                      playerName={player.name}
                      isMyCard={false}
                    />

                    <span className="font-display text-xs text-parchment-500">
                      {player.score.toLocaleString()} pts
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Divider */}
        <div className="w-full border-t-2 border-parchment-300 border-dashed opacity-60" />

        {/* My seat */}
        {myPlayer && (
          <div className="flex flex-col items-center gap-3">
            <div className="text-center">
              <span className="font-body font-bold text-maroon-700">{myPlayer.name}</span>
              <span className="font-body text-parchment-500 text-sm"> (you)</span>
              {myPlayer.isHost && (
                <span className="ml-2 text-xs bg-gold-400 text-maroon-900 font-display font-bold px-2 py-0.5 rounded-full">
                  HOST
                </span>
              )}
            </div>

            <ChitCard
              role={state.myRole}
              flipped={state.chitFlipped}
              onFlip={state.phase === 'VIEWING' && !state.paused ? handleChitViewed : undefined}
              disabled={state.phase !== 'VIEWING' || state.paused}
              size="lg"
              isMyCard={true}
              revealed={state.phase === 'RESULT'}
            />

            <span className="font-display text-sm text-parchment-500">
              {myPlayer.score.toLocaleString()} pts
            </span>

            {state.phase === 'VIEWING' && !state.chitFlipped && (
              <p className="font-body italic text-parchment-500 text-sm text-center">
                Tap your chit to secretly view your role
              </p>
            )}
            {state.phase === 'VIEWING' && state.chitFlipped && (
              <p className="font-body italic text-parchment-500 text-sm text-center">
                Tap again to hide · Waiting for all players to view…
              </p>
            )}
          </div>
        )}

        {/* Sipahi Picker */}
        {state.phase === 'GUESSING' && isSipahi && hiddenPlayers.length > 0 && (
          <div className="w-full">
            <SipahiPicker
              hiddenPlayers={hiddenPlayers}
              onGuess={handleGuess}
              loading={guessing}
            />
          </div>
        )}

        {/* Waiting message during GUESSING for non-Sipahi */}
        {state.phase === 'GUESSING' && !isSipahi && (
          <div className="text-center py-4" aria-live="polite">
            <p className="font-display font-semibold text-maroon-700 animate-pulse-soft text-lg">
              🤔 Sipahi is making a decision…
            </p>
            <p className="font-body text-parchment-500 text-sm mt-1">
              The Sipahi must identify the Chor from the hidden players.
            </p>
          </div>
        )}

        {/* Scoreboard visible during VIEWING/GUESSING */}
        {(state.phase === 'VIEWING' || state.phase === 'GUESSING') && (
          <div className="w-full">
            <Scoreboard players={state.players} deltas={null} roles={null} />
          </div>
        )}
      </div>

      {/* Round Result Modal */}
      {state.phase === 'RESULT' && state.roundResult && (
        <RoundResult
          result={state.roundResult}
          players={state.players}
          isHost={isHost}
          onNextRound={handleNextRound}
          onLeave={handleLeave}
        />
      )}
    </div>
  );
}
