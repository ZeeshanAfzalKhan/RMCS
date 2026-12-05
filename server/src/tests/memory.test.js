import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as memory from '../games/memory/index.js';
import { validateBots } from '../games/index.js';
import { dealDeck, MOTIF_COUNT, GRID_SHAPES } from '../games/memory/engine.js';

const players = (k) => Array.from({ length: k }, (_, i) => ({ id: `p${i + 1}`, name: `P${i + 1}` }));
// A known 8-pair deck: cards 2k and 2k+1 are a pair (face k).
const PAIRED = Array.from({ length: 16 }, (_, i) => Math.floor(i / 2));

function apply(state, pid, index) {
  const res = memory.handleAction(state, pid, { type: 'flip', payload: { index } });
  assert.equal(res.error, undefined, `flip ${index} by ${pid} rejected: ${res.error}`);
  return res.state;
}

const fixed = (k = 2, cards = PAIRED) => ({ ...memory.init(players(k), null, { pairs: 8 }), cards });
const actor = (s) => memory.currentActors(s)[0];

describe('Memory Match contract', () => {
  it('meta is valid with the pairs option, and bots validate', () => {
    const m = memory.meta;
    assert.equal(m.id, 'memory');
    for (const k of ['name', 'tagline', 'icon']) assert.equal(typeof m[k], 'string');
    assert.equal(m.minPlayers, 2);
    assert.equal(m.maxPlayers, 6);
    const opt = m.options.find((o) => o.id === 'pairs');
    assert.deepEqual(opt.choices, [8, 12, 18]);
    assert.equal(opt.default, 12);
    assert.equal(opt.choiceLabels[18], '18 pairs');
    assert.doesNotThrow(() => validateBots(memory));
  });

  it('init with no options, viewFor, unknown action', () => {
    const s = memory.init(players(2));
    assert.equal(s.pairCount, 12);
    assert.equal(s.cards.length, 24);
    assert.equal(typeof memory.viewFor(s, 'p1'), 'object');
    assert.equal(typeof memory.handleAction(s, 'p1', { type: '__unknown__' }).error, 'string');
    assert.equal(memory.init(players(2), null, { pairs: 7 }).pairCount, 12);
  });

  it("each difficulty's opening bot action is accepted", () => {
    for (const d of memory.meta.bots.difficulties) {
      const s = memory.init(players(2));
      const who = memory.currentActors(s)[0];
      const action = memory.botAction(memory.viewFor(s, who), who, d, Math.random);
      assert.equal(memory.handleAction(s, who, action).error, undefined, d);
    }
  });

  it('state survives a JSON round trip apart from the scores Map', () => {
    const s = apply(apply(fixed(), 'p1', 0), 'p1', 2);
    assert.deepEqual(JSON.parse(JSON.stringify({ ...s, scores: null })), { ...s, scores: null });
  });
});

describe('Memory Match deck', () => {
  it('deals each chosen motif exactly twice, for every size', () => {
    for (const n of [8, 12, 18]) {
      const s = memory.init(players(2), null, { pairs: n });
      assert.equal(s.cards.length, n * 2);
      const counts = {};
      for (const f of s.cards) counts[f] = (counts[f] ?? 0) + 1;
      assert.equal(Object.keys(counts).length, n);
      assert.ok(Object.values(counts).every((c) => c === 2));
      assert.ok(s.cards.every((f) => Number.isInteger(f) && f >= 0 && f < MOTIF_COUNT));
      const v = memory.viewFor(s, 'p1');
      assert.equal(v.rows * v.cols, n * 2);
      assert.deepEqual({ rows: v.rows, cols: v.cols }, GRID_SHAPES[n]);
    }
  });

  it('the shuffle is reproducible from its seed', () => {
    assert.deepEqual(dealDeck(12, 99), dealDeck(12, 99));
    assert.notDeepEqual(dealDeck(12, 99).cards, dealDeck(12, 100).cards);
  });
});

