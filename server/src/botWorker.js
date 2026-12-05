/**
 * Worker thread that runs bot searches off the main event loop. A hard bot
 * can think for ~100–150 ms; on the main thread that would freeze every
 * other room for as long. Receives { id, gameId, view, botId, difficulty }
 * and replies { id, action } or { id, error }.
 */
import { parentPort } from 'worker_threads';
import { getGame } from './games/index.js';

parentPort.on('message', ({ id, gameId, view, botId, difficulty }) => {
  try {
    const game = getGame(gameId);
    if (typeof game?.botAction !== 'function') throw new Error(`No bot for game ${gameId}`);
    const action = game.botAction(view, botId, difficulty, Math.random);
    parentPort.postMessage({ id, action });
  } catch (err) {
    parentPort.postMessage({ id, error: err?.stack || String(err) });
  }
});
