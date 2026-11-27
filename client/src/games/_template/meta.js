import { lazy } from 'react';

/**
 * Template client metadata.
 * Copy this folder to `client/src/games/<your-game-id>/`
 * and register this default export in `client/src/games/registry.js`.
 */
export default {
  id: 'my-game', // Must match server `meta.id`
  name: 'My Game',
  tagline: 'Short one-line description shown on the Hub card',
  icon: '🎮',
  playerCountLabel: '2–4 Players',
  accentColor: 'maroon',
  Board: lazy(() => import('./Board.jsx')),
};
