import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import useFocusTrap from './useFocusTrap.js';
import { useGame } from '../context/GameContext.jsx';
import { useChat } from '../context/ChatContext.jsx';
import { GameChatButton } from './ChatButton.jsx';
import { playSfx } from '../audio/sfx.js';

/** The outcome tone of the first ResultHeadline among `children` (searching fragments too). */
function headlineTone(children) {
  let tone = null;
  React.Children.forEach(children, (c) => {
    if (tone || !React.isValidElement(c)) return;
    if (c.type === ResultHeadline) tone = c.props.tone ?? 'neutral';
    else if (c.props?.children) tone = headlineTone(c.props.children);
  });
  return tone;
}
const STINGS = { win: 'win', loss: 'lose', neutral: 'draw' }; // 'warn' (someone left): no sting

/** Result outcome card shared by the game result dialogs. */
export function ResultHeadline({ tone = 'neutral', icon, children }) {
  const tones = {
    win: 'border-success/50 bg-success/10',
    loss: 'border-danger/40 bg-danger/10',
    warn: 'border-warn/50 bg-warn/10',
    neutral: 'border-brass/50 bg-brass/10',
  };
  return (
    <div className={`rounded-panel border p-4 sm:p-5 text-center ${tones[tone] || tones.neutral}`}>
      {icon && (
        <div className="text-4xl sm:text-5xl mb-2" aria-hidden="true">
          {icon}
        </div>
      )}
      <div className="font-display font-bold text-lg sm:text-xl text-ink">{children}</div>
    </div>
  );
}

/**
 * Result dialog. Content scrolls inside the sheet, so it fits short screens;
 * on phones it rises from the bottom, on larger screens it is centred.
 *
 * When a round ends the board is shown first, so everyone sees the move that
 * decided it (winning line, last capture…), then the sheet rises:
 *   reveal – board visible for `revealDelayMs`, with a "See result" bar
 *            (longer if the chat is open: the sheet waits for it)
 *   open   – the result sheet
 *   peek   – sheet tucked away ("View board") to study the final position
 * Pass `revealDelayMs={0}` when there is nothing to look at (e.g. a player left).
 */
export const RESULT_REVEAL_MS = 2000;

