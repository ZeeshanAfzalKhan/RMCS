import React from 'react';

export default function DisconnectBanner({ info, onDismiss }) {
  if (!info) return null;
  return (
    <div
      className="pointer-events-auto animate-pop-in flex items-center gap-3 w-full rounded-tile border border-warn/50 glass-sheet shadow-lift pl-3 pr-1 py-1.5"
      role="alert"
    >
      <span className="w-2 h-2 rounded-full bg-warn animate-pulse-soft flex-shrink-0" aria-hidden="true" />
      <p className="text-sm flex-1 py-1">
        <strong>{info.name}</strong> lost connection. Waiting up to{' '}
        {Math.round((info.gracePeriodMs ?? 60000) / 1000)} seconds for them to return.
      </p>
      <button
        onClick={onDismiss}
        className="flex-shrink-0 w-10 h-10 rounded-md text-muted hover:text-ink hover:bg-surface-2"
        aria-label="Dismiss disconnect notice"
      >
        ✕
      </button>
    </div>
  );
}
