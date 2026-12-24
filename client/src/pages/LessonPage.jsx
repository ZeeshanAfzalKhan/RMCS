import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { GameContext, getRememberedName, useGame } from '../context/GameContext.jsx';
import { getClientGame } from '../games/registry.js';
import { isAsked, textAt, viewAfter } from '../games/lessons/lessonFlow.js';
import Pointer from '../components/Pointer.jsx';
import TipCard, { TIP_PRIMARY, TIP_QUIET, TIP_BUTTON } from '../components/TipCard.jsx';

const LOADERS = {
  checkers: () => import('../games/lessons/checkers.json'),
  ludo: () => import('../games/lessons/ludo.json'),
  mancala: () => import('../games/lessons/mancala.json'),
};
const COMPUTER_THINKS_MS = 900;

/** /learn/:gameId?lesson=2: loads the lessons and keeps the number in the URL. */
export default function LessonPage() {
  const { gameId } = useParams();
  const [params, setParams] = useSearchParams();
  const [lessons, setLessons] = useState(null);
  const [run, setRun] = useState(0); // counts restarts of the same lesson
  const { addToast } = useGame();
  const navigate = useNavigate();
  const load = LOADERS[gameId];

  useEffect(() => {
    let current = true;
    load?.().then(
      (m) => current && setLessons(m.default),
      () => {
        if (!current) return;
        addToast('Could not load the lessons. Check your connection and try again.', 'error');
        navigate(`/game/${gameId}`, { replace: true });
      }
    );
    return () => {
      current = false;
    };
  }, [load, gameId, addToast, navigate]);

  if (!load) return <Navigate to="/" replace />;
  if (!lessons) return null;

  const asked = Number(params.get('lesson')) || 1;
  const index = Math.min(Math.max(1, asked), lessons.length) - 1;
  // A new key per lesson: the board starts fresh instead of animating across.
  return (
    <Lesson
      key={`${index}-${run}`}
      game={getClientGame(gameId)}
      lesson={lessons[index]}
      index={index}
      count={lessons.length}
      takeFocus={index > 0 || run > 0}
      onGoTo={(i) => setParams({ lesson: String(i + 1) }, { replace: true })}
      onRestart={() => setRun((n) => n + 1)}
    />
  );
}

/**
 * One lesson on the real board: a prepared position where only the move being
 * taught is accepted. Runs in the browser; a local stand-in for the game
 * context answers what the board would ask the server.
 */
function Lesson({ game, lesson, index, count, takeFocus, onGoTo, onRestart }) {
  const { connected, startTutorial, addToast } = useGame();
  const navigate = useNavigate();
  const [at, setAt] = useState(0); // steps played so far
  const [settled, setSettled] = useState(true); // the last move has finished animating
  const [wrong, setWrong] = useState(false);
  const [starting, setStarting] = useState(false);
  const [name] = useState(() => getRememberedName() || 'Player');
  const textRef = useRef(null);

  const step = lesson.steps[at];
  const finished = at >= lesson.steps.length;
  const view = viewAfter(lesson, at);
  const Board = game.Board;

  const advance = useCallback(() => {
    setWrong(false);
    setSettled(false);
    setAt((n) => n + 1);
  }, []);

  // Let the board show the last move before saying what comes next.
  useEffect(() => {
    if (settled) return undefined;
    const t = setTimeout(() => setSettled(true), lesson.steps[at - 1]?.settleMs ?? 0);
    return () => clearTimeout(t);
  }, [settled, at, lesson]);

  // The computer's scripted moves play by themselves.
  useEffect(() => {
    if (!settled || step?.kind !== 'bot') return undefined;
    const t = setTimeout(advance, COMPUTER_THINKS_MS);
    return () => clearTimeout(t);
  }, [settled, step, advance]);

  // The whole screen is new in the next lesson; start its reader at the text.
  useEffect(() => {
    if (takeFocus) textRef.current?.focus({ preventScroll: true });
  }, [takeFocus]);

  const sendAction = useCallback(
    async (type, payload) => {
      if (isAsked(step, type, payload)) advance();
      else if (step?.kind === 'do') setWrong(true);
      return { ok: true };
    },
    [step, advance]
  );

  async function playForReal() {
    setStarting(true);
    const res = await startTutorial({ name: getRememberedName(), gameId: game.id });
    if (res?.ok) return navigate(`/room/${res.roomCode}`);
    setStarting(false);
    addToast(res?.error || 'Could not start a game. Try again.', 'error');
    return undefined;
  }

  // While a move is still playing out, keep the text that led to it, so the
  // card doesn't give away a die that is still rolling.
  const shownAt = settled ? at : at - 1;
  const text = wrong && step?.hint ? `Not that one. ${step.hint}` : textAt(lesson, shownAt);
  const atEnd = finished && settled;
  const isLast = index === count - 1;

  const card = (
    <TipCard
      label={`Lesson ${index + 1} of ${count}: ${lesson.title}`}
      text={text}
      warn={wrong}
      textRef={textRef}
    >
      {atEnd ? (
        <>
          <button type="button" className={TIP_QUIET} onClick={onRestart}>
            Repeat
          </button>
          {isLast ? (
            <button type="button" className={TIP_PRIMARY} onClick={playForReal} disabled={!connected || starting} aria-busy={starting}>
              {starting ? 'Starting…' : 'Play a real game'}
            </button>
          ) : (
            <button type="button" className={TIP_PRIMARY} onClick={() => onGoTo(index + 1)}>
              Next lesson
            </button>
          )}
        </>
      ) : (
        <>
          {!isLast && (
            <button type="button" className={TIP_QUIET} onClick={() => onGoTo(index + 1)}>
              Skip lesson
            </button>
          )}
          {settled && step?.kind === 'read' && (
            <button type="button" className={TIP_BUTTON} onClick={advance}>
              Next
            </button>
          )}
        </>
      )}
    </TipCard>
  );

  const room = useMemo(
    () => ({
      code: 'LESSON',
      gameId: game.id,
      gameMeta: game,
      phase: 'PLAYING',
      paused: false,
      players: [
        { id: 'me', name, isHost: true, connected: true, score: 0 },
        { id: 'bot', name: 'Bot Ruby 🤖', isBot: true, isHost: false, connected: true, score: 0 },
      ],
    }),
    [game, name]
  );

  const context = {
    state: { playerId: 'me', room, gameView: view, myMoves: 0 },
    lesson: { card },
    connected: true,
    sendAction,
    nextRound: async () => ({ ok: true }),
    leaveRoom: async () => {}, // no seat to give up; the button then goes home
  };

  return (
    <GameContext.Provider value={context}>
      <React.Suspense fallback={null}>
        <Board view={view} me={room.players[0]} send={sendAction} room={room} />
      </React.Suspense>
      <Pointer targets={settled && step?.kind === 'do' ? step.point : null} />
    </GameContext.Provider>
  );
}
