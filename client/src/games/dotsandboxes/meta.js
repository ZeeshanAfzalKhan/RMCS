import { lazy } from 'react';
import rules from './rules.js';

export default {
  id: 'dotsandboxes',
  name: 'Dots & Boxes',
  tagline: 'Draw edges to claim squares — complete a box to move again',
  icon: '🔲',
  playerCountLabel: '2–4 Players',
  accentColor: 'maroon',
  hasBots: true, // shown on the hub; the server's meta.bots is the source of truth
  rules, // full rules for the Rules button
  Board: lazy(() => import('./Board.jsx')),
};
