import React, { useEffect } from 'react';

export default function HostChangedBanner({ info, onDismiss }) {
  useEffect(() => {
    if (!info) return;
    const t = setTimeout(onDismiss, 5000);
    return () => clearTimeout(t);
  }, [info, onDismiss]);

  if (!info) return null;

  return (
    <div
      className="fixed top-0 left-0 right-0 z-40 bg-blue-100 border-b-4 border-blue-500 px-4 py-3 flex items-center justify-between gap-4 shadow-lg animate-fade-in"
      role="status"
      aria-live="polite"
    >
      <div className="flex items-center gap-3">
        <span className="text-2xl flex-shrink-0" aria-hidden="true">👑</span>
        <p className="font-body text-blue-900 text-sm">
          <strong className="font-display">{info.name}</strong> is now the host.
        </p>
      </div>
      <button
        onClick={onDismiss}
        className="flex-shrink-0 text-blue-700 hover:text-blue-900 font-bold text-lg leading-none focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 rounded"
        aria-label="Dismiss host change notice"
      >
        ✕
      </button>
    </div>
  );
}
