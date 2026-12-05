import { lazy } from 'react';
import rules from './rules.js';

export default {
  id: 'mancala',
  name: 'Mancala',
  tagline: 'Sow seeds round a carved board, capture across it, fill your store',
  icon: '🫘',
  playerCountLabel: '2 Players',
  accentColor: 'gold',
  hasBots: true, // shown on the hub; the server's meta.bots is the source of truth
  rules, // full rules for the Rules button
  Board: lazy(() => import('./Board.jsx')),
};
