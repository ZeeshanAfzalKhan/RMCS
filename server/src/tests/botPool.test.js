import { describe, it, after } from 'node:test';
import assert from 'node:assert/strict';
import { computeBotAction, closeBotPool, POOL_SIZE } from '../botPool.js';
import * as tictactoe from '../games/tictactoe/index.js';

describe('bot worker pool', { skip: POOL_SIZE === 0 && 'BOT_WORKERS=0' }, () => {
  after(() => closeBotPool());

  it('computes a legal move off the main thread', async () => {
    const state = tictactoe.init([{ id: 'p1', name: 'A' }, { id: 'p2', name: 'B' }]);
    const actor = state.turnPlayerId;
    const action = await computeBotAction('tictactoe', tictactoe.viewFor(state, actor), actor, 'hard');
    const res = tictactoe.handleAction(state, actor, action);
    assert.equal(res.error, undefined);
  });

  it('rejects (instead of hanging) when the game has no bot', async () => {
    await assert.rejects(computeBotAction('rmcs', {}, 'p1', 'easy'), /No bot/);
  });
});
