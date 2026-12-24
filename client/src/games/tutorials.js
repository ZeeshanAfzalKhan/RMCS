/*
 * "Learn to play" tips, shown one at a time by the Coach during a guided
 * first game against an easy computer player.
 *
 * Each step:
 *   text   – the tip (string, or (view, me) => string)
 *   until  – when it moves on by itself:
 *              a number n       → after you've made n more moves
 *              (view, me) => ok → once that's true
 *            leave it out for a tip that waits for the "Next" button.
 *            The last tip never has one: it ends with "Done".
 *
 * `me` is the player's id and `view` is the game's own viewFor() output.
 * Keep tips short: one idea each, what to do first. Use the words on the
 * board's buttons, and keep in step with the game's rules.js.
 *
 * This file must stay free of React and Vite imports: the server's
 * tutorials.test.js plays every tutorial against the real game plugins.
 */

export const TUTORIALS = {
  // Played in the browser with pretend players: see rmcs/PracticePage.jsx.
  rmcs: [
    {
      text: 'Four chits, four roles, one each. Tap your chit to see yours in secret.',
      until: (v) => v.hasViewedMe || v.phase !== 'VIEWING',
    },
    { text: 'Every round the Raja scores 1000 and the Mantri 800. The other two, Sipahi and Chor, fight over 500.' },
    {
      text: (v) =>
        v.myRole === 'Sipahi'
          ? 'You are the Sipahi, so find the Chor: pick one of the two hidden players. Right, you score 500. Wrong, the Chor does.'
          : 'The Sipahi picks one of the two hidden players. If it is the Chor, the Sipahi scores 500. If not, the Chor does.',
      until: (v) => v.phase === 'RESULT',
    },
    { text: 'Roles change every round. When you are the Chor, act just like the Mantri. When you are the Sipahi, watch faces.' },
  ],
  tictactoe: [
    { text: (v) => `You play ${v.mySymbol ?? 'X'}. Tap any empty square to place your mark.`, until: 1 },
    { text: (v) => `Get ${v.size === 4 ? 4 : 3} in a row (across, down or diagonally) to win.` },
    { text: 'When the computer has two in a line, block the gap before it fills it.', until: 1 },
    { text: 'If the board fills up with no line, the game is a draw.' },
  ],
  dotsandboxes: [
    { text: 'Tap the gap between two dots to draw a line.', until: 1 },
    { text: 'Draw the 4th side of a box to claim it, and you draw again straight away.' },
    { text: "Avoid drawing a box's 3rd side: that hands the box to the computer.", until: 1 },
    { text: 'When every line is drawn, whoever owns the most boxes wins.' },
  ],
  bingo: [
    {
      text: 'First, fill your secret grid: tap Shuffle, or tap squares to place 1 to 25 yourself. Then tap Lock in.',
      until: (v, me) => v.phase !== 'SETUP' || !!v.ready?.[me],
    },
    { text: 'On your turn, tap a number on your grid to call it. Everyone crosses it off.', until: 1 },
    { text: 'Each full row, column or diagonal lights up a letter of B-I-N-G-O.' },
    { text: (v) => `First to light up ${v.linesToWin ?? 5} letters wins.` },
  ],
  fourinarow: [
    { text: 'Tap a column to drop your disc. It falls to the lowest empty space.', until: 1 },
    { text: 'Connect four in a row (across, down or diagonally) to win.' },
    { text: "Watch for three of the computer's discs in a line, and block the fourth spot.", until: 1 },
    { text: 'Tip: the middle columns are part of the most lines, so they are worth holding.' },
  ],
  gomoku: [
    { text: 'Tap any point where the lines cross to place a stone. On a touch screen, tap the same point again to confirm.', until: 1 },
    { text: 'Make five or more stones in an unbroken line (across, down or diagonally) to win.' },
    { text: "Block the computer's open lines of three or four before they grow to five.", until: 1 },
    { text: 'Tip: build in two directions at once, so one block cannot stop you.' },
  ],
  reversi: [
    { text: 'The dots are your legal moves. Tap one to place a disc.', until: 1 },
    { text: "A move must trap the computer's discs between your new disc and another of yours. Trapped discs flip to your colour." },
    { text: 'Corners can never be flipped back, so take them when you can.', until: 1 },
    { text: 'No legal move means your turn passes. Most discs at the end wins.' },
  ],
  checkers: [
    { text: 'Tap one of your pieces, then a highlighted square to move it diagonally forward.', until: 1 },
    { text: 'Jump over an enemy piece to capture it. If a jump is possible, you must take it.' },
    { text: 'Reach the far row and your piece is crowned king. Kings can move backwards too.', until: 1 },
    { text: "Capture all the computer's pieces, or leave it with no moves, to win." },
  ],
  mancala: [
    { text: 'Tap one of your pits to scoop up its seeds and sow them one per pit, anticlockwise.', until: 1 },
    { text: 'If your last seed lands in your store, you take another turn.' },
    { text: 'Land your last seed in an empty pit on your side to capture it and any seeds opposite.', until: 1 },
    { text: 'When one side runs out, the game ends and each player banks the seeds left on their side. Most seeds wins.' },
  ],
  pig: [
    { text: 'Press Roll. Every roll adds to your turn total.', until: 1 },
    { text: 'Roll a 1 and you lose the whole turn total, so do not push your luck too far.' },
    { text: 'Press Hold to bank your turn total into your score.', until: (v, me) => (v.totals?.[me] ?? 0) > 0 },
    { text: (v) => `First to ${v.target ?? 100} points wins.` },
  ],
  ludo: [
    { text: 'Tap the die in the middle of the board to roll.', until: 1 },
    { text: 'You need a 6 to bring a token out of your base, and a 6 also earns another roll.' },
    {
      text: 'When a token can move it glows. Tap it to move it that many squares.',
      until: (v, me) => (v.tokens?.[me] ?? []).some((p) => p >= 0),
    },
    { text: "Land on the computer's token to send it back to its base. Star squares are safe." },
    { text: 'Bring all your tokens around the board and into the centre to win.' },
  ],
  snakesladders: [
    { text: 'Tap Roll to move your pawn. A 6 earns another roll.', until: 1 },
    { text: "Land at the foot of a ladder to climb it. Land on a snake's head and you slide down." },
    {
      text: (v) =>
        v.exactFinish === false
          ? 'First to reach square 100 wins.'
          : 'First to square 100 wins, but you must land on it exactly. Roll too high and you stay put.',
    },
  ],
  liarsdice: [
    { text: 'Your dice are in your cup at the bottom. Nobody else can see them, and you cannot see theirs.' },
    { text: 'On your turn, bid how many dice of one face are on the whole table, counting everyone’s.', until: 1 },
    { text: 'Each bid must go higher: more dice, or the same number of a higher face.' },
    {
      text: (v) =>
        v.onesWild ? 'Ones are wild: every 1 counts as whatever face is bid.' : 'Ones are not wild here: a 1 only counts as a 1.',
    },
    { text: 'Think the last bid is too high? Call "Liar!". Whoever was wrong loses a die.' },
    { text: 'Lose all your dice and you are out. The last player with dice wins.' },
  ],
  seabattle: [
    {
      text: 'Place your fleet: pick a ship and tap your grid, or tap Random. Then tap Ready.',
      until: (v, me) => v.phase !== 'SETUP' || !!v.ready?.[me],
    },
    { text: "When it's your turn, tap a square in enemy waters to fire.", until: (v, me) => (v.myShots?.length ?? 0) > 0 },
    { text: 'After a hit, try the squares next to it to find the rest of that ship.' },
    { text: 'Sink every enemy ship before yours are sunk.' },
  ],
  memory: [
    { text: 'Tap a card to turn it over, then tap a second card.', until: 2 },
    { text: 'Find a matching pair and you keep it, and you get another turn.' },
    { text: 'No match? Both cards turn back over, so remember where they were.' },
    { text: 'When every pair is found, the player with the most pairs wins.' },
  ],
};

