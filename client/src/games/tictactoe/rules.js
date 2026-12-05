// Full rules shown by the Rules button (components/RulesSheet.jsx).
// Keep in step with the server plugin's behaviour.
export default {
  "goal": "Be the first to fill a whole line with your mark, X or O.",
  "sections": [
    {
      "title": "How to play",
      "points": [
        "Players take turns placing their mark in an empty square.",
        "X always moves first, and who plays X alternates each round.",
        "A line is a full row, a full column or one of the two long diagonals."
      ]
    },
    {
      "title": "Board sizes (host picks in the lobby)",
      "points": [
        "3×3: you need 3 in a row. The classic quick game.",
        "4×4: you need all 4 in a row; 3 in a row is not enough. There are 10 possible lines.",
        "If the board fills up with no complete line, the round is a draw."
      ]
    },
    {
      "title": "Nuances",
      "points": [
        "On 3×3, perfect play from both sides is always a draw. Take the centre or a corner first, and look for a fork: one move that threatens two lines at once.",
        "On 4×4, single threats are easy to block, so wins come from building several half-finished lines that cross on one square, then threatening two at once.",
        "Each round's winner gets one match win. Draws give nobody a point.",
        "If your opponent leaves, the match ends."
      ]
    },
    {
      "title": "Computer players",
      "points": [
        "Easy: plays at random most of the time.",
        "Medium: always wins or blocks when it can, otherwise takes the centre, then corners.",
        "Hard: on 3×3 it plays perfectly and never loses. On 4×4 it searches ahead with a time limit and plays very strongly."
      ]
    }
  ]
};
