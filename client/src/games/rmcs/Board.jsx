import React, { useState, useEffect } from 'react';
import RoomHeader from '../../components/RoomHeader.jsx';
import Scoreboard from '../../components/Scoreboard.jsx';
import ResultModal from '../../components/ResultModal.jsx';
import ChitCard from './ChitCard.jsx';
import SipahiPicker from './SipahiPicker.jsx';
import StatusBar from './StatusBar.jsx';

export default function RMCSBoard({ view, me, send, room }) {
  const [chitFlipped, setChitFlipped] = useState(false);
  const [guessing, setGuessing] = useState(false);

  // Reset local chit flip when a new round starts
  useEffect(() => {
    if (view?.phase === 'VIEWING' && !view?.hasViewedMe) {
      setChitFlipped(false);
    }
  }, [view?.phase, view?.hasViewedMe]);

  if (!view || !room) return null;

  const isHost = me?.isHost ?? false;
  const isSipahi = view.myRole === 'Sipahi';
  const others = room.players.filter((p) => p.id !== me?.id);

  async function handleChitViewed() {
    const nextFlipped = !chitFlipped;
    setChitFlipped(nextFlipped);
    if (!view.hasViewedMe) {
      const res = await send('chit:viewed');
      if (!res?.ok) setChitFlipped(!nextFlipped);
    }
  }

  async function handleGuess(targetId) {
    setGuessing(true);
    await send('sipahi:guess', { targetId });
    setGuessing(false);
  }

  const hiddenPlayers =
    view.phase === 'GUESSING'
      ? room.players.filter(
          (p) => p.id !== view.rajaId && p.id !== view.sipahiId && p.id !== me?.id
        )
      : [];

  function getRevealedRole(playerId) {
    return view.roundResult?.roles?.[playerId] || null;
  }

  function isPubliclyRevealed(playerId) {
    if (view.phase === 'RESULT') return true;
    if (view.phase === 'GUESSING') {
      return playerId === view.rajaId || playerId === view.sipahiId;
    }
    return false;
  }

  const roundResult = view.roundResult;
  const isCorrect = roundResult?.outcome?.includes('caught');
  const enrichedPlayers = room.players.map((p) => ({
    ...p,
    score: roundResult?.scores?.[p.id] ?? p.score,
  }));

  return (
    <div className="min-h-screen flex flex-col">
      <StatusBar
        phase={view.phase}
        hasViewedCount={view.hasViewedCount}
        totalPlayers={room.players.length}
        paused={room.paused}
      />

      <div className="flex-1 flex flex-col items-center px-4 py-6 gap-6 max-w-2xl mx-auto w-full">
        <RoomHeader gameMeta={room.gameMeta} roomCode={room.code} />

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
                      {player.id === view.sipahiId && view.phase === 'GUESSING' && (
                        <span className="block text-xs text-green-700 font-display animate-pulse-soft">
                          Sipahi 🚔
                        </span>
                      )}
                      {player.id === view.rajaId &&
                        (view.phase === 'GUESSING' || view.phase === 'RESULT') && (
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

        <div className="w-full border-t-2 border-parchment-300 border-dashed opacity-60" />

        {/* My seat */}
        {me && (
          <div className="flex flex-col items-center gap-3">
            <div className="text-center">
              <span className="font-body font-bold text-maroon-700">{me.name}</span>
              <span className="font-body text-parchment-500 text-sm"> (you)</span>
              {me.isHost && (
                <span className="ml-2 text-xs bg-gold-400 text-maroon-900 font-display font-bold px-2 py-0.5 rounded-full">
                  HOST
                </span>
              )}
            </div>

            <ChitCard
              role={view.myRole}
              flipped={chitFlipped}
              onFlip={view.phase === 'VIEWING' && !room.paused ? handleChitViewed : undefined}
              disabled={view.phase !== 'VIEWING' || room.paused}
              size="lg"
              isMyCard={true}
              revealed={view.phase === 'RESULT'}
            />

            <span className="font-display text-sm text-parchment-500">
              {me.score.toLocaleString()} pts
            </span>

            {view.phase === 'VIEWING' && !chitFlipped && (
              <p className="font-body italic text-parchment-500 text-sm text-center">
                Tap your chit to secretly view your role
              </p>
            )}
            {view.phase === 'VIEWING' && chitFlipped && (
              <p className="font-body italic text-parchment-500 text-sm text-center">
                Tap again to hide · Waiting for all players to view…
              </p>
            )}
          </div>
        )}

        {/* Sipahi Picker */}
        {view.phase === 'GUESSING' && isSipahi && hiddenPlayers.length > 0 && (
          <div className="w-full">
            <SipahiPicker
              hiddenPlayers={hiddenPlayers}
              onGuess={handleGuess}
              loading={guessing}
            />
          </div>
        )}

        {/* Waiting message during GUESSING for non-Sipahi */}
        {view.phase === 'GUESSING' && !isSipahi && (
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
        {(view.phase === 'VIEWING' || view.phase === 'GUESSING') && (
          <div className="w-full">
            <Scoreboard players={room.players} />
          </div>
        )}
      </div>

      {/* Round Result Modal */}
      <ResultModal
        isOpen={view.phase === 'RESULT' && !!roundResult}
        isHost={isHost}
        rematchLabel="Next Round"
      >
        {roundResult && (
          <>
            <div
              className={`rounded-xl p-6 mb-4 text-center border-4 ${
                isCorrect ? 'bg-green-50 border-green-500' : 'bg-red-50 border-red-500'
              }`}
            >
              <div className="text-6xl mb-3" aria-hidden="true">
                {isCorrect ? '🎊' : '😈'}
              </div>
              <p className="font-display font-bold text-xl text-maroon-800">
                {roundResult.outcome}
              </p>
            </div>
            <Scoreboard
              players={enrichedPlayers}
              deltas={roundResult.deltas}
              badges={roundResult.roles}
            />
          </>
        )}
      </ResultModal>
    </div>
  );
}
