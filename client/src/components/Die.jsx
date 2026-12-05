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

/** How long a roll spins before it lands. Bots act ≥600 ms apart, so stay close to that. */
export const DIE_ROLL_MS = 900;

/*
 * A real die: opposite faces add up to 7. Each face's place on the cube, and
 * the cube rotation that turns that face towards the viewer.
 */
const FACE_PLACE = {
  1: 'rotateY(0deg)',
  6: 'rotateY(180deg)',
  3: 'rotateY(90deg)',
  4: 'rotateY(-90deg)',
  2: 'rotateX(90deg)',
  5: 'rotateX(-90deg)',
};
const SHOW = {
  1: { x: 0, y: 0 },
  6: { x: 0, y: 180 },
  3: { x: 0, y: -90 },
  4: { x: 0, y: 90 },
  2: { x: -90, y: 0 },
  5: { x: 90, y: 0 },
};

const reducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** Where a roll starts: the final pose plus about two turns and a random tilt, so it spins into place. */
function startPose(value) {
  const end = SHOW[value];
  const quarter = () => 90 * Math.floor(Math.random() * 4);
  return {
    x: end.x + 720 + quarter() + 25,
    y: end.y + 540 + quarter() - 20,
    z: (Math.random() < 0.5 ? -1 : 1) * (180 + quarter()),
  };
}
const pose = ({ x, y, z = 0 }) => `rotateX(${x}deg) rotateY(${y}deg) rotateZ(${z}deg)`;

/** One face's pips, drawn in SVG. */
function FacePips({ value }) {
  return (
    <svg viewBox="0 0 60 60" className="w-full h-full" aria-hidden="true">
      {(PIPS[value] ?? []).map((p) => (
        <circle key={p} cx={15 + (p % 3) * 15} cy={15 + Math.floor(p / 3) * 15} r="5.4" className={value === 1 ? 'fill-lacquer' : 'fill-ink'} />
      ))}
    </svg>
  );
}

/**
 * One six-sided die, drawn as a 3D cube. `value` null shows a blank (hidden)
 * die. Size it with `className` (e.g. "w-12 h-12"). `rolling` plays a roll:
 * when it mounts with `rolling`, or `rolling` turns on, the cube tumbles for
 * DIE_ROLL_MS and lands with `value` facing the viewer. Re-key the die per
 * roll to replay. `highlight` marks a die that counts, `dim` one that doesn't.
 */
export default function Die({ value, className = 'w-12 h-12', rolling = false, highlight = false, dim = false, label }) {
  const animate = rolling && !!value && !reducedMotion();
  // start: drawn at the tilted start pose · spin: turning to the final pose · rest: settled.
  const [phase, setPhase] = useState(animate ? 'start' : 'rest');
  const startRef = useRef(animate ? startPose(value) : null);
  const timers = useRef([]);
  const frames = useRef([]);

  useEffect(
    () => () => {
      timers.current.forEach(clearTimeout);
      frames.current.forEach(cancelAnimationFrame);
    },
    []
  );

  useEffect(() => {
    if (!animate) return;
    timers.current.forEach(clearTimeout);
    frames.current.forEach(cancelAnimationFrame);
    if (phase !== 'start') {
      startRef.current = startPose(value);
      setPhase('start');
    }
    playSfx('dice', { minGapMs: 200 });
    // Two frames, so the start pose is painted before the spin begins.
    frames.current = [
      requestAnimationFrame(() => {
        frames.current.push(requestAnimationFrame(() => setPhase('spin')));
      }),
    ];
    timers.current = [
      setTimeout(() => {
        setPhase('rest');
        playSfx('diceLand', { minGapMs: 120 });
      }, DIE_ROLL_MS + 40),
    ];
  }, [rolling]); // eslint-disable-line react-hooks/exhaustive-deps

  const tumbling = phase !== 'rest';
  const landed = !tumbling && rolling && !!value;
  const ariaLabel = tumbling ? 'Rolling die' : label ?? (value ? `Die showing ${value}` : 'Hidden die');
  const faceTone = highlight && !tumbling ? 'bg-brass/25 border-brass' : 'bg-surface border-line';

  // A hidden die (value unknown) stays a flat tile with a question mark.
  if (!value) {
    return (
      <svg viewBox="0 0 60 60" className={`${className} flex-shrink-0 ${dim ? 'opacity-40' : ''}`} role="img" aria-label={ariaLabel}>
        <rect x="3" y="3" width="54" height="54" rx="11" className="fill-surface stroke-line" strokeWidth="2.5" />
        <text x="30" y="38" textAnchor="middle" className="fill-muted font-display font-black" fontSize="22">
          ?
        </text>
      </svg>
    );
  }

  const transform = pose(phase === 'start' ? startRef.current : SHOW[value]);

  return (
    <span
      className={`inline-block ${className} flex-shrink-0 ${tumbling ? 'die-toss' : landed ? 'die-land' : ''} ${dim ? 'opacity-40' : ''}`}
      style={{ containerType: 'size' }}
      role="img"
      aria-label={ariaLabel}
    >
      <span className="block w-full h-full" style={{ perspective: '420cqw' }}>
        <span
          className="relative block w-full h-full"
          style={{
            transformStyle: 'preserve-3d',
            transform,
            transition: phase === 'spin' ? `transform ${DIE_ROLL_MS}ms cubic-bezier(0.3, 0.55, 0.3, 1)` : 'none',
          }}
        >
          {[1, 2, 3, 4, 5, 6].map((f) => (
            <span
              key={f}
              className={`absolute block inset-0 rounded-[18%] border-[2.5px] ${faceTone} shadow-[inset_-2px_-3px_6px_rgb(0_0_0/0.16),inset_2px_2px_4px_rgb(255_255_255/0.25)]`}
              style={{ transform: `${FACE_PLACE[f]} translateZ(50cqw)`, backfaceVisibility: 'hidden' }}
            >
              <FacePips value={f} />
            </span>
          ))}
        </span>
      </span>
    </span>
  );
}
