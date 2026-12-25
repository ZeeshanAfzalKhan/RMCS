import React, { useEffect, useRef, useState } from 'react';
import RoomHeader from './RoomHeader.jsx';
import Coach from './Coach.jsx';
import { GameChatButton } from './ChatButton.jsx';
import usePageTitle from './usePageTitle.js';
import { useGame } from '../context/GameContext.jsx';
import { soundFor, useMusicMood, useSfxOnChange } from '../audio/useSound.js';

// Frosted strip; on your turn it turns to lacquer gel.
const TONES = {
  turn: 'status-turn',
  paused: 'status-strip bg-warn/15 text-warn',
  win: 'status-strip bg-success/15 text-success',
  neutral: 'status-strip text-ink',
};

/**
 * Speaks `text` in a polite live region each time `eventKey` changes, so
 * screen-reader players hear what just happened ("Ruby dropped in column 4").
 * The region is mounted empty first and cleared between messages, so the
 * same sentence twice in a row is still read out. Nothing is announced for
 * the state that was already on screen when the board mounted.
 */
function useMoveAnnouncement(text, eventKey) {
  const [message, setMessage] = useState('');
  const mounted = useRef(false);
  useEffect(() => {
    if (!mounted.current) {
      mounted.current = true;
      return undefined;
    }
    if (!text || eventKey == null) return undefined;
    setMessage('');
    const t = setTimeout(() => setMessage(text), 60);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [eventKey]);
  return message;
}

// Phones held sideways (the `short` breakpoint in tailwind.config.js).
const SHORT_SCREEN = '(max-height: 500px) and (orientation: landscape)';

function useShortScreen() {
  const [short, setShort] = useState(() => window.matchMedia(SHORT_SCREEN).matches);
  useEffect(() => {
    const mq = window.matchMedia(SHORT_SCREEN);
    const onChange = () => setShort(mq.matches);
    onChange();
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  return short;
}

/**
 * Full-viewport game screen: top bar, one-line status strip, then the board
 * stage and a player rail. The rail sits above the board on tall screens and
 * beside it on wide ones; the page never scrolls.
 *
 * Accessibility props:
 *   announce     – one sentence describing the latest move/event
 *   announceKey  – changes whenever a new move/event happens (e.g. a move
 *                  counter or `${player}-${index}`); triggers the announcement
 *
 * Last move: the latest move also stays written under the status, so anyone who
 * looked away can read it. It is `announce` unless `lastMove` is passed: other
 * text (e.g. to not give away a rolling die), or null when the board has its
 * own caption for it.
 *
 * Sound: each announceKey change also plays the game's move sound (see
 * audio/useSound.js). Pass `sound` to choose the effect for the latest event
 * ('capture', 'splash'…), or null for none.
 */
export default function GameFrame({
  room,
  status,
  tone = 'neutral',
  round,
  rail,
  children,
  overlay,
  fill = false,
  announce,
  announceKey,
  lastMove = announce,
  sound,
}) {
  const { lesson } = useGame(); // set on a tutorial lesson, which has no rounds
  const moveMessage = useMoveAnnouncement(announce, announceKey);
  // Sound: the game's music mood, a move sound per event, a chime on your turn.
  const gameSound = soundFor(room.gameMeta?.id);
  useMusicMood(gameSound.mood);
  useSfxOnChange(announceKey, sound !== undefined ? sound : gameSound.move);
  useSfxOnChange(tone === 'turn' ? 'turn' : null, 'turn');
  // The tutorial tip goes under the status strip, except on short screens,
  // where the board needs all the height: there it joins the player rail.
  const tipInRail = useShortScreen() && !!rail;
  const coach = <Coach key={room.code} gameId={room.gameId} roomCode={room.code} />;
  const name = room.gameMeta?.name ?? 'Game';
  // The tab title shows "Your turn" so players in another tab or app notice.
  usePageTitle(tone === 'turn' ? `● Your turn · ${name}` : `${name} · Room ${room.code}`);

  function skipToBoard(e) {
    e.preventDefault();
    document.getElementById('game-board')?.focus();
  }

  return (
    <div className="game-shell">
      <a href="#game-board" onClick={skipToBoard} className="skip-link">
        Skip to board
      </a>
      <RoomHeader gameMeta={room.gameMeta} roomCode={room.code} />

      {/* One grid row: the status strip, plus the tutorial tip when learning. */}
      <div className="min-w-0">
        <div className={`relative z-[9] px-safe py-2 transition-colors ${TONES[tone] || TONES.neutral}`}>
          <div className="max-w-6xl mx-auto flex items-center gap-3 min-h-[1.5rem]">
            <div className="flex-1 min-w-0 short:flex short:items-center short:gap-4">
              <div className="flex-1 min-w-0 flex items-center justify-between gap-3" role="status" aria-live="polite">
                <p className="font-bold text-sm sm:text-base leading-tight truncate">{status}</p>
                {round != null && !lesson && (
                  <span className="flex-shrink-0 text-xs sm:text-sm font-bold opacity-80">Round {round}</span>
                )}
              </div>
              {/* Outside the live region: the log below already speaks each move. */}
              {lastMove && !lesson && (
                <p className="mt-0.5 short:mt-0 short:flex-1 min-w-0 text-xs sm:text-sm leading-tight line-clamp-2 short:line-clamp-1">
                  <span className="font-bold">Last move:</span> {lastMove}
                </p>
              )}
            </div>
            {/* A full-size button, without making the strip taller. */}
            <GameChatButton className="-my-2 -mr-2 hover:bg-surface/20" />
          </div>
        </div>
        {!tipInRail && <div className="px-safe pt-2 empty:hidden">{coach}</div>}
      </div>

      {/* Move-by-move narration for screen readers; always mounted. */}
      <p className="sr-only" role="log" aria-live="polite" aria-atomic="true">
        {moveMessage}
      </p>

      <main className={`game-body ${fill ? 'game-body--fill' : ''}`}>
        {rail && (
          <section className="game-rail" aria-label="Players">
            {tipInRail && coach}
            {rail}
          </section>
        )}
        <div className="stage outline-none" id="game-board" tabIndex={-1} aria-label={`${name} board`} role="region">
          {children}
        </div>
      </main>

      {overlay}
    </div>
  );
}
