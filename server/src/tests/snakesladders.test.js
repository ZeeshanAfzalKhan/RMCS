import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as game from '../games/snakesladders/index.js';
import { LADDERS, SNAKES, FINISH, resolveMove, squareToCell } from '../games/snakesladders/engine.js';
import { rollDice } from '../games/shared/random.js';
import { validateBots } from '../games/index.js';

const players = (k) => Array.from({ length: k }, (_, i) => ({ id: `p${i + 1}`, name: `P${i + 1}` }));

/** The first seed whose next rolls are exactly `values`. */
function seedFor(...values) {
  for (let seed = 1; seed < 5_000_000; seed++) {
    const rolled = rollDice(seed, values.length).values;
    if (rolled.every((v, i) => v === values[i])) return seed;
  }
  throw new Error(`no seed for ${values}`);
}

function roll(state, pid) {
  const res = game.handleAction(state, pid, { type: 'roll' });
  assert.equal(res.error, undefined, `roll by ${pid} rejected: ${res.error}`);
  return res.state;
}

const roller = (s) => s.playerOrder[s.turnIndex];

/** A 2-player state with p1 to roll from `pos`, and the next rolls fixed. */
function setup({ pos = 0, rolls = [], exactFinish = true, k = 2 } = {}) {
  const s = game.init(players(k), null, { exactFinish });
  return {
    ...s,
    turnIndex: 0,
    positions: { ...s.positions, p1: pos },
    turnStart: pos,
    seed: rolls.length ? seedFor(...rolls) : s.seed,
  };
}

describe('Snakes & Ladders contract', () => {
  it('has valid meta, bots and an exact-finish option', () => {
    const { meta } = game;
    assert.equal(meta.id, 'snakesladders');
    assert.equal(typeof meta.name, 'string');
    assert.equal(typeof meta.tagline, 'string');
    assert.equal(typeof meta.icon, 'string');
    assert.equal(meta.minPlayers, 2);
    assert.equal(meta.maxPlayers, 6);
    assert.deepEqual(meta.bots, { supported: true, difficulties: ['normal'], default: 'normal' });
    const opt = meta.options.find((o) => o.id === 'exactFinish');
    assert.deepEqual(opt.choices, [true, false]);
    assert.equal(opt.default, true);
    assert.equal(opt.choiceLabels.true, 'Exact roll');
    assert.equal(opt.choiceLabels.false, 'Any roll');
    assert.doesNotThrow(() => validateBots(game));
  });

  it('init with no options, viewFor and unknown actions behave', () => {
    const s = game.init(players(2));
    assert.equal(s.exactFinish, true);
    const view = game.viewFor(s, 'p1');
    assert.ok(view && typeof view === 'object');
    const bad = game.handleAction(s, 'p1', { type: '__unknown__' });
    assert.equal(typeof bad.error, 'string');
    assert.equal(typeof game.handleAction(s, 'p1', null).error, 'string');
  });

  it("each bot difficulty's opening action is accepted", () => {
    for (const difficulty of game.meta.bots.difficulties) {
      const s = game.init(players(2));
      const actor = game.currentActors(s)[0];
      const action = game.botAction(game.viewFor(s, actor), actor, difficulty, Math.random);
      assert.equal(game.handleAction(s, actor, action).error, undefined);
    }
  });
});

describe('Snakes & Ladders board', () => {
  it('has no chains, no ladder from 1 and no snake on 100', () => {
    const starts = new Set([...Object.keys(LADDERS), ...Object.keys(SNAKES)].map(Number));
    assert.equal(starts.size, Object.keys(LADDERS).length + Object.keys(SNAKES).length);
    for (const end of [...Object.values(LADDERS), ...Object.values(SNAKES)]) assert.ok(!starts.has(end));
    for (const [a, b] of Object.entries(LADDERS)) assert.ok(b > Number(a) && Number(a) > 1 && b <= FINISH);
    for (const [a, b] of Object.entries(SNAKES)) assert.ok(b < Number(a) && Number(a) < FINISH && b >= 1);
    assert.equal(LADDERS[1], undefined);
    assert.equal(SNAKES[100], undefined);
  });

  it('numbers squares boustrophedon from the bottom-left', () => {
    assert.deepEqual(squareToCell(1), { row: 0, col: 0 });
    assert.deepEqual(squareToCell(10), { row: 0, col: 9 });
    assert.deepEqual(squareToCell(11), { row: 1, col: 9 });
    assert.deepEqual(squareToCell(20), { row: 1, col: 0 });
    assert.deepEqual(squareToCell(100), { row: 9, col: 0 });
  });

  it('resolves ladders, snakes, exact bounce and any-roll finish', () => {
    assert.deepEqual(resolveMove(0, 4), { to: 14, via: 'ladder', landed: 4, bounced: false });
    assert.deepEqual(resolveMove(14, 3), { to: 7, via: 'snake', landed: 17, bounced: false });
    assert.deepEqual(resolveMove(97, 5, true), { to: 97, via: null, landed: 97, bounced: true });
    assert.deepEqual(resolveMove(97, 5, false), { to: 100, via: null, landed: 100, bounced: false });
  });
});

