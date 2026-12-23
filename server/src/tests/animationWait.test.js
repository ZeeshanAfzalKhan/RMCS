import { describe, it, beforeEach, afterEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import { animationWait, BOT_DELAY_MIN_MS, scheduleBotTurn } from '../botRunner.js';
import { DICE_ROLL_MS, READ_MS } from '../games/shared/animation.js';
import * as pig from '../games/pig/index.js';
import * as ludo from '../games/ludo/index.js';
import * as snakes from '../games/snakesladders/index.js';
import * as liars from '../games/liarsdice/index.js';

const players = [{ id: 'a' }, { id: 'b' }];

describe('bots wait for client animations (botWaitMs)', () => {
  it('animationWait reads botWaitMs, ignores bad values and caps long waits', () => {
    assert.equal(animationWait(null), 0);
    assert.equal(animationWait({}), 0);
    assert.equal(animationWait({ botWaitMs: 'x' }), 0);
    assert.equal(animationWait({ botWaitMs: -5 }), 0);
    assert.equal(animationWait({ botWaitMs: 1300 }), 1300);
    assert.equal(animationWait({ botWaitMs: 60_000 }), 4000);
  });

  it('Pig: a roll waits for the die to land, a hold does not', () => {
    let state = pig.init(players);
    const actor = state.turnPlayerId;
    let res = pig.handleAction(state, actor, { type: 'roll' });
    assert.equal(res.state.botWaitMs, DICE_ROLL_MS + READ_MS);
    // Roll until it isn't a bust, then hold.
    state = pig.init(players);
    for (let i = 0; i < 50; i++) {
      res = pig.handleAction(state, state.turnPlayerId, { type: 'roll' });
      if (res.state.turnTotal > 0) break;
      state = res.state;
    }
    const held = pig.handleAction(res.state, res.state.turnPlayerId, { type: 'hold' });
    assert.equal(held.state.botWaitMs, 0);
  });

  it('Ludo: a roll waits for the die; a move waits for the token to walk', () => {
    const state = ludo.init(players);
    const actor = state.turnPlayerId;
    const rolled = ludo.handleAction(state, actor, { type: 'roll' });
    assert.equal(rolled.state.botWaitMs, DICE_ROLL_MS + READ_MS);
    if (rolled.state.phase === 'MOVE') {
      const moved = ludo.handleAction(rolled.state, actor, { type: 'move', payload: { token: rolled.state.movable[0] } });
      const ev = moved.state.lastEvent;
      const steps = ev.from < 0 ? 1 : ev.to - ev.from;
      assert.ok(moved.state.botWaitMs >= steps * 150, `waits ${moved.state.botWaitMs}ms for ${steps} steps`);
    }
  });

  it('Snakes & Ladders: a roll waits for the die and the pawn', () => {
    const state = snakes.init(players);
    const actor = state.playerOrder[state.turnIndex];
    const res = snakes.handleAction(state, actor, { type: 'roll' });
    assert.ok(res.state.botWaitMs >= DICE_ROLL_MS + 650);
  });

  it("Liar's Dice: a bid needs no wait, a call waits for the new hand's dice", () => {
    const state = liars.init(players);
    const actor = state.playerOrder[state.turnIndex];
    const bid = liars.handleAction(state, actor, { type: 'bid', payload: { quantity: 1, face: 3 } });
    assert.equal(bid.state.botWaitMs, 0);
    const next = bid.state.playerOrder[bid.state.turnIndex];
    const call = liars.handleAction(bid.state, next, { type: 'call' });
    assert.equal(call.state.botWaitMs, DICE_ROLL_MS + READ_MS);
  });

  it('errors pass through, and views never expose botWaitMs', () => {
    const state = pig.init(players);
    assert.ok(pig.handleAction(state, 'nobody', { type: 'roll' }).error);
    for (const game of [pig, ludo, snakes, liars]) {
      const s = { ...game.init(players), botWaitMs: 1234 };
      assert.equal(game.viewFor(s, 'a').botWaitMs, undefined);
    }
  });
});

describe('bot scheduler honours botWaitMs (fake timers)', () => {
  beforeEach(() => mock.timers.enable({ apis: ['setTimeout'] }));
  afterEach(() => mock.timers.reset());

  it('waits for the animation when it is longer than the normal delay', () => {
    const game = {
      botAction: () => ({ type: 'go' }),
      viewFor: (s) => s,
    };
    const room = {
      code: 'WAIT',
      phase: 'PLAYING',
      paused: false,
      players: new Map([['bot', { id: 'bot', isBot: true, difficulty: 'easy' }]]),
      gameState: { turnPlayerId: 'bot', botWaitMs: 2000 },
      botTimer: null,
      botTimerFor: null,
    };
    const calls = [];
    const apply = (r, id, action) => {
      calls.push(action);
      return { ok: true };
    };
    assert.equal(scheduleBotTurn(room, game, apply, { rng: () => 0 }), true);
    mock.timers.tick(BOT_DELAY_MIN_MS);
    assert.equal(calls.length, 0, 'not at the normal minimum delay');
    mock.timers.tick(2000 - BOT_DELAY_MIN_MS);
    assert.equal(calls.length, 1, 'once the animation has finished');
  });
});