export const tutorialFor = (gameId) => TUTORIALS[gameId] ?? null;

/**
 * Games taught at /learn/<id>, in the browser, before a real game: prepared
 * lessons (server/src/lessons), or the practice round for Raja Mantri. The
 * others go straight to a real game with the tips above.
 */
export const GUIDED_GAMES = ['rmcs', 'checkers', 'ludo', 'mancala'];

/** The gentlest computer player each game offers (a dice race has only one level). */
export const tutorialDifficulty = (gameId) => (gameId === 'snakesladders' ? 'normal' : 'easy');

export const stepText = (step, view, me) => (typeof step.text === 'function' ? step.text(view, me) : step.text);

/** Has the player done what this tip asks? `moves` = their moves since it appeared. */
export function stepDone(step, view, me, moves) {
  if (typeof step.until === 'number') return moves >= step.until;
  if (typeof step.until === 'function') return !!step.until(view, me);
  return false;
}

// Which room this tab is learning in, and how far it got, so a refresh
// carries on from the same tip.
const SESSION_KEY = 'gp_tutorial';

export function saveTutorial(roomCode, step = 0) {
  try {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify({ roomCode, step }));
  } catch {
    // storage disabled: no tips, but the game still works
  }
}

/** The saved step for `roomCode`, or null when it isn't a tutorial. */
export function savedTutorialStep(roomCode) {
  try {
    const saved = JSON.parse(sessionStorage.getItem(SESSION_KEY));
    return saved?.roomCode === roomCode && Number.isInteger(saved.step) ? saved.step : null;
  } catch {
    return null;
  }
}

export function clearTutorial() {
  try {
    sessionStorage.removeItem(SESSION_KEY);
  } catch {
    // nothing saved
  }
}
