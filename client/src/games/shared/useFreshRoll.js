import { useEffect, useState } from 'react';
import { DIE_ROLL_MS } from '../../components/Die.jsx';

/**
 * True while the die for roll `rollKey` is still tumbling (DIE_ROLL_MS after
 * the key changes), so a board can hold back text that would give the roll
 * away. Compared during render, so the first frame of a new roll is covered.
 * False on first mount: a roll that happened before the page opened is old news.
 */
export default function useFreshRoll(rollKey, ms = DIE_ROLL_MS) {
  const [settled, setSettled] = useState(rollKey);
  useEffect(() => {
    if (rollKey === settled) return undefined;
    const t = setTimeout(() => setSettled(rollKey), ms);
    return () => clearTimeout(t);
  }, [rollKey, settled, ms]);
  return rollKey !== settled;
}