export default function ResultModal({
  isOpen: roundOver,
  ariaLabel = 'Round result',
  isHost,
  rematchLabel = 'Next Round',
  onNextRound,
  onLeave,
  revealDelayMs = RESULT_REVEAL_MS,
  children,
}) {
  const { nextRound, leaveRoom, lesson } = useGame();
  const isOpen = roundOver && !lesson; // a lesson says what happened in its own card
  const { open: chatting } = useChat();
  const navigate = useNavigate();
  const primaryRef = useRef(null);
  const sheetRef = useRef(null);
  const [stage, setStage] = useState('closed');
  const [busy, setBusy] = useState(null); // null | 'next' | 'leave'

  // A short sting as the round ends (not when the page opens on a finished round).
  const outcome = headlineTone(children);
  const wasOpen = useRef(isOpen);
  useEffect(() => {
    if (isOpen && !wasOpen.current && STINGS[outcome]) playSfx(STINGS[outcome]);
    wasOpen.current = isOpen;
  }, [isOpen]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!isOpen) {
      setStage('closed');
      setBusy(null);
      return undefined;
    }
    if (!(revealDelayMs > 0)) {
      setStage('open');
      return undefined;
    }
    setStage('reveal');
    return undefined;
  }, [isOpen, revealDelayMs]);

  useEffect(() => {
    if (chatting && stage === 'open') setStage('reveal');
    if (chatting || stage !== 'reveal') return undefined;
    const timer = setTimeout(() => setStage((s) => (s === 'reveal' ? 'open' : s)), revealDelayMs);
    return () => clearTimeout(timer);
  }, [chatting, stage, revealDelayMs]);

  useEffect(() => {
    if (stage === 'open') (primaryRef.current || sheetRef.current)?.focus();
    if (stage !== 'open') return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') setStage('peek');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [stage]);

  // Only the open sheet is modal; the reveal/peek bars leave the board usable.
  useFocusTrap(sheetRef, stage === 'open');

  if (!isOpen || stage === 'closed') return null;

  async function handleNext() {
    if (busy) return;
    setBusy('next');
    try {
      if (onNextRound) await onNextRound();
      else await nextRound();
    } finally {
      setBusy(null);
    }
  }

  async function handleLeave() {
    if (busy) return;
    setBusy('leave');
    try {
      if (onLeave) await onLeave();
      else {
        await leaveRoom();
        navigate('/');
      }
    } finally {
      setBusy(null);
    }
  }

  // Board-first stages: a slim floating bar instead of the sheet.
  if (stage === 'reveal' || stage === 'peek') {
    const reveal = stage === 'reveal';
    return createPortal(
      <div
        className="fixed inset-x-0 bottom-0 z-40 flex justify-center px-safe pb-safe pointer-events-none"
        role="status"
        aria-live="polite"
      >
        <div className="pointer-events-auto glass-sheet rounded-full flex items-center gap-2 pl-4 pr-1.5 py-1.5 animate-pop-in max-w-full">
          <span className="font-display font-bold text-sm sm:text-base whitespace-nowrap">
            {reveal ? 'Round over' : 'Final board'}
          </span>
          <button
            type="button"
            className={`${reveal ? 'btn-secondary' : 'btn-primary'} min-h-[40px] px-4 text-sm whitespace-nowrap`}
            onClick={() => setStage('open')}
          >
            {reveal ? 'See result' : 'Show result'}
          </button>
          {!reveal && isHost && (
            <button type="button" className="btn-secondary min-h-[40px] px-4 text-sm whitespace-nowrap" onClick={handleNext} disabled={!!busy}>
              {rematchLabel}
            </button>
          )}
        </div>
      </div>,
      document.body
    );
  }

  // Portalled to <body>: a blurred (backdrop-filter) ancestor would otherwise
  // become the containing block for this fixed overlay.
  return createPortal(
    <div
      className="fixed inset-0 z-40 glass-scrim flex items-end sm:items-center justify-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={ariaLabel}
    >
      <div
        ref={sheetRef}
        tabIndex={-1}
        className="w-full sm:max-w-md max-h-[92dvh] flex flex-col glass-sheet rounded-t-panel sm:rounded-panel animate-pop-in outline-none"
      >
        <div className="flex items-center justify-end px-3 pt-3 -mb-2 sm:px-4">
          <GameChatButton className="mr-auto text-muted hover:text-ink" />
          <button type="button" className="btn-quiet min-h-[34px] gap-1.5" onClick={() => setStage('peek')}>
            <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" />
              <circle cx="12" cy="12" r="3" />
            </svg>
            View board
          </button>
        </div>
        <div className="overflow-y-auto overscroll-contain p-4 sm:p-5 flex flex-col gap-3">{children}</div>

        <div className="border-t border-line/70 p-3 sm:p-4 pb-safe flex flex-col-reverse sm:flex-row gap-2">
          <button className="btn-secondary sm:flex-1" onClick={handleLeave} disabled={!!busy} aria-busy={busy === 'leave'}>
            {busy === 'leave' ? 'Leaving…' : 'Leave game'}
          </button>
          {isHost ? (
            <button
              ref={primaryRef}
              className="btn-primary sm:flex-[2]"
              onClick={handleNext}
              disabled={!!busy}
              aria-busy={busy === 'next'}
            >
              {busy === 'next' ? 'Starting…' : rematchLabel}
            </button>
          ) : (
            <p className="sm:flex-[2] text-center text-sm text-muted py-2.5 animate-pulse-soft" aria-live="polite">
              Waiting for the host to start the {rematchLabel.toLowerCase()}…
            </p>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
