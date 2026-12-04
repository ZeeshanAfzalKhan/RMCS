import React from 'react';

/** Small pill marking a computer player, optionally with its difficulty. */
export default function BotBadge({ difficulty, className = '' }) {
  return (
    <span
      className={`chip bg-peacock/15 text-peacock border border-peacock/30 flex-shrink-0 ${className}`}
      aria-label={difficulty ? `Computer player, ${difficulty} difficulty` : 'Computer player'}
    >
      Bot{difficulty ? `, ${difficulty}` : ''}
    </span>
  );
}

/** Subtle animated "thinking…" hint shown while a bot's turn is pending. */
export function BotThinking({ name }) {
  return <span className="animate-pulse-soft">{name} is thinking…</span>;
}