describe('Memory Match turns', () => {
  it('a match keeps the pair and the turn', () => {
    let s = apply(fixed(), 'p1', 4);
    assert.deepEqual(s.flipped, [4]);
    s = apply(s, 'p1', 5);
    assert.deepEqual(s.matched, { 4: 'p1', 5: 'p1' });
    assert.equal(s.pairs.p1, 1);
    assert.equal(actor(s), 'p1');
    assert.deepEqual(s.flipped, []);
    assert.deepEqual(s.lastEvent, { type: 'match', playerId: 'p1', indices: [4, 5] });
  });

  it('a mismatch stays visible until the next flip and passes the turn', () => {
    let s = apply(fixed(), 'p1', 0);
    s = apply(s, 'p1', 2);
    assert.deepEqual(s.mismatch, { indices: [0, 2], faces: [0, 1], playerId: 'p1' });
    assert.equal(actor(s), 'p2');
    let v = memory.viewFor(s, 'p2');
    assert.equal(v.faces[0], 0);
    assert.equal(v.faces[2], 1);

    s = apply(s, 'p2', 1); // first flip clears the mismatch
    assert.equal(s.mismatch, null);
    v = memory.viewFor(s, 'p1');
    assert.equal(v.faces[2], null);
    assert.equal(v.faces[0], null);
    assert.equal(v.faces[1], 0);
  });

  it('rejects matched cards, the card already up, bad indices and other turns', () => {
    let s = apply(apply(fixed(), 'p1', 0), 'p1', 1);
    const err = (pid, index) => memory.handleAction(s, pid, { type: 'flip', payload: { index } }).error;
    assert.match(err('p1', 0), /already been matched/);
    assert.match(err('p2', 3), /Not your turn/);
    for (const i of [-1, 16, 1.5, '3', undefined]) assert.match(err('p1', i), /0 to 15/);
    assert.match(err('p9', 3), /not seated/);
    s = apply(s, 'p1', 3);
    assert.match(memory.handleAction(s, 'p1', { type: 'flip', payload: { index: 3 } }).error, /already face up/);
  });

  it('turns rotate around the table on mismatches', () => {
    let s = fixed(3);
    for (const [pid, a, b] of [
      ['p1', 0, 2],
      ['p2', 4, 6],
      ['p3', 8, 10],
    ]) {
      assert.equal(actor(s), pid);
      s = apply(apply(s, pid, a), pid, b);
    }
    assert.equal(actor(s), 'p1');
  });

  it('the starter rotates each round and scores carry over', () => {
    let s = fixed(3);
    for (let k = 0; k < 8; k++) s = apply(apply(s, 'p1', 2 * k), 'p1', 2 * k + 1);
    assert.equal(s.phase, 'RESULT');
    const r2 = memory.init(players(3), s);
    assert.equal(r2.pairCount, 8); // kept from the previous round
    assert.equal(actor(r2), 'p2');
    assert.equal(r2.scores.get('p1'), 1);
    assert.equal(actor(memory.init(players(3), r2)), 'p3');
  });
});

describe('Memory Match ending', () => {
  it('most pairs wins once every card is matched', () => {
    let s = fixed();
    s = apply(apply(s, 'p1', 0), 'p1', 2); // miss → p2
    for (let k = 1; k < 8; k++) s = apply(apply(s, 'p2', 2 * k), 'p2', 2 * k + 1);
    assert.equal(s.phase, 'PLAYING');
    s = apply(apply(s, 'p2', 0), 'p2', 1);
    assert.equal(s.phase, 'RESULT');
    assert.deepEqual(s.winners, ['p2']);
    assert.equal(s.isTie, false);
    assert.equal(s.scores.get('p2'), 1);
    assert.equal(memory.isOver(s), true);
    assert.deepEqual(memory.currentActors(s), []);
    assert.match(memory.handleAction(s, 'p1', { type: 'flip', payload: { index: 0 } }).error, /over/);
  });

  it('a tie on pairs is a shared win', () => {
    let s = fixed();
    for (let k = 0; k < 4; k++) s = apply(apply(s, 'p1', 2 * k), 'p1', 2 * k + 1);
    s = apply(apply(s, 'p1', 8), 'p1', 10); // miss → p2
    for (let k = 4; k < 8; k++) s = apply(apply(s, 'p2', 2 * k), 'p2', 2 * k + 1);
    assert.equal(s.phase, 'RESULT');
    assert.deepEqual(s.winners, ['p1', 'p2']);
    assert.equal(s.isTie, true);
    assert.equal(s.scores.get('p1'), 1);
    assert.equal(s.scores.get('p2'), 1);
  });
});

