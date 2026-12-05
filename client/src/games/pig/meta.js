import { lazy } from 'react';
import rules from './rules.js';

export default {
  id: 'pig',
  name: 'Pig',
  tagline: 'Push your luck: roll for points, bank them before a 1 wipes the turn',
  icon: '🐷',
  playerCountLabel: '2–6 Players',
  accentColor: 'maroon',
  hasBots: true, // shown on the hub; the server's meta.bots is the source of truth
  rules, // full rules for the Rules button
  Board: lazy(() => import('./Board.jsx')),
};
