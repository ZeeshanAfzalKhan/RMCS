import { lazy } from 'react';

export default {
  id: 'tictactoe',
  name: 'Tic-Tac-Toe',
  tagline: 'Classic 3×3 ink-on-parchment duel of X and O',
  icon: '⭕',
  playerCountLabel: '2 Players',
  accentColor: 'gold',
  hasBots: true, // shown on the hub; the server's meta.bots is the source of truth
  Board: lazy(() => import('./Board.jsx')),
};
