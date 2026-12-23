import React, { useEffect, useState } from 'react';
import { useGame } from '../context/GameContext.jsx';
import { clearTutorial, savedTutorialStep, saveTutorial, stepDone, stepText, tutorialFor } from '../games/tutorials.js';

/**
 * Tutorial tips, one at a time, placed by GameFrame (in the layout, so a
 * tip never covers a control). Renders nothing unless this
 * room was opened with "Learn to play". A tip moves on when the player does
 * what it asks, or with Next.
 */
export default function Coach({ gameId, roomCode }) {
  const { state } = useGame();
  const { gameView: view, playerId, myMoves } = state;
  const steps = tutorialFor(gameId);
  // Moves are counted from when the current tip appeared.
  const [pos, setPos] = useState(() => ({ step: savedTutorialStep(roomCode), since: myMoves }));

  const step = pos.step === null ? null : steps?.[pos.step];
  const isLast = pos.step === steps?.length - 1;
  const done = !!step && !!view && !isLast && stepDone(step, view, playerId, myMoves - pos.since);

  function next() {
    saveTutorial(roomCode, pos.step + 1);
    setPos({ step: pos.step + 1, since: myMoves });
  }

  useEffect(() => {
    if (done) next();
  }, [done, pos.step]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!step || !view) return null;

  function finish() {
    clearTutorial();
    setPos({ step: null, since: 0 });
    document.getElementById('game-board')?.focus(); // the button is going away
  }

  return (
    <section aria-label="Tutorial" className="w-full max-w-2xl mx-auto">
      <div className="glass-sheet rounded-panel px-3 py-2 sm:px-4 flex flex-wrap sm:flex-nowrap short:flex-wrap items-center justify-end gap-x-3 gap-y-1">
        <div className="w-full sm:w-auto sm:flex-1 short:w-full short:flex-none min-w-0" role="status" aria-live="polite" aria-atomic="true">
          <p className="text-xs font-bold text-muted">
            Tip {pos.step + 1} of {steps.length}
          </p>
          <p className="text-sm sm:text-base short:text-sm leading-snug text-ink">{stepText(step, view, playerId)}</p>
        </div>
        {!isLast && (
          <button type="button" className="btn-quiet flex-shrink-0" onClick={finish}>
            Skip tips
          </button>
        )}
        <button type="button" className="btn-secondary min-h-[36px] px-4 text-sm flex-shrink-0" onClick={isLast ? finish : next}>
          {isLast ? 'Done' : 'Next'}
        </button>
      </div>
    </section>
  );
}
