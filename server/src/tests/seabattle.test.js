import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as sea from '../games/seabattle/index.js';
import { validateBots } from '../games/index.js';
import { FLEET, FLEET_CELLS, validateFleet, randomFleet, shipCells } from '../games/seabattle/engine.js';
import { seededRng } from './seededRng.js';

const players = () => [
  { id: 'p1', name: 'P1' },
  { id: 'p2', name: 'P2' },
];

// Fleet A: every ship horizontal on rows 0–4 from column 0.
const FLEET_A = [
  { row: 0, col: 0, length: 5, horizontal: true },
  { row: 1, col: 0, length: 4, horizontal: true },
  { row: 2, col: 0, length: 3, horizontal: true },
  { row: 3, col: 0, length: 3, horizontal: true },
  { row: 4, col: 0, length: 2, horizontal: true },
];
// Fleet B: same Patrol (row 4), the others vertical on the right-hand side.
const FLEET_B = [
  { row: 0, col: 9, length: 5, horizontal: false },
  { row: 0, col: 8, length: 4, horizontal: false },
  { row: 5, col: 9, length: 3, horizontal: false },
  { row: 5, col: 8, length: 3, horizontal: false },
  { row: 4, col: 0, length: 2, horizontal: true },
];
const cellsOf = (fleet) => fleet.flatMap((s) => shipCells(s.row, s.col, s.length, s.horizontal));
// Cells in neither fleet (rows 6–9, columns 0–6).
const WATER = Array.from({ length: 28 }, (_, k) => (6 + Math.floor(k / 7)) * 10 + (k % 7));

function apply(state, pid, type, payload) {
  const res = sea.handleAction(state, pid, { type, payload });
  assert.equal(res.error, undefined, `${type} by ${pid} rejected: ${res.error}`);
  return res.state;
}

function placed(fleets = {}, previous = null) {
  let s = sea.init(players(), previous);
  s = apply(s, 'p1', 'place', { ships: fleets.p1 ?? FLEET_A });
  s = apply(s, 'p2', 'place', { ships: fleets.p2 ?? FLEET_A });
  return s;
}

/** p1 fires at `targets`, p2 answers with misses on p1's empty water. */
function p1Fires(state, targets) {
  let water = WATER.filter((c) => !state.shots.p2.includes(c));
  for (const t of targets) {
    if (state.phase !== 'PLAYING') break;
    if (state.turnPlayerId === 'p2') state = apply(state, 'p2', 'fire', { index: water.shift() });
    state = apply(state, 'p1', 'fire', { index: t });
    if (state.phase === 'PLAYING') state = apply(state, 'p2', 'fire', { index: water.shift() });
  }
  return state;
}

describe('Sea Battle contract', () => {
  it('meta is valid and bots validate', () => {
    const m = sea.meta;
    assert.equal(m.id, 'seabattle');
    for (const k of ['name', 'tagline', 'icon']) assert.equal(typeof m[k], 'string');
    assert.equal(m.minPlayers, 2);
    assert.equal(m.maxPlayers, 2);
    assert.deepEqual(m.bots.difficulties, ['easy', 'medium', 'hard']);
    assert.ok(m.bots.difficulties.includes(m.bots.default));
    assert.doesNotThrow(() => validateBots(sea));
  });

  it('init with no options, viewFor, unknown action', () => {
    const s = sea.init(players());
    assert.equal(typeof sea.viewFor(s, 'p1'), 'object');
    const bad = sea.handleAction(s, 'p1', { type: '__unknown__' });
    assert.equal(typeof bad.error, 'string');
    assert.equal(sea.handleAction(s, 'p1', null).error, 'Invalid action.');
  });

  it("each difficulty's opening bot action is accepted", () => {
    for (const d of sea.meta.bots.difficulties) {
      const s = sea.init(players());
      const actor = sea.currentActors(s)[0];
      const action = sea.botAction(sea.viewFor(s, actor), actor, d, Math.random);
      assert.equal(sea.handleAction(s, actor, action).error, undefined, d);
    }
  });

  it('state survives a JSON round trip apart from the scores Map', () => {
    const s = p1Fires(placed(), [0]);
    const copy = JSON.parse(JSON.stringify({ ...s, scores: null }));
    assert.deepEqual(copy, { ...s, scores: null });
  });
});

