import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { getGame, listGames } from '../games/index.js';

describe('Game Registry Contract', () => {
  it('lists all registered games with valid meta', () => {
    const games = listGames();
    assert.ok(games.length >= 2);

    const ids = new Set();
    for (const meta of games) {
      assert.equal(typeof meta.id, 'string');
      assert.ok(meta.id.length > 0);
      assert.ok(!ids.has(meta.id), `Duplicate game id: ${meta.id}`);
      ids.add(meta.id);

      assert.equal(typeof meta.name, 'string');
      assert.equal(typeof meta.tagline, 'string');
      assert.equal(typeof meta.icon, 'string');
      assert.equal(typeof meta.minPlayers, 'number');
      assert.equal(typeof meta.maxPlayers, 'number');
      assert.ok(meta.minPlayers >= 2);
      assert.ok(meta.maxPlayers >= meta.minPlayers);
    }
  });

  it('every registered game implements init, handleAction, and viewFor', () => {
    for (const meta of listGames()) {
      const game = getGame(meta.id);
      assert.ok(game);
      assert.equal(typeof game.init, 'function');
      assert.equal(typeof game.handleAction, 'function');
      assert.equal(typeof game.viewFor, 'function');

      const players = Array.from({ length: meta.minPlayers }, (_, i) => ({
        id: `p${i + 1}`,
        name: `Player${i + 1}`,
      }));

      const state = game.init(players);
      assert.ok(state && typeof state === 'object');

      const view = game.viewFor(state, players[0].id);
      assert.ok(view && typeof view === 'object');

      // Unknown action must return { error } without throwing
      const bad = game.handleAction(state, players[0].id, { type: '__unknown__' });
      assert.ok(bad && typeof bad.error === 'string');
    }
  });

  it('RMCS viewFor never leaks other players roles before RESULT', () => {
    const rmcs = getGame('rmcs');
    const players = [
      { id: 'p1', name: 'A' },
      { id: 'p2', name: 'B' },
      { id: 'p3', name: 'C' },
      { id: 'p4', name: 'D' },
    ];
    const state = rmcs.init(players);
    const view = rmcs.viewFor(state, 'p1');

    assert.equal(view.roleMap, undefined);
    assert.equal(view.roundResult, null);
    assert.ok(['Raja', 'Mantri', 'Sipahi', 'Chor'].includes(view.myRole));
  });
});
