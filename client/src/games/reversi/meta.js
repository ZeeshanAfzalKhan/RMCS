import { lazy } from 'react';
import rules from './rules.js';

export default {
  id: 'reversi',
  name: 'Reversi',
  tagline: 'Outflank and flip: own the most discs when the board fills',
  icon: '⚪',
  playerCountLabel: '2 Players',
  accentColor: 'peacock',
  hasBots: true, // shown on the hub; the server's meta.bots is the source of truth
  rules, // full rules for the Rules button
  Board: lazy(() => import('./Board.jsx')),
};
