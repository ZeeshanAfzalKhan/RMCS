import { lazy } from 'react';
import rules from './rules.js';

export default {
  id: 'snakesladders',
  name: 'Snakes & Ladders',
  tagline: 'Roll, climb the brass ladders, dodge the snakes, reach 100 first',
  icon: '🐍',
  playerCountLabel: '2–6 Players',
  accentColor: 'gold',
  hasBots: true, // shown on the hub; the server's meta.bots is the source of truth
  rules, // full rules for the Rules button
  Board: lazy(() => import('./Board.jsx')),
};
