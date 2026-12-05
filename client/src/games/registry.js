import rmcs from './rmcs/meta.js';
import tictactoe from './tictactoe/meta.js';
import dotsandboxes from './dotsandboxes/meta.js';
import bingo from './bingo/meta.js';
import snakesladders from './snakesladders/meta.js';
import liarsdice from './liarsdice/meta.js';
import seabattle from './seabattle/meta.js';
import memory from './memory/meta.js';
import fourinarow from './fourinarow/meta.js';
import gomoku from './gomoku/meta.js';
import reversi from './reversi/meta.js';
import checkers from './checkers/meta.js';
import mancala from './mancala/meta.js';
import pig from './pig/meta.js';
import ludo from './ludo/meta.js';

export const GAME_REGISTRY = [rmcs, tictactoe, dotsandboxes, bingo, fourinarow, gomoku, reversi, checkers, mancala, pig, ludo, snakesladders, liarsdice, seabattle, memory];

export function listClientGames() {
  return GAME_REGISTRY;
}

export function getClientGame(gameId) {
  return GAME_REGISTRY.find((g) => g.id === gameId) ?? null;
}
