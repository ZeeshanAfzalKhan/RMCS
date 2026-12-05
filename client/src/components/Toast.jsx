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

// Errors stay long enough to read; hovering or focusing a toast holds it.
const DURATION_MS = { error: 8000, warning: 6000, info: 4500, success: 4000 };

function ToastItem({ toast, onRemove }) {
  const timer = useRef(null);
  const type = TONE[toast.type] ? toast.type : 'info';

  const start = useCallback(() => {
    clearTimeout(timer.current);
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
      role={type === 'error' ? 'alert' : 'status'}
    >
      <span className={`w-2 h-2 rounded-full flex-shrink-0 ${DOT[type]}`} aria-hidden="true" />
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

/** Toasts render inside the app's top notification stack. */
export default function Toast({ toasts, onRemove }) {
  return toasts.map((t) => <ToastItem key={t.id} toast={t} onRemove={onRemove} />);
}
