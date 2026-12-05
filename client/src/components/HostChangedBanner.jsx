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
      className="pointer-events-auto animate-pop-in flex items-center gap-3 w-full rounded-tile border border-brass/60 glass-sheet shadow-lift pl-3 pr-1 py-1.5"
      role="status"
    >
      <span className="text-lg flex-shrink-0" aria-hidden="true">👑</span>
      <p className="text-sm flex-1 py-1">
        <strong>{info.name}</strong> is now the host.
      </p>
      <button
        onClick={onDismiss}
        className="flex-shrink-0 w-10 h-10 rounded-md text-muted hover:text-ink hover:bg-surface-2"
        aria-label="Dismiss host change notice"
      >
        ✕
      </button>
    </div>
  );
}
