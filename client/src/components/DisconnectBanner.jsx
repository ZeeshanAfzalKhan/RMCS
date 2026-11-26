import React from 'react';

export default function DisconnectBanner({ info, onDismiss }) {
  if (!info) return null;
  return (
    <div
      className="fixed top-0 left-0 right-0 z-40 bg-amber-100 border-b-4 border-amber-500 px-4 py-3 flex items-center justify-between gap-4 shadow-lg animate-fade-in"
      role="alert"
      aria-live="polite"
    >
      <div className="flex items-center gap-3 min-w-0">
        <span className="text-2xl flex-shrink-0" aria-hidden="true">⚠️</span>
        <p className="font-body text-amber-900 text-sm">
          <strong className="font-display">{info.name}</strong> disconnected — waiting up to{' '}
          {Math.round((info.gracePeriodMs ?? 60000) / 1000)}s for them to reconnect…
        </p>
      </div>
      <button
        onClick={onDismiss}
        className="flex-shrink-0 text-amber-700 hover:text-amber-900 font-bold text-lg leading-none focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-700 rounded"
        aria-label="Dismiss disconnect notice"
      >
        ✕
      </button>
    </div>
  );
}
