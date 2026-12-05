import { useCallback, useRef, useState } from 'react';

/**
 * Wraps a board's `send(type, payload)` with in-flight bookkeeping.
 *
 * - `submitting` is true while a request is outstanding (use it for UI state).
 * - `act(type, payload)` sends the action and resolves to the server response.
 *   If a request is already in flight it does nothing and resolves to null.
 *   A ref backs the in-flight check, so two calls in the same tick can't both
 *   send, and `submitting` is always cleared, even if `send` throws.
 */
export default function useGameAction(send) {
  const [submitting, setSubmitting] = useState(false);
  const inFlight = useRef(false);

  const act = useCallback(
    async (type, payload) => {
      if (inFlight.current) return null;
      inFlight.current = true;
      setSubmitting(true);
      try {
        return await send(type, payload);
      } finally {
        inFlight.current = false;
        setSubmitting(false);
      }
    },
    [send]
  );

  return { submitting, act };
}
