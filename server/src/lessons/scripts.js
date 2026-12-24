/*
 * "Learn to play" lessons: prepared positions with one thing to do in each.
 *
 * These scripts are the source. build.js plays them through the real game
 * plugins (with fixed dice) and saves every position for the client, so the
 * lessons can never show something the rules don't allow. After an edit run
 *   npm run lessons --prefix server
 * (tutorials.test.js fails if you forget).
 *
 * A lesson: { title, set?, steps, done }
 *   set    changes to the opening position (plain state fields)
 *   steps  in order, one of:
 *     { say, hint, move }        the learner makes exactly this move; anything
 *                                else shows "Not that one." plus the hint
 *     { say, hint?, move, roll } the same, for a die roll that comes up `roll`
 *     { say }                    something to read, with a Next button
 *     { bot, roll? }             the computer plays this move by itself
 *   done   what the learner should take away
 *
 * The learner always moves first and sits at the bottom. Keep every text
 * under 140 characters, so it fits above the board on a phone.
 */

// ── Checkers ──────────────────────────────────────────────────────
/** 'c3' → board index (a1 is the learner's bottom-left square). */
export const square = (name) => (8 - Number(name[1])) * 8 + 'abcdefgh'.indexOf(name[0]);
const step = (from, to) => ({ type: 'move', payload: { from: square(from), to: square(to) } });

/** A position: the learner's men and the computer's men, by square. */
function position(mine, theirs) {
  const board = Array(64).fill(null);
  for (const s of mine) board[square(s)] = { color: 'dark', king: false };
  for (const s of theirs) board[square(s)] = { color: 'light', king: false };
  return { board };
}

const checkers = [
  {
    title: 'Moving',
    steps: [
      {
        say: 'Your pieces are at the bottom. They move one square diagonally forward. Tap the marked piece, then the marked square.',
        hint: 'Tap the marked piece, then the marked square.',
        move: step('c3', 'd4'),
      },
      { bot: step('b6', 'a5') },
      {
        say: 'Players take turns, one move each. Now move the next marked piece.',
        hint: 'Tap the marked piece, then the marked square.',
        move: step('g3', 'h4'),
      },
      { bot: step('h6', 'g5') },
    ],
    // g5 now stands next to h4, but the square behind it (f6) is taken.
    done: 'That is a normal move: one square, diagonally, always forward.',
  },
  {
    title: 'Capturing',
    set: position(['c3', 'g1'], ['d4', 'h8']),
    steps: [
      {
        say: 'An enemy piece is next to yours and the square behind it is empty. Jump over it to capture it.',
        hint: 'Jump over the enemy piece, onto the marked square.',
        move: step('c3', 'e5'),
      },
      { bot: step('h8', 'g7') },
    ],
    done: 'Captured! If you can capture, you must. That is why your other piece could not move.',
  },
  {
    title: 'Double jumps',
    set: position(['b2', 'h2'], ['c3', 'e5', 'a7']),
    steps: [
      {
        say: 'Two enemy pieces are lined up. Start by jumping over the first one.',
        hint: 'Jump over the nearest enemy piece.',
        move: step('b2', 'd4'),
      },
      {
        say: 'The same piece can jump again, so your turn is not over. Take the second one.',
        hint: 'Keep jumping with the same piece.',
        move: step('d4', 'f6'),
      },
      { bot: step('a7', 'b6') },
    ],
    done: 'Two captures in one turn. A piece keeps jumping for as long as it can.',
  },
  {
    title: 'Kings',
    set: position(['c7', 'a1'], ['b8', 'e7']),
    steps: [
      {
        say: 'Your piece is one step from the far row. Move it there to have it crowned.',
        hint: 'Move the marked piece onto the far row.',
        move: step('c7', 'd8'),
      },
      { bot: step('b8', 'a7') },
      {
        say: 'It is a king now, and kings can go backwards too. Jump back over the enemy piece.',
        hint: 'Use your king, the piece with the crown.',
        move: step('d8', 'f6'),
      },
      { bot: step('a7', 'b6') },
    ],
    done: 'Kings move and capture in every diagonal direction. Try to get one early.',
  },
  {
    title: 'Winning',
    set: position(['d4', 'g1'], ['e5']),
    steps: [
      {
        say: 'The computer has one piece left. Capture it to win.',
        hint: 'Jump over the last enemy piece.',
        move: step('d4', 'f6'),
      },
    ],
    done: 'You win! You also win if the other player has pieces left but none of them can move.',
  },
];

// ── Ludo ──────────────────────────────────────────────────────────
// Positions are each token's progress round the board: -1 in base, 0 to 50 on
// the loop, 51 to 55 in the home column, 56 home.
const ROLL = { type: 'roll' };
const token = (n) => ({ type: 'move', payload: { token: n - 1 } });
const tokens = (me, bot) => ({ tokens: { me, bot } });

