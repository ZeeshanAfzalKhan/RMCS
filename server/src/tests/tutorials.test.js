import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { getGame, listGames } from '../games/index.js';
import { computeScores } from '../games/rmcs/engine.js';
import { currentActorIds } from '../botRunner.js';
import { seededRng } from './seededRng.js';
import { LESSON_SCRIPTS } from '../lessons/scripts.js';
import { LESSONS_DIR, buildLessons } from '../lessons/build.js';
import { isAsked, textAt, viewAfter } from '../../../client/src/games/lessons/lessonFlow.js';
import { GUIDED_GAMES, TUTORIALS, tutorialFor, tutorialDifficulty, stepDone, stepText } from '../../../client/src/games/tutorials.js';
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

describe('Lessons', () => {
  it('every guided game has lessons (Raja Mantri has its practice round)', () => {
    assert.deepEqual(GUIDED_GAMES.filter((id) => id !== 'rmcs').sort(), Object.keys(LESSON_SCRIPTS).sort());
  });

  for (const id of Object.keys(LESSON_SCRIPTS)) {
    const lessons = buildLessons(id); // throws if a scripted move is illegal

    it(`${id}: the saved lessons match the scripts and the rules`, () => {
      const saved = JSON.parse(fs.readFileSync(path.join(LESSONS_DIR, `${id}.json`), 'utf8'));
      assert.deepEqual(saved, JSON.parse(JSON.stringify(lessons)), 'run: npm run lessons --prefix server');
    });

    it(`${id}: every lesson can be followed to its end`, () => {
      for (const lesson of lessons) {
        assertTexts([lesson.done, ...lesson.steps.filter((s) => s.say).map((s) => s.say)], 1 + lesson.steps.filter((s) => s.say).length);
        lesson.steps.forEach((step, at) => {
          const view = viewAfter(lesson, at);
          const where = `${lesson.title}, step ${at + 1}`;
          assert.ok(textAt(lesson, at), where);
          if (step.kind === 'do') {
            assert.equal(view.turnPlayerId, 'me', where);
            assert.ok(isAsked(step, step.action.type, step.action.payload), where);
            // Whenever another move is possible, a wrong one needs a hint.
            if (step.action.type !== 'roll') assert.ok(step.hint, where);
          }
          if (step.kind === 'bot') assert.equal(view.turnPlayerId, 'bot', where);
        });
        assert.equal(textAt(lesson, lesson.steps.length), lesson.done);
      }
    });
  }

  it('only the asked move is accepted', () => {
    const step = { kind: 'do', action: { type: 'move', payload: { from: 1, to: 2 } } };
    assert.ok(isAsked(step, 'move', { from: 1, to: 2 }));
    assert.ok(!isAsked(step, 'move', { from: 1, to: 3 }));
    assert.ok(!isAsked(step, 'roll'));
    assert.ok(!isAsked({ kind: 'read' }, 'move', { from: 1, to: 2 }));
    assert.ok(!isAsked(undefined, 'move', {}));
  });

  it('the lessons show what they say', () => {
    const last = (id, n) => {
      const lesson = buildLessons(id)[n - 1];
      return viewAfter(lesson, lesson.steps.length);
    };
    // One enemy piece is left each time: 2 - 1 capture, then 3 - 2 captures.
    assert.deepEqual([2, 3].map((n) => last('checkers', n).pieceCounts.light), [1, 1]);
    assert.ok(last('checkers', 4).board.some((p) => p?.king && p.color === 'dark'));
    assert.equal(last('checkers', 5).winnerId, 'me');
    assert.deepEqual(last('ludo', 2).tokens.bot, [-1, -1]);
    // Same star square (8) for both, and nobody was sent back.
    assert.deepEqual(last('ludo', 3).tokens, { me: [8, 15], bot: [34, -1] });
    assert.deepEqual(last('ludo', 4).winners, ['me']);
    assert.equal(last('mancala', 2).turnPlayerId, 'me');
    assert.equal(last('mancala', 3).myStore, 8 + 6);
    assert.deepEqual([last('mancala', 4).myStore, last('mancala', 4).theirStore], [27, 21]);
  });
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
