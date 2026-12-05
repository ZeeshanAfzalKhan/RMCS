import { lazy } from 'react';
import rules from './rules.js';

export default {
  id: 'gomoku',
  name: 'Gomoku',
  tagline: 'Go-board strategy: place stones anywhere on a wide grid and build five in a line',
  icon: '⚫',
  playerCountLabel: '2 Players',
  accentColor: 'peacock',
  hasBots: true, // shown on the hub; the server's meta.bots is the source of truth
  rules, // full rules for the Rules button
  Board: lazy(() => import('./Board.jsx')),
};