describe('Sea Battle placement', () => {
  it('accepts a legal fleet, names ships and allows touching', () => {
    const res = validateFleet(FLEET_A); // every ship touches the next
    assert.equal(res.error, undefined);
    assert.deepEqual(
      res.ships.map((s) => s.name),
      FLEET.map((s) => s.name)
    );
    assert.deepEqual(res.ships[0].cells, [0, 1, 2, 3, 4]);
    assert.deepEqual(validateFleet(FLEET_B).ships[1].cells, [8, 18, 28, 38]);
    for (let seed = 1; seed <= 50; seed++) assert.equal(validateFleet(randomFleet(seededRng(seed))).error, undefined);
  });

  it('rejects wrong fleets, out-of-bounds and overlapping ships', () => {
    const swap = (i, patch) => FLEET_A.map((s, k) => (k === i ? { ...s, ...patch } : s));
    assert.match(validateFleet(FLEET_A.slice(0, 4)).error, /exactly 5/);
    assert.match(validateFleet(swap(4, { length: 3 })).error, /length 5, 4, 3, 3, 2/);
    assert.match(validateFleet(swap(0, { col: 6 })).error, /inside/); // 6..10
    assert.match(validateFleet(swap(0, { row: 7, horizontal: false })).error, /inside/);
    assert.match(validateFleet(swap(0, { row: -1 })).error, /inside/);
    assert.match(validateFleet(swap(0, { row: 0.5 })).error, /inside/);
    assert.match(validateFleet(swap(0, { horizontal: 'yes' })).error, /inside/);
    assert.match(validateFleet(swap(1, { row: 0, col: 2 })).error, /overlap/);
    assert.match(validateFleet(swap(4, { row: 0, col: 4, horizontal: false })).error, /overlap/);
    assert.match(validateFleet('ships').error, /exactly 5/);
    assert.match(validateFleet([null, 1, 2, 3, 4]).error, /length/);
  });

  it('both place at once; play starts when both are ready', () => {
    let s = sea.init(players());
    assert.equal(s.phase, 'SETUP');
    assert.deepEqual(sea.currentActors(s), ['p1', 'p2']);
    assert.match(sea.handleAction(s, 'p1', { type: 'fire', payload: { index: 0 } }).error, /during the battle/);
    assert.match(sea.handleAction(s, 'p9', { type: 'place', payload: { ships: FLEET_A } }).error, /not seated/);
    s = apply(s, 'p2', 'place', { ships: FLEET_B });
    assert.deepEqual(sea.currentActors(s), ['p1']);
    assert.match(sea.handleAction(s, 'p2', { type: 'place', payload: { ships: FLEET_A } }).error, /already/);
    s = apply(s, 'p1', 'place', { ships: FLEET_A });
    assert.equal(s.phase, 'PLAYING');
    assert.equal(s.turnPlayerId, 'p1');
    assert.match(sea.handleAction(s, 'p1', { type: 'place', payload: { ships: FLEET_A } }).error, /before the battle/);
  });
});

describe('Sea Battle firing', () => {
  it('reports hits, misses and sinks and alternates turns', () => {
    let s = placed({ p2: FLEET_A });
    s = apply(s, 'p1', 'fire', { index: 99 });
    assert.deepEqual(s.lastShot, { by: 'p1', index: 99, hit: false });
    assert.equal(s.turnPlayerId, 'p2');
    assert.match(sea.handleAction(s, 'p1', { type: 'fire', payload: { index: 40 } }).error, /Not your turn/);
    s = apply(s, 'p2', 'fire', { index: 98 });
    s = apply(s, 'p1', 'fire', { index: 40 });
    assert.deepEqual(s.lastShot, { by: 'p1', index: 40, hit: true });
    assert.equal(s.turnPlayerId, 'p2'); // one shot per turn even after a hit
    s = apply(s, 'p2', 'fire', { index: 97 });
    s = apply(s, 'p1', 'fire', { index: 41 });
    assert.deepEqual(s.lastShot, { by: 'p1', index: 41, hit: true, sunkLength: 2, sunkName: 'Patrol' });

    const v = sea.viewFor(s, 'p1');
    assert.deepEqual(v.enemySunk, [{ name: 'Patrol', length: 2, cells: [40, 41] }]);
    assert.equal(v.enemyShipsRemaining, 4);
    assert.deepEqual(v.myShots, [
      { index: 99, hit: false },
      { index: 40, hit: true },
      { index: 41, hit: true },
    ]);
  });

  it('rejects repeat shots and bad indices', () => {
    let s = placed();
    for (const index of [-1, 100, 3.5, '7', null]) {
      assert.match(sea.handleAction(s, 'p1', { type: 'fire', payload: { index } }).error, /0 to 99/);
    }
    s = apply(s, 'p1', 'fire', { index: 55 });
    s = apply(s, 'p2', 'fire', { index: 55 }); // same cell on the other grid is fine
    assert.match(sea.handleAction(s, 'p1', { type: 'fire', payload: { index: 55 } }).error, /already fired/);
  });

  it('sinking every ship wins, scores carry over and the starter alternates', () => {
    let s = p1Fires(placed({ p2: FLEET_B }), cellsOf(FLEET_B));
    assert.equal(s.phase, 'RESULT');
    assert.equal(s.winnerId, 'p1');
    assert.equal(s.scores.get('p1'), 1);
    assert.equal(s.shots.p1.length, FLEET_CELLS);
    assert.equal(sea.isOver(s), true);
    assert.deepEqual(sea.currentActors(s), []);
    assert.match(sea.handleAction(s, 'p2', { type: 'fire', payload: { index: 1 } }).error, /during the battle/);

    const r2 = placed({}, s);
    assert.equal(r2.roundNumber, 2);
    assert.equal(r2.turnPlayerId, 'p2');
    assert.equal(r2.scores.get('p1'), 1);
    assert.equal(r2.scores.get('p2'), 0);
  });
});

