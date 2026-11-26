import React, { useEffect, useRef } from 'react';

const TYPE_STYLES = {
  info: 'bg-blue-700 text-white border-blue-500',
  success: 'bg-green-700 text-white border-green-500',
  warning: 'bg-amber-600 text-white border-amber-400',
  error: 'bg-red-700 text-white border-red-500',
};
const TYPE_ICONS = { info: 'ℹ️', success: '✅', warning: '⚠️', error: '❌' };

function ToastItem({ toast, onRemove }) {
  const timer = useRef(null);

  useEffect(() => {
    timer.current = setTimeout(() => onRemove(toast.id), 4000);
    return () => clearTimeout(timer.current);
  }, [toast.id, onRemove]);

  return (
    <div
      className={`toast-enter flex items-center gap-3 px-4 py-3 rounded-lg border shadow-lg max-w-xs sm:max-w-sm ${TYPE_STYLES[toast.type] || TYPE_STYLES.info}`}
      role="alert"
      aria-live="assertive"
    >
      <span className="flex-shrink-0" aria-hidden="true">
        {TYPE_ICONS[toast.type] || 'ℹ️'}
      </span>
      <p className="font-body text-sm flex-1">{toast.message}</p>
      <button
        onClick={() => onRemove(toast.id)}
        className="flex-shrink-0 opacity-70 hover:opacity-100 text-lg leading-none focus:outline-none"
        aria-label="Dismiss notification"
      >
        ✕
      </button>
    </div>
  );
}

export default function Toast({ toasts, onRemove }) {
  if (!toasts.length) return null;
  return (
    <div
      className="fixed bottom-4 right-4 z-50 flex flex-col-reverse gap-2"
      aria-label="Notifications"
    >
      {toasts.map((t) => (
        <ToastItem key={t.id} toast={t} onRemove={onRemove} />
      ))}
    </div>
  );
}
