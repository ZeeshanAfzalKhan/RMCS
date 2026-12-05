import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as game from '../games/snakesladders/index.js';
import { seededRng } from './seededRng.js';

const players = (k) => Array.from({ length: k }, (_, i) => ({ id: `p${i + 1}` }));

function playRace(k, seed, exactFinish) {
  const rng = seededRng(seed);
  let s = { ...game.init(players(k), null, { exactFinish }), seed };
  let guard = 0;
  while (s.phase !== 'RESULT') {
    assert.ok(guard++ < 20_000, 'runaway race');
    const pid = game.currentActors(s)[0];
    const action = game.botAction(game.viewFor(s, pid), pid, 'normal', rng);
    assert.deepEqual(action, { type: 'roll' });
    const res = game.handleAction(s, pid, action);
    assert.equal(res.error, undefined, res.error);
    s = res.state;
  }
  return s;
}

describe('Snakes & Ladders bot', () => {
  it('rolls only on its own turn while playing', () => {
    const s = game.init(players(2));
    const actor = game.currentActors(s)[0];
    const other = s.playerOrder.find((p) => p !== actor);
    assert.deepEqual(game.botAction(game.viewFor(s, actor), actor, 'normal', Math.random), { type: 'roll' });
    assert.equal(game.botAction(game.viewFor(s, other), other, 'normal', Math.random), null);
    assert.equal(game.botAction(game.viewFor({ ...s, phase: 'RESULT' }, actor), actor, 'normal', Math.random), null);
    assert.equal(game.botAction(null, actor), null);
  });

  it('bot-only games (2–6 bots, several fixed seeds) always finish with legal actions only', () => {
    for (let k = 2; k <= 6; k++) {
      for (const seed of [1, 7, 42, 1234]) {
        for (const exactFinish of [true, false]) {
          const end = playRace(k, seed * 31 + k, exactFinish);
          assert.equal(end.positions[end.winnerId], 100);
          assert.equal(end.scores.get(end.winnerId), 1);
        }
      }
    }
  });
});