describe('Sea Battle hidden information', () => {
  it('during SETUP the opponent fleet is not in the view', () => {
    const s = apply(sea.init(players()), 'p2', 'place', { ships: FLEET_B });
    const v = sea.viewFor(s, 'p1');
    assert.equal(v.myFleet, null);
    assert.deepEqual(v.ready, { p1: false, p2: true });
    const json = JSON.stringify(v);
    assert.deepEqual(v.enemySunk, []);
    // Swapping p2's fleet changes nothing p1 can see.
    const other = apply(sea.init(players()), 'p2', 'place', { ships: FLEET_A });
    assert.equal(JSON.stringify(sea.viewFor(other, 'p1')), json);
  });

  it("unhit and unsunk enemy cells can't be derived from the view", () => {
    // Same shots against two different p2 fleets that agree only on the Patrol.
    const targets = [40, 41, 99, 77, 63];
    const a = p1Fires(placed({ p1: FLEET_A, p2: FLEET_A }), targets);
    const b = p1Fires(placed({ p1: FLEET_A, p2: FLEET_B }), targets);
    assert.equal(a.phase, 'PLAYING');
    const va = sea.viewFor(a, 'p1');
    assert.equal(JSON.stringify(va), JSON.stringify(sea.viewFor(b, 'p1')));
    assert.equal(va.revealed, null);
    assert.equal(JSON.stringify(va).includes('"fleets"'), false);

    // A single hit (not sunk) reveals only that cell.
    const c = p1Fires(placed({ p2: FLEET_A }), [0]);
    const vc = sea.viewFor(c, 'p1');
    assert.deepEqual(vc.myShots, [{ index: 0, hit: true }]);
    assert.deepEqual(vc.enemySunk, []);
    for (const cell of [1, 2, 3, 4]) assert.equal(vc.myShots.some((x) => x.index === cell), false);
  });

  it('my fleet carries hit flags and incoming shots', () => {
    let s = placed();
    s = apply(s, 'p1', 'fire', { index: 99 });
    s = apply(s, 'p2', 'fire', { index: 2 });
    const v = sea.viewFor(s, 'p1');
    assert.deepEqual(v.myFleet[0].hits, [false, false, true, false, false]);
    assert.equal(v.myFleet[0].sunk, false);
    assert.deepEqual(v.incoming, [{ index: 2, hit: true }]);
    assert.deepEqual(v.lastShot, { by: 'p2', index: 2, hit: true });
    assert.equal(v.turnPlayerId, 'p1');
  });

  it('reveals both fleets at RESULT', () => {
    const s = p1Fires(placed({ p1: FLEET_A, p2: FLEET_B }), cellsOf(FLEET_B));
    const v = sea.viewFor(s, 'p2');
    assert.equal(v.revealed.p1.length, 5);
    assert.ok(v.revealed.p2.every((ship) => ship.sunk));
    assert.deepEqual(v.revealed.p1[0].cells, [0, 1, 2, 3, 4]);
  });
});

describe('Sea Battle leaving', () => {
  it('a leaver ends the match mid-battle', () => {
    const out = sea.onPlayerLeft(placed(), 'p2');
    assert.equal(out.action, 'END_MATCH');
    assert.equal(out.state.phase, 'RESULT');
    assert.equal(out.state.abortedReason, 'Opponent left the match.');
    assert.equal(out.state.turnPlayerId, null);
  });

  it('a leaver during SETUP ends the match too', () => {
    const out = sea.onPlayerLeft(sea.init(players()), 'p1');
    assert.equal(out.action, 'END_MATCH');
    assert.equal(out.state.phase, 'RESULT');
    assert.doesNotThrow(() => sea.viewFor(out.state, 'p2'));
  });

  it('leaving after a finished round keeps its winner', () => {
    const s = p1Fires(placed({ p2: FLEET_B }), cellsOf(FLEET_B));
    const out = sea.onPlayerLeft(s, 'p2');
    assert.equal(out.state.winnerId, 'p1');
    assert.equal(out.state.scores.get('p1'), 1);
  });
});
