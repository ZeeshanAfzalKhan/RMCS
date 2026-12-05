import { lazy } from 'react';
import rules from './rules.js';

export default {
  id: 'rmcs',
  name: 'Raja · Mantri · Chor · Sipahi',
  tagline: 'The classic Indian chit game of deduction & bluffing',
  icon: '👑',
  playerCountLabel: '4 Players',
  accentColor: 'maroon',
  rules, // full rules for the Rules button
  Board: lazy(() => import('./Board.jsx')),
};
