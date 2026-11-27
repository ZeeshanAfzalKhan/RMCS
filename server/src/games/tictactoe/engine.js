export const WIN_LINES = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];

/**
 * Check if there is a winner on a 9-cell board.
 * @param {Array<'X'|'O'|null>} board
 * @returns {{ winnerSymbol: 'X'|'O', line: number[] } | null}
 */
export function checkWinner(board) {
  for (const line of WIN_LINES) {
    const [a, b, c] = line;
    if (board[a] && board[a] === board[b] && board[a] === board[c]) {
      return { winnerSymbol: board[a], line };
    }
  }
  return null;
}

/**
 * Check if all 9 cells are filled.
 * @param {Array<'X'|'O'|null>} board
 * @returns {boolean}
 */
export function isBoardFull(board) {
  return board.every((cell) => cell !== null);
}
