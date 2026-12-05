import { lazy } from 'react';
import rules from './rules.js';

export default {
  id: 'bingo',
  name: 'Bingo',
  tagline: 'Arrange 1 to 25 in secret, take turns calling numbers, spell B-I-N-G-O first',
  icon: '🎱',
  playerCountLabel: '2–6 Players',
  accentColor: 'peacock',
  hasBots: true, // shown on the hub; the server's meta.bots is the source of truth
  rules, // full rules for the Rules button
  Board: lazy(() => import('./Board.jsx')),
};
