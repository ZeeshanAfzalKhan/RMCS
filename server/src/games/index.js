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
