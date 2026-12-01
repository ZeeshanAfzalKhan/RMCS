import React from 'react';

/** Small pill marking a computer player, optionally with its difficulty. */
export default function BotBadge({ difficulty, className = '' }) {
  return (
    <span
      className={`inline-flex items-center gap-1 bg-parchment-200 text-maroon-700 border border-parchment-400 text-xs font-display font-bold px-2 py-0.5 rounded-full flex-shrink-0 ${className}`}
      aria-label={difficulty ? `Computer player, ${difficulty} difficulty` : 'Computer player'}
    >
      BOT{difficulty ? ` · ${difficulty}` : ''}
    </span>
  );
}

/** Subtle animated "thinking…" hint shown while a bot's turn is pending. */
export function BotThinking({ name }) {
  return (
    <span className="animate-pulse-soft">
      {name} is thinking…
    </span>
  );
}
