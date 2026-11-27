import { lazy } from 'react';

export default {
  id: 'dotsandboxes',
  name: 'Dots & Boxes',
  tagline: 'Draw edges to claim squares — complete a box to move again',
  icon: '🔲',
  playerCountLabel: '2–4 Players',
  accentColor: 'maroon',
  Board: lazy(() => import('./Board.jsx')),
};
