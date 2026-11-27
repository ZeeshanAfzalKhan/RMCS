import rmcs from './rmcs/meta.js';
import tictactoe from './tictactoe/meta.js';
import dotsandboxes from './dotsandboxes/meta.js';

export const GAME_REGISTRY = [rmcs, tictactoe, dotsandboxes];

export function listClientGames() {
  return GAME_REGISTRY;
}

export function getClientGame(gameId) {
  return GAME_REGISTRY.find((g) => g.id === gameId) ?? null;
}
