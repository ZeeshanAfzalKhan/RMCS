// Full rules shown by the Rules button (components/RulesSheet.jsx).
// Keep in step with the server plugin's behaviour.
export default {
  "goal": "Line up four of your discs in a row: across, up and down, or diagonally.",
  "sections": [
    {
      "title": "How to play",
      "points": [
        "The board stands upright. On your turn, choose a column that isn't full; your disc falls to the lowest empty slot in it.",
        "You only choose the column, never the row: gravity decides where the disc lands.",
        "Four of your discs in an unbroken line wins at once. A move that makes a longer line also wins."
      ]
    },
    {
      "title": "Draws and rounds",
      "points": [
        "If every slot fills with no four in a row, the round is a draw.",
        "Each player keeps their colour all match; who drops first alternates each round.",
        "The host picks the board: 7×6, 8×7 or 9×7. Wider boards leave more room for traps."
      ]
    },
    {
      "title": "Nuances",
      "points": [
        "The centre column belongs to the most possible lines, so it is the strongest opening.",
        "Watch the slot underneath a threat: if your opponent needs a square that only becomes playable once the slot below it is filled, never be the one to fill that slot.",
        "Two threats stacked one on top of the other in the same column usually win: block the lower one and the upper one becomes playable.",
        "If your opponent leaves, the match ends."
      ]
    },
    {
      "title": "Computer players",
      "points": [
        "Easy: drops at random, but takes an immediate win half the time.",
        "Medium: wins if it can, blocks your four, avoids columns that set up your win, and prefers the centre.",
        "Hard: searches up to 6 moves ahead and counts open lines. Very hard to beat."
      ]
    }
  ]
};