const ludo = [
  {
    title: 'Leaving base',
    set: tokens([-1, -1], [-1, -1]),
    steps: [
      { say: 'Your red tokens start in your base, bottom left. Tap the die to roll.', move: ROLL, roll: 3 },
      { say: 'You rolled a 3. Only a 6 brings a token out of base, so your turn passes.' },
      { bot: ROLL, roll: 2 },
      { say: 'The computer had no luck either. Roll again.', move: ROLL, roll: 6 },
      {
        say: 'A 6! Tap the marked token to bring it out.',
        hint: 'Either would work in a real game. Tap the marked one here.',
        move: token(1),
      },
      { say: 'A 6 also gives you another roll. Tap the die.', move: ROLL, roll: 4 },
      {
        say: 'You rolled a 4. Tap your token to move it 4 squares.',
        hint: 'Tap the marked token.',
        move: token(1),
      },
    ],
    done: 'A 6 brings a token out and rolls again. Tokens travel clockwise round the board.',
  },
  {
    title: 'Capturing',
    set: tokens([10, 3], [40, -1]),
    steps: [
      { say: 'A green token is just ahead of one of yours. Roll the die and see if you can catch it.', move: ROLL, roll: 4 },
      {
        say: 'A 4 lands you exactly on the green token. Tap the marked token to capture it.',
        hint: 'That token would not reach the green one.',
        move: token(1),
      },
    ],
    done: 'Captured! It goes back to base and has to start again. A capture also gives you another roll.',
  },
  {
    title: 'Safe squares',
    set: tokens([5, 15], [30, -1]),
    steps: [
      { say: 'This time a green token is close behind you, and it can capture you too. Roll the die.', move: ROLL, roll: 3 },
      {
        say: 'A 3 takes the marked token to a star. Nobody can be captured on a star.',
        hint: 'That token would stay in danger. Move the one that reaches a star.',
        move: token(1),
      },
      { bot: ROLL, roll: 4 },
      { bot: token(1) },
    ],
    done: 'The green token landed on your square, but you are still there. Stars and arrow squares are safe for everyone.',
  },
  {
    title: 'Getting home',
    set: tokens([56, 52], [-1, -1]),
    steps: [
      { say: 'One token is home. The other is 4 squares away, in your home column. Roll the die.', move: ROLL, roll: 5 },
      { say: 'A 5 is too many. You need the exact number to get home, so your turn passes.' },
      { bot: ROLL, roll: 3 },
      { say: 'Roll again. You are hoping for a 4.', move: ROLL, roll: 4 },
      { say: 'Exactly 4! Tap your token to bring it home.', hint: 'Tap the marked token.', move: token(2) },
    ],
    done: 'All your tokens are home, so you win! The first player to do it takes the round.',
  },
];

// ── Mancala ───────────────────────────────────────────────────────
const sow = (pit) => ({ type: 'sow', payload: { pit: pit - 1 } });
/** Your six pits and store, then the computer's, each from its owner's left. */
const pits = (mine, myStore, theirs, theirStore) => ({
  pits: [...mine, myStore, ...theirs, theirStore],
  moveCount: 20, // mid-game: the board shows no opening caption
});

const mancala = [
  {
    title: 'Sowing',
    steps: [
      {
        say: 'The pits marked "your side" are yours. Tap the marked pit to pick up its seeds and drop one in each pit that follows.',
        hint: 'You could, but tap the marked pit for now.',
        move: sow(1),
      },
      { bot: sow(1) },
      {
        say: 'This pit has 5 seeds, enough to pass your store, the big pit marked "You". Tap it.',
        hint: 'Tap the marked pit, so you pass your store.',
        move: sow(5),
      },
      { bot: sow(4) },
    ],
    done: 'You dropped a seed in your store on the way past. Seeds in your store are yours for good, and most seeds wins.',
  },
  {
    title: 'Extra turns',
    set: pits([2, 0, 4, 0, 3, 1], 0, [4, 4, 4, 4, 4, 4], 0),
    steps: [
      {
        say: 'If your last seed lands in your store, you go again. The marked pit has 1 seed and is 1 step away. Tap it.',
        hint: 'Start with the marked pit: 1 seed, 1 step away.',
        move: sow(6),
      },
      {
        say: 'Extra turn! Now this pit has 4 seeds and your store is 4 steps away. Tap it.',
        hint: 'Its last seed would miss your store. Tap the marked pit.',
        move: sow(3),
      },
    ],
    done: 'Another extra turn! Before each move, look for a pit whose seeds reach your store exactly.',
  },
  {
    title: 'Capturing',
    set: pits([3, 1, 2, 0, 0, 0], 8, [2, 1, 5, 3, 0, 1], 9),
    steps: [
      {
        say: 'End in an empty pit on your side and you take the seeds opposite. The marked pit has 3 seeds and ends in one. Tap it.',
        hint: 'Its last seed would miss the pit facing 5 seeds. Tap the marked pit.',
        move: sow(1),
      },
      { bot: sow(1) },
    ],
    done: 'You took the 5 seeds opposite, plus your own last seed: 6 in your store from one move.',
  },
  {
    title: 'Ending the game',
    set: pits([0, 0, 0, 0, 0, 1], 26, [0, 2, 0, 1, 0, 0], 18),
    steps: [
      {
        say: 'You have one seed left on your side. The game ends when a side is empty. Tap the marked pit.',
        hint: 'Tap the marked pit.',
        move: sow(6),
      },
    ],
    done: 'Game over. The computer kept the 3 seeds left on its side, but you win 27 to 21. Most seeds wins.',
  },
];

export const LESSON_SCRIPTS = {
  checkers: { lessons: checkers },
  ludo: { options: { tokens: 2 }, lessons: ludo },
  mancala: { lessons: mancala },
};
