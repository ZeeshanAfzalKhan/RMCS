import React, { useState, useEffect } from 'react';
import GameFrame from '../../components/GameFrame.jsx';
import PlayerChip from '../../components/PlayerChip.jsx';
import Scoreboard from '../../components/Scoreboard.jsx';
import ResultModal, { ResultHeadline } from '../../components/ResultModal.jsx';
import ChitCard, { ROLE_ICONS } from './ChitCard.jsx';
import SipahiPicker from './SipahiPicker.jsx';
import useGameAction from '../shared/useGameAction.js';

/**
 * Phase changes for the screen-reader move log. The view carries no per-move
 * history, so each visible phase is narrated once: the deal, the public
 * Raja/Sipahi reveal, and the Sipahi's guess (derived from the revealed roles:
 * a correct guess named the Chor, a wrong one the Mantri).
 */
function describePhase(view, me, room) {
  const nameOf = (id) => (id === me?.id ? 'You' : room.players.find((p) => p.id === id)?.name ?? 'A player');
  if (view.phase === 'VIEWING') return 'Chits dealt. Look at your chit in secret.';
  if (view.phase === 'GUESSING') {
    return `Everyone has looked: ${nameOf(view.rajaId)} ${view.rajaId === me?.id ? 'are' : 'is'} the Raja and ${nameOf(view.sipahiId)} ${
      view.sipahiId === me?.id ? 'are' : 'is'
    } the Sipahi.`;
  }
  const result = view.roundResult;
  if (view.phase === 'RESULT' && result?.roles) {
    const holder = (role) => Object.keys(result.roles).find((pid) => result.roles[pid] === role);
    const titled = (role) => (holder(role) === me?.id ? 'You' : `${role} ${nameOf(holder(role))}`);
    const target = nameOf(holder(result.correct ? 'Chor' : 'Mantri'));
    return result.correct
      ? `${titled('Sipahi')} guessed ${target}: correct, that was the Chor; +500 to the Sipahi.`
      : `${titled('Sipahi')} guessed ${target}: wrong, that was the Mantri; ${titled('Chor')} stole 500 points.`;
  }
  return '';
}

export default function RMCSBoard({ view, me, send, room }) {
  const [chitFlipped, setChitFlipped] = useState(false);
  const { submitting: guessing, act } = useGameAction(send);

  // Fold the chit again when a new round starts.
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
    await act('sipahi:guess', { targetId });
  }

  const hiddenPlayers =
    view.phase === 'GUESSING'
      ? room.players.filter((p) => p.id !== view.rajaId && p.id !== view.sipahiId && p.id !== me?.id)
      : [];

  function publicRole(playerId) {
    if (view.phase === 'RESULT') return view.roundResult?.roles?.[playerId] || null;
    if (view.phase === 'GUESSING') {
      if (playerId === view.rajaId) return 'Raja';
      if (playerId === view.sipahiId) return 'Sipahi';
    }
    return null;
  }

  const roundResult = view.roundResult;
  const announce = describePhase(view, me, room);
  // Phases always run VIEWING → GUESSING → RESULT → VIEWING, so the phase
  // itself changes once per event.
  const announceKey = view.phase ?? null;
  const isCorrect = roundResult?.outcome?.includes('caught');
  const enrichedPlayers = room.players.map((p) => ({
    ...p,
    score: roundResult?.scores?.[p.id] ?? p.score,
  }));

  let status = '';
  let tone = 'neutral';
  if (room.paused) {
    status = 'Paused while a player reconnects';
    tone = 'paused';
  } else if (view.phase === 'VIEWING') {
    status = view.hasViewedMe
      ? `Waiting for everyone to look: ${view.hasViewedCount} of ${room.players.length}`
      : 'Tap your chit to see your role in secret';
    tone = view.hasViewedMe ? 'neutral' : 'turn';
  } else if (view.phase === 'GUESSING') {
    status = isSipahi ? "You're the Sipahi. Find the Chor." : 'The Sipahi is deciding who the Chor is…';
    tone = isSipahi ? 'turn' : 'neutral';
  } else if (view.phase === 'RESULT') {
    status = 'Round complete';
  } else {
    status = 'Dealing chits…';
  }

  const rail = room.players.map((p) => {
    const role = publicRole(p.id);
    return (
      <PlayerChip
        key={p.id}
        player={p}
        isMe={p.id === me?.id}
        active={view.phase === 'GUESSING' && p.id === view.sipahiId}
        token={
          <span
            className="w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0 bg-surface-2 border border-line text-lg"
            aria-label={role ? `Revealed as ${role}` : 'Role hidden'}
          >
            {role ? ROLE_ICONS[role] : <span className="text-muted text-sm font-bold">?</span>}
          </span>
        }
        stat={`${(p.score ?? 0).toLocaleString()} points${p.isHost ? ', host' : ''}`}
      />
    );
  });

  return (
    <GameFrame
      room={room}
      status={status}
      tone={tone}
      round={view.roundNumber}
      rail={rail}
      fill
      announce={announce}
      announceKey={announceKey}
      lastMove={view.phase === 'VIEWING' ? null : announce}
      overlay={
        <ResultModal isOpen={view.phase === 'RESULT' && !!roundResult} isHost={isHost} rematchLabel="Next Round">
          {roundResult && (
            <>
              <ResultHeadline tone={isCorrect ? 'win' : 'loss'} icon={isCorrect ? '🎊' : '🗡️'}>
                {roundResult.outcome}
              </ResultHeadline>
              <Scoreboard
                players={enrichedPlayers}
                deltas={roundResult.deltas}
                badges={roundResult.roles}
                title="Total points"
              />
            </>
          )}
        </ResultModal>
      }
    >
      <div className="w-full h-full flex flex-col items-center justify-evenly gap-2 overflow-y-auto">
        {/* The other three seats */}
        <div className="flex justify-center gap-3 sm:gap-6">
          {others.map((player) => {
            const role = publicRole(player.id);
            return (
              <ChitCard
                key={player.id}
                role={role}
                flipped={false}
                revealed={!!role}
                disabled
                size="sm"
                playerName={player.name}
              />
            );
          })}
        </div>

        {/* My chit and what to do next */}
        {me && (
          <div className="flex flex-col items-center gap-2">
            <ChitCard
              role={view.myRole}
              flipped={chitFlipped}
              onFlip={view.phase === 'VIEWING' && !room.paused ? handleChitViewed : undefined}
              disabled={view.phase !== 'VIEWING' || room.paused}
              size="lg"
              isMyCard
              revealed={view.phase === 'RESULT'}
            />
            {view.phase === 'VIEWING' && chitFlipped && (
              <p className="text-sm text-muted text-center">Tap again to fold it.</p>
            )}
          </div>
        )}

        {view.phase === 'GUESSING' && isSipahi && hiddenPlayers.length > 0 && (
          <SipahiPicker hiddenPlayers={hiddenPlayers} onGuess={handleGuess} loading={guessing} />
        )}
      </div>
    </GameFrame>
  );
}
