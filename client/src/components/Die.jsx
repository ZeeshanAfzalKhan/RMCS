import React, { useEffect, useRef, useState } from 'react';
import { playSfx } from '../audio/sfx.js';

// Pip positions on a 3×3 lattice (0–8, row-major) for each face.
const PIPS = {
  1: [4],
  2: [2, 6],
  3: [2, 4, 6],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

/** How long a roll tumbles before it lands. Bots act ≥600 ms apart, so stay near that. */
export const DIE_ROLL_MS = 650;
// When the face flicks during the tumble: fast at first, slowing as it settles.
const FLICKS = [0, 55, 115, 180, 255, 340, 440];

const reducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

function randomFace(not) {
  let f;
  do f = 1 + Math.floor(Math.random() * 6);
  while (f === not);
  return f;
}

/**
 * One six-sided die drawn in SVG. `value` null shows a blank (hidden) die.
 * Size it with `className` (e.g. "w-12 h-12"). `rolling` plays a roll: when it
 * mounts with `rolling`, or `rolling` turns on, the die tumbles through random
 * faces for DIE_ROLL_MS and lands on `value`. Re-key the die per roll to replay.
 * `highlight` marks a die that counts, `dim` one that doesn't.
 */
export default function Die({ value, className = 'w-12 h-12', rolling = false, highlight = false, dim = false, label }) {
  const animate = rolling && !!value && !reducedMotion();
  const [tumbling, setTumbling] = useState(animate);
  const [face, setFace] = useState(() => (animate ? randomFace(value) : value));
  const timers = useRef([]);

  // Clear pending flicks only on unmount, so a caller switching `rolling` off
  // early doesn't cut the roll short.
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  useEffect(() => {
    if (!animate) return;
    timers.current.forEach(clearTimeout);
    setTumbling(true);
    playSfx('dice', { minGapMs: 200 });
    let prev = null;
    timers.current = FLICKS.map((at) =>
      setTimeout(() => {
        prev = randomFace(prev ?? value);
        setFace(prev);
      }, at)
    );
    timers.current.push(
      setTimeout(() => {
        setTumbling(false);
        playSfx('diceLand', { minGapMs: 120 });
      }, DIE_ROLL_MS)
    );
  }, [rolling]); // eslint-disable-line react-hooks/exhaustive-deps

  const shown = tumbling ? face : value;
  const pips = PIPS[shown] ?? [];
  const landed = !tumbling && rolling && !!value;

  return (
    <svg
      viewBox="0 0 60 60"
      className={`${className} flex-shrink-0 overflow-visible ${tumbling ? 'die-tumble' : landed ? 'die-land' : ''} ${dim ? 'opacity-40' : ''}`}
      role="img"
      aria-label={tumbling ? 'Rolling die' : label ?? (value ? `Die showing ${value}` : 'Hidden die')}
    >
      <rect
        x="3"
        y="3"
        width="54"
        height="54"
        rx="11"
        className={highlight && !tumbling ? 'fill-brass/25 stroke-brass' : 'fill-surface stroke-line'}
        strokeWidth={highlight && !tumbling ? 3.5 : 2.5}
      />
      {shown ? (
        pips.map((p) => (
          <circle key={p} cx={15 + (p % 3) * 15} cy={15 + Math.floor(p / 3) * 15} r="5" className={shown === 1 ? 'fill-lacquer' : 'fill-ink'} />
        ))
      ) : (
        <text x="30" y="38" textAnchor="middle" className="fill-muted font-display font-black" fontSize="22">
          ?
        </text>
      )}
    </svg>
  );
}
