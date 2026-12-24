/*
 * Plays the lesson scripts through the real game plugins and writes what the
 * client needs to replay them: client/src/games/lessons/<gameId>.json.
 * Run with `npm run lessons --prefix server`.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getGame } from '../games/index.js';
import { rollDie } from '../games/shared/random.js';
import { LESSON_SCRIPTS } from './scripts.js';

export const LESSONS_DIR = fileURLToPath(new URL('../../../client/src/games/lessons/', import.meta.url));

export const LEARNER = 'me';
export const COMPUTER = 'bot';
const PLAYERS = [
  { id: LEARNER, name: 'You' },
  { id: COMPUTER, name: 'Bot' },
];
/** Time for the board to show a move, for games that don't record their own. */
const SETTLE_MS = { checkers: 500, mancala: 1300 };

/** The first small seed whose next roll is `value`. */
function seedFor(value) {
  let seed = 1;
  while (rollDie(seed).value !== value) seed++;
  return seed;
}

/**
 * Where to point, as CSS selectors tried in order: the first whose `needs`
 * (if any) is on the page wins. They match the boards' accessible names.
 */
function pointAt(gameId, action) {
  if (gameId === 'checkers') {
    const name = (i) => `${'abcdefgh'[i % 8]}${8 - Math.floor(i / 8)}`;
    const from = `[aria-label^="${name(action.payload.from)}:"]`;
    const to = `[aria-label^="${name(action.payload.to)}:"]`;
    return [{ sel: to, needs: `${from}[aria-label*="selected"]` }, { sel: from }];
  }
  if (gameId === 'mancala') return [{ sel: `[aria-label^="Your pit ${action.payload.pit + 1}:"]` }];
  if (action.type === 'roll') return [{ sel: 'button[aria-label$="Roll the die"]' }];
  return [{ sel: `[aria-label^="Move token ${action.payload.token + 1} "]` }];
}

function buildLesson(gameId, game, options, script, n) {
  const where = `${gameId} lesson ${n + 1} (${script.title})`;
  let state = { ...game.init(PLAYERS, null, options), ...script.set };
  if (state.turnPlayerId !== LEARNER) throw new Error(`${where}: the learner must move first`);
  const lesson = { title: script.title, view: game.viewFor(state, LEARNER), steps: [], done: script.done };

  script.steps.forEach((step, i) => {
    const action = step.move ?? step.bot;
    if (!action) {
      lesson.steps.push({ kind: 'read', say: step.say });
      return;
    }
    if (step.roll) state = { ...state, seed: seedFor(step.roll) };
    const res = game.handleAction(state, step.bot ? COMPUTER : LEARNER, action);
    if (res.error) throw new Error(`${where}, step ${i + 1}: ${res.error}`);
    state = res.state;
    lesson.steps.push({
      ...(step.bot
        ? { kind: 'bot' }
        : { kind: 'do', say: step.say, hint: step.hint, action, point: pointAt(gameId, action) }),
      view: game.viewFor(state, LEARNER),
      settleMs: state.botWaitMs ?? SETTLE_MS[gameId],
    });
  });
  return lesson;
}

export function buildLessons(gameId) {
  const { options = {}, lessons } = LESSON_SCRIPTS[gameId];
  const game = getGame(gameId);
  return lessons.map((script, n) => buildLesson(gameId, game, options, script, n));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  fs.mkdirSync(LESSONS_DIR, { recursive: true });
  for (const gameId of Object.keys(LESSON_SCRIPTS)) {
    const lessons = buildLessons(gameId);
    // One lesson per line: compact, but a change shows which lesson moved.
    const json = `[\n${lessons.map((l) => JSON.stringify(l)).join(',\n')}\n]\n`;
    fs.writeFileSync(path.join(LESSONS_DIR, `${gameId}.json`), json);
    console.log(`${gameId}: ${lessons.length} lessons, ${(json.length / 1024).toFixed(1)} kB`);
  }
}
