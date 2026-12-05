import { lazy } from 'react';
import rules from './rules.js';

export default {
  id: 'seabattle',
  name: 'Sea Battle',
  tagline: 'Hide your fleet, call your shots and sink every enemy ship first',
  icon: '⚓',
  playerCountLabel: '2 Players',
  accentColor: 'peacock',
  hasBots: true, // shown on the hub; the server's meta.bots is the source of truth
  rules, // full rules for the Rules button
  Board: lazy(() => import('./Board.jsx')),
};
