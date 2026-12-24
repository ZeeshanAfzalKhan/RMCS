/*
 * How a lesson moves along. Pure, so the server's tutorials.test.js can walk
 * every lesson. Lesson data comes from server/src/lessons (see build.js).
 */

/** The position on the board once the first `done` steps have been played. */
export function viewAfter(lesson, done) {
  for (let i = done - 1; i >= 0; i--) if (lesson.steps[i].view) return lesson.steps[i].view;
  return lesson.view;
}

/** What the card says at step `at`; a computer move keeps the text before it. */
export function textAt(lesson, at) {
  if (at >= lesson.steps.length) return lesson.done;
  for (let i = at; i >= 0; i--) if (lesson.steps[i].say) return lesson.steps[i].say;
  return '';
}

/** Is this the move the step asks for? */
export function isAsked(step, type, payload) {
  if (step?.kind !== 'do' || step.action.type !== type) return false;
  const want = step.action.payload ?? {};
  return Object.keys(want).every((key) => payload?.[key] === want[key]);
}
