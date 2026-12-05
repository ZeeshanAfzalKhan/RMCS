import * as rmcs from './rmcs/index.js';
import * as tictactoe from './tictactoe/index.js';
import * as dotsandboxes from './dotsandboxes/index.js';
import * as bingo from './bingo/index.js';
import * as snakesladders from './snakesladders/index.js';
import * as liarsdice from './liarsdice/index.js';
import * as seabattle from './seabattle/index.js';
import * as memory from './memory/index.js';
import * as fourinarow from './fourinarow/index.js';
import * as gomoku from './gomoku/index.js';
import * as reversi from './reversi/index.js';
import * as checkers from './checkers/index.js';
import * as mancala from './mancala/index.js';
import * as pig from './pig/index.js';
import * as ludo from './ludo/index.js';

const GAMES = [rmcs, tictactoe, dotsandboxes, bingo, fourinarow, gomoku, reversi, checkers, mancala, pig, ludo, snakesladders, liarsdice, seabattle, memory];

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
