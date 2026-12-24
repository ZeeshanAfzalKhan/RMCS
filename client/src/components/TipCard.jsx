import React from 'react';

/**
 * The card tutorials speak through: a small label, one short text (read out
 * when it changes) and up to two buttons. `warn` marks a "try again" message.
 */
export default function TipCard({ label, text, warn = false, textRef, children }) {
  return (
    <section aria-label="Tutorial" className="w-full max-w-2xl mx-auto">
      <div
        className={`glass-sheet rounded-panel px-3 py-2 sm:px-4 flex flex-wrap sm:flex-nowrap short:flex-wrap items-center justify-end gap-x-3 gap-y-1 ${
          warn ? 'ring-2 ring-warn' : ''
        }`}
      >
        <div
          ref={textRef}
          tabIndex={textRef ? -1 : undefined}
          className="w-full sm:w-auto sm:flex-1 short:w-full short:flex-none min-w-0 outline-none"
          role="status"
          aria-live="polite"
          aria-atomic="true"
        >
          <p className="text-xs font-bold text-muted">{label}</p>
          <p className="text-sm sm:text-base short:text-sm leading-snug text-ink">{text}</p>
        </div>
        {children}
      </div>
    </section>
  );
}

export const TIP_QUIET = 'btn-quiet flex-shrink-0';
export const TIP_BUTTON = 'btn-secondary min-h-[36px] px-4 text-sm flex-shrink-0';
export const TIP_PRIMARY = 'btn-primary min-h-[36px] px-4 text-sm flex-shrink-0';
