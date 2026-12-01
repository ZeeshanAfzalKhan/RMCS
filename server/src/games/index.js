import * as rmcs from './rmcs/index.js';
import * as tictactoe from './tictactoe/index.js';
import * as dotsandboxes from './dotsandboxes/index.js';

const GAMES = [rmcs, tictactoe, dotsandboxes];

const registry = new Map();

function validatePlugin(game) {
  if (!game?.meta?.id || typeof game.meta.id !== 'string') {
    throw new Error('Game plugin missing meta.id');
  }
  if (typeof game.meta.minPlayers !== 'number' || typeof game.meta.maxPlayers !== 'number') {
    throw new Error(`Game plugin ${game.meta.id} missing minPlayers/maxPlayers`);
  }
  if (typeof game.init !== 'function') {
    throw new Error(`Game plugin ${game.meta.id} missing init()`);
  }
  if (typeof game.handleAction !== 'function') {
    throw new Error(`Game plugin ${game.meta.id} missing handleAction()`);
  }
  if (typeof game.viewFor !== 'function') {
    throw new Error(`Game plugin ${game.meta.id} missing viewFor()`);
  }
  validateBots(game);
}

/** Optional bot support: `botAction` and `meta.bots` must come together and be valid. */
export function validateBots(game) {
  const hasHook = typeof game.botAction === 'function';
  const bots = game.meta.bots;
  if (!hasHook && !bots) return;
  if (hasHook !== !!bots?.supported) {
    throw new Error(`Game plugin ${game.meta.id}: botAction() and meta.bots.supported must be set together`);
  }
  if (
    !Array.isArray(bots.difficulties) ||
    bots.difficulties.length === 0 ||
    !bots.difficulties.every((d) => typeof d === 'string') ||
    !bots.difficulties.includes(bots.default)
  ) {
    throw new Error(`Game plugin ${game.meta.id}: meta.bots needs difficulties[] including default`);
  }
}

for (const game of GAMES) {
  validatePlugin(game);
  if (registry.has(game.meta.id)) {
    throw new Error(`Duplicate game id: ${game.meta.id}`);
  }
  registry.set(game.meta.id, game);
}

export function getGame(gameId) {
  return registry.get(gameId) ?? null;
}

export function hasGame(gameId) {
  return registry.has(gameId);
}

export function listGames() {
  return [...registry.values()].map((g) => ({ ...g.meta }));
}
