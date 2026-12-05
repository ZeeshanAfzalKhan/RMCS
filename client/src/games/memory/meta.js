import { lazy } from 'react';
import rules from './rules.js';

export default {
  id: 'memory',
  name: 'Memory Match',
  tagline: 'Turn two cards, remember every motif and collect the most pairs',
  icon: '🃏',
  playerCountLabel: '2–6 Players',
  accentColor: 'gold',
  hasBots: true, // shown on the hub; the server's meta.bots is the source of truth
  rules, // full rules for the Rules button
  Board: lazy(() => import('./Board.jsx')),
};
