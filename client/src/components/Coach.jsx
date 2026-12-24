import React, { useEffect, useState } from 'react';
import { useGame } from '../context/GameContext.jsx';
import { clearTutorial, savedTutorialStep, saveTutorial, stepDone, stepText, tutorialFor } from '../games/tutorials.js';
import TipCard, { TIP_BUTTON, TIP_QUIET } from './TipCard.jsx';

/**
 * Tutorial tips, one at a time, placed by GameFrame (in the layout, so a tip
 * never covers a control). In a lesson (LessonPage) it shows the lesson's own
 * card; in a room it renders nothing unless "Learn to play" opened it. A tip
 * moves on when the player does what it asks, or with Next.
 */
export default function Coach({ gameId, roomCode }) {
  const { lesson } = useGame();
  return lesson ? lesson.card : <RoomTips gameId={gameId} roomCode={roomCode} />;
}

function RoomTips({ gameId, roomCode }) {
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
    <TipCard label={`Tip ${pos.step + 1} of ${steps.length}`} text={stepText(step, view, playerId)}>
      {!isLast && (
        <button type="button" className={TIP_QUIET} onClick={finish}>
          Skip tips
        </button>
      )}
      <button type="button" className={TIP_BUTTON} onClick={isLast ? finish : next}>
        {isLast ? 'Done' : 'Next'}
      </button>
    </TipCard>
  );
}
