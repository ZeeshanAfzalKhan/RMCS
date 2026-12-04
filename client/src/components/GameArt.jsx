import React from 'react';

/**
 * Brass line drawings of each game's table, used on the hub and landing page.
 * Falls back to the game's emoji icon for games without a drawing.
 */
const ART = {
  tictactoe: (
    <>
      <path d="M38 14v72M62 14v72M14 38h72M14 62h72" className="stroke-brass" strokeWidth="3" strokeLinecap="round" />
      <path d="M20 20l12 12M32 20L20 32" className="stroke-lacquer" strokeWidth="4" strokeLinecap="round" />
      <circle cx="50" cy="50" r="6.5" className="stroke-peacock" strokeWidth="4" fill="none" />
      <path d="M68 68l12 12M80 68L68 80" className="stroke-lacquer" strokeWidth="4" strokeLinecap="round" />
      <circle cx="74" cy="26" r="6.5" className="stroke-peacock" strokeWidth="4" fill="none" />
    </>
  ),
  dotsandboxes: (
    <>
      <rect x="22" y="22" width="28" height="28" rx="3" className="fill-lacquer/25" />
      <rect x="50" y="50" width="28" height="28" rx="3" className="fill-peacock/25" />
      <path d="M22 22h28v28H22zM50 50h28v28H50z" className="stroke-ink" strokeWidth="3" fill="none" strokeLinejoin="round" />
      <path d="M50 22h28M78 22v28" className="stroke-lacquer" strokeWidth="3" strokeLinecap="round" />
      <path d="M22 50v28" className="stroke-brass" strokeWidth="2" strokeDasharray="3 5" strokeLinecap="round" />
      {[22, 50, 78].map((y) =>
        [22, 50, 78].map((x) => <circle key={`${x}-${y}`} cx={x} cy={y} r="4.5" className="fill-ink" />)
      )}
    </>
  ),
  rmcs: (
    <>
      <g transform="rotate(-16 50 78)">
        <rect x="34" y="22" width="32" height="46" rx="4" className="fill-surface-2 stroke-brass" strokeWidth="2.5" />
      </g>
      <g transform="rotate(16 50 78)">
        <rect x="34" y="22" width="32" height="46" rx="4" className="fill-surface-2 stroke-brass" strokeWidth="2.5" />
      </g>
      <rect x="34" y="18" width="32" height="46" rx="4" className="fill-surface stroke-lacquer" strokeWidth="2.5" />
      <path d="M41 46l2-12 7 6 7-6 2 12z" className="fill-brass stroke-brass" strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M42 52h16" className="stroke-lacquer" strokeWidth="2.5" strokeLinecap="round" />
    </>
  ),
};

export default function GameArt({ game, className = '' }) {
  const art = ART[game.id];
  if (!art) {
    return (
      <span className={`flex items-center justify-center text-4xl ${className}`} aria-hidden="true">
        {game.icon}
      </span>
    );
  }
  return (
    <svg viewBox="0 0 100 100" className={className} fill="none" aria-hidden="true">
      {art}
    </svg>
  );
}
