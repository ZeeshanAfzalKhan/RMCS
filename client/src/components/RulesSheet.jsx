import React, { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { getClientGame } from '../games/registry.js';
import useFocusTrap from './useFocusTrap.js';

function BookIcon({ className = 'w-5 h-5' }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z" />
      <path d="M4 20.5A2.5 2.5 0 0 0 6.5 23H20v-5" />
      <path d="M9 8h7M9 11.5h5" />
    </svg>
  );
}

/**
 * The full rules of one game in a dialog: a sheet rising from the bottom on
 * phones, centred on larger screens. Content comes from the game's
 * `client/src/games/<id>/rules.js` via its meta.
 */
export function RulesSheet({ game, onClose }) {
  const closeRef = useRef(null);
  const sheetRef = useRef(null);
  useFocusTrap(sheetRef);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const titleId = useId();

  // Runs once per opening: game screens re-render on every move, and that
  // must not steal focus back to the close button.
  useEffect(() => {
    const opener = document.activeElement;
    closeRef.current?.focus();
    const onKey = (e) => {
      if (e.key === 'Escape') onCloseRef.current();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      if (opener instanceof HTMLElement) opener.focus();
    };
  }, []);

  const rules = game.rules;

  // Portalled to <body>: headers are blurred glass, and a backdrop-filter
  // ancestor would trap this fixed overlay inside the header.
  return createPortal(
    <div
      className="fixed inset-0 z-50 glass-scrim flex items-end sm:items-center justify-center sm:p-4"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        ref={sheetRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="w-full sm:max-w-lg max-h-[92dvh] flex flex-col glass-sheet rounded-t-panel sm:rounded-panel animate-pop-in text-left"
      >
        <div className="flex items-center gap-3 px-4 sm:px-5 pt-4 pb-3 border-b border-line/70">
          <span className="text-2xl" aria-hidden="true">
            {game.icon}
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-muted">How to play</p>
            <h2 id={titleId} className="font-display font-bold text-xl leading-tight truncate">
              {game.name}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-10 h-10 rounded-tile inline-flex items-center justify-center text-muted hover:text-ink hover:bg-surface-2 transition flex-shrink-0"
            aria-label="Close rules"
          >
            <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>

        <div className="overflow-y-auto overscroll-contain px-4 sm:px-5 py-4 flex flex-col gap-4">
          {rules ? (
            <>
              <div className="rounded-panel border border-brass/50 bg-brass/10 px-4 py-3">
                <p className="text-xs font-bold uppercase tracking-[0.16em] text-muted mb-0.5">Goal</p>
                <p className="font-bold text-ink leading-snug">{rules.goal}</p>
              </div>
              {rules.sections.map((section) => (
                <section key={section.title}>
                  <h3 className="font-display font-bold text-base text-lacquer mb-1.5">{section.title}</h3>
                  <ul className="flex flex-col gap-1.5">
                    {section.points.map((point) => (
                      <li key={point} className="flex gap-2.5 leading-snug text-[0.95rem]">
                        <span className="mt-[0.55em] w-1.5 h-1.5 rounded-full bg-brass flex-shrink-0" aria-hidden="true" />
                        <span>{point}</span>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </>
          ) : (
            <p className="text-muted">{game.tagline}</p>
          )}
        </div>

        <div className="border-t border-line/70 p-3 sm:p-4 pb-safe">
          <button type="button" className="btn-primary w-full" onClick={onClose} ref={closeRef}>
            Got it
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}

/**
 * Opens the rules for `gameId`.
 *   variant "icon"  – compact header button (book icon, label from sm up)
 *   variant "full"  – secondary button with text, for pages and lobbies
 */
export default function RulesButton({ gameId, variant = 'icon', className = '' }) {
  const [open, setOpen] = useState(false);
  const game = getClientGame(gameId);
  if (!game) return null;

  const button =
    variant === 'full' ? (
      <button type="button" className={`btn-secondary ${className}`} onClick={() => setOpen(true)}>
        <BookIcon className="w-[1.1rem] h-[1.1rem]" />
        Rules
      </button>
    ) : (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`inline-flex items-center justify-center gap-1.5 min-w-[2.5rem] h-10 px-2 sm:px-3 rounded-full text-muted font-bold text-sm hover:text-ink hover:bg-surface/50 transition ${className}`}
        aria-label={`Rules of ${game.name}`}
        title="Rules"
      >
        <BookIcon />
        <span className="hidden sm:inline" aria-hidden="true">
          Rules
        </span>
      </button>
    );

  return (
    <>
      {button}
      {open && <RulesSheet game={game} onClose={() => setOpen(false)} />}
    </>
  );
}
