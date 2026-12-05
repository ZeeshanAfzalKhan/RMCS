import React from 'react';

// Pip positions on a 3×3 lattice (0–8, row-major) for each face.
const PIPS = {
  1: [4],
  2: [2, 6],
  3: [2, 4, 6],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

/**
 * One six-sided die drawn in SVG. `value` null shows a blank (hidden) die.
 * Size it with `className` (e.g. "w-12 h-12"); `rolling` adds a short tumble,
 * `highlight` marks a die that counts, `dim` one that doesn't.
 */
export default function Die({ value, className = 'w-12 h-12', rolling = false, highlight = false, dim = false, label }) {
  const pips = PIPS[value] ?? [];
  return (
    <svg
      viewBox="0 0 60 60"
      className={`${className} flex-shrink-0 ${rolling ? 'animate-die-roll' : ''} ${dim ? 'opacity-40' : ''}`}
      role="img"
      aria-label={label ?? (value ? `Die showing ${value}` : 'Hidden die')}
    >
      <rect
        x="3"
        y="3"
        width="54"
        height="54"
        rx="11"
        className={highlight ? 'fill-brass/25 stroke-brass' : 'fill-surface stroke-line'}
        strokeWidth={highlight ? 3.5 : 2.5}
      />
      {value ? (
        pips.map((p) => (
          <circle key={p} cx={15 + (p % 3) * 15} cy={15 + Math.floor(p / 3) * 15} r="5" className={value === 1 ? 'fill-lacquer' : 'fill-ink'} />
        ))
      ) : (
        <text x="30" y="38" textAnchor="middle" className="fill-muted font-display font-black" fontSize="22">
          ?
        </text>
      )}
    </svg>
  );
}
