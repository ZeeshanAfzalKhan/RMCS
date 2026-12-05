import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';

/**
 * A client-side route change doesn't move focus or tell a screen reader
 * anything. After each navigation (not the first load), move focus to the new
 * screen's <h1>, falling back to <main>, so keyboard and screen-reader users
 * start at the top of what just appeared.
 */
export default function RouteFocus() {
  const { pathname } = useLocation();
  const first = useRef(true);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return undefined;
    }
    // Wait a frame (lazy boards and lobbies render after the route switch).
    const id = requestAnimationFrame(() => {
      const target = document.querySelector('#root h1') ?? document.querySelector('#root main');
      if (!target) return;
      if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
      target.classList.add('outline-none');
      target.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(id);
  }, [pathname]);

  return null;
}