describe('Memory Match hidden information', () => {
  it('never exposes the seed or unrevealed faces', () => {
    let s = apply(fixed(), 'p1', 0);
    s = apply(s, 'p1', 2); // mismatch [0, 2]
    s = apply(s, 'p2', 4); // clears mismatch, 4 is face up
    const v = memory.viewFor(s, 'p1');
    const json = JSON.stringify(v);
    assert.equal(json.includes('"seed"'), false);
    assert.equal(json.includes('"cards"'), false);
    assert.equal(v.faces.filter((f) => f !== null).length, 1);
    assert.equal(v.faces[4], 2);

    // Swapping two never-shown cards changes nothing in anybody's view.
    const swapped = [...s.cards];
    [swapped[6], swapped[15]] = [swapped[15], swapped[6]];
    for (const pid of ['p1', 'p2']) {
      assert.equal(JSON.stringify(memory.viewFor({ ...s, cards: swapped }, pid)), JSON.stringify(memory.viewFor(s, pid)));
    }
  });

  it('`seen` logs every unmatched face shown, most recent last, and drops matched pairs', () => {
    let s = apply(apply(fixed(), 'p1', 0), 'p1', 2);
    assert.deepEqual(s.seen, [
      { index: 0, face: 0 },
      { index: 2, face: 1 },
    ]);
    s = apply(s, 'p2', 0); // seen again → moves to the end
    assert.deepEqual(
      s.seen.map((e) => e.index),
      [2, 0]
    );
    s = apply(s, 'p2', 1); // match
    assert.deepEqual(s.seen, [{ index: 2, face: 1 }]);
    const v = memory.viewFor(s, 'p1');
    assert.equal(v.faces[0], 0); // matched faces are public
    assert.deepEqual(v.matched, { 0: 'p2', 1: 'p2' });
  });
});

describe('Memory Match leaving', () => {
  it('a leaver mid-turn turns their card back and the turn passes on', () => {
    let s = apply(fixed(3), 'p1', 0);
    const out = memory.onPlayerLeft(s, 'p1');
    assert.equal(out.action, 'CONTINUE');
    assert.deepEqual(out.state.playerOrder, ['p2', 'p3']);
    assert.equal(actor(out.state), 'p2');
    assert.deepEqual(out.state.flipped, []);
    assert.equal(out.state.pairs.p1, undefined);
  });

  it('a leaver who is not up keeps the current player up', () => {
    let s = apply(apply(fixed(3), 'p1', 0), 'p1', 2); // p2 up
    s = apply(s, 'p2', 4);
    const out = memory.onPlayerLeft(s, 'p1');
    assert.equal(actor(out.state), 'p2');
    assert.deepEqual(out.state.flipped, [4]);
  });

  it('the last player up at the end of the order wraps around', () => {
    let s = fixed(3);
    s = apply(apply(s, 'p1', 0), 'p1', 2);
    s = apply(apply(s, 'p2', 4), 'p2', 6); // p3 up
    const out = memory.onPlayerLeft(s, 'p3');
    assert.equal(actor(out.state), 'p1');
  });

  it('dropping below 2 players ends the match and the remaining player wins', () => {
    const out = memory.onPlayerLeft(fixed(2), 'p1');
    assert.equal(out.action, 'END_MATCH');
    assert.equal(out.state.phase, 'RESULT');
    assert.deepEqual(out.state.winners, ['p2']);
    assert.equal(out.state.scores.get('p2'), 1);
    assert.ok(out.state.abortedReason);
  });

  it('leaving after the result keeps the result', () => {
    let s = fixed();
    for (let k = 0; k < 8; k++) s = apply(apply(s, 'p1', 2 * k), 'p1', 2 * k + 1);
    const out = memory.onPlayerLeft(s, 'p2');
    assert.equal(out.action, 'CONTINUE');
    assert.equal(out.state.phase, 'RESULT');
    assert.deepEqual(out.state.winners, ['p1']);
  });
});
