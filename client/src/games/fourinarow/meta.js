import { lazy } from 'react';
import rules from './rules.js';

export default {
  id: 'fourinarow',
  name: 'Drop Four',
  tagline: 'Gravity duel: drop discs down the columns and stack up four in a line',
  icon: '🔴',
  playerCountLabel: '2 Players',
  accentColor: 'maroon',
  hasBots: true, // shown on the hub; the server's meta.bots is the source of truth
  rules, // full rules for the Rules button
  Board: lazy(() => import('./Board.jsx')),
};
