import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { getGame, listGames } from '../games/index.js';

const CLIENT_GAMES = fileURLToPath(new URL('../../../client/src/games/', import.meta.url));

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

  it('bot-enabled games declare valid meta.bots and their bot move is accepted', () => {
    for (const meta of listGames()) {
      const game = getGame(meta.id);
      if (typeof game.botAction !== 'function') {
        assert.equal(meta.bots, undefined, `${meta.id} declares bots without botAction`);
        continue;
      }
      assert.equal(meta.bots.supported, true);
      assert.ok(Array.isArray(meta.bots.difficulties) && meta.bots.difficulties.length > 0);
      assert.ok(meta.bots.difficulties.includes(meta.bots.default));

      const players = Array.from({ length: meta.minPlayers }, (_, i) => ({ id: `p${i + 1}` }));
      for (const difficulty of meta.bots.difficulties) {
        const state = game.init(players);
        const actor =
          typeof game.currentActors === 'function'
            ? game.currentActors(state)[0]
            : state.turnPlayerId ?? state.playerOrder[state.turnIndex];
        const action = game.botAction(game.viewFor(state, actor), actor, difficulty, Math.random);
        const res = game.handleAction(state, actor, action);
        assert.equal(res.error, undefined, `${meta.id}/${difficulty}: ${res.error}`);
      }
    }
  });

  it('RMCS has no bot option', () => {
    const rmcs = getGame('rmcs');
    assert.equal(rmcs.botAction, undefined);
    assert.equal(rmcs.meta.bots, undefined);
  });

  it('every game has a client plugin with the same name and a rules sheet', () => {
    for (const meta of listGames()) {
      const dir = `${CLIENT_GAMES}${meta.id}/`;
      assert.ok(fs.existsSync(`${dir}Board.jsx`), `${meta.id}: missing client Board.jsx`);
      const clientMeta = fs.readFileSync(`${dir}meta.js`, 'utf8');
      const nameLine = clientMeta.split(/\r?\n/).find((l) => l.trim().startsWith('name:')) ?? '';
      assert.ok(nameLine.includes(meta.name), `${meta.id}: client name differs from server name "${meta.name}"`);
      assert.ok(clientMeta.includes("import rules from './rules.js'") && /^\s*rules,/m.test(clientMeta), `${meta.id}: client meta does not pass rules`);
      const rules = fs.readFileSync(`${dir}rules.js`, 'utf8');
      assert.ok(rules.includes('"goal"') || rules.includes('goal:'), `${meta.id}: rules.js has no goal`);
    }
  });
});
