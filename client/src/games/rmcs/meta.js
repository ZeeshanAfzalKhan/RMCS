import { lazy } from 'react';

export default {
  id: 'rmcs',
  name: 'Raja · Mantri · Chor · Sipahi',
  tagline: 'The classic Indian chit game of deduction & bluffing',
  icon: '👑',
  playerCountLabel: '4 Players',
  accentColor: 'maroon',
  Board: lazy(() => import('./Board.jsx')),
};
