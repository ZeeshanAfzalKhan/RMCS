import { lazy } from 'react';
import rules from './rules.js';

export default {
  id: 'liarsdice',
  name: "Liar's Dice",
  tagline: 'Hide your dice under the cup, bid boldly, and call out the liar',
  icon: '🎲',
  playerCountLabel: '2–6 Players',
  accentColor: 'gold',
  hasBots: true, // shown on the hub; the server's meta.bots is the source of truth
  rules, // full rules for the Rules button
  Board: lazy(() => import('./Board.jsx')),
};
