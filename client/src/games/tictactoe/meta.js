import { lazy } from 'react';
import rules from './rules.js';

export default {
  id: 'tictactoe',
  name: 'Tic-Tac-Toe',
  tagline: 'Ink-on-parchment duel of X and O, on the classic 3×3 or a tougher 4×4',
  icon: '⭕',
  playerCountLabel: '2 Players',
  accentColor: 'gold',
  hasBots: true, // shown on the hub; the server's meta.bots is the source of truth
  rules, // full rules for the Rules button
  Board: lazy(() => import('./Board.jsx')),
};