describe('Snakes & Ladders plugin', () => {
  it('climbs a ladder and passes the turn', () => {
    let s = setup({ pos: 0, rolls: [4] });
    s = roll(s, 'p1');
    assert.equal(s.positions.p1, 14);
    assert.deepEqual(s.lastRoll, { playerId: 'p1', value: 4, from: 0, to: 14, via: 'ladder', bounced: false, rollAgain: false, forfeited: false });
    assert.equal(roller(s), 'p2');
    assert.equal(s.log.length, 1);
  });

  it('slides down a snake', () => {
    let s = setup({ pos: 14, rolls: [3] });
    s = roll(s, 'p1');
    assert.equal(s.positions.p1, 7);
    assert.equal(s.lastRoll.via, 'snake');
  });

  it('rejects rolls out of turn, after the race and from strangers', () => {
    const s = setup({ rolls: [2] });
    assert.match(game.handleAction(s, 'p2', { type: 'roll' }).error, /Not your turn/);
    assert.match(game.handleAction(s, 'zz', { type: 'roll' }).error, /not seated/);
    assert.match(game.handleAction({ ...s, phase: 'RESULT' }, 'p1', { type: 'roll' }).error, /over/);
  });

  it('a 6 rolls again; the third 6 forfeits and returns the pawn to its turn start', () => {
    let s = setup({ pos: 30, rolls: [6, 6, 6] });
    s = roll(s, 'p1');
    assert.equal(s.positions.p1, 44); // 30 + 6 = 36, a ladder to 44
    assert.equal(s.lastRoll.rollAgain, true);
    assert.equal(roller(s), 'p1');
    s = roll(s, 'p1');
    assert.equal(s.positions.p1, 50);
    assert.equal(roller(s), 'p1');
    s = roll(s, 'p1');
    assert.equal(s.positions.p1, 30);
    assert.equal(s.lastRoll.forfeited, true);
    assert.equal(s.lastRoll.to, 30);
    assert.equal(roller(s), 'p2');
    assert.equal(s.sixes, 0);
  });

  it('a 6 followed by a smaller roll ends the turn normally', () => {
    let s = setup({ pos: 0, rolls: [6, 2] });
    s = roll(s, 'p1');
    s = roll(s, 'p1');
    assert.equal(s.positions.p1, 8);
    assert.equal(roller(s), 'p2');
    assert.equal(s.sixes, 0);
  });

  it('exact finish: overshooting stays put; exact roll wins', () => {
    let s = setup({ pos: 97, rolls: [5] });
    s = roll(s, 'p1');
    assert.equal(s.positions.p1, 97);
    assert.equal(s.lastRoll.bounced, true);
    assert.equal(s.phase, 'PLAYING');

    s = setup({ pos: 97, rolls: [3] });
    s = roll(s, 'p1');
    assert.equal(s.phase, 'RESULT');
    assert.equal(s.winnerId, 'p1');
    assert.equal(s.scores.get('p1'), 1);
    assert.equal(game.isOver(s), true);
    assert.deepEqual(game.currentActors(s), []);
  });

  it('any-roll finish: overshooting wins', () => {
    let s = setup({ pos: 97, rolls: [5], exactFinish: false });
    s = roll(s, 'p1');
    assert.equal(s.positions.p1, 100);
    assert.equal(s.winnerId, 'p1');
  });

  it('a winning 6 ends the game instead of rolling again', () => {
    let s = setup({ pos: 94, rolls: [6] });
    s = roll(s, 'p1');
    assert.equal(s.phase, 'RESULT');
    assert.equal(s.lastRoll.rollAgain, false);
  });

  it('keeps scores and rotates the starter between rounds; reads the option', () => {
    let s = setup({ pos: 97, rolls: [3] });
    s = roll(s, 'p1');
    const r2 = game.init(players(3), s, { exactFinish: false });
    assert.equal(r2.roundNumber, 2);
    assert.equal(r2.exactFinish, false);
    assert.equal(roller(r2), 'p2');
    assert.equal(r2.scores.get('p1'), 1);
    assert.equal(r2.scores.get('p3'), 0);
    const r3 = game.init(players(3), r2);
    assert.equal(roller(r3), 'p3');
    assert.equal(r3.exactFinish, false); // carried over when no options are given
    assert.equal(game.init(players(2), null, { exactFinish: 'x' }).exactFinish, true);
  });

  it('does not mutate the input state', () => {
    const s = setup({ rolls: [4] });
    const snapshot = JSON.stringify({ ...s, scores: [...s.scores] });
    roll(s, 'p1');
    assert.equal(JSON.stringify({ ...s, scores: [...s.scores] }), snapshot);
  });

  it('never exposes the seed and keeps the log short', () => {
    let s = setup({ k: 3 });
    for (let i = 0; i < 30 && s.phase === 'PLAYING'; i++) s = roll(s, roller(s));
    const view = game.viewFor(s, 'p2');
    assert.equal(view.seed, undefined);
    assert.ok(!JSON.stringify(view).includes(`"seed"`));
    assert.ok(view.log.length <= 8);
    assert.deepEqual(Object.keys(view.board.ladders).length, 8);
    assert.ok(view.positions && 'p1' in view.positions);
  });

  it('a leaver is dropped and play continues; last player standing wins', () => {
    let s = { ...setup({ k: 3 }), turnIndex: 1, sixes: 1 };
    let out = game.onPlayerLeft(s, 'p2');
    assert.equal(out.action, 'CONTINUE');
    assert.deepEqual(out.state.playerOrder, ['p1', 'p3']);
    assert.equal(roller(out.state), 'p3');
    assert.equal(out.state.sixes, 0);
    assert.equal(out.state.positions.p2, undefined);

    out = game.onPlayerLeft(out.state, 'p1');
    assert.equal(out.action, 'END_MATCH');
    assert.equal(out.state.phase, 'RESULT');
    assert.equal(out.state.winnerId, 'p3');
    assert.equal(out.state.scores.get('p3'), 1);

    s = { ...setup({ k: 3 }), turnIndex: 2 };
    out = game.onPlayerLeft(s, 'p1');
    assert.equal(roller(out.state), 'p3');
  });
});
