import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { getGame, listGames } from '../games/index.js';
import { computeScores } from '../games/rmcs/engine.js';
import { currentActorIds } from '../botRunner.js';
import { seededRng } from './seededRng.js';
import { TUTORIALS, tutorialFor, tutorialDifficulty, stepDone, stepText } from '../../../client/src/games/tutorials.js';
import { ME, deal, guess, holderOf, look, reveal, suspects, viewOf } from '../../../client/src/games/rmcs/practice.js';

const LEARNER = 'learner';
const BOT = 'bot';
const PLAYERS = [
  { id: LEARNER, name: 'Learner' },
  { id: BOT, name: 'Bot' },
];

/** The Coach's rules, minus React: tips with an `until` wait for it, the rest get "Next". */
function makeCoach(steps, me) {
  let step = 0;
  let since = 0;
  const texts = [];
  return {
    texts,
    finished: () => step === steps.length - 1,
    see(view, moves) {
      while (step < steps.length) {
        const text = stepText(steps[step], view, me);
        if (texts.length === step) texts.push(text);
        const isLast = step === steps.length - 1;
        if (isLast || (steps[step].until !== undefined && !stepDone(steps[step], view, me, moves - since))) return;
        step += 1;
        since = moves;
      }
    },
  };
}

function assertTexts(texts, count) {
  assert.equal(texts.length, count);
  for (const t of texts) {
    assert.ok(typeof t === 'string' && t.length > 0);
    assert.ok(!/undefined|null|NaN/.test(t), t);
    assert.ok(t.length <= 140, `too long for a phone: ${t}`);
  }
}

describe('Tutorials', () => {
  it('every game has one, and there are none for unknown games', () => {
    assert.deepEqual(Object.keys(TUTORIALS).sort(), listGames().map((g) => g.id).sort());
  });

  it('the last tip never waits for a move, so it can always be finished', () => {
    for (const [id, steps] of Object.entries(TUTORIALS)) {
      assert.ok(steps.length >= 3, id);
      assert.equal(steps.at(-1).until, undefined, id);
    }
  });

  for (const { id } of listGames().filter((g) => g.id !== 'rmcs')) {
    it(`${id}: the learner starts, and playing on reaches the last tip`, () => {
      const game = getGame(id);
      const difficulty = tutorialDifficulty(id);
      assert.equal(game.meta.bots.difficulties[0], difficulty, 'uses the easiest bot');

      const rng = seededRng(7);
      const coach = makeCoach(tutorialFor(id), LEARNER);
      let state = null;
      let moves = 0;
      // A short round can end before every tip is seen; tips carry on in the next.
      for (let round = 0; round < 5 && !coach.finished(); round++) {
        state = game.init(PLAYERS, state);
        if (round === 0) assert.equal(currentActorIds(game, state)[0], LEARNER);
        coach.see(game.viewFor(state, LEARNER), moves);
        for (let turn = 0; turn < 3000 && !game.isOver(state) && !coach.finished(); turn++) {
          const actor = currentActorIds(game, state)[0];
          const view = (game.botViewFor ?? game.viewFor)(state, actor);
          const res = game.handleAction(state, actor, game.botAction(view, actor, difficulty, rng));
          assert.equal(res.error, undefined);
          state = res.state;
          if (actor === LEARNER) moves += 1;
          coach.see(game.viewFor(state, LEARNER), moves);
        }
      }
      assert.ok(coach.finished(), `stuck on: ${coach.texts.at(-1)}`);
      assertTexts(coach.texts, tutorialFor(id).length);
    });
  }
});

describe('Raja Mantri practice round', () => {
  it('walks through every tip as the Sipahi', () => {
    const coach = makeCoach(tutorialFor('rmcs'), ME);
    let s = deal();
    assert.equal(s.roles[ME], 'Sipahi');
    coach.see(viewOf(s), 0);
    s = reveal(look(s));
    coach.see(viewOf(s), 1);
    s = guess(s, suspects(s)[0]);
    coach.see(viewOf(s), 2);
    assert.ok(coach.finished());
    assertTexts(coach.texts, tutorialFor('rmcs').length);
  });

  it('scores exactly like the real game, for both guesses in every role', () => {
    let s = null;
    const seen = new Set();
    for (let round = 0; round < 4; round++) {
      s = reveal(look(deal(s)));
      seen.add(s.roles[ME]);
      let done;
      for (const target of suspects(s)) {
        done = guess(s, target);
        const real = computeScores(new Map(Object.entries(s.roles)), target);
        assert.deepEqual(done.roundResult.deltas, Object.fromEntries(real.deltas));
        assert.equal(done.roundResult.outcome, real.outcome);
        assert.equal(done.roundResult.correct, real.correct);
      }
      s = done;
    }
    assert.equal(seen.size, 4);
  });

  it('gives the same view fields as the real game', () => {
    const real = getGame('rmcs');
    const players = ['a', 'b', 'c', 'd'].map((id) => ({ id, name: id }));
    const realKeys = Object.keys(real.viewFor(real.init(players), 'a'));
    assert.deepEqual(realKeys.filter((k) => !(k in viewOf(deal()))), []);
  });

  it('keeps the other roles hidden until everyone has looked, and ignores bad guesses', () => {
    const s = look(deal());
    assert.equal(viewOf(s).rajaId, null);
    assert.equal(viewOf(s).sipahiId, null);
    assert.equal(guess(s, suspects(s)[0]), s);
    const open = reveal(s);
    assert.equal(guess(open, holderOf(open, 'Raja')), open);
  });
});
