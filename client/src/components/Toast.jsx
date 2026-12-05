import React, { useCallback, useEffect, useRef } from 'react';

const TONE = {
  info: 'border-peacock/50 text-ink',
  success: 'border-success/60 text-ink',
  warning: 'border-warn/60 text-ink',
  error: 'border-danger/60 text-ink',
};
const DOT = {
  info: 'bg-peacock',
  success: 'bg-success',
  warning: 'bg-warn',
  error: 'bg-danger',
};

// Errors stay until dismissed (WCAG 2.2.1); others linger long enough to
// read, and hovering or focusing a toast holds it.
const DURATION_MS = { error: null, warning: 7000, info: 5000, success: 4000 };

function ToastItem({ toast, onRemove }) {
  const timer = useRef(null);
  const type = TONE[toast.type] ? toast.type : 'info';

  const start = useCallback(() => {
    clearTimeout(timer.current);
    if (DURATION_MS[type] == null) return;
    timer.current = setTimeout(() => onRemove(toast.id), DURATION_MS[type]);
  }, [toast.id, type, onRemove]);
  const hold = () => clearTimeout(timer.current);

  useEffect(() => {
    start();
    return () => clearTimeout(timer.current);
  }, [start]);

  return (
    <div
      onMouseEnter={hold}
      onMouseLeave={start}
      onFocus={hold}
      onBlur={start}
      className={`pointer-events-auto animate-pop-in flex items-center gap-3 w-full rounded-tile border-l-4 border glass-sheet shadow-lift pl-3 pr-1 py-1.5 ${TONE[type]}`}
    >
      <span className={`w-2 h-2 rounded-full flex-shrink-0 ${DOT[type]}`} aria-hidden="true" />
      {type === 'error' && <span className="sr-only">Error: </span>}
      <p className="text-sm flex-1 py-1">{toast.message}</p>
      <button
        onClick={() => onRemove(toast.id)}
        className="flex-shrink-0 w-10 h-10 rounded-md text-muted hover:text-ink hover:bg-surface-2"
        aria-label="Dismiss notification"
      >
        ✕
      </button>
    </div>
  );
}

/**
 * Screen-reader side of the toasts: two regions that are always in the DOM
 * (so updates are reliably announced). Errors go to the assertive alert
 * region, everything else to the polite status region.
 */
export function ToastAnnouncer({ toasts }) {
  const latest = (pred) => [...toasts].reverse().find(pred);
  const error = latest((t) => t.type === 'error');
  const other = latest((t) => t.type !== 'error');
  return (
    <>
      <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {other ? <span key={other.id}>{other.message}</span> : null}
      </div>
      <div className="sr-only" role="alert" aria-atomic="true">
        {error ? <span key={error.id}>Error: {error.message}</span> : null}
      </div>
    </>
  );
}

/** Toasts render inside the app's top notification stack. */
export default function Toast({ toasts, onRemove }) {
  return toasts.map((t) => <ToastItem key={t.id} toast={t} onRemove={onRemove} />);
}
