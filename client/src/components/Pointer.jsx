import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';

/** The element to point at: the first target whose `needs` (if any) is on the page. */
function findTarget(targets) {
  for (const { sel, needs } of targets) {
    if (needs && !document.querySelector(needs)) continue;
    const el = document.querySelector(sel);
    if (el) return el;
  }
  return null;
}

/**
 * A pulsing ring round the control a lesson is asking for. It follows the
 * element (boards resize, tokens move) and never catches taps. Purely visual:
 * the lesson text says what to do.
 */
export default function Pointer({ targets }) {
  const [box, setBox] = useState(null);

  useEffect(() => {
    const track = () => {
      const r = targets && findTarget(targets)?.getBoundingClientRect();
      const next = r && r.width > 0 ? { left: r.left, top: r.top, width: r.width, height: r.height } : null;
      setBox((old) => (JSON.stringify(old) === JSON.stringify(next) ? old : next));
    };
    track();
    const timer = setInterval(track, 120);
    return () => clearInterval(timer);
  }, [targets]);

  if (!box) return null;
  return createPortal(
    <span
      className="fixed z-30 pointer-events-none rounded-tile border-[3px] border-ink ring-4 ring-brass animate-pulse-soft"
      style={{ left: box.left - 3, top: box.top - 3, width: box.width + 6, height: box.height + 6 }}
      data-lesson-pointer=""
      aria-hidden="true"
    />,
    document.body
  );
}
