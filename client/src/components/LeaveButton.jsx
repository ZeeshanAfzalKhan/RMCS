import React, { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { useGame } from '../context/GameContext.jsx';
import useFocusTrap from './useFocusTrap.js';

/**
 * Small confirm dialog. Focus starts on the safe choice ("Stay"), Tab is
 * kept inside, Escape or a tap on the backdrop cancels, and focus returns to
 * the opener on close.
 */
export function ConfirmDialog({ title, body, confirmLabel, cancelLabel = 'Stay', busyLabel = 'Leaving…', busy, onConfirm, onCancel }) {
  const sheetRef = useRef(null);
  const cancelRef = useRef(null);
  const onCancelRef = useRef(onCancel);
  onCancelRef.current = onCancel;
  const titleId = useId();
  const bodyId = useId();
  useFocusTrap(sheetRef);

  useEffect(() => {
    const opener = document.activeElement;
    cancelRef.current?.focus();
    const onKey = (e) => {
      if (e.key === 'Escape') onCancelRef.current();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus();
    };
  }, []);

  return createPortal(
    <div
      className="fixed inset-0 z-50 glass-scrim flex items-end sm:items-center justify-center sm:p-4"
      onClick={(e) => e.target === e.currentTarget && !busy && onCancel()}
    >
      <div
        ref={sheetRef}
        role="alertdialog"
        tabIndex={-1}
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={bodyId}
        className="w-full sm:max-w-sm flex flex-col glass-sheet rounded-t-panel sm:rounded-panel animate-pop-in text-left outline-none"
      >
        <div className="p-4 sm:p-5 flex flex-col gap-2">
          <h2 id={titleId} className="font-display font-bold text-xl leading-tight">
            {title}
          </h2>
          <p id={bodyId} className="text-muted leading-snug">
            {body}
          </p>
        </div>
        <div className="border-t border-line/70 p-3 sm:p-4 pb-safe flex flex-col-reverse sm:flex-row gap-2">
          <button type="button" className="btn-danger sm:flex-1" onClick={onConfirm} disabled={busy} aria-busy={busy}>
            {busy ? busyLabel : confirmLabel}
          </button>
          <button type="button" ref={cancelRef} className="btn-primary sm:flex-1" onClick={onCancel} disabled={busy}>
            {cancelLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}

/**
 * "Leave" button that asks first, so one stray tap can't end a session (and,
 * in two-player games, the opponent's match). Pass `onLeave` to override what
 * leaving does; by default it leaves the room and goes home.
 */
export default function LeaveButton({
  className = 'btn-secondary',
  label = 'Leave',
  title = 'Leave this game?',
  body = "You'll give up your seat. In two-player games this ends the match for your opponent.",
  onLeave,
}) {
  const { leaveRoom, lesson } = useGame();
  const navigate = useNavigate();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);

  async function confirm() {
    if (busy) return;
    setBusy(true);
    if (onLeave) {
      await onLeave();
    } else {
      await leaveRoom();
      navigate('/');
    }
    // Usually unmounted by now; reset in case leaving was refused.
    setBusy(false);
    setAsking(false);
  }

  return (
    <>
      <button type="button" className={className} onClick={() => (lesson ? confirm() : setAsking(true))}>
        {label}
      </button>
      {asking && (
        <ConfirmDialog
          title={title}
          body={body}
          confirmLabel="Leave"
          busy={busy}
          onConfirm={confirm}
          onCancel={() => setAsking(false)}
        />
      )}
    </>
  );
}
