import { useEffect } from 'react';

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

let inertCount = 0;

/** Make the app behind a modal inert (unreachable by Tab and screen readers). */
function setAppInert(on) {
  const root = document.getElementById('root');
  if (!root) return;
  inertCount = Math.max(0, inertCount + (on ? 1 : -1));
  if (inertCount > 0) {
    root.setAttribute('inert', '');
    root.setAttribute('aria-hidden', 'true'); // for browsers without inert
  } else {
    root.removeAttribute('inert');
    root.removeAttribute('aria-hidden');
  }
}

/**
 * Keep Tab / Shift+Tab inside `ref` while `active`, and make the app behind
 * it inert, so the page behind a modal can't be reached by keyboard or by a
 * screen reader's browse mode. The dialog must be portalled outside #root.
 */
export default function useFocusTrap(ref, active = true) {
  // Modals are portalled to <body>, outside #root, so #root can go inert.
  useEffect(() => {
    if (!active) return undefined;
    setAppInert(true);
    return () => setAppInert(false);
  }, [active]);

  useEffect(() => {
    if (!active) return undefined;
    const onKey = (e) => {
      if (e.key !== 'Tab' || !ref.current) return;
      const items = [...ref.current.querySelectorAll(FOCUSABLE)].filter((el) => el.offsetParent !== null);
      if (!items.length) {
        e.preventDefault();
        ref.current.focus();
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      const inside = ref.current.contains(document.activeElement);
      if (e.shiftKey && (document.activeElement === first || !inside || document.activeElement === ref.current)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (document.activeElement === last || !inside)) {
        e.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [ref, active]);
}
